// Login com Google (estrutura pronta, como no Controle Financeiro
// Pessoal): só funciona com credencial PRÓPRIA deste app
// (GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET como secrets do Worker e
// redirect https://<domínio>/api/auth/google/callback registrado no
// Google Cloud). Sem credencial, o status diz que não está
// configurado, o botão não aparece e nada é simulado. Nunca
// reutilizar o segredo de outro app.
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { eq, or } from 'drizzle-orm'
import type { Hono } from 'hono'
import { users } from '../db/schema'
import { hashPassword, randomToken } from '../lib/password'
import type { AppEnv, Env, Runtime } from '../lib/context'

const STATE_COOKIE = 'tijolinho_google_state'

export function googleConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
}

export function registerGoogle(app: Hono<AppEnv>, rt: Runtime): void {
  app.get('/api/auth/google/status', (c) => c.json({ configured: googleConfigured(c.env) }))

  app.get('/api/auth/google', (c) => {
    if (!googleConfigured(c.env)) {
      return c.json({ error: 'O login com Google ainda não está configurado neste serviço.' }, 503)
    }
    const state = randomToken()
    const url = new URL(c.req.url)
    setCookie(c, STATE_COOKIE, state, {
      httpOnly: true,
      secure: url.protocol === 'https:',
      sameSite: 'Lax',
      path: '/api/auth/google',
      maxAge: 600
    })
    const params = new URLSearchParams({
      client_id: c.env.GOOGLE_CLIENT_ID!,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account'
    })
    return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
  })

  app.get('/api/auth/google/callback', async (c) => {
    const fail = (message: string) =>
      c.redirect(`/login?error=${encodeURIComponent(message)}`)
    if (!googleConfigured(c.env)) return fail('Login com Google não configurado.')
    const code = c.req.query('code') ?? ''
    const state = c.req.query('state') ?? ''
    const expectedState = getCookie(c, STATE_COOKIE) ?? ''
    deleteCookie(c, STATE_COOKIE, { path: '/api/auth/google' })
    if (!code || !state || state !== expectedState) return fail('Não foi possível entrar com o Google.')
    const url = new URL(c.req.url)
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: c.env.GOOGLE_CLIENT_ID!,
        client_secret: c.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: 'authorization_code'
      })
    }).catch(() => null)
    if (!tokenResponse?.ok) return fail('Não foi possível entrar com o Google.')
    const tokenData = (await tokenResponse.json().catch(() => ({}))) as {
      access_token?: string
    }
    if (!tokenData.access_token) return fail('Não foi possível entrar com o Google.')
    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    }).catch(() => null)
    if (!profileResponse?.ok) return fail('Não foi possível entrar com o Google.')
    const profile = (await profileResponse.json().catch(() => ({}))) as {
      sub?: string
      email?: string
      email_verified?: boolean
      name?: string
    }
    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      return fail('Sua conta Google precisa ter e-mail verificado.')
    }
    const email = profile.email.toLowerCase()
    const database = rt.db(c.env)
    const rows = await database
      .select()
      .from(users)
      .where(or(eq(users.googleSub, profile.sub), eq(users.email, email)))
      .limit(1)
    const now = Date.now()
    let user = rows[0]
    if (user) {
      if (user.status !== 'active') return fail('Sua conta está desativada.')
      await database
        .update(users)
        .set({
          googleSub: profile.sub,
          emailVerifiedAt: user.emailVerifiedAt ?? now,
          lastLoginAt: now,
          updatedAt: now
        })
        .where(eq(users.id, user.id))
    } else {
      const userId = crypto.randomUUID()
      const role =
        c.env.ADMIN_EMAIL && email === c.env.ADMIN_EMAIL.trim().toLowerCase() ? 'admin' : 'user'
      await database.insert(users).values({
        id: userId,
        name: (profile.name ?? email.split('@')[0] ?? 'Usuário').slice(0, 120),
        email,
        // Senha aleatória inutilizável: conta Google entra pelo Google
        // (pode definir senha depois pela recuperação, com e-mail ativo).
        passwordHash: await hashPassword(randomToken()),
        role,
        status: 'active',
        emailVerifiedAt: now,
        googleSub: profile.sub,
        termsAcceptedAt: now,
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now
      })
      const created = await database.select().from(users).where(eq(users.id, userId)).limit(1)
      user = created[0]!
    }
    await rt.startSession(c, database, user.id)
    return c.redirect('/')
  })
}
