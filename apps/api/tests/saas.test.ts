import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app, type Env } from '../src/app'
import { randomToken, sha256Hex } from '../src/lib/password'

const testEnv = env as unknown as Env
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
  const setCookie = response.headers.get('set-cookie') ?? ''
  return {
    status: response.status,
    body: (await response.json().catch(() => ({}))) as Record<string, any>,
    cookie: setCookie.split(';')[0] ?? '',
    headers: response.headers
  }
}

async function register(email: string, name = 'Pessoa SaaS') {
  return request('/api/auth/register', {
    method: 'POST',
    body: {
      name,
      email,
      password: 'senha-forte-123',
      passwordConfirmation: 'senha-forte-123',
      termsAccepted: true
    }
  })
}

let adminCookie = ''
let userACookie = ''
let userBCookie = ''
let challengeAId = ''
let depositAId = ''

describe('cadastro SaaS e papel admin', () => {
  it('ADMIN_EMAIL vira admin; papel enviado pelo cliente é ignorado', async () => {
    const admin = await register('jorgemiguelto@gmail.com', 'Jorge Admin')
    expect(admin.status).toBe(201)
    expect(admin.body.user.role).toBe('admin')
    adminCookie = admin.cookie

    const sneaky = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Esperto',
        email: 'esperto@example.com',
        password: 'senha-forte-123',
        passwordConfirmation: 'senha-forte-123',
        termsAccepted: true,
        role: 'admin'
      }
    })
    expect(sneaky.status).toBe(201)
    expect(sneaky.body.user.role).toBe('user')
  })

  it('honeypot preenchido não cria conta', async () => {
    const bot = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Robô',
        email: 'robo@example.com',
        password: 'senha-forte-123',
        passwordConfirmation: 'senha-forte-123',
        termsAccepted: true,
        website: 'https://spam.example'
      }
    })
    expect(bot.status).toBe(400)
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'robo@example.com', password: 'senha-forte-123' }
    })
    expect(login.status).toBe(401)
  })

  it('google sem credencial própria: status honesto e rota recusada', async () => {
    const status = await request('/api/auth/google/status')
    expect(status.body.configured).toBe(false)
    const start = await request('/api/auth/google')
    expect(start.status).toBe(503)
  })
})

describe('isolamento entre usuários', () => {
  it('usuário B não lê, edita, apaga nem deposita no desafio do A', async () => {
    const a = await register('a@example.com', 'Usuária A')
    const b = await register('b@example.com', 'Usuário B')
    userACookie = a.cookie
    userBCookie = b.cookie

    const created = await request('/api/challenges', {
      method: 'POST',
      cookie: userACookie,
      body: {
        type: 'boxes',
        name: 'Reserva da A',
        depositCount: 10,
        notesCents: [200, 500],
        difficulty: 'easy'
      }
    })
    expect(created.status).toBe(201)
    challengeAId = created.body.challenge.id
    depositAId = created.body.challenge.deposits[0].id

    const read = await request(`/api/challenges/${challengeAId}`, { cookie: userBCookie })
    expect(read.status).toBe(404)
    const edit = await request(`/api/challenges/${challengeAId}`, {
      method: 'PUT',
      cookie: userBCookie,
      body: { type: 'boxes', name: 'Invadido', depositCount: 10, notesCents: [200], difficulty: 'easy' }
    })
    expect(edit.status).toBe(404)
    const deposit = await request(`/api/challenges/${challengeAId}/deposits/batch`, {
      method: 'POST',
      cookie: userBCookie,
      body: { depositIds: [depositAId] }
    })
    expect(deposit.status).toBe(404)
    const remove = await request(`/api/challenges/${challengeAId}`, {
      method: 'DELETE',
      cookie: userBCookie
    })
    expect(remove.status).toBe(404)

    const listB = await request('/api/challenges', { cookie: userBCookie })
    expect(listB.body.challenges).toHaveLength(0)
    const overviewB = await request('/api/overview', { cookie: userBCookie })
    expect(overviewB.body.overview.totalSavedCents).toBe(0)
    const exportB = await request('/api/account/export', { cookie: userBCookie })
    expect(exportB.body.challenges).toHaveLength(0)
    expect(exportB.body.user.email).toBe('b@example.com')
  })

  it('depósito em lote do dono funciona e medalha bloqueada não vaza requisito', async () => {
    const deposited = await request(`/api/challenges/${challengeAId}/deposits/batch`, {
      method: 'POST',
      cookie: userACookie,
      body: { depositIds: [depositAId] }
    })
    expect(deposited.status).toBe(200)
    expect(deposited.body.deposited.count).toBe(1)

    const medals = await request('/api/medals', { cookie: userACookie })
    expect(medals.body.medals.total).toBe(42)
    for (const locked of medals.body.medals.locked) {
      expect(Object.keys(locked).sort()).toEqual(['icon', 'name'])
    }
  })
})

describe('admin', () => {
  it('não-admin recebe 403; admin vê métricas e usuários sem valores financeiros', async () => {
    const denied = await request('/api/admin/overview', { cookie: userACookie })
    expect(denied.status).toBe(403)
    const deniedUsers = await request('/api/admin/users', { cookie: userBCookie })
    expect(deniedUsers.status).toBe(403)

    const overview = await request('/api/admin/overview', { cookie: adminCookie })
    expect(overview.status).toBe(200)
    expect(overview.body.overview.usersTotal).toBeGreaterThanOrEqual(4)
    expect(overview.body.overview.challengesTotal).toBeGreaterThanOrEqual(1)
    expect(overview.body.overview.depositsCompleted).toBeGreaterThanOrEqual(1)

    const users = await request('/api/admin/users?q=a@example.com', { cookie: adminCookie })
    expect(users.body.users).toHaveLength(1)
    const row = users.body.users[0]
    expect(row.email).toBe('a@example.com')
    expect(row.challengesCount).toBe(1)
    expect(row.savedCents).toBeUndefined()
    expect(row.totalCents).toBeUndefined()
  })

  it('desativar revoga sessão e bloqueia login; reativar restaura; admin não se desativa', async () => {
    const users = await request('/api/admin/users?q=b@example.com', { cookie: adminCookie })
    const targetId = users.body.users[0].id

    const disabled = await request(`/api/admin/users/${targetId}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'disabled' }
    })
    expect(disabled.status).toBe(200)
    const meAfter = await request('/api/auth/me', { cookie: userBCookie })
    expect(meAfter.status).toBe(401)
    const loginBlocked = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'b@example.com', password: 'senha-forte-123' }
    })
    expect(loginBlocked.status).toBe(403)

    const reactivated = await request(`/api/admin/users/${targetId}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'active' }
    })
    expect(reactivated.status).toBe(200)
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'b@example.com', password: 'senha-forte-123' }
    })
    expect(login.status).toBe(200)
    userBCookie = login.cookie

    const adminUsers = await request('/api/admin/users?q=jorgemiguelto', { cookie: adminCookie })
    const selfDisable = await request(
      `/api/admin/users/${adminUsers.body.users[0].id}/status`,
      { method: 'PATCH', cookie: adminCookie, body: { status: 'disabled' } }
    )
    expect(selfDisable.status).toBe(422)
  })
})

describe('conta do usuário', () => {
  it('perfil, sessões, troca de senha revogando outras e exportação', async () => {
    const profile = await request('/api/account/profile', {
      method: 'PATCH',
      cookie: userACookie,
      body: { name: 'Usuária A Silva' }
    })
    expect(profile.body.user.name).toBe('Usuária A Silva')

    const secondLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'a@example.com', password: 'senha-forte-123' }
    })
    const secondCookie = secondLogin.cookie
    const sessions = await request('/api/account/sessions', { cookie: userACookie })
    expect(sessions.body.sessions.length).toBeGreaterThanOrEqual(2)
    expect(sessions.body.sessions.some((s: any) => s.current)).toBe(true)

    const changed = await request('/api/account/change-password', {
      method: 'POST',
      cookie: userACookie,
      body: {
        currentPassword: 'senha-forte-123',
        newPassword: 'outra-senha-456',
        newPasswordConfirmation: 'outra-senha-456'
      }
    })
    expect(changed.status).toBe(200)
    const otherRevoked = await request('/api/auth/me', { cookie: secondCookie })
    expect(otherRevoked.status).toBe(401)
    const mineAlive = await request('/api/auth/me', { cookie: userACookie })
    expect(mineAlive.status).toBe(200)

    const exported = await request('/api/account/export', { cookie: userACookie })
    expect(exported.body.user.email).toBe('a@example.com')
    expect(exported.body.challenges).toHaveLength(1)
    expect(exported.headers.get('content-disposition')).toContain('tijolinho-meus-dados.json')
  })

  it('recuperação sem provedor é genérica; token de reset é uso único e revoga sessões', async () => {
    const forgot = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'a@example.com' }
    })
    expect(forgot.status).toBe(200)
    expect(forgot.body.emailConfigured).toBe(false)
    const forgotUnknown = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'ninguem2@example.com' }
    })
    expect(forgotUnknown.body).toEqual(forgot.body)

    const userRow = await testEnv.DB.prepare('SELECT id FROM users WHERE email = ?1')
      .bind('a@example.com')
      .first<{ id: string }>()
    const token = randomToken()
    const now = Date.now()
    await testEnv.DB.prepare(
      `INSERT INTO auth_tokens (id, user_id, purpose, expires_at, used_at, created_at)
       VALUES (?1, ?2, 'password_reset', ?3, NULL, ?4)`
    )
      .bind(await sha256Hex(token), userRow!.id, now + 3_600_000, now)
      .run()

    const reset = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token, password: 'senha-resetada-789', passwordConfirmation: 'senha-resetada-789' }
    })
    expect(reset.status).toBe(200)
    const reuse = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { token, password: 'senha-resetada-789', passwordConfirmation: 'senha-resetada-789' }
    })
    expect(reuse.status).toBe(400)
    const sessionRevoked = await request('/api/auth/me', { cookie: userACookie })
    expect(sessionRevoked.status).toBe(401)
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'a@example.com', password: 'senha-resetada-789' }
    })
    expect(login.status).toBe(200)
    userACookie = login.cookie
  })

  it('excluir conta com senha apaga usuário e dados; login depois falha', async () => {
    const wrong = await request('/api/account/delete', {
      method: 'POST',
      cookie: userBCookie,
      body: { password: 'errada-12345', confirmation: 'EXCLUIR' }
    })
    expect(wrong.status).toBe(422)

    const deleted = await request('/api/account/delete', {
      method: 'POST',
      cookie: userBCookie,
      body: { password: 'senha-forte-123', confirmation: 'EXCLUIR' }
    })
    expect(deleted.status).toBe(200)
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'b@example.com', password: 'senha-forte-123' }
    })
    expect(login.status).toBe(401)
    const remaining = await testEnv.DB.prepare(
      "SELECT COUNT(*) AS value FROM users WHERE email = 'b@example.com'"
    ).first<{ value: number }>()
    expect(remaining?.value).toBe(0)
  })
})

describe('limites', () => {
  it('cadastro repetido do mesmo e-mail entra no rate limit', async () => {
    for (let i = 0; i < 5; i += 1) {
      await register('a@example.com')
    }
    const limited = await register('a@example.com')
    expect(limited.status).toBe(429)
  })
})
