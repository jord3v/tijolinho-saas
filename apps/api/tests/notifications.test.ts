import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app, type Env } from '../src/app'
import { hashPassword, randomToken, sha256Hex } from '../src/lib/password'

const testEnv = env as unknown as Env
const ctx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined
} as unknown as ExecutionContext

async function request(
  path: string,
  options: {
    method?: string
    body?: unknown
    cookie?: string
    headers?: Record<string, string>
  } = {}
) {
  const response = await app.fetch(
    new Request(`http://localhost${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.cookie ? { Cookie: options.cookie } : {}),
        ...(options.headers ?? {})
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

async function makeUser(email: string): Promise<string> {
  const userId = crypto.randomUUID()
  const now = Date.now()
  await testEnv.DB.prepare(
    `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
  )
    .bind(userId, 'Pessoa Avisos', email, await hashPassword('avisos-senha-1'), now)
    .run()
  const token = randomToken()
  await testEnv.DB.prepare(
    `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
  )
    .bind(await sha256Hex(token), userId, now + 3_600_000, now)
    .run()
  return `tijolinho_session=${token}`
}

describe('central de notificações', () => {
  let cookie = ''
  let otherCookie = ''
  let challengeId = ''

  it('exige login e gera aviso de depósito atrasado uma vez só', async () => {
    expect((await request('/api/notifications')).status).toBe(401)
    cookie = await makeUser('avisos@example.com')
    otherCookie = await makeUser('avisos-outro@example.com')

    // Desafio começado no passado: a semana 1 já venceu.
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        type: 'weeks52',
        name: 'Atrasado',
        initialAmountCents: 1000,
        startDate: '2026-11-02',
        depositWeekday: 1
      }
    })
    expect(created.status).toBe(201)
    challengeId = created.body.challenge.id

    const first = await request('/api/notifications', { cookie })
    expect(first.status).toBe(200)
    const overdue = first.body.notifications.filter((n: any) => n.type === 'deposit_overdue')
    expect(overdue).toHaveLength(1)
    expect(overdue[0].href).toBe(`/desafios/${challengeId}`)
    expect(first.body.unreadCount).toBeGreaterThanOrEqual(1)

    // Consultar de novo não duplica (dedupe).
    const second = await request('/api/notifications', { cookie })
    expect(
      second.body.notifications.filter((n: any) => n.type === 'deposit_overdue')
    ).toHaveLength(1)
    expect(second.body.notifications).toHaveLength(first.body.notifications.length)
  })

  it('medalha desbloqueada e desafio concluído geram notificação', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: { type: 'boxes', name: 'Uma só', depositCount: 1, notesCents: [200], difficulty: 'easy' }
    })
    expect(created.status).toBe(201)
    const depositId = created.body.challenge.deposits[0].id
    const deposited = await request(`/api/challenges/${created.body.challenge.id}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [depositId] }
    })
    expect(deposited.status).toBe(200)

    const page = await request('/api/notifications', { cookie })
    const types = page.body.notifications.map((n: any) => n.type)
    expect(types).toContain('medal_unlocked')
    expect(types).toContain('challenge_completed')
    const medal = page.body.notifications.find((n: any) => n.type === 'medal_unlocked')
    expect(medal.href).toBe('/medalhas')
  })

  it('marcar como lida é isolado por usuário e read-all zera', async () => {
    const page = await request('/api/notifications?filter=unread', { cookie })
    const target = page.body.notifications[0]
    expect(target).toBeTruthy()

    // Outro usuário não marca (nem enxerga) a notificação alheia.
    const foreign = await request(`/api/notifications/${target.id}/read`, {
      method: 'PATCH',
      cookie: otherCookie,
      body: {}
    })
    expect(foreign.status).toBe(404)
    const otherPage = await request('/api/notifications', { cookie: otherCookie })
    expect(otherPage.body.notifications).toHaveLength(0)

    const read = await request(`/api/notifications/${target.id}/read`, {
      method: 'PATCH',
      cookie,
      body: {}
    })
    expect(read.status).toBe(200)
    expect(read.body.unreadCount).toBe(page.body.unreadCount - 1)

    const all = await request('/api/notifications/read-all', {
      method: 'POST',
      cookie,
      body: {}
    })
    expect(all.body.unreadCount).toBe(0)
    const unread = await request('/api/notifications?filter=unread', { cookie })
    expect(unread.body.notifications).toHaveLength(0)
    expect(unread.body.unreadCount).toBe(0)
  })
})

describe('segurança da API', () => {
  it('recusa escrita cross-site e corpo gigante', async () => {
    const cookie = await makeUser('seguranca@example.com')
    const crossSite = await request('/api/challenges', {
      method: 'POST',
      cookie,
      headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' },
      body: { type: 'boxes', name: 'X', depositCount: 1, notesCents: [200], difficulty: 'easy' }
    })
    expect(crossSite.status).toBe(403)

    const huge = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: { name: 'x'.repeat(70_000) }
    })
    expect(huge.status).toBe(413)
  })

  it('recusa data de depósito futura', async () => {
    const cookie = await makeUser('futura@example.com')
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: { type: 'boxes', name: 'Futuro', depositCount: 1, notesCents: [200], difficulty: 'easy' }
    })
    const depositId = created.body.challenge.deposits[0].id
    const future = await request(`/api/challenges/${created.body.challenge.id}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [depositId], completedDate: '2999-01-01' }
    })
    expect(future.status).toBe(422)
    expect(future.body.fields.completedDate).toBeTruthy()
  })
})
