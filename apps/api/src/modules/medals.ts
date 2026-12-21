import type { Hono } from 'hono'
import type { AppEnv, Runtime } from '../lib/context'
import type { MedalsGallery } from '@tijolinho/shared/types'

// Medalhas de economia do Tijolinho.
//
// As 14 primeiras são as mesmas do Controle Financeiro Pessoal
// (mesmos nomes, descrições e ícones); as demais expandem para os
// dois tipos de desafio daqui. REQUISITOS OCULTOS (pedido do Jorge):
// as definições vivem só no servidor e a API entrega das bloqueadas
// apenas nome e ícone (cinza na tela, para identificar a medalha) —
// nunca descrição/requisito, progresso ou data. Assim a interface
// não entrega o caminho para forçar todas de uma vez. (O ponto é a experiência não revelar.)
//
// Regra de saque, igual ao Controle: nada é "para sempre" — as
// medalhas são recalculadas do estado real dos depósitos. Sacar um
// depósito pode fazer a medalha voltar a secreta, e depositar de
// novo a desbloqueia outra vez. A data de conquista é derivada dos
// depósitos (quando o feito aconteceu), não do dia em que a tela
// foi aberta.

export interface MedalChallenge {
  id: string
  type: string
  createdAt: number
}

export interface MedalDeposit {
  challengeId: string
  amountCents: number
  dueDate: string | null
  completedAt: number | null
}

export interface EarnedMedal {
  id: string
  name: string
  description: string
  icon: string
  earnedAt: number
}

interface MedalState {
  challenges: MedalChallenge[]
  /** Depósitos feitos, do mais antigo para o mais novo. */
  done: (MedalDeposit & { completedAt: number })[]
  totalSavedCents: number
  bestStreak: number
  currentStreak: number
  streakEarnedAt: Map<number, number>
  completedChallengeDates: number[]
}

const DAY_MS = 86_400_000

function weekKeyOf(timestamp: number): number {
  const date = new Date(timestamp)
  const utcDay = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS)
  return utcDay - date.getUTCDay()
}

function buildState(
  challenges: MedalChallenge[],
  deposits: MedalDeposit[],
  now: number
): MedalState {
  const done = deposits
    .filter((d): d is MedalDeposit & { completedAt: number } => d.completedAt !== null)
    .sort((a, b) => a.completedAt - b.completedAt)
  const totalSavedCents = done.reduce((sum, d) => sum + d.amountCents, 0)

  // Sequência de semanas guardando (mesma regra do Controle):
  // semanas corridas com pelo menos um depósito feito.
  const earliestInWeek = new Map<number, number>()
  for (const deposit of done) {
    const week = weekKeyOf(deposit.completedAt)
    const previous = earliestInWeek.get(week)
    if (previous === undefined || deposit.completedAt < previous) {
      earliestInWeek.set(week, deposit.completedAt)
    }
  }
  const sortedWeeks = [...earliestInWeek.keys()].sort((a, b) => a - b)
  let bestStreak = 0
  const streakEarnedAt = new Map<number, number>()
  let run = 0
  let previousWeek: number | null = null
  for (const week of sortedWeeks) {
    run = previousWeek !== null && week === previousWeek + 7 ? run + 1 : 1
    previousWeek = week
    if (run > bestStreak) bestStreak = run
    if (!streakEarnedAt.has(run)) {
      const at = earliestInWeek.get(week)
      if (at !== undefined) streakEarnedAt.set(run, at)
    }
  }
  const currentWeek = weekKeyOf(now)
  let currentStreak = 0
  let start: number | null = null
  if (earliestInWeek.has(currentWeek)) start = currentWeek
  else if (earliestInWeek.has(currentWeek - 7)) start = currentWeek - 7
  if (start !== null) {
    let week = start
    while (earliestInWeek.has(week)) {
      currentStreak += 1
      week -= 7
    }
  }

  // Desafios completos: data em que o último depósito foi feito.
  const completedChallengeDates: number[] = []
  for (const challenge of challenges) {
    const own = deposits.filter((d) => d.challengeId === challenge.id)
    if (own.length === 0 || own.some((d) => d.completedAt === null)) continue
    completedChallengeDates.push(Math.max(...own.map((d) => d.completedAt as number)))
  }
  completedChallengeDates.sort((a, b) => a - b)

  return {
    challenges,
    done,
    totalSavedCents,
    bestStreak,
    currentStreak,
    streakEarnedAt,
    completedChallengeDates
  }
}

const savedAtLeast =
  (thresholdCents: number) =>
  (state: MedalState): number | null => {
    let accumulated = 0
    for (const deposit of state.done) {
      accumulated += deposit.amountCents
      if (accumulated >= thresholdCents) return deposit.completedAt
    }
    return null
  }

const depositsAtLeast =
  (count: number, filter?: (state: MedalState, deposit: MedalDeposit) => boolean) =>
  (state: MedalState): number | null => {
    const matching = state.done.filter((deposit) => (filter ? filter(state, deposit) : true))
    return matching[count - 1]?.completedAt ?? null
  }

const typeDepositsAtLeast = (type: string, count: number) =>
  depositsAtLeast(count, (state, deposit) =>
    state.challenges.some((c) => c.id === deposit.challengeId && c.type === type)
  )

const streakAtLeast =
  (weeks: number) =>
  (state: MedalState): number | null =>
    state.bestStreak >= weeks ? (state.streakEarnedAt.get(weeks) ?? null) : null

// O progresso precisa do total planejado de cada desafio (inclui os
// pendentes), então ele entra no input por fora.
interface MedalInput {
  challenges: (MedalChallenge & { totalCents: number })[]
  deposits: MedalDeposit[]
}

function progressEarnedAt(input: MedalInput, percent: number): number | null {
  let earliest: number | null = null
  for (const challenge of input.challenges) {
    if (challenge.totalCents <= 0) continue
    const own = input.deposits
      .filter(
        (d): d is MedalDeposit & { completedAt: number } =>
          d.challengeId === challenge.id && d.completedAt !== null
      )
      .sort((a, b) => a.completedAt - b.completedAt)
    let accumulated = 0
    for (const deposit of own) {
      accumulated += deposit.amountCents
      if (accumulated * 100 >= challenge.totalCents * percent) {
        if (earliest === null || deposit.completedAt < earliest) earliest = deposit.completedAt
        break
      }
    }
  }
  return earliest
}

const monthsAtLeast =
  (months: number) =>
  (state: MedalState): number | null => {
    const seen = new Set<string>()
    for (const deposit of state.done) {
      const date = new Date(deposit.completedAt)
      seen.add(`${date.getUTCFullYear()}-${date.getUTCMonth()}`)
      if (seen.size >= months) return deposit.completedAt
    }
    return null
  }

const sameDayAtLeast =
  (count: number) =>
  (state: MedalState): number | null => {
    const perDay = new Map<string, number>()
    for (const deposit of state.done) {
      const date = new Date(deposit.completedAt)
      const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}-${date.getUTCDate()}`
      const total = (perDay.get(key) ?? 0) + 1
      perDay.set(key, total)
      if (total >= count) return deposit.completedAt
    }
    return null
  }

const onTimeAtLeast =
  (count: number) =>
  (state: MedalState): number | null => {
    let seen = 0
    for (const deposit of state.done) {
      if (!deposit.dueDate) continue
      const completedDate = new Date(deposit.completedAt).toISOString().slice(0, 10)
      if (completedDate <= deposit.dueDate) {
        seen += 1
        if (seen >= count) return deposit.completedAt
      }
    }
    return null
  }

// As definições recebem o input completo para o progresso por desafio.
type EarnedAt = (state: MedalState, input: MedalInput) => number | null

interface Definition {
  id: string
  name: string
  description: string
  icon: string
  earnedAt: EarnedAt
}

const DEFINITIONS: Definition[] = [
  // --- As 14 do Controle Financeiro Pessoal, copiadas ---
  {
    id: 'first',
    name: 'Primeiro depósito',
    description: 'Fez o primeiro depósito em um desafio',
    icon: 'Sprout',
    earnedAt: depositsAtLeast(1)
  },
  {
    id: 'saved100',
    name: 'Primeira parede',
    description: 'Guardou R$ 100 no total',
    icon: 'BrickWall',
    earnedAt: savedAtLeast(10_000)
  },
  {
    id: 'saved500',
    name: 'Poupador',
    description: 'Guardou R$ 500 no total',
    icon: 'Coins',
    earnedAt: savedAtLeast(50_000)
  },
  {
    id: 'saved1000',
    name: 'Mil guardados',
    description: 'Guardou R$ 1.000 no total',
    icon: 'Banknote',
    earnedAt: savedAtLeast(100_000)
  },
  {
    id: 'saved5000',
    name: 'Tesouro',
    description: 'Guardou R$ 5.000 no total',
    icon: 'Gem',
    earnedAt: savedAtLeast(500_000)
  },
  {
    id: 'saved10000',
    name: 'Cofre-forte',
    description: 'Guardou R$ 10.000 no total',
    icon: 'Crown',
    earnedAt: savedAtLeast(1_000_000)
  },
  {
    id: 'streak2',
    name: 'Aquecendo',
    description: 'Guardou 2 semanas seguidas',
    icon: 'Zap',
    earnedAt: streakAtLeast(2)
  },
  {
    id: 'streak4',
    name: 'Constância',
    description: 'Guardou 4 semanas seguidas',
    icon: 'Flame',
    earnedAt: streakAtLeast(4)
  },
  {
    id: 'streak8',
    name: 'Hábito de ouro',
    description: 'Guardou 8 semanas seguidas',
    icon: 'CalendarCheck',
    earnedAt: streakAtLeast(8)
  },
  {
    id: 'streak12',
    name: 'Imparável',
    description: 'Guardou 12 semanas seguidas',
    icon: 'Rocket',
    earnedAt: streakAtLeast(12)
  },
  {
    id: 'deposits10',
    name: 'Foco total',
    description: 'Fez 10 depósitos',
    icon: 'Target',
    earnedAt: depositsAtLeast(10)
  },
  {
    id: 'deposits25',
    name: 'Maratonista',
    description: 'Fez 25 depósitos',
    icon: 'Footprints',
    earnedAt: depositsAtLeast(25)
  },
  {
    id: 'deposits52',
    name: 'Ano de economia',
    description: 'Fez 52 depósitos',
    icon: 'Star',
    earnedAt: depositsAtLeast(52)
  },
  {
    id: 'complete',
    name: 'Desafio cumprido',
    description: 'Completou um desafio inteiro',
    icon: 'Trophy',
    earnedAt: (state) => state.completedChallengeDates[0] ?? null
  },
  // --- Expansão do Tijolinho (dois tipos de desafio) ---
  {
    id: 'first-challenge',
    name: 'Primeiro passo',
    description: 'Criou o primeiro desafio',
    icon: 'Flag',
    earnedAt: (state) =>
      state.challenges.length >= 1
        ? Math.min(...state.challenges.map((c) => c.createdAt))
        : null
  },
  {
    id: 'two-challenges',
    name: 'Dupla de desafios',
    description: 'Criou dois desafios',
    icon: 'Layers',
    earnedAt: (state) => {
      const dates = state.challenges.map((c) => c.createdAt).sort((a, b) => a - b)
      return dates[1] ?? null
    }
  },
  {
    id: 'both-types',
    name: 'Dois jeitos de guardar',
    description: 'Depositou nos dois tipos de desafio',
    icon: 'Shuffle',
    earnedAt: (state) => {
      const typeByChallenge = new Map(state.challenges.map((c) => [c.id, c.type]))
      const seen = new Set<string>()
      for (const deposit of state.done) {
        const type = typeByChallenge.get(deposit.challengeId)
        if (type) seen.add(type)
        if (seen.size >= 2) return deposit.completedAt
      }
      return null
    }
  },
  {
    id: 'saved50',
    name: 'Primeiras notas',
    description: 'Guardou R$ 50 no total',
    icon: 'Wallet',
    earnedAt: savedAtLeast(5_000)
  },
  {
    id: 'saved250',
    name: 'Reserva crescendo',
    description: 'Guardou R$ 250 no total',
    icon: 'TrendingUp',
    earnedAt: savedAtLeast(25_000)
  },
  {
    id: 'saved2500',
    name: 'Reserva de respeito',
    description: 'Guardou R$ 2.500 no total',
    icon: 'Vault',
    earnedAt: savedAtLeast(250_000)
  },
  {
    id: 'saved20000',
    name: 'Patrimônio em construção',
    description: 'Guardou R$ 20.000 no total',
    icon: 'Landmark',
    earnedAt: savedAtLeast(2_000_000)
  },
  {
    id: 'saved50000',
    name: 'Lenda da economia',
    description: 'Guardou R$ 50.000 no total',
    icon: 'Medal',
    earnedAt: savedAtLeast(5_000_000)
  },
  {
    id: 'deposits5',
    name: 'Pegando o ritmo',
    description: 'Fez 5 depósitos',
    icon: 'Repeat',
    earnedAt: depositsAtLeast(5)
  },
  {
    id: 'deposits100',
    name: 'Centenário dos depósitos',
    description: 'Fez 100 depósitos',
    icon: 'Award',
    earnedAt: depositsAtLeast(100)
  },
  {
    id: 'deposits200',
    name: 'Duzentos e contando',
    description: 'Fez 200 depósitos',
    icon: 'Mountain',
    earnedAt: depositsAtLeast(200)
  },
  {
    id: 'deposits365',
    name: 'Um por dia',
    description: 'Fez 365 depósitos',
    icon: 'Sun',
    earnedAt: depositsAtLeast(365)
  },
  {
    id: 'streak26',
    name: 'Meio ano de constância',
    description: 'Guardou 26 semanas seguidas',
    icon: 'CalendarHeart',
    earnedAt: streakAtLeast(26)
  },
  {
    id: 'streak52',
    name: 'Um ano sem falhar',
    description: 'Guardou 52 semanas seguidas',
    icon: 'Crown',
    earnedAt: streakAtLeast(52)
  },
  {
    id: 'progress25',
    name: 'Um quarto do caminho',
    description: 'Chegou a 25% de um desafio',
    icon: 'Milestone',
    earnedAt: (_state, input) => progressEarnedAt(input, 25)
  },
  {
    id: 'progress50',
    name: 'Metade do caminho',
    description: 'Chegou à metade de um desafio',
    icon: 'Route',
    earnedAt: (_state, input) => progressEarnedAt(input, 50)
  },
  {
    id: 'progress75',
    name: 'Quase lá',
    description: 'Chegou a 75% de um desafio',
    icon: 'Flag',
    earnedAt: (_state, input) => progressEarnedAt(input, 75)
  },
  {
    id: 'boxes50',
    name: 'Caixinhas em série',
    description: 'Depositou 50 caixinhas',
    icon: 'LayoutGrid',
    earnedAt: typeDepositsAtLeast('boxes', 50)
  },
  {
    id: 'boxes100',
    name: 'Mestre das caixinhas',
    description: 'Depositou 100 caixinhas',
    icon: 'Grid2x2Check',
    earnedAt: typeDepositsAtLeast('boxes', 100)
  },
  {
    id: 'weeks26',
    name: 'Meio ano de semanas',
    description: 'Depositou 26 semanas do desafio',
    icon: 'CalendarRange',
    earnedAt: typeDepositsAtLeast('weeks52', 26)
  },
  {
    id: 'weeks52',
    name: 'Ano completo',
    description: 'Depositou 52 semanas do desafio',
    icon: 'CalendarCheck2',
    earnedAt: typeDepositsAtLeast('weeks52', 52)
  },
  {
    id: 'same-day5',
    name: 'Dia de mão cheia',
    description: 'Guardou 5 depósitos no mesmo dia',
    icon: 'HandCoins',
    earnedAt: sameDayAtLeast(5)
  },
  {
    id: 'on-time10',
    name: 'Pontualidade',
    description: 'Depositou 10 semanas dentro do prazo',
    icon: 'Timer',
    earnedAt: onTimeAtLeast(10)
  },
  {
    id: 'months3',
    name: 'Três meses guardando',
    description: 'Guardou em 3 meses diferentes',
    icon: 'CalendarDays',
    earnedAt: monthsAtLeast(3)
  },
  {
    id: 'months6',
    name: 'Meio ano presente',
    description: 'Guardou em 6 meses diferentes',
    icon: 'CalendarClock',
    earnedAt: monthsAtLeast(6)
  },
  {
    id: 'months12',
    name: 'Ano inteiro presente',
    description: 'Guardou em 12 meses diferentes',
    icon: 'Sparkles',
    earnedAt: monthsAtLeast(12)
  },
  {
    id: 'big-deposit',
    name: 'Depósito de respeito',
    description: 'Guardou R$ 500 de uma vez',
    icon: 'BanknoteArrowUp',
    earnedAt: (state) => state.done.find((d) => d.amountCents >= 50_000)?.completedAt ?? null
  },
  {
    id: 'complete2',
    name: 'Dose dupla',
    description: 'Completou dois desafios',
    icon: 'Trophy',
    earnedAt: (state) => state.completedChallengeDates[1] ?? null
  }
]

export const TOTAL_MEDALS = DEFINITIONS.length

export interface LockedMedal {
  name: string
  icon: string
}

export interface MedalsEvaluation {
  earned: EarnedMedal[]
  locked: LockedMedal[]
  secretCount: number
  total: number
  currentStreak: number
  bestStreak: number
}

/** Avalia as medalhas do estado real; das bloqueadas saem só nome e ícone. */
export function evaluateMedals(input: MedalInput, now = Date.now()): MedalsEvaluation {
  const state = buildState(input.challenges, input.deposits, now)
  const earned: EarnedMedal[] = []
  const locked: LockedMedal[] = []
  for (const definition of DEFINITIONS) {
    const earnedAt = definition.earnedAt(state, input)
    if (earnedAt !== null) {
      earned.push({
        id: definition.id,
        name: definition.name,
        description: definition.description,
        icon: definition.icon,
        earnedAt
      })
    } else {
      locked.push({ name: definition.name, icon: definition.icon })
    }
  }
  earned.sort((a, b) => a.earnedAt - b.earnedAt)
  return {
    earned,
    locked,
    secretCount: DEFINITIONS.length - earned.length,
    total: DEFINITIONS.length,
    currentStreak: state.currentStreak,
    bestStreak: state.bestStreak
  }
}

// Galeria: conquistadas com feito e data; bloqueadas só com nome e
// ícone (cinza na tela). Requisito e progresso nunca atravessam a API.
export function registerMedals(app: Hono<AppEnv>, rt: Runtime): void {
app.get('/api/medals', rt.requireUser, async (c) => {
  const { evaluation } = await rt.syncMedals(rt.db(c.env), c.get('user').id)
  const gallery: MedalsGallery = {
    ...rt.medalsSummary(evaluation),
    earned: evaluation.earned,
    locked: evaluation.locked
  }
  return c.json({ medals: gallery })
})
}
