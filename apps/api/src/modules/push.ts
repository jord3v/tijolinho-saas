// Notificações push no celular (Web Push / PWA), do SaaS.
//
// A central (notifications) continua sendo a fonte dos avisos; aqui só
// entregamos no aparelho o que nasceu lá:
//   - medalha desbloqueada e desafio concluído empurram na hora (mesmo
//     no horário silencioso: foi o próprio usuário que acabou de gerar);
//   - depósito vencendo/atrasado e sequência em risco saem no cron
//     diário das 9h em America/Sao_Paulo (12h UTC), com o app fechado;
//   - no máximo um push por aparelho para cada notificação
//     (push_deliveries, índice único) — sincronizar de novo não repete;
//   - ao ativar um aparelho, avisos que já existiam viram linha de base
//     (`skipped`): nada de rajada de aviso antigo na ativação;
//   - mais de 2 avisos novos de uma vez viram UM push resumido;
//   - horário silencioso 22h–7h para avisos comuns: ficam sem registro
//     de envio e saem na conferência da manhã;
//   - assinatura morta (404/410) é removida; endpoints só da allowlist
//     (Apple/FCM/Mozilla/Windows) — nada de SSRF por endpoint inventado.
//
// VAPID sem segredo obrigatório: o par de chaves é gerado pela própria
// serviço na primeira ativação e guardado em app_settings (banco da
// serviço), nunca no repositório. Se a chave um dia trocar, os
// aparelhos se reinscrevem sozinhos ao abrir o app logado (o cliente
// confere a chave da assinatura contra a pública atual).
//
// Envio com VAPID (RFC 8292) + payload aes128gcm (RFC 8291) via
// @block65/webcrypto-web-push (Web Crypto; roda no Worker). Padrão
// comprovado no Controle Financeiro Pessoal (iPhone e Android):
// topic válido para a Apple via hash, diagnóstico real na tela e
// service worker sem cache de HTML/JS/API.
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import type { drizzle } from 'drizzle-orm/d1'
import { buildPushPayload } from '@block65/webcrypto-web-push'
import { appSettings, notifications, pushDeliveries, pushSubscriptions } from '../db/schema'
import type { NotificationRow } from './notifications'

type Db = ReturnType<typeof drizzle>
type SubscriptionRow = typeof pushSubscriptions.$inferSelect

export interface PushEnv {
  /** Só teste local descartável: aceita mock http://127.0.0.1. Nunca em produção. */
  PUSH_ALLOW_INSECURE_ENDPOINTS?: string
}

const VAPID_SETTING_KEY = 'vapid_keys_v1'
const IMMEDIATE_TYPES = new Set(['medal_unlocked', 'challenge_completed'])
const GROUP_THRESHOLD = 2
const MAX_PER_DISPATCH = 20

export interface VapidKeys {
  publicKey: string
  privateKey: string
  subject: string
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(value: string): Uint8Array {
  const clean = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4)
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

/** Gera um par VAPID P-256 novo e confere assinar/verificar antes de guardar. */
export async function generateVapidKeys(subject: string): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair
  const publicRaw = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer)
  const privateJwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey
  if (publicRaw.length !== 65 || publicRaw[0] !== 0x04 || !privateJwk.d) {
    throw new Error('Não foi possível gerar as chaves de notificação.')
  }
  const keys: VapidKeys = {
    publicKey: base64UrlEncode(publicRaw),
    privateKey: privateJwk.d,
    subject
  }
  if (!(await vapidSelfCheck(keys))) {
    throw new Error('Não foi possível gerar as chaves de notificação.')
  }
  return keys
}

/** O par confere? Assina com a privada e verifica com a pública. */
export async function vapidSelfCheck(keys: VapidKeys): Promise<boolean> {
  try {
    const publicBytes = base64UrlDecode(keys.publicKey)
    if (publicBytes.length !== 65 || publicBytes[0] !== 0x04) return false
    const signKey = await crypto.subtle.importKey(
      'jwk',
      {
        kty: 'EC',
        crv: 'P-256',
        x: base64UrlEncode(publicBytes.slice(1, 33)),
        y: base64UrlEncode(publicBytes.slice(33, 65)),
        d: keys.privateKey
      },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    )
    const verifyKey = await crypto.subtle.importKey(
      'raw',
      publicBytes as BufferSource,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    )
    const data = new TextEncoder().encode('tijolinho-vapid-self-check')
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, data)
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifyKey,
      signature,
      data
    )
  } catch {
    return false
  }
}

/**
 * Chaves VAPID da serviço: lê de app_settings; se ainda não existem,
 * gera e grava (insert condicional — duas ativações simultâneas não
 * geram pares diferentes; quem perde a corrida relê o vencedor).
 */
export async function ensureVapidKeys(database: Db, subject: string): Promise<VapidKeys> {
  const existing = await readVapidKeys(database)
  if (existing) return existing
  const generated = await generateVapidKeys(subject)
  await database
    .insert(appSettings)
    .values({ key: VAPID_SETTING_KEY, value: JSON.stringify(generated), updatedAt: Date.now() })
    .onConflictDoNothing()
  const stored = await readVapidKeys(database)
  if (!stored) throw new Error('Não foi possível guardar as chaves de notificação.')
  return stored
}

export async function readVapidKeys(database: Db): Promise<VapidKeys | null> {
  const rows = await database
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, VAPID_SETTING_KEY))
    .limit(1)
  if (!rows[0]) return null
  try {
    const parsed = JSON.parse(rows[0].value) as Partial<VapidKeys>
    if (!parsed.publicKey || !parsed.privateKey || !parsed.subject) return null
    return parsed as VapidKeys
  } catch {
    return null
  }
}

export function localHourSaoPaulo(now = new Date()): number {
  const part = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    hour: 'numeric',
    hour12: false
  })
    .formatToParts(now)
    .find((item) => item.type === 'hour')
  return Number(part?.value ?? 12) % 24
}

export function inQuietHours(now = new Date()): boolean {
  const hour = localHourSaoPaulo(now)
  return hour >= 22 || hour < 7
}

/**
 * Topic do Web Push (RFC 8030 §5.4): no máximo 32 caracteres do
 * alfabeto base64url. A Apple valida a sério e recusa com
 * 400 BadWebPushTopic tag crua com comprimento inválido (aprendizado
 * do Controle, 19/12/2026). Hash da tag em base64url (22 caracteres),
 * determinístico: mesma tag, mesmo topic, agrupamento preservado.
 */
export async function pushTopic(tag: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tag))
  return base64UrlEncode(new Uint8Array(digest).slice(0, 16))
}

const PUSH_HOSTS = [
  'web.push.apple.com',
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com'
]

export function endpointAllowed(env: PushEnv, endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (
    env.PUSH_ALLOW_INSECURE_ENDPOINTS === '1' &&
    url.protocol === 'http:' &&
    (url.hostname === '127.0.0.1' || url.hostname === 'localhost')
  ) {
    return true
  }
  if (url.protocol !== 'https:') return false
  return (
    PUSH_HOSTS.includes(url.hostname) ||
    url.hostname.endsWith('.push.apple.com') ||
    url.hostname.endsWith('.notify.windows.com') ||
    url.hostname.endsWith('.push.services.mozilla.com')
  )
}

export function base64UrlByteLength(value: string): number {
  try {
    return base64UrlDecode(value).length
  } catch {
    return -1
  }
}

interface PushPayload {
  title: string
  body: string
  url: string
  tag: string
  badgeCount: number
}

function shortBody(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 140 ? `${clean.slice(0, 137)}…` : clean
}

function payloadFor(items: NotificationRow[], badgeCount: number): PushPayload {
  if (items.length === 1) {
    const item = items[0]!
    return {
      title: item.title,
      body: shortBody(item.body),
      url: item.href,
      tag: `tijolinho-notification-${item.id}`,
      badgeCount
    }
  }
  return {
    title: `Você tem ${items.length} avisos novos`,
    body: shortBody(items.slice(0, 3).map((item) => item.title).join(' · ')),
    url: '/notificacoes',
    tag: 'tijolinho-notifications-summary',
    badgeCount
  }
}

export type SendOutcome = 'sent' | 'dead' | 'failed'

export interface SendResult {
  outcome: SendOutcome
  status: number | null
  reason: string | null
  category: 'ok' | 'dead' | 'rejected' | 'service' | 'network' | 'build'
}

export function pushFailureMessage(result: SendResult): string {
  if (result.outcome === 'dead') {
    return 'A assinatura deste aparelho expirou. Desative e ative as notificações de novo.'
  }
  if (result.category === 'build') {
    return 'O servidor não conseguiu montar a notificação (chave de envio inválida).'
  }
  if (result.category === 'network') {
    return 'Erro de rede ao falar com o serviço de notificações. Confira a conexão e tente de novo.'
  }
  if (result.status === 401 || result.status === 403) {
    return `O serviço de notificações recusou o envio (${result.status}). Desative e ative as notificações de novo neste aparelho.`
  }
  if (result.status === 413) {
    return 'O serviço de notificações recusou o envio (413, aviso grande demais).'
  }
  if (result.status === 429 || (result.status !== null && result.status >= 500)) {
    return `O serviço de notificações está indisponível agora (${result.status}). Tente de novo em alguns minutos.`
  }
  if (result.status !== null) {
    return `O serviço de notificações recusou o envio (${result.status}). Tente de novo; se repetir, desative e ative as notificações.`
  }
  return 'Não foi possível enviar a notificação de teste. Tente de novo.'
}

function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).hostname
  } catch {
    return 'desconhecido'
  }
}

export async function sendToSubscription(
  env: PushEnv,
  keys: VapidKeys,
  sub: SubscriptionRow,
  payload: PushPayload,
  fetchFn: typeof fetch = fetch
): Promise<SendResult> {
  let built: Awaited<ReturnType<typeof buildPushPayload>>
  try {
    // Só no teste local: a biblioteca exige https para montar o VAPID,
    // mas o mock é http. Monta como https e entrega no original.
    const buildEndpoint =
      env.PUSH_ALLOW_INSECURE_ENDPOINTS === '1' && sub.endpoint.startsWith('http://127.0.0.1')
        ? sub.endpoint.replace('http://', 'https://')
        : sub.endpoint
    built = await buildPushPayload(
      {
        data: {
          title: payload.title,
          body: payload.body,
          url: payload.url,
          tag: payload.tag,
          badgeCount: payload.badgeCount
        },
        options: { ttl: 60 * 60 * 24, urgency: 'normal', topic: await pushTopic(payload.tag) }
      },
      { endpoint: buildEndpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      keys
    )
  } catch (error) {
    console.warn(
      JSON.stringify({
        event: 'push_send_failed',
        host: endpointHost(sub.endpoint),
        category: 'build',
        error: error instanceof Error ? error.message.slice(0, 160) : 'build'
      })
    )
    return { outcome: 'failed', status: null, reason: null, category: 'build' }
  }
  let response: Response
  try {
    response = await fetchFn(sub.endpoint, {
      method: 'POST',
      headers: built.headers,
      body: built.body as BodyInit
    })
  } catch {
    console.warn(
      JSON.stringify({ event: 'push_send_failed', host: endpointHost(sub.endpoint), category: 'network' })
    )
    return { outcome: 'failed', status: null, reason: null, category: 'network' }
  }
  if (response.ok) return { outcome: 'sent', status: response.status, reason: null, category: 'ok' }
  let reason: string | null = null
  try {
    const parsed = JSON.parse((await response.text()).slice(0, 512)) as { reason?: unknown }
    if (typeof parsed.reason === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(parsed.reason)) {
      reason = parsed.reason
    }
  } catch {
    /* corpo não-JSON: fica só o status */
  }
  const dead = response.status === 404 || response.status === 410
  const category = dead
    ? 'dead'
    : response.status === 429 || response.status >= 500
      ? 'service'
      : 'rejected'
  console.warn(
    JSON.stringify({
      event: 'push_send_failed',
      host: endpointHost(sub.endpoint),
      status: response.status,
      reason,
      category
    })
  )
  return { outcome: dead ? 'dead' : 'failed', status: response.status, reason, category }
}

export async function deleteSubscription(database: Db, id: string): Promise<void> {
  await database.batch([
    database.delete(pushDeliveries).where(eq(pushDeliveries.subscriptionId, id)),
    database.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id))
  ])
}

/** Linha de base: avisos que já existiam não disparam neste aparelho. */
export async function baselineExisting(
  database: Db,
  userId: string,
  subscriptionId: string
): Promise<void> {
  const active = await database
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
  const now = Date.now()
  for (const row of active) {
    await database
      .insert(pushDeliveries)
      .values({
        id: crypto.randomUUID(),
        userId,
        notificationId: row.id,
        subscriptionId,
        status: 'skipped',
        error: null,
        createdAt: now,
        sentAt: null
      })
      .onConflictDoNothing()
  }
}

export interface DispatchStats {
  subscriptions: number
  pushes: number
  notifications: number
  dead: number
  deferred: number
}

/**
 * Envia aos aparelhos do usuário as notificações não lidas ainda não
 * empurradas para cada aparelho. `immediateOnly`: só medalha/desafio
 * concluído, furando o horário silencioso (disparo na hora do evento).
 * Sem VAPID gerado ainda (ninguém ativou), não faz nada.
 */
export async function dispatchPush(
  database: Db,
  env: PushEnv,
  userId: string,
  opts: { immediateOnly?: boolean; now?: Date; fetchFn?: typeof fetch } = {}
): Promise<DispatchStats> {
  const stats: DispatchStats = { subscriptions: 0, pushes: 0, notifications: 0, dead: 0, deferred: 0 }
  const keys = await readVapidKeys(database)
  if (!keys) return stats
  const subs = await database
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
  stats.subscriptions = subs.length
  if (subs.length === 0) return stats

  const quiet = inQuietHours(opts.now ?? new Date())
  const active = await database
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .orderBy(asc(notifications.createdAt), asc(notifications.id))
  if (active.length === 0) return stats
  const badgeCount = active.length

  for (const sub of subs) {
    const delivered = await database
      .select({ notificationId: pushDeliveries.notificationId })
      .from(pushDeliveries)
      .where(eq(pushDeliveries.subscriptionId, sub.id))
    const done = new Set(delivered.map((row) => row.notificationId))
    let pending = active.filter((item) => !done.has(item.id))
    if (opts.immediateOnly) {
      pending = pending.filter((item) => IMMEDIATE_TYPES.has(item.type))
    } else if (quiet) {
      const urgent = pending.filter((item) => IMMEDIATE_TYPES.has(item.type))
      stats.deferred += pending.length - urgent.length
      pending = urgent
    }
    pending = pending.slice(0, MAX_PER_DISPATCH)
    if (pending.length === 0) continue

    // Reivindica antes de enviar: duas conferências ao mesmo tempo
    // não empurram a mesma notificação duas vezes.
    const claimed: NotificationRow[] = []
    for (const item of pending) {
      const inserted = await database
        .insert(pushDeliveries)
        .values({
          id: crypto.randomUUID(),
          userId,
          notificationId: item.id,
          subscriptionId: sub.id,
          status: 'sending',
          error: null,
          createdAt: Date.now(),
          sentAt: null
        })
        .onConflictDoNothing()
        .returning({ id: pushDeliveries.id })
      if (inserted.length > 0) claimed.push(item)
    }
    if (claimed.length === 0) continue

    const batches: NotificationRow[][] =
      claimed.length > GROUP_THRESHOLD ? [claimed] : claimed.map((item) => [item])
    for (const batch of batches) {
      const result = await sendToSubscription(env, keys, sub, payloadFor(batch, badgeCount), opts.fetchFn)
      const ids = batch.map((item) => item.id)
      if (result.outcome === 'sent') {
        stats.pushes += 1
        stats.notifications += batch.length
        await database
          .update(pushDeliveries)
          .set({ status: 'sent', sentAt: Date.now(), error: null })
          .where(
            and(eq(pushDeliveries.subscriptionId, sub.id), inArray(pushDeliveries.notificationId, ids))
          )
        await database
          .update(pushSubscriptions)
          .set({ lastSentAt: Date.now(), updatedAt: Date.now() })
          .where(eq(pushSubscriptions.id, sub.id))
      } else if (result.outcome === 'dead') {
        stats.dead += 1
        await deleteSubscription(database, sub.id)
        break
      } else {
        // Falha passageira: solta a reivindicação para tentar de novo.
        await database
          .delete(pushDeliveries)
          .where(
            and(
              eq(pushDeliveries.subscriptionId, sub.id),
              inArray(pushDeliveries.notificationId, ids),
              eq(pushDeliveries.status, 'sending')
            )
          )
      }
    }
  }
  return stats
}
