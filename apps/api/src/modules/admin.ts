// Administração (só admin, dentro de Ajustes no cliente): métricas
// agregadas e gestão de usuários. Nunca expõe dados financeiros
// individuais — só contagens e agregados.
import { and, count, desc, eq, gt, isNotNull, like, or } from 'drizzle-orm'
import type { Hono } from 'hono'
import { challengeDeposits, challenges, sessions, users } from '../db/schema'
import { adminUserStatusSchema, fieldErrors } from '@tijolinho/shared/schemas'
import type { AppEnv, Runtime } from '../lib/context'
import type { AdminOverview, AdminUserRow } from '@tijolinho/shared/types'

export function registerAdmin(app: Hono<AppEnv>, rt: Runtime): void {
  app.get('/api/admin/overview', rt.requireAdmin, async (c) => {
    const database = rt.db(c.env)
    const now = Date.now()
    const day = 24 * 60 * 60 * 1000
    const one = async (rows: Promise<{ value: number }[]>) => (await rows)[0]?.value ?? 0
    const overview: AdminOverview = {
      usersTotal: await one(database.select({ value: count() }).from(users)),
      usersActive7d: await one(
        database
          .select({ value: count() })
          .from(users)
          .where(gt(users.lastLoginAt, now - 7 * day))
      ),
      usersActive30d: await one(
        database
          .select({ value: count() })
          .from(users)
          .where(gt(users.lastLoginAt, now - 30 * day))
      ),
      usersDisabled: await one(
        database.select({ value: count() }).from(users).where(eq(users.status, 'disabled'))
      ),
      challengesTotal: await one(database.select({ value: count() }).from(challenges)),
      depositsTotal: await one(database.select({ value: count() }).from(challengeDeposits)),
      depositsCompleted: await one(
        database
          .select({ value: count() })
          .from(challengeDeposits)
          .where(isNotNull(challengeDeposits.completedAt))
      ),
      signupsLast30d: await one(
        database.select({ value: count() }).from(users).where(gt(users.createdAt, now - 30 * day))
      )
    }
    return c.json({ overview })
  })

  app.get('/api/admin/users', rt.requireAdmin, async (c) => {
    const database = rt.db(c.env)
    const query = (c.req.query('q') ?? '').trim().slice(0, 120)
    const status = c.req.query('status')
    const conditions = []
    if (query) {
      const pattern = `%${query.replaceAll('%', '').replaceAll('_', '')}%`
      conditions.push(or(like(users.name, pattern), like(users.email, pattern)))
    }
    if (status === 'active' || status === 'disabled') {
      conditions.push(eq(users.status, status))
    }
    const rows = await database
      .select()
      .from(users)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(users.createdAt))
      .limit(200)
    const list: AdminUserRow[] = []
    for (const row of rows) {
      const [challengeCount, depositCounts] = await Promise.all([
        database
          .select({ value: count() })
          .from(challenges)
          .where(eq(challenges.userId, row.id)),
        database
          .select({ completedAt: challengeDeposits.completedAt })
          .from(challengeDeposits)
          .innerJoin(challenges, eq(challengeDeposits.challengeId, challenges.id))
          .where(eq(challenges.userId, row.id))
      ])
      list.push({
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role === 'admin' ? 'admin' : 'user',
        status: row.status === 'disabled' ? 'disabled' : 'active',
        createdAt: row.createdAt,
        lastLoginAt: row.lastLoginAt,
        challengesCount: challengeCount[0]?.value ?? 0,
        depositsCount: depositCounts.length,
        completedDepositsCount: depositCounts.filter((d) => d.completedAt !== null).length
      })
    }
    return c.json({ users: list })
  })

  app.patch('/api/admin/users/:id/status', rt.requireAdmin, async (c) => {
    const parsed = adminUserStatusSchema.safeParse(await rt.readJson(c))
    if (!parsed.success) {
      return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
    }
    const database = rt.db(c.env)
    const targetId = c.req.param('id') ?? ''
    if (targetId === c.get('user').id) {
      return c.json({ error: 'Você não pode desativar a própria conta de administrador.' }, 422)
    }
    const rows = await database.select().from(users).where(eq(users.id, targetId)).limit(1)
    const target = rows[0]
    if (!target) return c.json({ error: 'Usuário não encontrado.' }, 404)
    const now = Date.now()
    const statements: any[] = [
      database
        .update(users)
        .set({ status: parsed.data.status, updatedAt: now })
        .where(eq(users.id, targetId))
    ]
    if (parsed.data.status === 'disabled') {
      // Desativar derruba as sessões abertas na hora; dados ficam.
      statements.push(database.delete(sessions).where(eq(sessions.userId, targetId)))
    }
    await database.batch(statements as [(typeof statements)[number], ...typeof statements])
    return c.json({ ok: true, status: parsed.data.status })
  })
}
