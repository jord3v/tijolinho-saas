// Desafios: listagem, Visão geral e CRUD dos dois tipos
// (52 semanas e caixinhas). Toda leitura/escrita filtra pelo
// usuário da sessão — id de outro usuário responde 404.
import { and, count, desc, eq } from 'drizzle-orm'
import type { Hono } from 'hono'
import { challengeDeposits, challenges } from '../db/schema'
import type { AppEnv, ChallengeRow, DepositRow, Runtime } from '../lib/context'
import { challengePreferencesSchema, challengeSchema, fieldErrors } from '@tijolinho/shared/schemas'
import { parseNotesCents, planBoxes, planWeeks52 } from '@tijolinho/shared/challenge'
import type { ChallengeDetail, ChallengeSummary, Overview, OverviewActivityDay, OverviewNextDeposit, OverviewRecentDeposit } from '@tijolinho/shared/types'
import { notifyMedalsUnlocked } from './notifications'

export function registerChallenges(app: Hono<AppEnv>, rt: Runtime): void {
app.get('/api/challenges', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  const rows = await database
    .select()
    .from(challenges)
    .where(eq(challenges.userId, c.get('user').id))
    .orderBy(desc(challenges.createdAt))
  const summaries: ChallengeSummary[] = []
  for (const challenge of rows) {
    summaries.push(rt.summarize(challenge, await rt.depositsOf(database, challenge.id)))
  }
  return c.json({ challenges: summaries })
})

// Resumo da Visão geral: agrega só os desafios do próprio usuário.
app.get('/api/overview', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  const rows = await database
    .select()
    .from(challenges)
    .where(eq(challenges.userId, c.get('user').id))
    .orderBy(desc(challenges.createdAt))
  const summaries: ChallengeSummary[] = []
  const recent: OverviewRecentDeposit[] = []
  const nextCandidates: OverviewNextDeposit[] = []
  // Gráfico de atividade (estilo GitHub): depósitos concluídos por
  // dia nos últimos 12 meses, na data de America/Sao_Paulo — a data
  // escolhida no depósito é gravada ao meio-dia UTC, então cai no
  // dia certo nesse fuso.
  const activityByDay = new Map<string, OverviewActivityDay>()
  const activitySince = Date.now() - 371 * 24 * 60 * 60 * 1000
  const dayFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
  for (const challenge of rows) {
    const deposits = await rt.depositsOf(database, challenge.id)
    const summary = rt.summarize(challenge, deposits)
    summaries.push(summary)
    if (summary.nextDeposit) {
      nextCandidates.push({
        challengeId: challenge.id,
        challengeName: challenge.name,
        type: summary.type,
        deposit: summary.nextDeposit
      })
    }
    for (const deposit of deposits) {
      if (deposit.completedAt !== null) {
        recent.push({
          challengeId: challenge.id,
          challengeName: challenge.name,
          type: summary.type,
          position: deposit.weekNumber,
          amountCents: deposit.amountCents,
          completedAt: deposit.completedAt
        })
        if (deposit.completedAt >= activitySince) {
          const date = dayFormat.format(new Date(deposit.completedAt))
          const day = activityByDay.get(date) ?? { date, count: 0, totalCents: 0 }
          day.count += 1
          day.totalCents += deposit.amountCents
          activityByDay.set(date, day)
        }
      }
    }
  }
  const totalSavedCents = summaries.reduce((sum, item) => sum + item.savedCents, 0)
  const totalGoalCents = summaries.reduce((sum, item) => sum + item.totalCents, 0)
  // Próximo depósito: o de data mais antiga (atrasado primeiro);
  // caixinhas não têm data e só entram se não houver nenhum datado.
  const dated = nextCandidates
    .filter((item) => item.deposit.dueDate !== null)
    .sort((a, b) => (a.deposit.dueDate ?? '').localeCompare(b.deposit.dueDate ?? ''))
  const { evaluation } = await rt.syncMedals(database, c.get('user').id)
  const overview: Overview = {
    totalSavedCents,
    totalGoalCents,
    remainingCents: totalGoalCents - totalSavedCents,
    progressPercent:
      totalGoalCents === 0 ? 0 : Math.round((totalSavedCents / totalGoalCents) * 1000) / 10,
    challenges: summaries,
    nextDeposit: dated[0] ?? nextCandidates[0] ?? null,
    recentDeposits: recent.sort((a, b) => b.completedAt - a.completedAt).slice(0, 5),
    activity: [...activityByDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    medals: rt.medalsSummary(evaluation)
  }
  return c.json({ overview })
})

app.post('/api/challenges', rt.requireUser, async (c) => {
  const parsed = challengeSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const existingCount = await database
    .select({ value: count() })
    .from(challenges)
    .where(eq(challenges.userId, c.get('user').id))
  if ((existingCount[0]?.value ?? 0) >= 100) {
    return c.json({ error: 'Limite de 100 desafios por usuário atingido.' }, 422)
  }
  const now = Date.now()
  const data = parsed.data
  const challenge: ChallengeRow =
    data.type === 'boxes'
      ? {
          id: crypto.randomUUID(),
          userId: c.get('user').id,
          type: 'boxes',
          name: data.name,
          initialAmountCents: null,
          startDate: null,
          depositWeekday: null,
          depositCount: data.depositCount,
          notesCents: JSON.stringify([...data.notesCents].sort((a, b) => a - b)),
          difficulty: data.difficulty,
          hideCompleted: 0,
          createdAt: now,
          updatedAt: now
        }
      : {
          id: crypto.randomUUID(),
          userId: c.get('user').id,
          type: 'weeks52',
          name: data.name,
          initialAmountCents: data.initialAmountCents,
          startDate: data.startDate,
          depositWeekday: data.depositWeekday,
          depositCount: null,
          notesCents: null,
          difficulty: null,
          hideCompleted: 0,
          createdAt: now,
          updatedAt: now
        }
  const planned =
    data.type === 'boxes'
      ? planBoxes(data.depositCount, data.notesCents, data.difficulty).map((deposit) => ({
          position: deposit.position,
          amountCents: deposit.amountCents,
          dueDate: null as string | null
        }))
      : planWeeks52(data.initialAmountCents, data.startDate, data.depositWeekday).map(
          (deposit) => ({
            position: deposit.weekNumber,
            amountCents: deposit.amountCents,
            dueDate: deposit.dueDate as string | null
          })
        )
  const depositRows: DepositRow[] = planned.map((deposit) => ({
    id: crypto.randomUUID(),
    challengeId: challenge.id,
    weekNumber: deposit.position,
    amountCents: deposit.amountCents,
    dueDate: deposit.dueDate,
    completedAt: null,
    createdAt: now
  }))
  await rt.syncMedals(database, c.get('user').id)
  await database.batch([
    database.insert(challenges).values(challenge),
    ...rt.depositInserts(database, depositRows)
  ])
  const { newly: unlockedMedals } = await rt.syncMedals(database, c.get('user').id)
  const createdNotices = await notifyMedalsUnlocked(database, c.get('user').id, unlockedMedals)
  if (createdNotices.length > 0) rt.dispatchImmediatePush(c, c.get('user').id)
  const detail: ChallengeDetail = {
    ...rt.summarize(challenge, depositRows),
    deposits: depositRows.map(rt.depositFromRow)
  }
  return c.json({ challenge: detail, unlockedMedals: unlockedMedals.map((m) => ({ name: m.name })) }, 201)
})

app.get('/api/challenges/:id', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  const challenge = await rt.ownChallenge(database, c.get('user').id, c.req.param('id') ?? '')
  if (!challenge) return c.json({ error: 'Desafio não encontrado.' }, 404)
  const deposits = await rt.depositsOf(database, challenge.id)
  const detail: ChallengeDetail = {
    ...rt.summarize(challenge, deposits),
    deposits: deposits.map(rt.depositFromRow)
  }
  return c.json({ challenge: detail })
})

app.put('/api/challenges/:id', rt.requireUser, async (c) => {
  const parsed = challengeSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const challenge = await rt.ownChallenge(database, c.get('user').id, c.req.param('id') ?? '')
  if (!challenge) return c.json({ error: 'Desafio não encontrado.' }, 404)
  const data = parsed.data
  if (data.type !== challenge.type) {
    return c.json({ error: 'O tipo do desafio não pode mudar.' }, 422)
  }
  const now = Date.now()
  const existing = await rt.depositsOf(database, challenge.id)
  const anyDone = existing.some((deposit) => deposit.completedAt !== null)

  // Igual ao Controle: depois do primeiro depósito, só o nome muda.
  // Sem depósito feito, mudar a configuração regenera as parcelas.
  let regenerated: DepositRow[] | null = null
  const set: Partial<ChallengeRow> = { name: data.name, updatedAt: now }
  if (data.type === 'weeks52') {
    const changed =
      data.initialAmountCents !== challenge.initialAmountCents ||
      data.startDate !== challenge.startDate ||
      data.depositWeekday !== challenge.depositWeekday
    if (changed) {
      if (anyDone) {
        return c.json(
          { error: 'Este desafio já tem depósitos feitos; o valor inicial e a data não podem mais mudar.' },
          422
        )
      }
      set.initialAmountCents = data.initialAmountCents
      set.startDate = data.startDate
      set.depositWeekday = data.depositWeekday
      regenerated = planWeeks52(data.initialAmountCents, data.startDate, data.depositWeekday).map(
        (deposit) => ({
          id: crypto.randomUUID(),
          challengeId: challenge.id,
          weekNumber: deposit.weekNumber,
          amountCents: deposit.amountCents,
          dueDate: deposit.dueDate,
          completedAt: null,
          createdAt: now
        })
      )
    }
  } else {
    const notes = [...data.notesCents].sort((a, b) => a - b)
    const changed =
      data.depositCount !== challenge.depositCount ||
      JSON.stringify(notes) !== JSON.stringify(parseNotesCents(challenge.notesCents)) ||
      data.difficulty !== challenge.difficulty
    if (changed) {
      if (anyDone) {
        return c.json(
          { error: 'Este desafio já tem depósitos feitos; quantidade, notas e nível não podem mais mudar.' },
          422
        )
      }
      set.depositCount = data.depositCount
      set.notesCents = JSON.stringify(notes)
      set.difficulty = data.difficulty
      regenerated = planBoxes(data.depositCount, notes, data.difficulty).map((deposit) => ({
        id: crypto.randomUUID(),
        challengeId: challenge.id,
        weekNumber: deposit.position,
        amountCents: deposit.amountCents,
        dueDate: null,
        completedAt: null,
        createdAt: now
      }))
    }
  }

  const update = database
    .update(challenges)
    .set(set)
    .where(and(eq(challenges.id, challenge.id), eq(challenges.userId, c.get('user').id)))
  if (regenerated) {
    await database.batch([
      update,
      database.delete(challengeDeposits).where(eq(challengeDeposits.challengeId, challenge.id)),
      ...rt.depositInserts(database, regenerated)
    ])
  } else {
    await update
  }
  await rt.syncMedals(database, c.get('user').id)
  const updated = await rt.ownChallenge(database, c.get('user').id, challenge.id)
  const deposits = await rt.depositsOf(database, challenge.id)
  const detail: ChallengeDetail = {
    ...rt.summarize(updated ?? challenge, deposits),
    deposits: deposits.map(rt.depositFromRow)
  }
  return c.json({ challenge: detail })
})

// Preferência "Ocultar as já depositadas", salva por desafio.
app.patch('/api/challenges/:id/preferences', rt.requireUser, async (c) => {
  const parsed = challengePreferencesSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const challenge = await rt.ownChallenge(database, c.get('user').id, c.req.param('id') ?? '')
  if (!challenge) return c.json({ error: 'Desafio não encontrado.' }, 404)
  await database
    .update(challenges)
    .set({ hideCompleted: parsed.data.hideCompleted ? 1 : 0, updatedAt: Date.now() })
    .where(and(eq(challenges.id, challenge.id), eq(challenges.userId, c.get('user').id)))
  // Resposta enxuta: devolver o desafio inteiro (200 depósitos)
  // a cada toque no filtro era parte do delay no celular. O
  // cliente já aplicou a preferência na tela de forma otimista.
  return c.json({ hideCompleted: parsed.data.hideCompleted })
})

app.delete('/api/challenges/:id', rt.requireUser, async (c) => {
  const database = rt.db(c.env)
  const challenge = await rt.ownChallenge(database, c.get('user').id, c.req.param('id') ?? '')
  if (!challenge) return c.json({ error: 'Desafio não encontrado.' }, 404)
  await database.batch([
    database.delete(challengeDeposits).where(eq(challengeDeposits.challengeId, challenge.id)),
    database
      .delete(challenges)
      .where(and(eq(challenges.id, challenge.id), eq(challenges.userId, c.get('user').id)))
  ])
  await rt.syncMedals(database, c.get('user').id)
  return c.json({ ok: true })
})
}
