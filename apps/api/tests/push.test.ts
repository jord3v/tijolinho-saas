import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app, runScheduledPush, type Env } from '../src/app'
import { hashPassword, randomToken, sha256Hex } from '../src/lib/password'
import { dispatchPush, endpointAllowed, pushTopic } from '../src/modules/push'
import { drizzle } from 'drizzle-orm/d1'
// @ts-expect-error import de texto cru para conferir a configuração
import wranglerConfig from '../wrangler.jsonc?raw'
// @ts-expect-error import de texto cru para conferir o manifest
import manifestText from '../../web/public/manifest.webmanifest?raw'
// @ts-expect-error import de texto cru para conferir o service worker
import swText from '../../web/public/sw.js?raw'

const testEnv = { ...(env as unknown as Env), PUSH_ALLOW_INSECURE_ENDPOINTS: '1' }
const ctx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined
} as unknown as ExecutionContext

async function request(
  path: string,
  options: { method?: string; body?: unknown; cookie?: string } = {}
) {
  const response = await app.fetch(
    new Request(`http://localhost${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.cookie ? { Cookie: options.cookie } : {})
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    }),
    testEnv,
    ctx
  )
  return {
    status: response.status,
    body: (await response.json().catch(() => ({}))) as Record<string, any>
  }
}

async function makeUser(email: string): Promise<{ id: string; cookie: string }> {
  const id = crypto.randomUUID()
  const now = Date.now()
  await testEnv.DB.prepare(
    `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
  )
    .bind(id, 'Pessoa Push', email, await hashPassword('push-senha-1'), now)
    .run()
  const token = randomToken()
  await testEnv.DB.prepare(
    `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
  )
    .bind(await sha256Hex(token), id, now + 3_600_000, now)
    .run()
  return { id, cookie: `tijolinho_session=${token}` }
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

interface Receiver {
  endpoint: string
  keys: { p256dh: string; auth: string }
  privateKey: CryptoKey
  publicRaw: Uint8Array
  authBytes: Uint8Array
}

async function makeReceiver(path: string): Promise<Receiver> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits'
  ])) as CryptoKeyPair
  const publicRaw = new Uint8Array(
    (await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer
  )
  const authBytes = crypto.getRandomValues(new Uint8Array(16))
  return {
    endpoint: `http://127.0.0.1:9999${path}`,
    keys: { p256dh: base64Url(publicRaw), auth: base64Url(authBytes) },
    privateKey: pair.privateKey,
    publicRaw,
    authBytes
  }
}

/** Decifra o payload aes128gcm (RFC 8291) como o navegador faria. */
async function decryptPush(receiver: Receiver, body: ArrayBuffer): Promise<any> {
  const bytes = new Uint8Array(body)
  const salt = bytes.slice(0, 16)
  const idLength = bytes[20]!
  const senderPublic = bytes.slice(21, 21 + idLength)
  const ciphertext = bytes.slice(21 + idLength)
  const senderKey = await crypto.subtle.importKey(
    'raw',
    senderPublic as BufferSource,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  )
  const secret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: senderKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
      receiver.privateKey,
      256
    )
  )
  const encoder = new TextEncoder()
  async function hkdf(saltBytes: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
    const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, [
      'deriveBits'
    ])
    return new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt: saltBytes as BufferSource, info: info as BufferSource },
        key,
        length * 8
      )
    )
  }
  const keyInfo = new Uint8Array([
    ...encoder.encode('WebPush: info'),
    0,
    ...receiver.publicRaw,
    ...senderPublic
  ])
  const ikm = await hkdf(receiver.authBytes, secret, keyInfo, 32)
  const cek = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)
  const aesKey = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, [
    'decrypt'
  ])
  const plain = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce as BufferSource },
      aesKey,
      ciphertext as BufferSource
    )
  )
  // Remove o padding: último byte é o delimitador 0x02.
  let end = plain.length
  while (end > 0 && plain[end - 1] === 0) end -= 1
  return JSON.parse(new TextDecoder().decode(plain.slice(0, end - 1)))
}

async function insertNotification(userId: string, type: string, title: string): Promise<string> {
  const id = crypto.randomUUID()
  await testEnv.DB.prepare(
    `INSERT INTO notifications (id, user_id, type, title, body, href, dedupe_key, read_at, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, '/notificacoes', ?6, NULL, ?7)`
  )
    .bind(id, userId, type, title, 'Detalhe do aviso.', `test:${id}`, Date.now())
    .run()
  return id
}

describe('PWA e configuração de deploy', () => {
  it('manifest instalável, SW sem cache e workers_dev + cron no wrangler', () => {
    const manifest = JSON.parse(manifestText as string)
    expect(manifest.name).toBe('Tijolinho')
    expect(manifest.short_name).toBe('Tijolinho')
    expect(manifest.start_url).toBe('/visao-geral')
    expect(manifest.display).toBe('standalone')
    const sizes = manifest.icons.map((icon: any) => `${icon.sizes}:${icon.purpose}`)
    expect(sizes).toContain('192x192:any')
    expect(sizes).toContain('512x512:any')
    expect(sizes).toContain('512x512:maskable')

    const sw = swText as string
    expect(sw).toContain('showNotification')
    expect(sw).toContain('pushsubscriptionchange')
    expect(sw).not.toContain('caches.open')

    const wrangler = wranglerConfig as string
    expect(wrangler).toContain('"workers_dev": true')
    expect(wrangler).toContain('"0 12 * * *"')
  })

  it('allowlist de endpoints e topic válido para a Apple', async () => {
    expect(endpointAllowed({}, 'https://web.push.apple.com/abc')).toBe(true)
    expect(endpointAllowed({}, 'https://fcm.googleapis.com/fcm/send/abc')).toBe(true)
    expect(endpointAllowed({}, 'https://updates.push.services.mozilla.com/abc')).toBe(true)
    expect(endpointAllowed({}, 'https://abc.notify.windows.com/abc')).toBe(true)
    expect(endpointAllowed({}, 'https://evil.example/abc')).toBe(false)
    expect(endpointAllowed({}, 'http://web.push.apple.com/abc')).toBe(false)
    expect(endpointAllowed({}, 'http://127.0.0.1:9999/abc')).toBe(false)
    expect(
      endpointAllowed({ PUSH_ALLOW_INSECURE_ENDPOINTS: '1' }, 'http://127.0.0.1:9999/abc')
    ).toBe(true)
    const topic = await pushTopic('tijolinho-push-test')
    expect(topic).toMatch(/^[A-Za-z0-9_-]{22}$/)
  })
})

describe('Web Push do SaaS', () => {
  it('gera VAPID uma vez, persiste e reaproveita; exige login', async () => {
    expect((await request('/api/push/status')).status).toBe(401)
    const user = await makeUser('push-vapid@example.com')
    const first = await request('/api/push/status', { cookie: user.cookie })
    expect(first.status).toBe(200)
    expect(first.body.configured).toBe(true)
    expect(first.body.vapidValid).toBe(true)
    expect(first.body.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/)
    const second = await request('/api/push/status', { cookie: user.cookie })
    expect(second.body.publicKey).toBe(first.body.publicKey)
    const rows = await testEnv.DB.prepare(
      `SELECT COUNT(*) AS total FROM app_settings WHERE key = 'vapid_keys_v1'`
    ).first<{ total: number }>()
    expect(rows?.total).toBe(1)
  })

  it('recusa endpoint fora da allowlist e assinatura inválida', async () => {
    const user = await makeUser('push-allow@example.com')
    const receiver = await makeReceiver('/push/allow')
    const evil = await request('/api/push/subscriptions', {
      method: 'POST',
      cookie: user.cookie,
      body: { endpoint: 'https://evil.example/push', keys: receiver.keys }
    })
    expect(evil.status).toBe(400)
    const badKeys = await request('/api/push/subscriptions', {
      method: 'POST',
      cookie: user.cookie,
      body: { endpoint: receiver.endpoint, keys: { p256dh: 'AAAA', auth: 'AAAA' } }
    })
    expect(badKeys.status).toBe(422)
  })

  it('assina com linha de base, empurra uma vez só e decifra o payload', async () => {
    const user = await makeUser('push-send@example.com')
    const receiver = await makeReceiver('/push/send')
    await insertNotification(user.id, 'deposit_overdue', 'Aviso antigo')
    const subscribed = await request('/api/push/subscriptions', {
      method: 'POST',
      cookie: user.cookie,
      body: { endpoint: receiver.endpoint, keys: receiver.keys }
    })
    expect(subscribed.status).toBe(201)

    const database = drizzle(testEnv.DB)
    const sent: Array<{ headers: Headers; body: ArrayBuffer }> = []
    const fetchMock = (async (_url: string, init: RequestInit) => {
      sent.push({
        headers: new Headers(init.headers),
        body: await new Response(init.body as BodyInit).arrayBuffer()
      })
      return new Response(null, { status: 201 })
    }) as typeof fetch

    // Aviso antigo virou linha de base: nada dispara.
    let stats = await dispatchPush(database, testEnv, user.id, { fetchFn: fetchMock })
    expect(stats.pushes).toBe(0)
    expect(sent).toHaveLength(0)

    await insertNotification(user.id, 'medal_unlocked', 'Medalha desbloqueada: Teste')
    stats = await dispatchPush(database, testEnv, user.id, {
      immediateOnly: true,
      // 23h em São Paulo: medalha fura o horário silencioso.
      now: new Date('2026-12-21T02:00:00Z'),
      fetchFn: fetchMock
    })
    expect(stats.pushes).toBe(1)
    expect(sent).toHaveLength(1)
    const payload = await decryptPush(receiver, sent[0]!.body)
    expect(payload.title).toBe('Medalha desbloqueada: Teste')
    expect(payload.url).toBe('/notificacoes')
    expect(sent[0]!.headers.get('topic')).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(sent[0]!.headers.get('authorization')).toContain('vapid')

    // Dedupe: conferir de novo não repete.
    stats = await dispatchPush(database, testEnv, user.id, { fetchFn: fetchMock })
    expect(stats.pushes).toBe(0)
    expect(sent).toHaveLength(1)
  })

  it('horário silencioso adia aviso comum e rajada vira resumo', async () => {
    const user = await makeUser('push-quiet@example.com')
    const receiver = await makeReceiver('/push/quiet')
    await request('/api/push/subscriptions', {
      method: 'POST',
      cookie: user.cookie,
      body: { endpoint: receiver.endpoint, keys: receiver.keys }
    })
    await insertNotification(user.id, 'deposit_due', 'Depósito vence hoje')
    const database = drizzle(testEnv.DB)
    const sent: ArrayBuffer[] = []
    const fetchMock = (async (_url: string, init: RequestInit) => {
      sent.push(await new Response(init.body as BodyInit).arrayBuffer())
      return new Response(null, { status: 201 })
    }) as typeof fetch

    const quiet = await dispatchPush(database, testEnv, user.id, {
      now: new Date('2026-12-21T02:00:00Z'), // 23h em São Paulo
      fetchFn: fetchMock
    })
    expect(quiet.pushes).toBe(0)
    expect(quiet.deferred).toBe(1)

    await insertNotification(user.id, 'deposit_overdue', 'Depósito atrasado')
    await insertNotification(user.id, 'streak_risk', 'Sua sequência está em risco')
    const morning = await dispatchPush(database, testEnv, user.id, {
      now: new Date('2026-12-21T12:00:00Z'), // 9h em São Paulo
      fetchFn: fetchMock
    })
    expect(morning.pushes).toBe(1)
    expect(morning.notifications).toBe(3)
    const payload = await decryptPush(receiver, sent[0]!)
    expect(payload.title).toBe('Você tem 3 avisos novos')
  })

  it('assinatura morta é removida e outro usuário não mexe nela', async () => {
    const user = await makeUser('push-dead@example.com')
    const other = await makeUser('push-dead-outro@example.com')
    const receiver = await makeReceiver('/push/dead')
    await request('/api/push/subscriptions', {
      method: 'POST',
      cookie: user.cookie,
      body: { endpoint: receiver.endpoint, keys: receiver.keys }
    })
    // Isolamento: outro usuário não testa nem apaga a assinatura alheia.
    const foreignTest = await request('/api/push/test', {
      method: 'POST',
      cookie: other.cookie,
      body: { endpoint: receiver.endpoint }
    })
    expect(foreignTest.status).toBe(404)
    await request('/api/push/subscriptions/delete', {
      method: 'POST',
      cookie: other.cookie,
      body: { endpoint: receiver.endpoint }
    })
    const stillThere = await request(
      `/api/push/status?endpoint=${encodeURIComponent(receiver.endpoint)}`,
      { cookie: user.cookie }
    )
    expect(stillThere.body.subscribed).toBe(true)

    await insertNotification(user.id, 'medal_unlocked', 'Medalha desbloqueada: Morta')
    const database = drizzle(testEnv.DB)
    const gone = (async () => new Response('gone', { status: 410 })) as typeof fetch
    const stats = await dispatchPush(database, testEnv, user.id, {
      immediateOnly: true,
      fetchFn: gone
    })
    expect(stats.dead).toBe(1)
    const after = await request(
      `/api/push/status?endpoint=${encodeURIComponent(receiver.endpoint)}`,
      { cookie: user.cookie }
    )
    expect(after.body.subscribed).toBe(false)
    expect(after.body.devices).toBe(0)
  })

  it('cron sincroniza depósito vencendo e empurra com o app fechado', async () => {
    const user = await makeUser('push-cron@example.com')
    const receiver = await makeReceiver('/push/cron')
    await request('/api/push/subscriptions', {
      method: 'POST',
      cookie: user.cookie,
      body: { endpoint: receiver.endpoint, keys: receiver.keys }
    })
    // Desafio começado no passado: a semana 1 já venceu.
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie: user.cookie,
      body: {
        type: 'weeks52',
        name: 'Cron',
        initialAmountCents: 1000,
        startDate: '2026-11-02',
        depositWeekday: 1
      }
    })
    expect(created.status).toBe(201)

    const sent: ArrayBuffer[] = []
    const fetchMock = (async (_url: string, init: RequestInit) => {
      sent.push(await new Response(init.body as BodyInit).arrayBuffer())
      return new Response(null, { status: 201 })
    }) as typeof fetch
    const totals = (await runScheduledPush(testEnv, {
      fetchFn: fetchMock,
      now: new Date('2026-12-21T12:00:00Z')
    })) as { users: number; pushes: number }
    expect(totals.users).toBeGreaterThanOrEqual(1)
    expect(totals.pushes).toBeGreaterThanOrEqual(1)
    const payloads = await Promise.all(sent.map((body) => decryptPush(receiver, body).catch(() => null)))
    expect(payloads.some((payload) => payload?.title === 'Depósito atrasado')).toBe(true)
  })
})
