// Autenticação do SaaS: cadastro aberto, login, logout, recuperação
// de senha e verificação de e-mail (tokens com hash, expiração e uso
// único; envio só com Resend configurado — sem provedor, nada é
// simulado e a tela diz que está pendente).
import { deleteCookie, getCookie } from 'hono/cookie'
import { and, count, eq, gt, isNull } from 'drizzle-orm'
import type { Hono } from 'hono'
import { authAttempts, authTokens, sessions, users } from '../db/schema'
import { emailConfigured, sendEmail } from '../lib/email'
import { hashPassword, randomToken, sha256Hex, verifyPassword } from '../lib/password'
import {
  fieldErrors,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema
} from '@tijolinho/shared/schemas'
import { SESSION_COOKIE, type AppContext, type AppEnv, type Db, type Runtime } from '../lib/context'

const WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_PAIR = 5
const LOGIN_MAX_EMAIL = 20
const LOGIN_MAX_IP = 30
const REGISTER_MAX_IP = 10
const REGISTER_MAX_EMAIL = 5
const FORGOT_MAX_PAIR = 5
const TOKEN_TTL_MS = 60 * 60 * 1000

async function failures(
  database: Db,
  kind: string,
  email: string | null,
  ipAddress: string | null
): Promise<number> {
  const since = Date.now() - WINDOW_MS
  const conditions = [
    eq(authAttempts.kind, kind),
    eq(authAttempts.success, 0),
    gt(authAttempts.createdAt, since)
  ]
  if (email) conditions.push(eq(authAttempts.email, email))
  if (ipAddress) conditions.push(eq(authAttempts.ipAddress, ipAddress))
  const rows = await database
    .select({ value: count() })
    .from(authAttempts)
    .where(and(...conditions))
  return rows[0]?.value ?? 0
}

async function recordAttempt(
  database: Db,
  kind: string,
  email: string,
  ipAddress: string | null,
  success: boolean
): Promise<void> {
  await database.insert(authAttempts).values({
    id: crypto.randomUUID(),
    kind,
    email,
    ipAddress,
    success: success ? 1 : 0,
    createdAt: Date.now()
  })
}

async function createToken(database: Db, userId: string, purpose: string): Promise<string> {
  const token = randomToken()
  const now = Date.now()
  await database.insert(authTokens).values({
    id: await sha256Hex(token),
    userId,
    purpose,
    expiresAt: now + TOKEN_TTL_MS,
    usedAt: null,
    createdAt: now
  })
  return token
}

export function registerAuth(app: Hono<AppEnv>, rt: Runtime): void {
  let dummyHash: Promise<string> | null = null

  app.get('/api/bootstrap', async (c) => {
    const user = await rt.currentUser(c)
    return c.json({
      user: user ? rt.publicUser(user) : null,
      emailConfigured: emailConfigured(c.env)
    })
  })

  app.post('/api/auth/register', async (c) => {
    const parsed = registerSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = rt.db(c.env)
    await rt.cleanupAuthTables(database)
    const { name, email, password, website } = parsed.data
    const ipAddress = c.req.header('CF-Connecting-IP') ?? null
    // Honeypot: robô que preenche o campo invisível não cria conta.
    if (website) {
      await recordAttempt(database, 'register', email, ipAddress, false)
      return c.json({ error: 'Não foi possível concluir o cadastro. Tente novamente.' }, 400)
    }
    const [ipFailures, emailFailures] = await Promise.all([
      ipAddress ? failures(database, 'register', null, ipAddress) : Promise.resolve(0),
      failures(database, 'register', email, null)
    ])
    if (ipFailures >= REGISTER_MAX_IP || emailFailures >= REGISTER_MAX_EMAIL) {
      c.header('Retry-After', String(Math.ceil(WINDOW_MS / 1000)))
      return c.json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }, 429)
    }
    const existing = await database.select().from(users).where(eq(users.email, email)).limit(1)
    if (existing[0]) {
      await recordAttempt(database, 'register', email, ipAddress, false)
      return c.json(
        {
          error: 'Confira os campos destacados.',
          fields: { email: 'Este e-mail já tem conta. Faça login para continuar.' }
        },
        422
      )
    }
    const now = Date.now()
    const userId = crypto.randomUUID()
    // Admin só pelo e-mail configurado no servidor (ADMIN_EMAIL).
    const role =
      c.env.ADMIN_EMAIL && email === c.env.ADMIN_EMAIL.trim().toLowerCase() ? 'admin' : 'user'
    try {
      await database.insert(users).values({
        id: userId,
        name,
        email,
        passwordHash: await hashPassword(password),
        role,
        status: 'active',
        emailVerifiedAt: null,
        termsAcceptedAt: now,
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now
      })
    } catch {
      // Corrida de cadastros com o mesmo e-mail: UNIQUE decide.
      await recordAttempt(database, 'register', email, ipAddress, false)
      return c.json(
        {
          error: 'Confira os campos destacados.',
          fields: { email: 'Este e-mail já tem conta. Faça login para continuar.' }
        },
        422
      )
    }
    await recordAttempt(database, 'register', email, ipAddress, true)
    // Verificação de e-mail só quando há provedor; sem ele, a conta
    // funciona e a tela de Conta mostra a pendência honestamente.
    if (emailConfigured(c.env)) {
      const token = await createToken(database, userId, 'email_verification')
      const base = c.env.APP_URL ?? new URL(c.req.url).origin
      await sendEmail(c.env, {
        to: email,
        subject: 'Confirme seu e-mail no Tijolinho',
        text: `Olá, ${name}!\n\nConfirme seu e-mail abrindo este link (vale por 1 hora):\n${base}/verificar-email?token=${token}\n\nSe não foi você, ignore esta mensagem.`
      })
    }
    await rt.startSession(c, database, userId)
    const rows = await database.select().from(users).where(eq(users.id, userId)).limit(1)
    return c.json({ user: rt.publicUser(rows[0]!) }, 201)
  })

  app.post('/api/auth/login', async (c) => {
    const parsed = loginSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = rt.db(c.env)
    await rt.cleanupAuthTables(database)
    const { email, password } = parsed.data
    const ipAddress = c.req.header('CF-Connecting-IP') ?? null
    const [pair, byEmail, byIp] = await Promise.all([
      failures(database, 'login', email, ipAddress),
      failures(database, 'login', email, null),
      ipAddress ? failures(database, 'login', null, ipAddress) : Promise.resolve(0)
    ])
    if (pair >= LOGIN_MAX_PAIR || byEmail >= LOGIN_MAX_EMAIL || byIp >= LOGIN_MAX_IP) {
      c.header('Retry-After', String(Math.ceil(WINDOW_MS / 1000)))
      return c.json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }, 429)
    }
    const rows = await database.select().from(users).where(eq(users.email, email)).limit(1)
    const user = rows[0]
    if (!dummyHash) dummyHash = hashPassword(randomToken())
    const valid = await verifyPassword(password, user ? user.passwordHash : await dummyHash)
    await recordAttempt(database, 'login', email, ipAddress, Boolean(valid && user))
    if (!valid || !user) {
      return c.json({ error: 'E-mail ou senha inválidos.' }, 401)
    }
    if (user.status !== 'active') {
      return c.json({ error: 'Sua conta está desativada. Fale com o administrador.' }, 403)
    }
    const now = Date.now()
    await database
      .update(users)
      .set({ lastLoginAt: now, updatedAt: now })
      .where(eq(users.id, user.id))
    await rt.startSession(c, database, user.id)
    return c.json({ user: rt.publicUser(user) })
  })

  app.post('/api/auth/logout', async (c) => {
    const token = getCookie(c, SESSION_COOKIE)
    if (token) {
      await rt.db(c.env).delete(sessions).where(eq(sessions.id, await sha256Hex(token)))
    }
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
    return c.json({ ok: true })
  })

  app.get('/api/auth/me', rt.requireUser, (c) => c.json({ user: rt.publicUser(c.get('user')) }))

  app.post('/api/auth/forgot-password', async (c) => {
    const parsed = forgotPasswordSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = rt.db(c.env)
    const { email } = parsed.data
    const ipAddress = c.req.header('CF-Connecting-IP') ?? null
    const pair = await failures(database, 'forgot', email, ipAddress)
    if (pair >= FORGOT_MAX_PAIR) {
      c.header('Retry-After', String(Math.ceil(WINDOW_MS / 1000)))
      return c.json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }, 429)
    }
    await recordAttempt(database, 'forgot', email, ipAddress, false)
    // Resposta sempre genérica: não revela se o e-mail tem conta.
    if (emailConfigured(c.env)) {
      const rows = await database.select().from(users).where(eq(users.email, email)).limit(1)
      const user = rows[0]
      if (user && user.status === 'active') {
        const token = await createToken(database, user.id, 'password_reset')
        const base = c.env.APP_URL ?? new URL(c.req.url).origin
        await sendEmail(c.env, {
          to: email,
          subject: 'Redefinir sua senha do Tijolinho',
          text: `Olá, ${user.name}!\n\nPara criar uma nova senha, abra este link (vale por 1 hora e só pode ser usado uma vez):\n${base}/redefinir-senha?token=${token}\n\nSe não foi você, ignore esta mensagem — sua senha continua a mesma.`
        })
      }
    }
    return c.json({ ok: true, emailConfigured: emailConfigured(c.env) })
  })

  app.post('/api/auth/reset-password', async (c) => {
    const parsed = resetPasswordSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = rt.db(c.env)
    const tokenHash = await sha256Hex(parsed.data.token)
    const rows = await database
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.id, tokenHash),
          eq(authTokens.purpose, 'password_reset'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, Date.now())
        )
      )
      .limit(1)
    const tokenRow = rows[0]
    if (!tokenRow) {
      return c.json({ error: 'Link inválido ou vencido. Peça um novo link.' }, 400)
    }
    const now = Date.now()
    await database.batch([
      database
        .update(users)
        .set({ passwordHash: await hashPassword(parsed.data.password), updatedAt: now })
        .where(eq(users.id, tokenRow.userId)),
      database.update(authTokens).set({ usedAt: now }).where(eq(authTokens.id, tokenHash)),
      // Senha nova derruba todas as sessões antigas.
      database.delete(sessions).where(eq(sessions.userId, tokenRow.userId))
    ])
    return c.json({ ok: true })
  })

  app.post('/api/auth/verify-email', async (c) => {
    const parsed = verifyEmailSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = rt.db(c.env)
    const tokenHash = await sha256Hex(parsed.data.token)
    const rows = await database
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.id, tokenHash),
          eq(authTokens.purpose, 'email_verification'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, Date.now())
        )
      )
      .limit(1)
    const tokenRow = rows[0]
    if (!tokenRow) return c.json({ error: 'Link inválido ou vencido.' }, 400)
    const now = Date.now()
    await database.batch([
      database
        .update(users)
        .set({ emailVerifiedAt: now, updatedAt: now })
        .where(eq(users.id, tokenRow.userId)),
      database.update(authTokens).set({ usedAt: now }).where(eq(authTokens.id, tokenHash))
    ])
    return c.json({ ok: true })
  })

  app.post('/api/auth/resend-verification', rt.requireUser, async (c: AppContext) => {
    const user = c.get('user')
    if (user.emailVerifiedAt) return c.json({ ok: true, alreadyVerified: true })
    if (!emailConfigured(c.env)) {
      return c.json(
        { error: 'O envio de e-mail ainda não está configurado neste serviço.' },
        503
      )
    }
    const database = rt.db(c.env)
    const token = await createToken(database, user.id, 'email_verification')
    const base = c.env.APP_URL ?? new URL(c.req.url).origin
    const sent = await sendEmail(c.env, {
      to: user.email,
      subject: 'Confirme seu e-mail no Tijolinho',
      text: `Olá, ${user.name}!\n\nConfirme seu e-mail abrindo este link (vale por 1 hora):\n${base}/verificar-email?token=${token}`
    })
    if (!sent) return c.json({ error: 'Não foi possível enviar o e-mail agora.' }, 502)
    return c.json({ ok: true })
  })
}
