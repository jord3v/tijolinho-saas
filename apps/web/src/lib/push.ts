// Notificações push neste aparelho (Web Push / PWA).
//
// No iPhone, só funciona com o app adicionado à Tela de Início e aberto
// pelo ícone (iOS 16.4+): no Safari comum nem existe PushManager. A
// permissão só é pedida no toque em "Ativar", nunca ao abrir a página.
// A chave pública vem da própria instância (gerada no servidor na
// primeira ativação); se ela trocar, o aparelho reassina sozinho.
import { api } from '../api'
import { isIos, isStandalone } from './pwa'

export type PushSupport =
  | 'ready' // dá para ativar neste aparelho
  | 'needs-home-screen' // iOS fora da Tela de Início
  | 'unsupported' // navegador sem Web Push

export interface PushStatus {
  configured: boolean
  publicKey: string
  vapidValid: boolean
  subscribed: boolean
  devices: number
  device: { subscribedSince: number; lastSentAt: number | null } | null
}

export function pushSupport(): PushSupport {
  const hasPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (hasPush) {
    if (isIos() && !isStandalone()) return 'needs-home-screen'
    return 'ready'
  }
  if (isIos() && !isStandalone()) return 'needs-home-screen'
  return 'unsupported'
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return 'Notification' in window ? Notification.permission : 'unsupported'
}

export function getPushStatus(endpoint?: string | null): Promise<PushStatus> {
  const query = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : ''
  return api<PushStatus>(`/api/push/status${query}`)
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/')
  if (existing) return existing
  return navigator.serviceWorker.register('/sw.js', { scope: '/' })
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ready') return null
  const reg = await registration()
  return reg.pushManager.getSubscription()
}

function urlBase64ToBytes(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(normalized)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
  return bytes
}

export function subscriptionUsesKey(sub: PushSubscription, publicKey: string): boolean {
  const current = sub.options?.applicationServerKey
  if (!current) return false
  const expected = urlBase64ToBytes(publicKey)
  const actual = new Uint8Array(current as ArrayBuffer)
  if (actual.length !== expected.length) return false
  return actual.every((byte, i) => byte === expected[i])
}

/**
 * Garante assinatura com a chave ATUAL do serviço. Se a chave trocou,
 * a assinatura antiga é recusada pelo serviço de push: ela sai e o
 * aparelho reassina sozinho, sem desativar/ativar na mão.
 */
async function ensureCurrentSubscription(
  reg: ServiceWorkerRegistration,
  publicKey: string
): Promise<{ sub: PushSubscription; replacesEndpoint?: string }> {
  let sub = await reg.pushManager.getSubscription()
  let replacesEndpoint: string | undefined
  if (sub && !subscriptionUsesKey(sub, publicKey)) {
    replacesEndpoint = sub.endpoint
    await sub.unsubscribe().catch(() => undefined)
    sub = null
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToBytes(publicKey) as BufferSource
    })
  }
  return { sub, replacesEndpoint }
}

async function saveSubscription(sub: PushSubscription, replacesEndpoint?: string): Promise<void> {
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('O aparelho não devolveu uma assinatura válida. Tente de novo.')
  }
  await api('/api/push/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      replacesEndpoint
    })
  })
}

/** Ativa neste aparelho: permissão só aqui, no toque. */
export async function enablePush(): Promise<string> {
  const status = await getPushStatus()
  if (!status.publicKey) {
    throw new Error('As notificações ainda não estão configuradas no servidor.')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? isIos()
          ? 'Permissão negada. Para liberar, abra os Ajustes do iPhone, toque em Notificações, ache o Tijolinho e permita os avisos.'
          : 'Permissão negada. Libere as notificações nas configurações do site e tente de novo.'
        : 'Permissão não concedida. Toque em Ativar e aceite o aviso do aparelho.'
    )
  }
  const reg = await registration()
  await navigator.serviceWorker.ready
  const { sub, replacesEndpoint } = await ensureCurrentSubscription(reg, status.publicKey)
  await saveSubscription(sub, replacesEndpoint)
  return sub.endpoint
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  if (sub) {
    await api('/api/push/subscriptions/delete', {
      method: 'POST',
      body: JSON.stringify({ endpoint: sub.endpoint })
    }).catch(() => undefined)
    await sub.unsubscribe().catch(() => undefined)
  }
}

export async function sendPushTest(endpoint: string): Promise<{ sentAt: number }> {
  return api<{ sentAt: number }>('/api/push/test', {
    method: 'POST',
    body: JSON.stringify({ endpoint })
  })
}

/**
 * Reconcilia silenciosa ao abrir o app logado: se já há assinatura e
 * permissão, garante que o servidor tem este endpoint com a chave
 * atual. Nunca pede permissão nem mostra erro.
 */
export async function syncPushSubscription(): Promise<void> {
  try {
    if (pushSupport() !== 'ready' || Notification.permission !== 'granted') return
    const existing = await currentSubscription()
    if (!existing) return
    const status = await getPushStatus(existing.endpoint)
    if (!status.publicKey) return
    const reg = await registration()
    const { sub, replacesEndpoint } = await ensureCurrentSubscription(reg, status.publicKey)
    await saveSubscription(sub, replacesEndpoint)
  } catch {
    /* best-effort: a seção de notificações mostra o estado de verdade */
  }
}
