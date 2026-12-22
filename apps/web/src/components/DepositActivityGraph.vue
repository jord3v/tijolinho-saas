<script setup lang="ts">
// Gráfico de atividade estilo GitHub, igual ao do Controle
// Financeiro Pessoal: grade de dias dos depósitos concluídos.
// Mede a largura disponível e sempre cabe sem scroll horizontal —
// no celular mostra só as semanas recentes que cabem, no desktop
// células maiores e até 12 meses. Tocar num dia mostra o detalhe.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { OverviewActivityDay } from '@tijolinho/shared/types'
import { formatCents, todayIso } from '../utils'

const props = defineProps<{ activity: OverviewActivityDay[] }>()

const root = ref<HTMLElement | null>(null)
const width = ref(0)
let observer: ResizeObserver | null = null
onMounted(() => {
  if (!root.value) return
  width.value = root.value.clientWidth
  observer = new ResizeObserver((entries) => {
    width.value = entries[0]?.contentRect.width ?? width.value
  })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

const WEEKDAY_LABELS = ['', 'seg', '', 'qua', '', 'sex', '']
const MONTH_LABELS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const LABEL_WIDTH = 26

// Célula maior no desktop, crescendo para preencher a largura com
// os 12 meses; no celular, o que couber de semanas.
const gap = 3
const cell = computed(() => {
  if (width.value < 720) return 12
  const fit = Math.floor((width.value - LABEL_WIDTH - 52 * gap) / 53)
  return Math.min(18, Math.max(13, fit))
})
const weeksShown = computed(() => {
  const available = Math.max(0, width.value - LABEL_WIDTH)
  const fit = Math.floor((available + gap) / (cell.value + gap))
  return Math.min(53, Math.max(8, fit))
})

function isoOf(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

interface DayCell {
  date: string
  count: number
  totalCents: number
  future: boolean
}

const byDate = computed(() => new Map(props.activity.map((day) => [day.date, day])))
const maxTotal = computed(() => Math.max(0, ...props.activity.map((day) => day.totalCents)))
const hasActivity = computed(() => props.activity.length > 0)

// Colunas = semanas (domingo no topo), terminando na semana atual.
const columns = computed<DayCell[][]>(() => {
  const today = new Date(`${todayIso()}T12:00:00`)
  const endSaturday = new Date(today)
  endSaturday.setDate(today.getDate() + (6 - today.getDay()))
  const start = new Date(endSaturday)
  start.setDate(endSaturday.getDate() - weeksShown.value * 7 + 1)
  const result: DayCell[][] = []
  for (let w = 0; w < weeksShown.value; w += 1) {
    const column: DayCell[] = []
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(start)
      date.setDate(start.getDate() + w * 7 + d)
      const iso = isoOf(date)
      const found = byDate.value.get(iso)
      column.push({
        date: iso,
        count: found?.count ?? 0,
        totalCents: found?.totalCents ?? 0,
        future: iso > todayIso()
      })
    }
    result.push(column)
  }
  return result
})

// Rótulo do mês sobre a primeira coluna em que ele aparece.
const monthLabels = computed(() => {
  const labels: { index: number; label: string }[] = []
  let lastMonth = -1
  columns.value.forEach((column, index) => {
    const month = Number(column[0]!.date.slice(5, 7)) - 1
    if (month !== lastMonth) {
      // Evita rótulos colados no começo da grade.
      if (index === 0 || index - (labels[labels.length - 1]?.index ?? -9) >= 3) {
        labels.push({ index, label: MONTH_LABELS[month]! })
      }
      lastMonth = month
    }
  })
  return labels
})

const periodLabel = computed(() =>
  weeksShown.value >= 52
    ? 'Últimos 12 meses'
    : `Últimas ${weeksShown.value} semanas`
)

function level(day: DayCell): number {
  if (day.count === 0 || maxTotal.value === 0) return 0
  const ratio = day.totalCents / maxTotal.value
  if (ratio >= 0.75) return 4
  if (ratio >= 0.45) return 3
  if (ratio >= 0.2) return 2
  return 1
}
const LEVEL_COLORS = [
  'var(--surface-2)',
  'color-mix(in srgb, var(--accent) 28%, white)',
  'color-mix(in srgb, var(--accent) 50%, white)',
  'color-mix(in srgb, var(--accent) 74%, white)',
  'var(--accent)'
]

const selected = ref<DayCell | null>(null)
function dayDetail(day: DayCell): string {
  const date = new Date(`${day.date}T12:00:00`)
  const label = date.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
  if (day.count === 0) return `${label} · nenhum depósito`
  return `${label} · ${day.count} ${day.count === 1 ? 'depósito' : 'depósitos'} · ${formatCents(day.totalCents)}`
}
</script>

<template>
  <section
    class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4"
    aria-label="Gráfico de depósitos por dia"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="font-display text-base font-semibold text-[var(--text)]">Seus depósitos</h2>
      <span class="text-xs text-[var(--dim)]">{{ periodLabel }}</span>
    </div>

    <div ref="root" class="mt-3 overflow-hidden">
      <!-- Rótulos dos meses -->
      <div class="relative h-4" :style="{ marginLeft: `${LABEL_WIDTH}px` }" aria-hidden="true">
        <span
          v-for="item in monthLabels"
          :key="item.index"
          class="absolute text-[10px] leading-none text-[var(--dim)]"
          :style="{ left: `${item.index * (cell + gap)}px` }"
        >
          {{ item.label }}
        </span>
      </div>
      <div class="flex" :style="{ gap: `${gap}px` }">
        <!-- Rótulos dos dias da semana -->
        <div
          class="flex shrink-0 flex-col"
          :style="{ width: `${LABEL_WIDTH - gap}px`, gap: `${gap}px` }"
          aria-hidden="true"
        >
          <span
            v-for="(label, index) in WEEKDAY_LABELS"
            :key="index"
            class="flex items-center text-[10px] leading-none text-[var(--dim)]"
            :style="{ height: `${cell}px` }"
          >
            {{ label }}
          </span>
        </div>
        <div
          v-for="(column, columnIndex) in columns"
          :key="columnIndex"
          class="flex shrink-0 flex-col"
          :style="{ gap: `${gap}px` }"
        >
          <button
            v-for="day in column"
            :key="day.date"
            type="button"
            class="block rounded-[3px] p-0 transition-transform focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
            :style="{
              width: `${cell}px`,
              height: `${cell}px`,
              background: day.future ? 'transparent' : LEVEL_COLORS[level(day)],
              boxShadow:
                selected?.date === day.date ? 'inset 0 0 0 2px var(--text)' : undefined
            }"
            :disabled="day.future"
            :aria-label="dayDetail(day)"
            :title="dayDetail(day)"
            @click="selected = day"
          />
        </div>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p class="min-h-5 text-[13px] text-[var(--dim)]" role="status">
        <template v-if="selected">{{ dayDetail(selected) }}</template>
        <template v-else-if="hasActivity">Toque num dia para ver o detalhe.</template>
        <template v-else>Nenhum depósito ainda — o gráfico acende quando você depositar.</template>
      </p>
      <p class="flex items-center gap-1 text-[10px] text-[var(--dim)]" aria-hidden="true">
        Menos
        <span
          v-for="color in LEVEL_COLORS"
          :key="color"
          class="inline-block h-[10px] w-[10px] rounded-[2px]"
          :style="{ background: color }"
        />
        Mais
      </p>
    </div>
  </section>
</template>

