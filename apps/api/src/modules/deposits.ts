// Depósitos: seleção direta em lote (Depositar/Sacar) e marcação
// individual. Lote é transacional (batch do D1): ou aplica tudo,
// ou nada — id de fora, já feito ou pendente recusa o lote inteiro.
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm'
import type { Hono } from 'hono'
import { challengeDeposits } from '../db/schema'
import type { AppEnv, Runtime } from '../lib/context'
import { depositBatchSchema, depositToggleSchema, depositUndoBatchSchema, fieldErrors } from '@tijolinho/shared/schemas'
import type { ChallengeDetail } from '@tijolinho/shared/types'
import { notifyChallengeCompleted, notifyMedalsUnlocked } from './notifications'

export function registerDeposits(app: Hono<AppEnv>, rt: Runtime): void {
// Depósito em lote da seleção múltipla: tudo ou nada. Todos os IDs
// precisam ser depósitos pendentes deste desafio do próprio usuário;
// se algum não for, nada é aplicado.
app.post('/api/challenges/:id/deposits/batch', rt.requireUser, async (c) => {
  const parsed = depositBatchSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const challenge = await rt.ownChallenge(database, c.get('user').id, c.req.param('id') ?? '')
  if (!challenge) return c.json({ error: 'Desafio não encontrado.' }, 404)
  const existing = await rt.depositsOf(database, challenge.id)
  const byId = new Map(existing.map((deposit) => [deposit.id, deposit]))
  const selected = parsed.data.depositIds.map((id) => byId.get(id))
  if (selected.some((deposit) => !deposit)) {
    return c.json(
      { error: 'Algum depósito selecionado não pertence a este desafio. Atualize a página e tente de novo.' },
      422
    )
  }
  if (selected.some((deposit) => deposit?.completedAt !== null)) {
    return c.json(
      { error: 'Algum depósito selecionado já foi feito. Atualize a página e tente de novo.' },
      422
    )
  }
  const completedAt = parsed.data.completedDate
    ? Date.parse(`${parsed.data.completedDate}T12:00:00Z`)
    : Date.now()
  // Baseline das medalhas antes de depositar: conquistas antigas
  // (ex.: primeira abertura após a atualização) não viram toast.
  await rt.syncMedals(database, c.get('user').id)
  // Updates condicionais (só pendentes) em lotes de IDs dentro do
  // mesmo batch do D1, que é transacional: ou aplica tudo, ou nada.
  const statements = []
  for (let index = 0; index < parsed.data.depositIds.length; index += 50) {
    statements.push(
      database
        .update(challengeDeposits)
        .set({ completedAt })
        .where(
          and(
            eq(challengeDeposits.challengeId, challenge.id),
            isNull(challengeDeposits.completedAt),
            inArray(challengeDeposits.id, parsed.data.depositIds.slice(index, index + 50))
          )
        )
    )
  }
  const wasComplete = existing.every((deposit) => deposit.completedAt !== null)
  await database.batch(statements as [(typeof statements)[number], ...typeof statements])
  const { newly: unlockedMedals } = await rt.syncMedals(database, c.get('user').id)
  const createdNotices = await notifyMedalsUnlocked(database, c.get('user').id, unlockedMedals)
  const deposits = await rt.depositsOf(database, challenge.id)
  if (!wasComplete && deposits.every((deposit) => deposit.completedAt !== null)) {
    const completedNotice = await notifyChallengeCompleted(
      database,
      c.get('user').id,
      challenge.id,
      challenge.name,
      Math.max(...deposits.map((deposit) => deposit.completedAt as number))
    )
    if (completedNotice) createdNotices.push(completedNotice)
  }
  if (createdNotices.length > 0) rt.dispatchImmediatePush(c, c.get('user').id)
  const detail: ChallengeDetail = {
    ...rt.summarize(challenge, deposits),
    deposits: deposits.map(rt.depositFromRow)
  }
  return c.json({
    challenge: detail,
    deposited: {
      count: selected.length,
      totalCents: selected.reduce((sum, deposit) => sum + (deposit?.amountCents ?? 0), 0)
    },
    unlockedMedals: unlockedMedals.map((medal) => ({ name: medal.name }))
  })
})

// Desmarcar em lote (seleção múltipla nas depositadas): tudo ou
// nada, espelho do depósito em lote. Todos os IDs precisam ser
// depósitos já feitos deste desafio do próprio usuário; se algum
// não for, nada é aplicado. Resposta enxuta (sem o desafio
// inteiro): o cliente já aplicou de forma otimista na tela.
app.post('/api/challenges/:id/deposits/undo-batch', rt.requireUser, async (c) => {
  const parsed = depositUndoBatchSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const challenge = await rt.ownChallenge(database, c.get('user').id, c.req.param('id') ?? '')
  if (!challenge) return c.json({ error: 'Desafio não encontrado.' }, 404)
  const existing = await rt.depositsOf(database, challenge.id)
  const byId = new Map(existing.map((deposit) => [deposit.id, deposit]))
  const selected = parsed.data.depositIds.map((id) => byId.get(id))
  if (selected.some((deposit) => !deposit)) {
    return c.json(
      { error: 'Algum depósito selecionado não pertence a este desafio. Atualize a página e tente de novo.' },
      422
    )
  }
  if (selected.some((deposit) => deposit?.completedAt === null)) {
    return c.json(
      { error: 'Algum depósito selecionado já está pendente. Atualize a página e tente de novo.' },
      422
    )
  }
  // Updates condicionais (só já feitos) em lotes de IDs dentro do
  // mesmo batch do D1, que é transacional: ou aplica tudo, ou nada.
  const statements = []
  for (let index = 0; index < parsed.data.depositIds.length; index += 50) {
    statements.push(
      database
        .update(challengeDeposits)
        .set({ completedAt: null })
        .where(
          and(
            eq(challengeDeposits.challengeId, challenge.id),
            isNotNull(challengeDeposits.completedAt),
            inArray(challengeDeposits.id, parsed.data.depositIds.slice(index, index + 50))
          )
        )
    )
  }
  await database.batch(statements as [(typeof statements)[number], ...typeof statements])
  await rt.syncMedals(database, c.get('user').id)
  return c.json({
    undone: {
      count: selected.length,
      totalCents: selected.reduce((sum, deposit) => sum + (deposit?.amountCents ?? 0), 0)
    }
  })
})

app.patch('/api/challenges/:id/deposits/:depositId', rt.requireUser, async (c) => {
  const parsed = depositToggleSchema.safeParse(await rt.readJson(c))
  if (!parsed.success) {
    return c.json({ error: 'Confira os campos destacados.', fields: fieldErrors(parsed.error) }, 422)
  }
  const database = rt.db(c.env)
  const challenge = await rt.ownChallenge(database, c.get('user').id, c.req.param('id') ?? '')
  if (!challenge) return c.json({ error: 'Desafio não encontrado.' }, 404)
  const rows = await database
    .select()
    .from(challengeDeposits)
    .where(
      and(
        eq(challengeDeposits.id, c.req.param('depositId') ?? ''),
        eq(challengeDeposits.challengeId, challenge.id)
      )
    )
    .limit(1)
  if (!rows[0]) return c.json({ error: 'Depósito não encontrado.' }, 404)
  const completedAt = !parsed.data.completed
    ? null
    : parsed.data.completedDate
      ? Date.parse(`${parsed.data.completedDate}T12:00:00Z`)
      : Date.now()
  const before = await rt.depositsOf(database, challenge.id)
  const wasComplete = before.every((deposit) => deposit.completedAt !== null)
  if (parsed.data.completed) await rt.syncMedals(database, c.get('user').id)
  await database
    .update(challengeDeposits)
    .set({ completedAt })
    .where(eq(challengeDeposits.id, rows[0].id))
  const { newly: unlockedMedals } = await rt.syncMedals(database, c.get('user').id)
  const createdNotices = parsed.data.completed
    ? await notifyMedalsUnlocked(database, c.get('user').id, unlockedMedals)
    : []
  const deposits = await rt.depositsOf(database, challenge.id)
  if (
    parsed.data.completed &&
    !wasComplete &&
    deposits.every((deposit) => deposit.completedAt !== null)
  ) {
    const completedNotice = await notifyChallengeCompleted(
      database,
      c.get('user').id,
      challenge.id,
      challenge.name,
      Math.max(...deposits.map((deposit) => deposit.completedAt as number))
    )
    if (completedNotice) createdNotices.push(completedNotice)
  }
  if (createdNotices.length > 0) rt.dispatchImmediatePush(c, c.get('user').id)
  const detail: ChallengeDetail = {
    ...rt.summarize(challenge, deposits),
    deposits: deposits.map(rt.depositFromRow)
  }
  return c.json({
    challenge: detail,
    unlockedMedals: parsed.data.completed
      ? unlockedMedals.map((medal) => ({ name: medal.name }))
      : []
  })
})
}
