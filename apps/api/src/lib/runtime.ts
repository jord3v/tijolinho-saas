// Runtime compartilhado pelos módulos: sessão, autorização,
// resumos de desafio, sincronização de medalhas/notificações e
// limpeza. Autorização sempre a partir da sessão no servidor —
// nunca de e-mail/papel enviado pelo cliente.
import { getCookie, setCookie } from 'hono/cookie'
import { and, asc, desc, eq, isNotNull, lt } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { randomToken, sha256Hex } from './password'
import {
  authAttempts,
  authTokens,
  challengeDeposits,
  challenges,
  sessions,
  userMedals,
  users
} from '../db/schema'
import { evaluateMedals } from '../modules/medals'
import { syncDueNotifications, syncStreakRiskNotification } from '../modules/notifications'
import { dispatchPush } from '../modules/push'
import { parseNotesCents, type Difficulty } from '@tijolinho/shared/challenge'
import type { ChallengeDeposit, ChallengeSummary, MedalsSummary, PublicUser } from '@tijolinho/shared/types'
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  type AppContext,
  type ChallengeRow,
  type Db,
  type DepositRow,
  type Env,
  type Runtime,
  type UserRow
} from './context'

export function createRuntime(): Runtime {
  const db = (env: Env): Db => drizzle(env.DB)

  function publicUser(row: UserRow): PublicUser {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role === 'admin' ? 'admin' : 'user',
      emailVerified: row.emailVerifiedAt !== null,
      createdAt: row.createdAt
    }
  }

  async function readJson(c: AppContext): Promise<unknown> {
    try {
      return await c.req.json()
    } catch {
      return null
    }
  }

  function depositFromRow(row: DepositRow): ChallengeDeposit {
    return {
      id: row.id,
      position: row.weekNumber,
      amountCents: row.amountCents,
      dueDate: row.dueDate,
      completedAt: row.completedAt
    }
  }

  function summarize(challenge: ChallengeRow, deposits: DepositRow[]): ChallengeSummary {
    const totalCents = deposits.reduce((sum, deposit) => sum + deposit.amountCents, 0)
    const completed = deposits.filter((deposit) => deposit.completedAt !== null)
    const savedCents = completed.reduce((sum, deposit) => sum + deposit.amountCents, 0)
    const next = deposits.find((deposit) => deposit.completedAt === null) ?? null
    return {
      id: challenge.id,
      type: challenge.type === 'boxes' ? 'boxes' : 'weeks52',
      name: challenge.name,
      initialAmountCents: challenge.initialAmountCents,
      startDate: challenge.startDate,
      depositWeekday: challenge.depositWeekday,
      depositCount: challenge.depositCount,
      notesCents: parseNotesCents(challenge.notesCents),
      difficulty: (challenge.difficulty as Difficulty | null) ?? null,
      hideCompleted: challenge.hideCompleted === 1,
      totalCents,
      savedCents,
      remainingCents: totalCents - savedCents,
      progressPercent: totalCents === 0 ? 0 : Math.round((savedCents / totalCents) * 1000) / 10,
      completedCount: completed.length,
      depositsCount: deposits.length,
      nextDeposit: next ? depositFromRow(next) : null,
      createdAt: challenge.createdAt,
      updatedAt: challenge.updatedAt
    }
  }

  async function currentUser(c: AppContext): Promise<UserRow | null> {
    const token = getCookie(c, SESSION_COOKIE)
    if (!token) return null
    const tokenHash = await sha256Hex(token)
    const rows = await db(c.env)
      .select({ user: users, expiresAt: sessions.expiresAt, sessionId: sessions.id })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.id, tokenHash))
      .limit(1)
    const row = rows[0]
    if (!row || row.expiresAt <= Date.now()) return null
    // Usuário desativado pelo admin perde o acesso na hora, mesmo com
    // cookie ainda válido (as sessões também são revogadas).
    if (row.user.status !== 'active') return null
    c.set('sessionId', row.sessionId)
    return row.user
  }

  async function startSession(c: AppContext, database: Db, userId: string): Promise<void> {
    const token = randomToken()
    const now = Date.now()
    const sessionId = await sha256Hex(token)
    await database.insert(sessions).values({
      id: sessionId,
      userId,
      expiresAt: now + SESSION_TTL_MS,
      createdAt: now,
      lastSeenAt: now,
      userAgent: (c.req.header('User-Agent') ?? '').slice(0, 300) || null,
      ipAddress: c.req.header('CF-Connecting-IP') ?? null
    })
    c.set('sessionId', sessionId)
    const url = new URL(c.req.url)
    const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: url.protocol === 'https:' || !isLocalhost,
      sameSite: 'Lax',
      path: '/',
      maxAge: SESSION_TTL_MS / 1000
    })
  }

  async function cleanupAuthTables(database: Db): Promise<void> {
    const now = Date.now()
    await database.batch([
      database.delete(sessions).where(lt(sessions.expiresAt, now)),
      database
        .delete(authAttempts)
        .where(lt(authAttempts.createdAt, now - 30 * 24 * 60 * 60 * 1000)),
      database.delete(authTokens).where(lt(authTokens.expiresAt, now))
    ])
  }

  async function requireUser(c: AppContext, next: () => Promise<void>) {
    const user = await currentUser(c)
    if (!user) return c.json({ error: 'Faça login para continuar.' }, 401)
    c.set('user', user)
    await next()
  }

  async function requireAdmin(c: AppContext, next: () => Promise<void>) {
    const user = await currentUser(c)
    if (!user) return c.json({ error: 'Faça login para continuar.' }, 401)
    if (user.role !== 'admin') return c.json({ error: 'Acesso restrito ao administrador.' }, 403)
    c.set('user', user)
    await next()
  }

  async function ownChallenge(
    database: Db,
    userId: string,
    challengeId: string
  ): Promise<ChallengeRow | null> {
    const rows = await database
      .select()
      .from(challenges)
      .where(and(eq(challenges.id, challengeId), eq(challenges.userId, userId)))
      .limit(1)
    return rows[0] ?? null
  }

  async function depositsOf(database: Db, challengeId: string): Promise<DepositRow[]> {
    return database
      .select()
      .from(challengeDeposits)
      .where(eq(challengeDeposits.challengeId, challengeId))
      .orderBy(asc(challengeDeposits.weekNumber))
  }

  function depositInserts(database: Db, rows: DepositRow[]) {
    const statements = []
    for (let index = 0; index < rows.length; index += 10) {
      statements.push(database.insert(challengeDeposits).values(rows.slice(index, index + 10)))
    }
    return statements
  }

  async function syncMedals(database: Db, userId: string) {
    const challengeRows = await database
      .select()
      .from(challenges)
      .where(eq(challenges.userId, userId))
    const depositRows = await database
      .select({ deposit: challengeDeposits })
      .from(challengeDeposits)
      .innerJoin(challenges, eq(challengeDeposits.challengeId, challenges.id))
      .where(eq(challenges.userId, userId))
    const totals = new Map<string, number>()
    for (const { deposit } of depositRows) {
      totals.set(deposit.challengeId, (totals.get(deposit.challengeId) ?? 0) + deposit.amountCents)
    }
    const evaluation = evaluateMedals({
      challenges: challengeRows.map((challenge) => ({
        id: challenge.id,
        type: challenge.type,
        createdAt: challenge.createdAt,
        totalCents: totals.get(challenge.id) ?? 0
      })),
      deposits: depositRows.map(({ deposit }) => ({
        challengeId: deposit.challengeId,
        amountCents: deposit.amountCents,
        dueDate: deposit.dueDate,
        completedAt: deposit.completedAt
      }))
    })
    const stored = await database.select().from(userMedals).where(eq(userMedals.userId, userId))
    const storedById = new Map(stored.map((row) => [row.medalId, row]))
    const earnedIds = new Set(evaluation.earned.map((medal) => medal.id))
    const newly = evaluation.earned.filter((medal) => !storedById.has(medal.id))
    const statements = []
    for (const medal of evaluation.earned) {
      const existing = storedById.get(medal.id)
      if (!existing) {
        statements.push(
          database.insert(userMedals).values({ userId, medalId: medal.id, earnedAt: medal.earnedAt })
        )
      } else if (existing.earnedAt !== medal.earnedAt) {
        statements.push(
          database
            .update(userMedals)
            .set({ earnedAt: medal.earnedAt })
            .where(and(eq(userMedals.userId, userId), eq(userMedals.medalId, medal.id)))
        )
      }
    }
    for (const row of stored) {
      if (!earnedIds.has(row.medalId)) {
        statements.push(
          database
            .delete(userMedals)
            .where(and(eq(userMedals.userId, userId), eq(userMedals.medalId, row.medalId)))
        )
      }
    }
    if (statements.length > 0) {
      await database.batch(statements as [(typeof statements)[number], ...typeof statements])
    }
    return { evaluation, newly }
  }

  function medalsSummary(evaluation: ReturnType<typeof evaluateMedals>): MedalsSummary {
    return {
      earnedCount: evaluation.earned.length,
      total: evaluation.total,
      secretCount: evaluation.secretCount,
      currentStreak: evaluation.currentStreak,
      bestStreak: evaluation.bestStreak,
      recent: [...evaluation.earned].sort((a, b) => b.earnedAt - a.earnedAt).slice(0, 3)
    }
  }

  function dispatchImmediatePush(c: AppContext, userId: string): void {
    const task = dispatchPush(db(c.env), c.env, userId, { immediateOnly: true }).catch(
      () => undefined
    )
    try {
      c.executionCtx.waitUntil(task)
    } catch {
      void task
    }
  }

  async function syncDerivedNotifications(database: Db, userId: string): Promise<void> {
    await syncDueNotifications(database, userId)
    const { evaluation } = await syncMedals(database, userId)
    const lastDeposit = await database
      .select({ completedAt: challengeDeposits.completedAt })
      .from(challengeDeposits)
      .innerJoin(challenges, eq(challengeDeposits.challengeId, challenges.id))
      .where(and(eq(challenges.userId, userId), isNotNull(challengeDeposits.completedAt)))
      .orderBy(desc(challengeDeposits.completedAt))
      .limit(1)
    const now = new Date()
    const sunday = new Date(now)
    sunday.setUTCDate(now.getUTCDate() - now.getUTCDay())
    sunday.setUTCHours(0, 0, 0, 0)
    const hasDepositThisWeek = (lastDeposit[0]?.completedAt ?? 0) >= sunday.getTime()
    await syncStreakRiskNotification(database, userId, evaluation.currentStreak, hasDepositThisWeek)
  }

  return {
    db,
    publicUser,
    readJson,
    depositFromRow,
    summarize,
    currentUser,
    startSession,
    cleanupAuthTables,
    requireUser,
    requireAdmin,
    ownChallenge,
    depositsOf,
    depositInserts,
    syncMedals,
    medalsSummary,
    dispatchImmediatePush,
    syncDerivedNotifications
  }
}
