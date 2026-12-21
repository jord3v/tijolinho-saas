// Regras do desafio de 52 semanas, compartilhadas entre servidor e cliente.
// Valores sempre em centavos (inteiro). Datas sempre 'YYYY-MM-DD' (UTC, sem fuso).

export const WEEKS = 52
// 1 + 2 + ... + 52
export const WEEKS_MULTIPLIER = (WEEKS * (WEEKS + 1)) / 2 // 1378

export interface Weeks52Preview {
  firstWeekCents: number
  lastWeekCents: number
  totalCents: number
}

export function weeks52Preview(initialAmountCents: number): Weeks52Preview {
  return {
    firstWeekCents: initialAmountCents,
    lastWeekCents: initialAmountCents * WEEKS,
    totalCents: initialAmountCents * WEEKS_MULTIPLIER
  }
}

export function parseDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  // Rejeita datas impossíveis (ex.: 2027-02-30 vira 2027-03-02).
  if (date.toISOString().slice(0, 10) !== value) return null
  return date
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

// Primeira data de depósito: o primeiro dia da semana escolhido a partir da
// data de início (inclusive). weekday: 0 = domingo ... 6 = sábado.
export function firstDueDate(startDate: string, depositWeekday: number): string {
  const start = parseDate(startDate)
  if (!start) throw new Error('Data de início inválida.')
  const offset = (depositWeekday - start.getUTCDay() + 7) % 7
  return formatDate(addDays(start, offset))
}

export interface PlannedDeposit {
  weekNumber: number
  amountCents: number
  dueDate: string
}

export function planWeeks52(
  initialAmountCents: number,
  startDate: string,
  depositWeekday: number
): PlannedDeposit[] {
  const first = parseDate(firstDueDate(startDate, depositWeekday))
  if (!first) throw new Error('Data de início inválida.')
  return Array.from({ length: WEEKS }, (_, index) => {
    const weekNumber = index + 1
    return {
      weekNumber,
      amountCents: initialAmountCents * weekNumber,
      dueDate: formatDate(addDays(first, index * 7))
    }
  })
}

// ---------- Caixinhas (mesma lógica do Controle Financeiro Pessoal) ----------

export type ChallengeType = 'weeks52' | 'boxes'
export type Difficulty = 'easy' | 'medium' | 'hard'

/** Cédulas do real que as caixinhas podem sortear, em centavos. */
export const NOTE_VALUES_CENTS = [200, 500, 1000, 2000, 5000, 10000, 20000] as const

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Fácil',
  medium: 'Médio',
  hard: 'Difícil'
}

export const DIFFICULTY_DESCRIPTIONS: Record<Difficulty, string> = {
  easy: 'Notas menores aparecem bem mais.',
  medium: 'Notas menores aparecem um pouco mais.',
  hard: 'Todas as notas têm a mesma chance.'
}

/**
 * Sorteia o valor de uma caixinha. `notesAsc` em ordem crescente.
 * Fácil: notas menores bem mais prováveis (peso cai com o quadrado da
 * posição); médio: queda suave (linear); difícil: todas iguais.
 * Idêntico ao drawNoteCents do Controle Financeiro Pessoal.
 */
export function drawNoteCents(
  notesAsc: number[],
  difficulty: Difficulty,
  random: () => number = Math.random
): number {
  const n = notesAsc.length
  const weights = notesAsc.map((_, i) => {
    if (difficulty === 'hard') return 1
    const rankFromSmallest = n - i
    return difficulty === 'easy' ? rankFromSmallest * rankFromSmallest : rankFromSmallest
  })
  const total = weights.reduce((sum, w) => sum + w, 0)
  let r = random() * total
  for (let i = 0; i < n; i++) {
    r -= weights[i] ?? 0
    if (r <= 0) return notesAsc[i] ?? notesAsc[0] ?? 200
  }
  return notesAsc[n - 1] ?? 200
}

export function planBoxes(
  count: number,
  notesCents: number[],
  difficulty: Difficulty,
  random: () => number = Math.random
): { position: number; amountCents: number }[] {
  const notes = [...notesCents].sort((a, b) => a - b)
  return Array.from({ length: count }, (_, i) => ({
    position: i + 1,
    amountCents: drawNoteCents(notes, difficulty, random)
  }))
}

export function parseNotesCents(raw: string | null): number[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (v): v is number =>
        typeof v === 'number' && (NOTE_VALUES_CENTS as readonly number[]).includes(v)
    )
  } catch {
    return []
  }
}
