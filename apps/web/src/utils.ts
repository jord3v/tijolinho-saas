export function digits(value: string): string {
  return value.replace(/\D/g, '')
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatCents(cents: number): string {
  return currency.format(cents / 100)
}

// Máscara de valor em R$: digita só números, os dois últimos são os centavos.
// Limite de 7 dígitos = até R$ 99.999,99 digitados (o servidor valida o teto
// do valor inicial). O maxlength do input acompanha o texto mascarado.
export function maskMoney(value: string): string {
  const d = digits(value).slice(0, 7).replace(/^0+(?=\d)/, '')
  if (!d) return ''
  return formatCents(Number(d))
}

export function moneyToCents(value: string): number {
  const d = digits(value)
  return d ? Number(d) : 0
}

export function centsToMask(cents: number): string {
  return cents > 0 ? formatCents(cents) : ''
}

export const WEEKDAY_LABELS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado'
]

export function formatDateBr(value: string): string {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

export function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function focusFirstInvalid(): void {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.focus({ preventScroll: true })
    }
  })
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const MONTH_LABELS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
]

// Igual ao monthLabel do Controle Financeiro Pessoal: "Janeiro de 2027".
export function monthLabel(year: number, month: number): string {
  return `${MONTH_LABELS[month - 1] ?? ''} de ${year}`
}

// Composição de um valor em cédulas (mesma regra do Controle): notas
// maiores primeiro, resto em moedas.
export function noteBreakdown(
  cents: number,
  noteValues: readonly number[]
): { parts: { value: number; count: number }[]; totalNotes: number; remainder: number } {
  const denoms = [...noteValues].sort((a, b) => b - a)
  let rest = cents
  const parts: { value: number; count: number }[] = []
  for (const value of denoms) {
    const count = Math.floor(rest / value)
    if (count > 0) {
      parts.push({ value, count })
      rest -= count * value
    }
  }
  return { parts, totalNotes: parts.reduce((sum, part) => sum + part.count, 0), remainder: rest }
}
