// Central de notificações do Tijolinho.
//
// Avisos úteis e sem spam, persistidos por usuário e deduplicados
// pela chave do evento: abrir o app dez vezes não gera dez avisos do
// mesmo depósito atrasado. A central é a fonte do Web Push
// (src/server/modules/push.ts): medalha/desafio concluído empurram na hora;
// vencimento e sequência em risco são sincronizados ao consultar a
// central e pelo cron diário, para avisar com o app fechado.
import { and, asc, count, desc, eq, isNull } from 'drizzle-orm'
import type { Hono } from 'hono'
import type { AppEnv, Runtime } from '../lib/context'
import { fieldErrors, pushEndpointSchema, pushSubscriptionSchema } from '@tijolinho/shared/schemas'
import {
  baselineExisting,
  base64UrlByteLength,
  deleteSubscription,
  endpointAllowed,
  ensureVapidKeys,
  pushFailureMessage,
  readVapidKeys,
  sendToSubscription,
  vapidSelfCheck
} from './push'
import type { drizzle } from 'drizzle-orm/d1'
import { challengeDeposits, challenges, notifications, pushDeliveries, pushSubscriptions } from '../db/schema'
import type { EarnedMedal } from './medals'
import type { AppNotification, NotificationType } from '@tijolinho/shared/types'

type Db = ReturnType<typeof drizzle>
type NotificationRow = typeof notifications.$inferSelect
export type { NotificationRow }

export function notificationFromRow(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    body: row.body,
    href: row.href,
    readAt: row.readAt,
    createdAt: row.createdAt
  }
}

interface NewNotification {
  type: NotificationType
  title: string
  body: string
  href: string
  dedupeKey: string
}

/** Insere se a chave ainda não existe para o usuário (dedupe).
 *  Devolve a linha criada, ou null se já existia — quem chama usa
 *  isso para empurrar só o que acabou de nascer. */
export async function createNotification(
  database: Db,
  userId: string,
  input: NewNotification
): Promise<NotificationRow | null> {
  const inserted = await database
    .insert(notifications)
    .values({
      id: crypto.randomUUID(),
      userId,
      type: input.type,
      title: input.title,
      body: input.body,
      href: input.href,
      dedupeKey: input.dedupeKey,
      readAt: null,
      createdAt: Date.now()
    })
    .onConflictDoNothing()
    .returning()
  return inserted[0] ?? null
}

export async function notifyMedalsUnlocked(
  database: Db,
  userId: string,
  medals: EarnedMedal[]
): Promise<NotificationRow[]> {
  const created: NotificationRow[] = []
  for (const medal of medals) {
    const row = await createNotification(database, userId, {
      type: 'medal_unlocked',
      title: `Medalha desbloqueada: ${medal.name}`,
      body: medal.description,
      href: '/medalhas',
      // A data do feito entra na chave: se sacar e conquistar de novo
      // em outro dia, é um desbloqueio novo e avisa outra vez.
      dedupeKey: `medal:${medal.id}:${medal.earnedAt}`
    })
    if (row) created.push(row)
  }
  return created
}

export async function notifyChallengeCompleted(
  database: Db,
  userId: string,
  challengeId: string,
  challengeName: string,
  completedAt: number
): Promise<NotificationRow | null> {
  return createNotification(database, userId, {
    type: 'challenge_completed',
    title: 'Desafio concluído!',
    body: `Você completou o desafio ${challengeName}.`,
    href: `/desafios/${challengeId}`,
    dedupeKey: `challenge-completed:${challengeId}:${completedAt}`
  })
}

function formatDateBr(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

/** Hoje no fuso de São Paulo (o app é pt-BR), como AAAA-MM-DD. */
function todaySaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now)
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * Avisos de vencimento das 52 semanas, gerados ao consultar a
 * central: só o próximo depósito pendente de cada desafio (o mais
 * antigo), para um desafio muito atrasado não virar dezenas de
 * avisos. Vence hoje/amanhã ou já venceu; caixinhas não têm data.
 */
export async function syncDueNotifications(
  database: Db,
  userId: string
): Promise<NotificationRow[]> {
  const created: NotificationRow[] = []
  const today = todaySaoPaulo()
  const tomorrow = addDays(today, 1)
  const rows = await database
    .select()
    .from(challenges)
    .where(and(eq(challenges.userId, userId), eq(challenges.type, 'weeks52')))
  for (const challenge of rows) {
    const pending = await database
      .select()
      .from(challengeDeposits)
      .where(
        and(
          eq(challengeDeposits.challengeId, challenge.id),
          isNull(challengeDeposits.completedAt)
        )
      )
      .orderBy(asc(challengeDeposits.weekNumber))
      .limit(1)
    const next = pending[0]
    if (!next?.dueDate) continue
    if (next.dueDate < today) {
      const row = await createNotification(database, userId, {
        type: 'deposit_overdue',
        title: 'Depósito atrasado',
        body: `A semana ${next.weekNumber} de ${challenge.name} venceu em ${formatDateBr(next.dueDate)}.`,
        href: `/desafios/${challenge.id}`,
        dedupeKey: `deposit-overdue:${next.id}:${next.dueDate}`
      })
      if (row) created.push(row)
    } else if (next.dueDate === today || next.dueDate === tomorrow) {
      const row = await createNotification(database, userId, {
        type: 'deposit_due',
        title: next.dueDate === today ? 'Depósito vence hoje' : 'Depósito vence amanhã',
        body: `A semana ${next.weekNumber} de ${challenge.name} vence em ${formatDateBr(next.dueDate)}.`,
        href: `/desafios/${challenge.id}`,
        dedupeKey: `deposit-due:${next.id}:${next.dueDate}`
      })
      if (row) created.push(row)
    }
  }
  return created
}

/**
 * Sequência em risco: quem guardou nas semanas anteriores e ainda
 * não guardou nesta semana recebe um aviso (uma vez por semana),
 * gerado ao consultar a central. Regra simples, sem cron.
 */
export async function syncStreakRiskNotification(
  database: Db,
  userId: string,
  currentStreak: number,
  hasDepositThisWeek: boolean
): Promise<NotificationRow | null> {
  if (currentStreak < 2 || hasDepositThisWeek) return null
  const today = todaySaoPaulo()
  const date = new Date(`${today}T12:00:00Z`)
  const sunday = addDays(today, -date.getUTCDay())
  return createNotification(database, userId, {
    type: 'streak_risk',
    title: 'Sua sequência está em risco',
    body: `Você está há ${currentStreak} semanas guardando. Um depósito nesta semana mantém a sequência.`,
    href: '/desafios',
    dedupeKey: `streak-risk:${sunday}`
  })
}

export async function listNotifications(
  database: Db,
  userId: string,
  onlyUnread: boolean,
  limit: number
): Promise<{ notifications: AppNotification[]; unreadCount: number }> {
  const conditions = onlyUnread
    ? and(eq(notifications.userId, userId), isNull(notifications.readAt))
    : eq(notifications.userId, userId)
  const rows = await database
    .select()
    .from(notifications)
    .where(conditions)
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
  const unread = await database
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
  return {
    notifications: rows.map(notificationFromRow),
    unreadCount: unread[0]?.value ?? 0
  }
}

// Central + assinatura de push do aparelho. Consultar a central
// sincroniza vencimento/sequência, mas NÃO empurra push: quem
// empurra é o evento imediato ou o cron da manhã.
export function registerNotifications(app: Hono<AppEnv>, rt: Runtime): void {
app.get('/api/notifications', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  const userId = c.get('user').id
  await rt.syncDerivedNotifications(database, userId)
  const onlyUnread = c.req.query('filter') === 'unread'
  const page = await listNotifications(database, userId, onlyUnread, 100)
  return c.json(page)
})

app.patch('/api/notifications/:id/read', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  const updated = await database
    .update(notifications)
    .set({ readAt: Date.now() })
    .where(
      and(
        eq(notifications.id, c.req.param('id') ?? ''),
        eq(notifications.userId, c.get('user').id),
        isNull(notifications.readAt)
      )
    )
    .returning({ id: notifications.id })
  if (updated.length === 0) {
    // Já lida ou de outro usuário: não revela qual dos dois.
    const existing = await database
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.id, c.req.param('id') ?? ''),
          eq(notifications.userId, c.get('user').id)
        )
      )
      .limit(1)
    if (existing.length === 0) return c.json({ error: 'Notificação não encontrada.' }, 404)
  }
  const page = await listNotifications(database, c.get('user').id, false, 1)
  return c.json({ ok: true, unreadCount: page.unreadCount })
})

app.post('/api/notifications/read-all', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  await database
    .update(notifications)
    .set({ readAt: Date.now() })
    .where(and(eq(notifications.userId, c.get('user').id), isNull(notifications.readAt)))
  return c.json({ ok: true, unreadCount: 0 })
})


// ---------- Web Push (PWA): assinatura por aparelho ----------
// A chave pública vem do serviço: o par VAPID é gerado aqui na
// primeira ativação e guardado no banco (app_settings). Nenhum
// segredo para quem faz deploy configurar.
app.get('/api/push/status', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  const userId = c.get('user').id
  const keys = await ensureVapidKeys(database, new URL(c.req.url).origin)
  const endpoint = c.req.query('endpoint') ?? ''
  const rows = await database
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
  const mine = endpoint ? rows.find((row) => row.endpoint === endpoint) : undefined
  return c.json({
    configured: true,
    publicKey: keys.publicKey,
    vapidValid: await vapidSelfCheck(keys),
    subscribed: Boolean(mine),
    devices: rows.length,
    device: mine
      ? { subscribedSince: mine.createdAt, lastSentAt: mine.lastSentAt }
      : null
  })
})

app.post('/api/push/subscriptions', rt.requireUser, async (c) => {
  const parsed = pushSubscriptionSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  if (!endpointAllowed(c.env, parsed.data.endpoint)) {
    return c.json({ error: 'Endereço de notificação não reconhecido.' }, 400)
  }
  if (
    base64UrlByteLength(parsed.data.keys.p256dh) !== 65 ||
    base64UrlByteLength(parsed.data.keys.auth) < 16
  ) {
    return c.json({ error: 'Chaves da assinatura inválidas.' }, 400)
  }
  const database = rt.db(c.env)
  const userId = c.get('user').id
  // Garante o par VAPID do serviço antes de aceitar assinatura.
  await ensureVapidKeys(database, new URL(c.req.url).origin)
  const now = Date.now()
  const userAgent = (c.req.header('User-Agent') ?? '').slice(0, 300) || null
  const existing = await database
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, parsed.data.endpoint))
    .limit(1)
  let subscriptionId: string
  let isNew = false
  if (existing[0]) {
    subscriptionId = existing[0].id
    await database
      .update(pushSubscriptions)
      .set({
        userId,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        userAgent,
        updatedAt: now
      })
      .where(eq(pushSubscriptions.id, subscriptionId))
    if (existing[0].userId !== userId) {
      // Trocou de dono no mesmo aparelho: linha de base nova.
      await database
        .delete(pushDeliveries)
        .where(eq(pushDeliveries.subscriptionId, subscriptionId))
      await baselineExisting(database, userId, subscriptionId)
    }
  } else {
    subscriptionId = crypto.randomUUID()
    isNew = true
    await database.insert(pushSubscriptions).values({
      id: subscriptionId,
      userId,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      userAgent,
      createdAt: now,
      updatedAt: now,
      lastSentAt: null
    })
    await baselineExisting(database, userId, subscriptionId)
  }
  if (parsed.data.replacesEndpoint && parsed.data.replacesEndpoint !== parsed.data.endpoint) {
    const old = await database
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.endpoint, parsed.data.replacesEndpoint),
          eq(pushSubscriptions.userId, userId)
        )
      )
      .limit(1)
    if (old[0]) await deleteSubscription(database, old[0].id)
  }
  const rows = await database
    .select({ value: count() })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
  return c.json(
    { ok: true, subscribed: true, devices: rows[0]?.value ?? 0 },
    isNew ? 201 : 200
  )
})

app.post('/api/push/subscriptions/delete', rt.requireUser, async (c) => {
  const parsed = pushEndpointSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const rows = await database
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, parsed.data.endpoint),
        eq(pushSubscriptions.userId, c.get('user').id)
      )
    )
    .limit(1)
  if (rows[0]) await deleteSubscription(database, rows[0].id)
  return c.json({ ok: true, subscribed: false })
})

// Teste manual: envia na hora para ESTE aparelho, furando horário
// silencioso, e devolve o resultado real do serviço de push.
app.post('/api/push/test', rt.requireUser, async (c) => {
  const parsed = pushEndpointSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const keys = await readVapidKeys(database)
  if (!keys) {
    return c.json({ error: 'As notificações ainda não foram ativadas neste serviço.' }, 503)
  }
  const rows = await database
    .select()
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, parsed.data.endpoint),
        eq(pushSubscriptions.userId, c.get('user').id)
      )
    )
    .limit(1)
  const sub = rows[0]
  if (!sub) {
    return c.json({ error: 'Este aparelho não está com as notificações ativadas.' }, 404)
  }
  const result = await sendToSubscription(c.env, keys, sub, {
    title: 'Notificações ativadas',
    body: 'É assim que os avisos do Tijolinho vão chegar neste aparelho.',
    url: '/notificacoes',
    tag: 'tijolinho-push-test',
    badgeCount: 0
  })
  if (result.outcome === 'dead') {
    await deleteSubscription(database, sub.id)
    return c.json(
      { error: pushFailureMessage(result), pushStatus: result.status, pushReason: result.reason },
      410
    )
  }
  if (result.outcome !== 'sent') {
    return c.json(
      { error: pushFailureMessage(result), pushStatus: result.status, pushReason: result.reason },
      502
    )
  }
  const sentAt = Date.now()
  await database
    .update(pushSubscriptions)
    .set({ lastSentAt: sentAt, updatedAt: sentAt })
    .where(eq(pushSubscriptions.id, sub.id))
  return c.json({ ok: true, sentAt, pushStatus: result.status })
})
}
