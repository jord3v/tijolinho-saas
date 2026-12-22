import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app, type Env } from '../src/app'
import { hashPassword, randomToken, sha256Hex } from '../src/lib/password'
import { drawNoteCents, firstDueDate, planBoxes, planWeeks52, weeks52Preview } from '@tijolinho/shared/challenge'

const testEnv = env as unknown as Env
const ctx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined
} as unknown as ExecutionContext

interface Result {
  status: number
  body: Record<string, any>
  cookie: string
  headers: Headers
}

async function request(
  path: string,
  options: { method?: string; body?: unknown; cookie?: string } = {}
): Promise<Result> {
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
    cookie: setCookie.split(';')[0],
    headers: response.headers
  }
}

const setupPayload = {
  name: 'Pessoa Teste',
  email: 'pessoa@example.com',
  password: 'senha-segura-1',
  passwordConfirmation: 'senha-segura-1',
  termsAccepted: true
}

let cookie = ''
let challengeId = ''
let firstDepositId = ''

describe('regras das 52 semanas', () => {
  it('calcula prévia e total (inicial × 1378)', () => {
    expect(weeks52Preview(1500)).toEqual({
      firstWeekCents: 1500,
      lastWeekCents: 78000,
      totalCents: 2067000
    })
  })

  it('ajusta a primeira parcela para o dia da semana escolhido', () => {
    // 2027-01-01 é sexta-feira.
    expect(firstDueDate('2027-01-01', 5)).toBe('2027-01-01')
    expect(firstDueDate('2027-01-01', 1)).toBe('2027-01-04')
    const planned = planWeeks52(1000, '2027-01-01', 1)
    expect(planned).toHaveLength(52)
    expect(planned[0]).toEqual({ weekNumber: 1, amountCents: 1000, dueDate: '2027-01-04' })
    expect(planned[51].weekNumber).toBe(52)
    expect(planned[51].amountCents).toBe(52000)
    expect(planned[51].dueDate).toBe('2027-12-27')
  })
})

describe('cadastro aberto e autenticação', () => {
  it('bootstrap público sem usuário e cadastro valida os campos no servidor', async () => {
    const bootstrap = await request('/api/bootstrap')
    expect(bootstrap.status).toBe(200)
    expect(bootstrap.body.user).toBeNull()
    expect(bootstrap.body.emailConfigured).toBe(false)

    const invalid = await request('/api/auth/register', {
      method: 'POST',
      body: { ...setupPayload, email: 'invalido', password: 'curta', passwordConfirmation: 'outra', termsAccepted: false }
    })
    expect(invalid.status).toBe(422)
    expect(invalid.body.fields.email).toBeTruthy()
    expect(invalid.body.fields.password).toBeTruthy()
    expect(invalid.body.fields.termsAccepted).toBeTruthy()

    const mismatch = await request('/api/auth/register', {
      method: 'POST',
      body: { ...setupPayload, passwordConfirmation: 'outra-senha-1' }
    })
    expect(mismatch.status).toBe(422)
    expect(mismatch.body.fields.passwordConfirmation).toBeTruthy()
  })

  it('cadastra já logado, papel comum, e e-mail repetido é recusado', async () => {
    const registered = await request('/api/auth/register', { method: 'POST', body: setupPayload })
    expect(registered.status).toBe(201)
    expect(registered.body.user.email).toBe('pessoa@example.com')
    expect(registered.body.user.role).toBe('user')
    expect(registered.body.user.passwordHash).toBeUndefined()
    expect(registered.cookie).toContain('tijolinho_session=')
    const setCookie = registered.headers.get('set-cookie') ?? ''
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    cookie = registered.cookie

    const bootstrap = await request('/api/bootstrap', { cookie })
    expect(bootstrap.body.user.email).toBe('pessoa@example.com')

    const again = await request('/api/auth/register', { method: 'POST', body: setupPayload })
    expect(again.status).toBe(422)
    expect(again.body.fields.email).toBeTruthy()
  })

  it('revoga a sessão no logout e exige login nas rotas protegidas', async () => {
    await request('/api/auth/logout', { method: 'POST', body: {}, cookie })
    const revoked = await request('/api/auth/me', { cookie })
    expect(revoked.status).toBe(401)
    const unauthenticated = await request('/api/challenges')
    expect(unauthenticated.status).toBe(401)
  })

  it('recusa senha errada com erro genérico, igual para e-mail inexistente', async () => {
    const wrong = await request('/api/auth/login', {
      method: 'POST',
      body: { email: setupPayload.email, password: 'senha-errada-1' }
    })
    expect(wrong.status).toBe(401)
    const unknown = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'ninguem@example.com', password: 'senha-errada-1' }
    })
    expect(unknown.status).toBe(401)
    expect(unknown.body.error).toBe(wrong.body.error)
  })

  it('aceita o login correto', async () => {
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: setupPayload.email, password: setupPayload.password }
    })
    expect(login.status).toBe(200)
    expect(login.body.user.email).toBe(setupPayload.email)
    cookie = login.cookie
    const me = await request('/api/auth/me', { cookie })
    expect(me.status).toBe(200)
  })

  it('responde a API com headers de segurança e sem cache', async () => {
    const health = await request('/api/health')
    expect(health.status).toBe(200)
    expect(health.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(health.headers.get('cache-control')).toBe('no-store')
    expect(health.headers.get('x-content-type-options')).toBe('nosniff')
  })
})

describe('desafio de 52 semanas', () => {
  it('cria o desafio com as 52 parcelas planejadas', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        name: 'Reserva de emergência',
        initialAmountCents: 1500,
        startDate: '2027-01-01',
        depositWeekday: 5
      }
    })
    expect(created.status).toBe(201)
    const challenge = created.body.challenge
    challengeId = challenge.id
    expect(challenge.totalCents).toBe(2067000)
    expect(challenge.savedCents).toBe(0)
    expect(challenge.remainingCents).toBe(2067000)
    expect(challenge.progressPercent).toBe(0)
    expect(challenge.completedCount).toBe(0)
    expect(challenge.deposits).toHaveLength(52)
    expect(challenge.deposits[0].amountCents).toBe(1500)
    expect(challenge.deposits[0].dueDate).toBe('2027-01-01')
    expect(challenge.deposits[51].amountCents).toBe(78000)
    expect(challenge.nextDeposit.position).toBe(1)
    firstDepositId = challenge.deposits[0].id
  })

  it('valida a criação no servidor', async () => {
    const invalid = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: { name: 'X', initialAmountCents: 0, startDate: '2027-02-30', depositWeekday: 9 }
    })
    expect(invalid.status).toBe(422)
    expect(invalid.body.fields.name).toBeTruthy()
    expect(invalid.body.fields.initialAmountCents).toBeTruthy()
    expect(invalid.body.fields.startDate).toBeTruthy()
    expect(invalid.body.fields.depositWeekday).toBeTruthy()
  })

  it('marca e desmarca depósito atualizando o progresso', async () => {
    const marked = await request(`/api/challenges/${challengeId}/deposits/${firstDepositId}`, {
      method: 'PATCH',
      cookie,
      body: { completed: true, completedDate: '2026-12-19' }
    })
    expect(marked.status).toBe(200)
    expect(marked.body.challenge.savedCents).toBe(1500)
    expect(marked.body.challenge.completedCount).toBe(1)
    expect(marked.body.challenge.nextDeposit.position).toBe(2)
    expect(marked.body.challenge.deposits[0].completedAt).toBe(Date.parse('2026-12-19T12:00:00Z'))

    const unmarked = await request(`/api/challenges/${challengeId}/deposits/${firstDepositId}`, {
      method: 'PATCH',
      cookie,
      body: { completed: false }
    })
    expect(unmarked.body.challenge.savedCents).toBe(0)
    expect(unmarked.body.challenge.nextDeposit.position).toBe(1)

    await request(`/api/challenges/${challengeId}/deposits/${firstDepositId}`, {
      method: 'PATCH',
      cookie,
      body: { completed: true }
    })
  })

  it('depois do primeiro depósito, só o nome pode mudar (trava do Controle)', async () => {
    const lockedEdit = await request(`/api/challenges/${challengeId}`, {
      method: 'PUT',
      cookie,
      body: {
        name: 'Reserva',
        initialAmountCents: 1000,
        startDate: '2027-01-01',
        depositWeekday: 5
      }
    })
    expect(lockedEdit.status).toBe(422)

    const renamed = await request(`/api/challenges/${challengeId}`, {
      method: 'PUT',
      cookie,
      body: {
        name: 'Reserva',
        initialAmountCents: 1500,
        startDate: '2027-01-01',
        depositWeekday: 5
      }
    })
    expect(renamed.status).toBe(200)
    expect(renamed.body.challenge.name).toBe('Reserva')
    expect(renamed.body.challenge.totalCents).toBe(2067000)
    expect(renamed.body.challenge.savedCents).toBe(1500)
    expect(renamed.body.challenge.completedCount).toBe(1)
  })

  it('isola os desafios por usuário', async () => {
    // Segundo usuário criado direto no banco: não há cadastro aberto.
    const otherId = crypto.randomUUID()
    const now = Date.now()
    await testEnv.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
    )
      .bind(otherId, 'Outra Pessoa', 'outra@example.com', await hashPassword('outra-senha-1'), now)
      .run()
    const token = randomToken()
    await testEnv.DB.prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
    )
      .bind(await sha256Hex(token), otherId, now + 60_000, now)
      .run()
    const otherCookie = `tijolinho_session=${token}`

    const list = await request('/api/challenges', { cookie: otherCookie })
    expect(list.status).toBe(200)
    expect(list.body.challenges).toHaveLength(0)

    const detail = await request(`/api/challenges/${challengeId}`, { cookie: otherCookie })
    expect(detail.status).toBe(404)

    const toggle = await request(`/api/challenges/${challengeId}/deposits/${firstDepositId}`, {
      method: 'PATCH',
      cookie: otherCookie,
      body: { completed: false }
    })
    expect(toggle.status).toBe(404)

    const remove = await request(`/api/challenges/${challengeId}`, {
      method: 'DELETE',
      cookie: otherCookie
    })
    expect(remove.status).toBe(404)
  })

  it('exclui o desafio do dono', async () => {
    const removed = await request(`/api/challenges/${challengeId}`, {
      method: 'DELETE',
      cookie
    })
    expect(removed.status).toBe(200)
    const list = await request('/api/challenges', { cookie })
    expect(list.body.challenges).toHaveLength(0)
    const detail = await request(`/api/challenges/${challengeId}`, { cookie })
    expect(detail.status).toBe(404)
  })
})

describe('regras das caixinhas', () => {
  it('sorteia só notas selecionadas, com os pesos do Controle', () => {
    const notes = [200, 500, 1000]
    // Fácil: pesos 9, 4, 1 (quadrado da posição a partir da menor).
    expect(drawNoteCents(notes, 'easy', () => 0)).toBe(200)
    expect(drawNoteCents(notes, 'easy', () => 0.7)).toBe(500)
    expect(drawNoteCents(notes, 'easy', () => 0.99)).toBe(1000)
    // Médio: pesos 3, 2, 1.
    expect(drawNoteCents(notes, 'medium', () => 0.4)).toBe(200)
    expect(drawNoteCents(notes, 'medium', () => 0.6)).toBe(500)
    expect(drawNoteCents(notes, 'medium', () => 0.99)).toBe(1000)
    // Difícil: pesos iguais.
    expect(drawNoteCents(notes, 'hard', () => 0.1)).toBe(200)
    expect(drawNoteCents(notes, 'hard', () => 0.5)).toBe(500)
    expect(drawNoteCents(notes, 'hard', () => 0.9)).toBe(1000)
    const planned = planBoxes(50, [500, 200], 'medium')
    expect(planned).toHaveLength(50)
    expect(planned.every((d) => [200, 500].includes(d.amountCents))).toBe(true)
    expect(planned.map((d) => d.position)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 1)
    )
  })
})

describe('desafio de caixinhas', () => {
  let boxesId = ''
  let boxDepositId = ''

  it('cria caixinhas sorteando só das notas escolhidas', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        type: 'boxes',
        name: 'Caixinhas da viagem',
        depositCount: 40,
        notesCents: [2000, 200, 500],
        difficulty: 'easy'
      }
    })
    expect(created.status).toBe(201)
    const challenge = created.body.challenge
    boxesId = challenge.id
    expect(challenge.type).toBe('boxes')
    expect(challenge.depositCount).toBe(40)
    expect(challenge.notesCents).toEqual([200, 500, 2000])
    expect(challenge.difficulty).toBe('easy')
    expect(challenge.hideCompleted).toBe(false)
    expect(challenge.deposits).toHaveLength(40)
    expect(challenge.depositsCount).toBe(40)
    expect(
      challenge.deposits.every((d: any) => [200, 500, 2000].includes(d.amountCents))
    ).toBe(true)
    expect(challenge.deposits.every((d: any) => d.dueDate === null)).toBe(true)
    expect(challenge.totalCents).toBe(
      challenge.deposits.reduce((sum: number, d: any) => sum + d.amountCents, 0)
    )
    boxDepositId = challenge.deposits[0].id
  })

  it('valida quantidade, notas e nível no servidor', async () => {
    const invalid = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: { type: 'boxes', name: 'X', depositCount: 501, notesCents: [], difficulty: 'medium' }
    })
    expect(invalid.status).toBe(422)
    const badNote = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: { type: 'boxes', name: 'Teste', depositCount: 10, notesCents: [300], difficulty: 'medium' }
    })
    expect(badNote.status).toBe(422)
  })

  it('editar sem depósito regenera; com depósito, trava e só o nome muda', async () => {
    const edited = await request(`/api/challenges/${boxesId}`, {
      method: 'PUT',
      cookie,
      body: {
        type: 'boxes',
        name: 'Caixinhas da viagem',
        depositCount: 30,
        notesCents: [200, 500],
        difficulty: 'hard'
      }
    })
    expect(edited.status).toBe(200)
    expect(edited.body.challenge.deposits).toHaveLength(30)
    expect(
      edited.body.challenge.deposits.every((d: any) => [200, 500].includes(d.amountCents))
    ).toBe(true)
    boxDepositId = edited.body.challenge.deposits[0].id

    const marked = await request(`/api/challenges/${boxesId}/deposits/${boxDepositId}`, {
      method: 'PATCH',
      cookie,
      body: { completed: true, completedDate: '2026-12-20' }
    })
    expect(marked.status).toBe(200)
    expect(marked.body.challenge.completedCount).toBe(1)
    expect(marked.body.challenge.savedCents).toBe(marked.body.challenge.deposits[0].amountCents)

    const lockedEdit = await request(`/api/challenges/${boxesId}`, {
      method: 'PUT',
      cookie,
      body: {
        type: 'boxes',
        name: 'Outro nome',
        depositCount: 10,
        notesCents: [200, 500],
        difficulty: 'hard'
      }
    })
    expect(lockedEdit.status).toBe(422)

    const renamed = await request(`/api/challenges/${boxesId}`, {
      method: 'PUT',
      cookie,
      body: {
        type: 'boxes',
        name: 'Viagem 2027',
        depositCount: 30,
        notesCents: [200, 500],
        difficulty: 'hard'
      }
    })
    expect(renamed.status).toBe(200)
    expect(renamed.body.challenge.name).toBe('Viagem 2027')
    expect(renamed.body.challenge.completedCount).toBe(1)
  })

  it('salva o ocultar depositadas por desafio e desfaz depósito', async () => {
    const pref = await request(`/api/challenges/${boxesId}/preferences`, {
      method: 'PATCH',
      cookie,
      body: { hideCompleted: true }
    })
    expect(pref.status).toBe(200)
    expect(pref.body.hideCompleted).toBe(true)
    // Resposta enxuta: sem o desafio inteiro de volta a cada toque
    // no filtro (era parte do delay no celular).
    expect(pref.body.challenge).toBeUndefined()

    const detail = await request(`/api/challenges/${boxesId}`, { cookie })
    expect(detail.body.challenge.hideCompleted).toBe(true)

    const unmarked = await request(`/api/challenges/${boxesId}/deposits/${boxDepositId}`, {
      method: 'PATCH',
      cookie,
      body: { completed: false }
    })
    expect(unmarked.body.challenge.completedCount).toBe(0)
    expect(unmarked.body.challenge.savedCents).toBe(0)
  })

  it('lista os dois tipos e isola caixinhas por usuário', async () => {
    const list = await request('/api/challenges', { cookie })
    expect(list.body.challenges.map((c: any) => c.type)).toEqual(['boxes'])

    const otherId = crypto.randomUUID()
    const now = Date.now()
    await testEnv.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
    )
      .bind(otherId, 'Terceira Pessoa', 'terceira@example.com', await hashPassword('outra-senha-2'), now)
      .run()
    const token = randomToken()
    await testEnv.DB.prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
    )
      .bind(await sha256Hex(token), otherId, now + 60_000, now)
      .run()
    const otherCookie = `tijolinho_session=${token}`

    expect((await request(`/api/challenges/${boxesId}`, { cookie: otherCookie })).status).toBe(404)
    expect(
      (
        await request(`/api/challenges/${boxesId}/preferences`, {
          method: 'PATCH',
          cookie: otherCookie,
          body: { hideCompleted: false }
        })
      ).status
    ).toBe(404)
    expect(
      (
        await request(`/api/challenges/${boxesId}/deposits/${boxDepositId}`, {
          method: 'PATCH',
          cookie: otherCookie,
          body: { completed: true }
        })
      ).status
    ).toBe(404)
  })
})

describe('visão geral', () => {
  it('resume totais, próximo depósito e recentes só do próprio usuário', async () => {
    expect((await request('/api/overview')).status).toBe(401)

    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        type: 'weeks52',
        name: 'Visão geral teste',
        initialAmountCents: 1000,
        startDate: '2026-01-05',
        depositWeekday: 1
      }
    })
    expect(created.status).toBe(201)
    const weeksId = created.body.challenge.id
    const first = created.body.challenge.deposits[0]
    const marked = await request(`/api/challenges/${weeksId}/deposits/${first.id}`, {
      method: 'PATCH',
      cookie,
      body: { completed: true, completedDate: new Date().toISOString().slice(0, 10) }
    })
    expect(marked.status).toBe(200)

    const res = await request('/api/overview', { cookie })
    expect(res.status).toBe(200)
    const overview = res.body.overview
    // Caixinhas existentes (sem depósito feito) + este desafio.
    expect(overview.challenges).toHaveLength(2)
    expect(overview.totalSavedCents).toBe(1000)
    expect(overview.totalGoalCents).toBeGreaterThan(1000 * 1378)
    expect(overview.remainingCents).toBe(overview.totalGoalCents - 1000)
    expect(overview.progressPercent).toBeGreaterThan(0)
    // Próximo depósito datado: semana 2, antes de qualquer caixinha.
    expect(overview.nextDeposit.challengeId).toBe(weeksId)
    expect(overview.nextDeposit.deposit.position).toBe(2)
    expect(overview.nextDeposit.deposit.dueDate).toBeTruthy()
    expect(overview.recentDeposits).toHaveLength(1)
    expect(overview.recentDeposits[0]).toMatchObject({
      challengeId: weeksId,
      type: 'weeks52',
      position: 1,
      amountCents: 1000
    })

    // Outro usuário não vê nada disso.
    const otherId = crypto.randomUUID()
    const now = Date.now()
    await testEnv.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
    )
      .bind(otherId, 'Quarta Pessoa', 'quarta@example.com', await hashPassword('outra-senha-3'), now)
      .run()
    const token = randomToken()
    await testEnv.DB.prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
    )
      .bind(await sha256Hex(token), otherId, now + 60_000, now)
      .run()
    const other = await request('/api/overview', { cookie: `tijolinho_session=${token}` })
    expect(other.body.overview.challenges).toHaveLength(0)
    expect(other.body.overview.totalSavedCents).toBe(0)
    expect(other.body.overview.nextDeposit).toBeNull()
    expect(other.body.overview.recentDeposits).toHaveLength(0)
    // Gráfico de atividade: o depósito de hoje aparece agregado por
    // dia para o dono e não vaza para o outro usuário.
    expect(overview.activity).toEqual([
      { date: new Date().toISOString().slice(0, 10), count: 1, totalCents: 1000 }
    ])
    expect(other.body.overview.activity).toEqual([])
  })
})

describe('depósito em lote (seleção múltipla)', () => {
  let batchWeeksId = ''
  let batchDeposits: any[] = []

  it('marca vários depósitos de uma vez com a mesma data', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        type: 'weeks52',
        name: 'Lote teste',
        initialAmountCents: 1000,
        startDate: '2026-01-05',
        depositWeekday: 1
      }
    })
    expect(created.status).toBe(201)
    batchWeeksId = created.body.challenge.id
    batchDeposits = created.body.challenge.deposits

    const ids = batchDeposits.slice(0, 3).map((d: any) => d.id)
    const res = await request(`/api/challenges/${batchWeeksId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: ids, completedDate: '2026-01-20' }
    })
    expect(res.status).toBe(200)
    expect(res.body.deposited).toEqual({ count: 3, totalCents: 1000 + 2000 + 3000 })
    expect(res.body.challenge.completedCount).toBe(3)
    expect(res.body.challenge.savedCents).toBe(6000)
    for (const deposit of res.body.challenge.deposits.slice(0, 3)) {
      expect(deposit.completedAt).toBe(Date.parse('2026-01-20T12:00:00Z'))
    }
    expect(res.body.challenge.deposits[3].completedAt).toBeNull()
  })

  it('recusa lote com depósito já feito sem aplicar parcial', async () => {
    const res = await request(`/api/challenges/${batchWeeksId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [batchDeposits[0].id, batchDeposits[3].id] }
    })
    expect(res.status).toBe(422)
    const detail = await request(`/api/challenges/${batchWeeksId}`, { cookie })
    expect(detail.body.challenge.completedCount).toBe(3)
    expect(detail.body.challenge.deposits[3].completedAt).toBeNull()
  })

  it('recusa lote com ID de fora do desafio sem aplicar parcial', async () => {
    const res = await request(`/api/challenges/${batchWeeksId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [batchDeposits[3].id, 'nao-existe'] }
    })
    expect(res.status).toBe(422)
    const detail = await request(`/api/challenges/${batchWeeksId}`, { cookie })
    expect(detail.body.challenge.deposits[3].completedAt).toBeNull()

    const empty = await request(`/api/challenges/${batchWeeksId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [] }
    })
    expect(empty.status).toBe(422)
    const duplicated = await request(`/api/challenges/${batchWeeksId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [batchDeposits[3].id, batchDeposits[3].id] }
    })
    expect(duplicated.status).toBe(422)
  })

  it('deposita caixinhas em lote e isola por usuário', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        type: 'boxes',
        name: 'Lote caixinhas',
        depositCount: 10,
        notesCents: [500, 1000],
        difficulty: 'medium'
      }
    })
    expect(created.status).toBe(201)
    const boxesBatchId = created.body.challenge.id
    const boxes = created.body.challenge.deposits
    const ids = boxes.slice(0, 4).map((d: any) => d.id)

    expect(
      (
        await request(`/api/challenges/${boxesBatchId}/deposits/batch`, {
          method: 'POST',
          body: { depositIds: ids }
        })
      ).status
    ).toBe(401)

    const otherId = crypto.randomUUID()
    const now = Date.now()
    await testEnv.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
    )
      .bind(otherId, 'Quinta Pessoa', 'quinta@example.com', await hashPassword('outra-senha-4'), now)
      .run()
    const token = randomToken()
    await testEnv.DB.prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
    )
      .bind(await sha256Hex(token), otherId, now + 60_000, now)
      .run()
    expect(
      (
        await request(`/api/challenges/${boxesBatchId}/deposits/batch`, {
          method: 'POST',
          cookie: `tijolinho_session=${token}`,
          body: { depositIds: ids }
        })
      ).status
    ).toBe(404)

    const res = await request(`/api/challenges/${boxesBatchId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: ids, completedDate: '2026-02-01' }
    })
    expect(res.status).toBe(200)
    expect(res.body.deposited.count).toBe(4)
    expect(res.body.challenge.completedCount).toBe(4)
    for (const deposit of res.body.challenge.deposits.slice(0, 4)) {
      expect(deposit.completedAt).toBe(Date.parse('2026-02-01T12:00:00Z'))
    }
  })
})

describe('desmarcar em lote (seleção múltipla nas depositadas)', () => {
  let undoWeeksId = ''
  let undoDeposits: any[] = []

  it('desmarca vários depósitos de uma vez', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        type: 'weeks52',
        name: 'Desmarcar lote',
        initialAmountCents: 1000,
        startDate: '2026-01-05',
        depositWeekday: 1
      }
    })
    expect(created.status).toBe(201)
    undoWeeksId = created.body.challenge.id
    undoDeposits = created.body.challenge.deposits
    const ids = undoDeposits.slice(0, 4).map((d: any) => d.id)
    const deposited = await request(`/api/challenges/${undoWeeksId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: ids }
    })
    expect(deposited.status).toBe(200)

    const res = await request(`/api/challenges/${undoWeeksId}/deposits/undo-batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: ids.slice(0, 3) }
    })
    expect(res.status).toBe(200)
    expect(res.body.undone).toEqual({ count: 3, totalCents: 1000 + 2000 + 3000 })
    const detail = await request(`/api/challenges/${undoWeeksId}`, { cookie })
    expect(detail.body.challenge.completedCount).toBe(1)
    expect(detail.body.challenge.savedCents).toBe(4000)
    for (const deposit of detail.body.challenge.deposits.slice(0, 3)) {
      expect(deposit.completedAt).toBeNull()
    }
    expect(detail.body.challenge.deposits[3].completedAt).not.toBeNull()
  })

  it('recusa lote com depósito já pendente sem aplicar parcial', async () => {
    const res = await request(`/api/challenges/${undoWeeksId}/deposits/undo-batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [undoDeposits[3].id, undoDeposits[4].id] }
    })
    expect(res.status).toBe(422)
    const detail = await request(`/api/challenges/${undoWeeksId}`, { cookie })
    expect(detail.body.challenge.completedCount).toBe(1)
    expect(detail.body.challenge.deposits[3].completedAt).not.toBeNull()
  })

  it('recusa lote com ID de fora, vazio ou duplicado sem aplicar parcial', async () => {
    const external = await request(`/api/challenges/${undoWeeksId}/deposits/undo-batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [undoDeposits[3].id, 'nao-existe'] }
    })
    expect(external.status).toBe(422)
    const empty = await request(`/api/challenges/${undoWeeksId}/deposits/undo-batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [] }
    })
    expect(empty.status).toBe(422)
    const duplicated = await request(`/api/challenges/${undoWeeksId}/deposits/undo-batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: [undoDeposits[3].id, undoDeposits[3].id] }
    })
    expect(duplicated.status).toBe(422)
    const detail = await request(`/api/challenges/${undoWeeksId}`, { cookie })
    expect(detail.body.challenge.deposits[3].completedAt).not.toBeNull()
  })

  it('desmarca caixinhas em lote e isola por usuário', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie,
      body: {
        type: 'boxes',
        name: 'Desmarcar caixinhas',
        depositCount: 10,
        notesCents: [500, 1000],
        difficulty: 'medium'
      }
    })
    expect(created.status).toBe(201)
    const boxesUndoId = created.body.challenge.id
    const boxes = created.body.challenge.deposits
    const ids = boxes.slice(0, 4).map((d: any) => d.id)
    await request(`/api/challenges/${boxesUndoId}/deposits/batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: ids }
    })

    expect(
      (
        await request(`/api/challenges/${boxesUndoId}/deposits/undo-batch`, {
          method: 'POST',
          body: { depositIds: ids }
        })
      ).status
    ).toBe(401)

    const otherId = crypto.randomUUID()
    const now = Date.now()
    await testEnv.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
    )
      .bind(otherId, 'Sexta Pessoa', 'sexta@example.com', await hashPassword('outra-senha-5'), now)
      .run()
    const token = randomToken()
    await testEnv.DB.prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
    )
      .bind(await sha256Hex(token), otherId, now + 60_000, now)
      .run()
    expect(
      (
        await request(`/api/challenges/${boxesUndoId}/deposits/undo-batch`, {
          method: 'POST',
          cookie: `tijolinho_session=${token}`,
          body: { depositIds: ids }
        })
      ).status
    ).toBe(404)

    const res = await request(`/api/challenges/${boxesUndoId}/deposits/undo-batch`, {
      method: 'POST',
      cookie,
      body: { depositIds: ids }
    })
    expect(res.status).toBe(200)
    expect(res.body.undone.count).toBe(4)
    const detail = await request(`/api/challenges/${boxesUndoId}`, { cookie })
    expect(detail.body.challenge.completedCount).toBe(0)
  })
})


describe('medalhas de economia (requisitos ocultos)', () => {
  let medalCookie = ''
  let medalChallengeId = ''
  let medalDepositIds: string[] = []

  it('exige login e das bloqueadas só entrega nome e ícone', async () => {
    const unauthenticated = await request('/api/medals')
    expect(unauthenticated.status).toBe(401)

    // Usuário novo direto no banco (sem cadastro aberto), para isolar.
    const userId = crypto.randomUUID()
    const now = Date.now()
    await testEnv.DB.prepare(
      `INSERT INTO users (id, name, email, password_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)`
    )
      .bind(userId, 'Pessoa Medalhas', 'medalhas@example.com', await hashPassword('medalhas-senha-1'), now)
      .run()
    const token = randomToken()
    await testEnv.DB.prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)`
    )
      .bind(await sha256Hex(token), userId, now + 3_600_000, now)
      .run()
    medalCookie = `tijolinho_session=${token}`

    const gallery = await request('/api/medals', { cookie: medalCookie })
    expect(gallery.status).toBe(200)
    expect(gallery.body.medals.total).toBeGreaterThanOrEqual(30)
    expect(gallery.body.medals.earned).toHaveLength(0)
    expect(gallery.body.medals.secretCount).toBe(gallery.body.medals.total)
    // Bloqueadas: nome e ícone (cinza na tela), nunca requisito,
    // descrição, progresso ou data.
    expect(gallery.body.medals.locked).toHaveLength(gallery.body.medals.total)
    expect(gallery.body.medals.locked.map((m: any) => m.name)).toContain('Cofre-forte')
    for (const locked of gallery.body.medals.locked) {
      expect(Object.keys(locked).sort()).toEqual(['icon', 'name'])
    }
    const payload = JSON.stringify(gallery.body)
    for (const hidden of ['Guardou R$ 10.000', '12 semanas seguidas', '100 caixinhas']) {
      expect(payload).not.toContain(hidden)
    }
  })

  it('desbloqueia no depósito e revela só as conquistadas', async () => {
    const created = await request('/api/challenges', {
      method: 'POST',
      cookie: medalCookie,
      body: {
        type: 'boxes',
        name: 'Medalhas',
        depositCount: 10,
        notesCents: [20000],
        difficulty: 'hard'
      }
    })
    expect(created.status).toBe(201)
    expect(created.body.unlockedMedals.map((m: any) => m.name)).toContain('Primeiro passo')
    medalChallengeId = created.body.challenge.id
    medalDepositIds = created.body.challenge.deposits.map((d: any) => d.id)

    const deposited = await request(`/api/challenges/${medalChallengeId}/deposits/batch`, {
      method: 'POST',
      cookie: medalCookie,
      body: { depositIds: [medalDepositIds[0]], completedDate: '2026-12-07' }
    })
    expect(deposited.status).toBe(200)
    const unlocked = deposited.body.unlockedMedals.map((m: any) => m.name)
    expect(unlocked).toContain('Primeiro depósito')
    expect(unlocked).toContain('Primeira parede')

    const gallery = await request('/api/medals', { cookie: medalCookie })
    const names = gallery.body.medals.earned.map((m: any) => m.name)
    expect(names).toContain('Primeiro depósito')
    expect(gallery.body.medals.earnedCount).toBe(names.length)
    expect(gallery.body.medals.secretCount).toBe(
      gallery.body.medals.total - gallery.body.medals.earnedCount
    )
    expect(gallery.body.medals.locked.map((m: any) => m.name)).toContain('Cofre-forte')
    expect(JSON.stringify(gallery.body)).not.toContain('Guardou R$ 10.000')

    const overview = await request('/api/overview', { cookie: medalCookie })
    expect(overview.body.overview.medals.earnedCount).toBe(names.length)
    expect(overview.body.overview.medals.recent.length).toBeGreaterThan(0)
  })

  it('conta sequência de semanas e feitos em massa', async () => {
    // Segunda semana seguida: sequência de 2.
    const second = await request(`/api/challenges/${medalChallengeId}/deposits/batch`, {
      method: 'POST',
      cookie: medalCookie,
      body: { depositIds: [medalDepositIds[1]], completedDate: '2026-12-14' }
    })
    expect(second.body.unlockedMedals.map((m: any) => m.name)).toContain('Aquecendo')

    // Mais três no mesmo dia: 5 depósitos e R$ 1.000 guardados.
    const rest = await request(`/api/challenges/${medalChallengeId}/deposits/batch`, {
      method: 'POST',
      cookie: medalCookie,
      body: { depositIds: medalDepositIds.slice(2, 5), completedDate: '2026-12-14' }
    })
    const unlocked = rest.body.unlockedMedals.map((m: any) => m.name)
    expect(unlocked).toContain('Pegando o ritmo')
    expect(unlocked).toContain('Mil guardados')
    expect(unlocked).toContain('Metade do caminho')
  })

  it('sacar recalcula: medalha volta a bloqueada (cinza)', async () => {
    const undone = await request(`/api/challenges/${medalChallengeId}/deposits/undo-batch`, {
      method: 'POST',
      cookie: medalCookie,
      body: { depositIds: medalDepositIds.slice(0, 5) }
    })
    expect(undone.status).toBe(200)

    const gallery = await request('/api/medals', { cookie: medalCookie })
    const names = gallery.body.medals.earned.map((m: any) => m.name)
    expect(names).not.toContain('Primeiro depósito')
    expect(names).not.toContain('Mil guardados')
    expect(names).toContain('Primeiro passo')
    expect(gallery.body.medals.locked.map((m: any) => m.name)).toContain('Mil guardados')
  })
})

describe('limite de tentativas de login', () => {
  it('bloqueia temporariamente após falhas repetidas', async () => {
    await request('/api/auth/logout', { method: 'POST', body: {}, cookie })
    // Uma falha já foi registrada no teste de senha errada; mais 4 completam 5.
    for (let attempt = 0; attempt < 4; attempt++) {
      const failed = await request('/api/auth/login', {
        method: 'POST',
        body: { email: setupPayload.email, password: 'senha-errada-1' }
      })
      expect(failed.status).toBe(401)
    }
    const blocked = await request('/api/auth/login', {
      method: 'POST',
      body: { email: setupPayload.email, password: setupPayload.password }
    })
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('retry-after')).toBeTruthy()
  })
})
