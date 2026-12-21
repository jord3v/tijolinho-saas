// Conta do usuário logado: perfil, troca de senha (revoga as outras
// sessões), sessões ativas, exportação dos próprios dados e exclusão
// da conta (apaga tudo dele, com senha + confirmação digitada).
import { deleteCookie } from 'hono/cookie'
import { and, desc, eq, gt, ne } from 'drizzle-orm'
import type { Hono } from 'hono'
import {
  authTokens,
  challengeDeposits,
  challenges,
  notifications,
  pushSubscriptions,
  sessions,
  userMedals,
  users
} from '../db/schema'
import { hashPassword, verifyPassword } from '../lib/password'
import {
  changePasswordSchema,
  deleteAccountSchema,
  fieldErrors,
  profileSchema
} from '@tijolinho/shared/schemas'
import { SESSION_COOKIE, type AppEnv, type Runtime } from '../lib/context'
import type { SessionInfo } from '@tijolinho/shared/types'

export function registerAccount(app: Hono<AppEnv>, rt: Runtime): void {
  app.patch('/api/account/profile', rt.requireUser, async (c) => {
    const parsed = profileSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = rt.db(c.env)
    const now = Date.now()
    await database
      .update(users)
      .set({ name: parsed.data.name, updatedAt: now })
      .where(eq(users.id, c.get('user').id))
    const rows = await database.select().from(users).where(eq(users.id, c.get('user').id)).limit(1)
    return c.json({ user: rt.publicUser(rows[0]!) })
  })

  app.post('/api/account/change-password', rt.requireUser, async (c) => {
    const parsed = changePasswordSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const user = c.get('user')
    const valid = await verifyPassword(parsed.data.currentPassword, user.passwordHash)
    if (!valid) {
      return c.json(
        { error: 'Confira os campos destacados.', fields: { currentPassword: 'Senha atual incorreta.' } },
        422
      )
    }
    if (parsed.data.newPassword === parsed.data.currentPassword) {
      return c.json(
        {
          error: 'Confira os campos destacados.',
          fields: { newPassword: 'A nova senha deve ser diferente da atual.' }
        },
        422
      )
    }
    const database = rt.db(c.env)
    const now = Date.now()
    await database.batch([
      database
        .update(users)
        .set({ passwordHash: await hashPassword(parsed.data.newPassword), updatedAt: now })
        .where(eq(users.id, user.id)),
      // Revoga as outras sessões; esta continua logada.
      database
        .delete(sessions)
        .where(and(eq(sessions.userId, user.id), ne(sessions.id, c.get('sessionId'))))
    ])
    return c.json({ ok: true })
  })

  app.get('/api/account/sessions', rt.requireUser, async (c) => {
    const database = rt.db(c.env)
    const rows = await database
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, c.get('user').id), gt(sessions.expiresAt, Date.now())))
      .orderBy(desc(sessions.createdAt))
    const currentId = c.get('sessionId')
    const list: SessionInfo[] = rows.map((row) => ({
      // Id opaco para a tela revogar; é o hash do token, não o token.
      id: row.id,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      lastSeenAt: row.lastSeenAt,
      userAgent: row.userAgent,
      current: row.id === currentId
    }))
    return c.json({ sessions: list })
  })

  app.delete('/api/account/sessions/:id', rt.requireUser, async (c) => {
    const database = rt.db(c.env)
    const id = c.req.param('id') ?? ''
    const deleted = await database
      .delete(sessions)
      .where(and(eq(sessions.id, id), eq(sessions.userId, c.get('user').id)))
      .returning({ id: sessions.id })
    if (deleted.length === 0) return c.json({ error: 'Sessão não encontrada.' }, 404)
    return c.json({ ok: true, revokedCurrent: id === c.get('sessionId') })
  })

  app.post('/api/account/sessions/revoke-others', rt.requireUser, async (c) => {
    const database = rt.db(c.env)
    await database
      .delete(sessions)
      .where(and(eq(sessions.userId, c.get('user').id), ne(sessions.id, c.get('sessionId'))))
    return c.json({ ok: true })
  })

  // Exportação completa dos dados do próprio usuário em JSON.
  app.get('/api/account/export', rt.requireUser, async (c) => {
    const database = rt.db(c.env)
    const user = c.get('user')
    const challengeRows = await database
      .select()
      .from(challenges)
      .where(eq(challenges.userId, user.id))
      .orderBy(desc(challenges.createdAt))
    const exportedChallenges = []
    for (const challenge of challengeRows) {
      const deposits = await rt.depositsOf(database, challenge.id)
      exportedChallenges.push({
        ...rt.summarize(challenge, deposits),
        deposits: deposits.map(rt.depositFromRow)
      })
    }
    const [medalRows, notificationRows, subscriptionRows] = await Promise.all([
      database.select().from(userMedals).where(eq(userMedals.userId, user.id)),
      database
        .select()
        .from(notifications)
        .where(eq(notifications.userId, user.id))
        .orderBy(desc(notifications.createdAt)),
      database
        .select({ createdAt: pushSubscriptions.createdAt, userAgent: pushSubscriptions.userAgent })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, user.id))
    ])
    const { evaluation } = await rt.syncMedals(database, user.id)
    const payload = {
      exportedAt: new Date().toISOString(),
      user: {
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerifiedAt: user.emailVerifiedAt,
        termsAcceptedAt: user.termsAcceptedAt,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt
      },
      challenges: exportedChallenges,
      medals: {
        earned: evaluation.earned,
        earnedCount: evaluation.earned.length,
        total: evaluation.total,
        records: medalRows
      },
      notifications: notificationRows.map((row) => ({
        type: row.type,
        title: row.title,
        body: row.body,
        href: row.href,
        readAt: row.readAt,
        createdAt: row.createdAt
      })),
      pushDevices: subscriptionRows
    }
    c.header('Content-Disposition', 'attachment; filename="tijolinho-meus-dados.json"')
    return c.json(payload)
  })

  app.post('/api/account/delete', rt.requireUser, async (c) => {
    const parsed = deleteAccountSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const user = c.get('user')
    const valid = await verifyPassword(parsed.data.password, user.passwordHash)
    if (!valid) {
      return c.json(
        { error: 'Confira os campos destacados.', fields: { password: 'Senha incorreta.' } },
        422
      )
    }
    const database = rt.db(c.env)
    // Apaga tudo do usuário em lote transacional, filhos antes do pai
    // (as FKs também têm CASCADE; explícito aqui para não depender só
    // disso). Push deliveries/notifications caem junto das notificações.
    const challengeRows = await database
      .select({ id: challenges.id })
      .from(challenges)
      .where(eq(challenges.userId, user.id))
    const statements = []
    for (const row of challengeRows) {
      statements.push(
        database.delete(challengeDeposits).where(eq(challengeDeposits.challengeId, row.id))
      )
    }
    statements.push(
      database.delete(challenges).where(eq(challenges.userId, user.id)),
      database.delete(notifications).where(eq(notifications.userId, user.id)),
      database.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, user.id)),
      database.delete(userMedals).where(eq(userMedals.userId, user.id)),
      database.delete(authTokens).where(eq(authTokens.userId, user.id)),
      database.delete(sessions).where(eq(sessions.userId, user.id)),
      database.delete(users).where(eq(users.id, user.id))
    )
    await database.batch(statements as [(typeof statements)[number], ...typeof statements])
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
    return c.json({ ok: true })
  })
}
