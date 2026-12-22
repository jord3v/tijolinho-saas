<script setup lang="ts">
// Landing pública do Tijolinho SaaS: impacto com pouca informação
// (pedido do Jorge em 21/12/2026). Hero azul profundo com o produto
// como estrela, três seções com UM widget grande cada (52 semanas,
// Caixinhas, medalhas) e CTA final. Os widgets são os componentes
// reais do app, com seleção direta funcionando e dados de exemplo
// marcados. Sem depoimento, número de usuários ou avaliação.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowRight,
  Bell,
  BrickWall,
  CalendarClock,
  Check,
  ChevronRight,
  Flame,
  Lock,
  Medal,
  MousePointerClick,
  X
} from 'lucide-vue-next'
import ProgressBar from '../components/ProgressBar.vue'
import BoxItem from '../components/BoxItem.vue'
import NoteGroup from '../components/NoteGroup.vue'
import MedalIcon from '../components/MedalIcon.vue'
import DepositActivityGraph from '../components/DepositActivityGraph.vue'
import InstallInvite from '../components/InstallInvite.vue'
import { formatCents } from '../utils'
import type { ChallengeDeposit, OverviewActivityDay } from '@tijolinho/shared/types'

interface DemoItem {
  id: string
  position: number
  amountCents: number
  completedAt: number | null
}

// Seleção direta igual à do app: tocar numa pendente seleciona para
// depositar (azul), tocar numa depositada seleciona para sacar
// (vermelho); os dois tipos nunca se misturam na mesma seleção.
function useDemoSelection(items: DemoItem[]) {
  const selected = ref<string[]>([])
  const message = ref('')
  const selectedItems = computed(() => items.filter((i) => selected.value.includes(i.id)))
  const total = computed(() => selectedItems.value.reduce((sum, i) => sum + i.amountCents, 0))
  const kind = computed<'deposit' | 'withdraw' | null>(() => {
    if (selectedItems.value.length === 0) return null
    return selectedItems.value[0]!.completedAt !== null ? 'withdraw' : 'deposit'
  })
  const saved = computed(() =>
    items.filter((i) => i.completedAt !== null).reduce((sum, i) => sum + i.amountCents, 0)
  )
  const doneCount = computed(() => items.filter((i) => i.completedAt !== null).length)
  function toggle(item: DemoItem) {
    message.value = ''
    if (selected.value.includes(item.id)) {
      selected.value = selected.value.filter((id) => id !== item.id)
      return
    }
    const currentKind = kind.value
    const itemKind = item.completedAt !== null ? 'withdraw' : 'deposit'
    selected.value = currentKind && currentKind !== itemKind ? [item.id] : [...selected.value, item.id]
  }
  function apply() {
    const count = selectedItems.value.length
    const amount = formatCents(total.value)
    const verb = kind.value === 'withdraw' ? 'sacado' : 'depositado'
    for (const item of selectedItems.value) {
      item.completedAt = kind.value === 'withdraw' ? null : Date.now()
    }
    selected.value = []
    message.value =
      count === 1
        ? `${amount} ${verb} no exemplo.`
        : `${count} itens · ${amount} ${verb}s no exemplo.`
  }
  function clear() {
    selected.value = []
  }
  return { selected, message, total, kind, saved, doneCount, toggle, apply, clear }
}

// Widget 52 semanas: exemplo começando com R$ 5 e somando R$ 5 por
// semana (semana 52 = R$ 260, ano = R$ 6.890). Mostra as 12
// primeiras semanas, como o agrupamento por mês do app.
const weeks = ref<DemoItem[]>(
  Array.from({ length: 12 }, (_, i) => ({
    id: `week-${i + 1}`,
    position: i + 1,
    amountCents: (i + 1) * 500,
    completedAt: i < 5 ? Date.now() : null
  }))
)
const weeksDemo = useDemoSelection(weeks.value)
const weeksYearTotal = 689000

// Widget Caixinhas: cédulas reais via BoxItem, depositada opaca.
const boxValues = [5000, 2000, 10000, 1000, 500, 5000, 2000, 200, 10000, 1000, 2000, 5000]
const boxes = ref<ChallengeDeposit[]>(
  boxValues.map((amountCents, i) => ({
    id: `box-${i + 1}`,
    position: i + 1,
    amountCents,
    dueDate: null,
    completedAt: [0, 1, 3, 4, 7, 10].includes(i) ? Date.now() : null
  }))
)
const boxesDemo = useDemoSelection(boxes.value)
const boxesTotal = computed(() => boxes.value.reduce((sum, b) => sum + b.amountCents, 0))

const earnedMedals = [
  { icon: 'Sprout', name: 'Primeiro passo' },
  { icon: 'Flag', name: 'Primeira parede' },
  { icon: 'Flame', name: 'Sequência acesa' },
  { icon: 'BrickWall', name: 'Constância' }
]
const lockedMedals = ['Trophy', 'Vault', 'Mountain', 'Crown']

// Atividade de exemplo para o gráfico estilo GitHub do hero:
// depósitos semanais recentes, valores crescendo, uma semana pulada.
const exampleActivity: OverviewActivityDay[] = (() => {
  const days: OverviewActivityDay[] = []
  const today = new Date()
  for (let weeksAgo = 23; weeksAgo >= 0; weeksAgo -= 1) {
    if (weeksAgo === 9) continue
    const date = new Date(today)
    date.setDate(today.getDate() - weeksAgo * 7 - ((today.getDay() + 2) % 7))
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    days.push({ date: iso, count: weeksAgo % 5 === 0 ? 2 : 1, totalCents: (24 - weeksAgo) * 500 })
    if (weeksAgo % 2 === 0) {
      const extra = new Date(date)
      extra.setDate(date.getDate() + 2)
      const extraIso = `${extra.getFullYear()}-${String(extra.getMonth() + 1).padStart(2, '0')}-${String(extra.getDate()).padStart(2, '0')}`
      if (extra <= today) days.push({ date: extraIso, count: 1, totalCents: 3500 })
    }
    if (weeksAgo % 3 === 1) {
      const extra = new Date(date)
      extra.setDate(date.getDate() - 3)
      const extraIso = `${extra.getFullYear()}-${String(extra.getMonth() + 1).padStart(2, '0')}-${String(extra.getDate()).padStart(2, '0')}`
      days.push({ date: extraIso, count: 1, totalCents: 2500 })
    }
  }
  return days
})()

// Total do hero contando até o valor de exemplo, uma vez, ao abrir.
const heroTotal = ref(0)
const HERO_TOTAL_CENTS = 137700
let countFrame = 0
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    heroTotal.value = HERO_TOTAL_CENTS
    return
  }
  const start = performance.now()
  const tick = (now: number) => {
    const progress = Math.min(1, (now - start) / 1100)
    heroTotal.value = Math.round(HERO_TOTAL_CENTS * (1 - Math.pow(1 - progress, 3)))
    if (progress < 1) countFrame = requestAnimationFrame(tick)
  }
  countFrame = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(countFrame))

// Entrada suave das seções ao rolar, sem exagero.
const vReveal = {
  mounted(el: HTMLElement) {
    el.classList.add('reveal')
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.classList.add('revealed')
            observer.disconnect()
          }
        }
      },
      { threshold: 0.12 }
    )
    observer.observe(el)
  }
}
</script>

<template>
  <div class="min-h-dvh bg-[var(--surface)] text-[var(--text)]">
    <!-- Hero azul profundo: o produto é a estrela -->
    <div class="hero-bg relative overflow-hidden text-white">
      <header
        class="sticky top-0 z-40 border-b border-white/10 bg-[#0a1c44]/85 backdrop-blur"
        style="padding-top: env(safe-area-inset-top, 0px)"
      >
        <div class="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2.5 md:px-6">
          <RouterLink
            to="/"
            class="inline-flex min-h-11 shrink-0 items-center gap-2 text-base font-bold text-white no-underline"
          >
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
              <BrickWall :size="20" class="text-orange-300" aria-hidden="true" />
            </span>
            Tijolinho
          </RouterLink>
          <div class="ml-auto flex shrink-0 items-center gap-2">
            <RouterLink
              to="/login"
              class="inline-flex min-h-11 items-center rounded-lg px-3.5 font-semibold text-white no-underline transition hover:bg-white/10"
            >
              Entrar
            </RouterLink>
            <RouterLink
              to="/cadastro"
              class="inline-flex min-h-11 items-center rounded-lg bg-white px-4 font-semibold whitespace-nowrap text-[#0a1c44] no-underline shadow-lg shadow-black/20 transition hover:bg-blue-50"
            >
              Começar agora
            </RouterLink>
          </div>
        </div>
      </header>

      <section class="relative mx-auto w-full max-w-6xl px-4 pt-10 pb-12 md:px-6 lg:pt-16 lg:pb-16">
        <div class="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div class="min-w-0">
            <p
              class="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-blue-100"
            >
              <BrickWall :size="14" class="text-orange-300" aria-hidden="true" />
              52 SEMANAS · CAIXINHAS · 42 MEDALHAS
            </p>
            <h1
              class="font-display mt-5 text-[2.55rem] leading-[1.02] font-bold tracking-tight break-words sm:text-6xl lg:text-[4.2rem]"
            >
              Sua reserva de 2027 começa com um
              <span class="text-orange-300">tijolinho</span>.
            </h1>
            <p class="mt-4 max-w-md text-lg leading-relaxed text-blue-100">
              Guarde um valor toda semana, marque no app e veja a parede subir.
            </p>
            <div class="mt-7 flex gap-2.5 [&>*]:flex-1 sm:[&>*]:flex-none">
              <RouterLink
                to="/cadastro"
                class="inline-flex min-h-14 items-center justify-center rounded-xl bg-white px-6 text-base font-bold whitespace-nowrap text-[#0a1c44] no-underline shadow-xl shadow-black/25 transition hover:-translate-y-0.5 hover:bg-blue-50"
              >
                Começar agora
                <ArrowRight :size="19" class="ml-2 shrink-0" aria-hidden="true" />
              </RouterLink>
              <RouterLink
                to="/login"
                class="inline-flex min-h-14 items-center justify-center rounded-xl border border-white/30 bg-white/5 px-6 text-base font-semibold whitespace-nowrap text-white no-underline transition hover:bg-white/15"
              >
                Entrar
              </RouterLink>
            </div>
            <ul class="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-blue-100">
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-emerald-300" aria-hidden="true" /> Grátis
              </li>
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-emerald-300" aria-hidden="true" /> Sem cartão
              </li>
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-emerald-300" aria-hidden="true" /> O dinheiro fica no seu banco
              </li>
            </ul>
          </div>

          <!-- Prévia grande e fiel da Visão geral -->
          <div class="relative min-w-0 pt-12 pb-5" aria-label="Exemplo da Visão geral do Tijolinho">
            <div
              class="hero-card overflow-hidden rounded-3xl border border-white/20 bg-[var(--surface)] text-[var(--text)] shadow-2xl shadow-black/40"
            >
              <div class="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2.5">
                <span class="flex h-7 w-7 items-center justify-center rounded-lg" style="background: var(--brand-soft)">
                  <BrickWall :size="17" class="text-[var(--brand)]" aria-hidden="true" />
                </span>
                <span class="text-sm font-bold">Tijolinho</span>
                <span class="badge badge-muted ml-1">Exemplo</span>
                <span class="relative ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-[var(--dim)]" aria-hidden="true">
                  <Bell :size="19" />
                  <span class="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[9px] font-bold text-white" style="background: var(--expense)">2</span>
                </span>
                <span class="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-[var(--accent)]" style="background: var(--brand-soft)" aria-hidden="true">JM</span>
              </div>
              <div class="space-y-3 px-4 py-4" style="background: var(--bg)">
                <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p class="text-[13px] text-[var(--dim)]">Total guardado em desafios</p>
                  <p class="tnum mt-0.5 text-[2rem] leading-tight font-bold">{{ formatCents(heroTotal) }}</p>
                  <div class="mt-2.5">
                    <ProgressBar :saved-cents="137700" :total-cents="300000" :done-count="24" :deposits-count="82" />
                  </div>
                  <div class="mt-3 flex items-baseline justify-between gap-3 border-t border-[var(--border)] pt-3 text-sm">
                    <span class="text-[var(--dim)]">Meta <strong class="tnum text-[var(--text)]">R$ 3.000,00</strong></span>
                    <span class="tnum font-bold text-[var(--accent)]">45,9%</span>
                  </div>
                </div>
                <DepositActivityGraph :activity="exampleActivity" />
                <div class="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style="background: var(--brand-soft); color: var(--brand)" aria-hidden="true">
                    <CalendarClock :size="20" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold">Próximo depósito: R$ 90,00</span>
                    <span class="block text-xs text-[var(--dim)]">Reserva 2027 · Semana 18 · sexta-feira</span>
                  </span>
                  <ChevronRight :size="18" class="shrink-0 text-[var(--dim)]" aria-hidden="true" />
                </div>
              </div>
            </div>
            <div
              class="absolute top-1 -left-1 z-10 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[var(--text)] shadow-xl shadow-black/30 sm:-left-5"
              aria-hidden="true"
            >
              <span class="flex h-8 w-8 items-center justify-center rounded-full" style="background: var(--warn-soft); color: var(--warn)">
                <Medal :size="17" />
              </span>
              <span class="text-xs leading-tight font-bold">Medalha desbloqueada<br /><span class="font-medium text-[var(--dim)]">Primeira parede</span></span>
            </div>
            <div
              class="absolute -right-1 bottom-0 z-10 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[var(--text)] shadow-xl shadow-black/30 sm:-right-4"
              aria-hidden="true"
            >
              <Flame :size="18" style="color: var(--expense)" />
              <span class="text-xs leading-tight font-bold">5 semanas seguidas<br /><span class="font-medium text-[var(--dim)]">guardando sem falhar</span></span>
            </div>
          </div>
        </div>

        <dl class="mt-14 grid grid-cols-3 gap-3 border-t border-white/15 pt-7 lg:mt-16">
          <div class="min-w-0">
            <dd class="tnum text-[1.35rem] font-bold whitespace-nowrap sm:text-4xl">52</dd>
            <dt class="mt-1 text-xs text-blue-200 sm:text-sm">semanas de desafio</dt>
          </div>
          <div class="min-w-0">
            <dd class="tnum text-[1.35rem] font-bold whitespace-nowrap sm:text-4xl">R$ 6.890</dd>
            <dt class="mt-1 text-xs text-blue-200 sm:text-sm">começando com R$ 5 por semana</dt>
          </div>
          <div class="min-w-0">
            <dd class="tnum text-[1.35rem] font-bold whitespace-nowrap sm:text-4xl">42</dd>
            <dt class="mt-1 text-xs text-blue-200 sm:text-sm">medalhas secretas</dt>
          </div>
        </dl>
      </section>
    </div>

    <main>
      <!-- 52 semanas -->
      <section id="desafios" v-reveal class="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 md:px-6 lg:py-20">
        <div class="grid items-center gap-8 lg:grid-cols-[1fr_1.25fr] lg:gap-14">
          <div class="min-w-0">
            <p class="text-xs font-bold tracking-[0.14em] text-[var(--accent)]">DESAFIO 52 SEMANAS</p>
            <h2 class="font-display mt-3 text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
              R$ 5 hoje.<br />R$ 6.890 no fim do ano.
            </h2>
            <p class="mt-3 max-w-md text-lg leading-relaxed text-[var(--dim)]">
              Um valor por semana, crescendo aos poucos. Toque nas semanas e deposite várias de
              uma vez — testa aqui mesmo.
            </p>
          </div>
          <article class="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl shadow-slate-900/8">
            <div class="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
              <p class="min-w-0 flex-1 text-sm font-bold">Reserva 2027</p>
              <p class="tnum shrink-0 text-xs text-[var(--dim)]">{{ weeksDemo.doneCount.value }} de 52 semanas</p>
              <span class="badge badge-muted shrink-0">Exemplo</span>
            </div>
            <div class="px-4 py-4 sm:px-5" style="background: var(--bg)">
              <ProgressBar
                :saved-cents="weeksDemo.saved.value"
                :total-cents="weeksYearTotal"
                :done-count="weeksDemo.doneCount.value"
                :deposits-count="52"
              />
              <div class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                <button
                  v-for="week in weeks"
                  :key="week.id"
                  type="button"
                  data-widget-item
                  :aria-pressed="weeksDemo.selected.value.includes(week.id)"
                  :aria-label="`Semana ${week.position}, ${formatCents(week.amountCents)}${week.completedAt !== null ? ', depositada' : ''}`"
                  class="relative min-h-16 rounded-[var(--radius)] border p-2 text-left transition hover:-translate-y-0.5"
                  :class="
                    weeksDemo.selected.value.includes(week.id)
                      ? week.completedAt !== null
                        ? 'border-[var(--expense)] bg-[var(--expense-soft)] ring-2 ring-[var(--expense)]/30'
                        : 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/30'
                      : week.completedAt !== null
                        ? 'border-[var(--income)]/40 bg-[var(--income-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                  "
                  @click="weeksDemo.toggle(week)"
                >
                  <span class="flex items-center justify-between gap-1">
                    <span class="text-[11px] font-semibold text-[var(--dim)]">Sem. {{ week.position }}</span>
                    <Check
                      v-if="week.completedAt !== null && !weeksDemo.selected.value.includes(week.id)"
                      :size="14"
                      class="text-[var(--income)]"
                      aria-hidden="true"
                    />
                    <X
                      v-else-if="week.completedAt !== null"
                      :size="14"
                      class="text-[var(--expense)]"
                      aria-hidden="true"
                    />
                  </span>
                  <span class="tnum block text-sm font-bold">{{ formatCents(week.amountCents) }}</span>
                  <NoteGroup :cents="week.amountCents" static />
                </button>
              </div>
              <div
                v-if="weeksDemo.selected.value.length > 0"
                data-widget-bar
                class="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 shadow-md"
              >
                <p class="tnum min-w-0 flex-1 basis-full text-sm sm:basis-auto">
                  <strong>{{ weeksDemo.selected.value.length }}</strong>
                  {{ weeksDemo.selected.value.length === 1 ? 'semana' : 'semanas' }} ·
                  <strong>{{ formatCents(weeksDemo.total.value) }}</strong>
                </p>
                <button type="button" class="btn-ghost-outline min-h-11 flex-1 px-3 sm:flex-none" @click="weeksDemo.clear()">
                  Cancelar
                </button>
                <button
                  type="button"
                  class="min-h-11 flex-1 rounded-[var(--radius)] px-4 text-sm font-semibold text-white sm:flex-none"
                  :style="{ background: weeksDemo.kind.value === 'withdraw' ? 'var(--expense)' : 'var(--accent)' }"
                  @click="weeksDemo.apply()"
                >
                  {{ weeksDemo.kind.value === 'withdraw' ? 'Sacar' : 'Depositar' }}
                </button>
              </div>
              <p v-else class="mt-3 flex items-center gap-1.5 text-[13px] text-[var(--dim)]" role="status">
                <MousePointerClick :size="15" aria-hidden="true" />
                {{ weeksDemo.message.value || 'Toque numa semana para selecionar. Toque numa depositada para sacar.' }}
              </p>
            </div>
          </article>
        </div>
      </section>

      <!-- Caixinhas -->
      <section v-reveal class="border-y border-[var(--border)]" style="background: var(--bg)">
        <div class="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 py-14 md:px-6 lg:grid-cols-[1.25fr_1fr] lg:gap-14 lg:py-20">
          <article class="order-2 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl shadow-slate-900/8 lg:order-1">
            <div class="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
              <p class="min-w-0 flex-1 text-sm font-bold">Caixinhas da viagem</p>
              <p class="tnum shrink-0 text-xs text-[var(--dim)]">
                {{ boxesDemo.doneCount.value }} de {{ boxes.length }} caixinhas
              </p>
              <span class="badge badge-muted shrink-0">Exemplo</span>
            </div>
            <div class="px-4 py-4 sm:px-5" style="background: var(--bg)">
              <ProgressBar
                :saved-cents="boxesDemo.saved.value"
                :total-cents="boxesTotal"
                :done-count="boxesDemo.doneCount.value"
                :deposits-count="boxes.length"
              />
              <div class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                <BoxItem
                  v-for="box in boxes"
                  :key="box.id"
                  :deposit="box"
                  :selected="boxesDemo.selected.value.includes(box.id)"
                  :just-done="false"
                  data-widget-item
                  @toggle-select="boxesDemo.toggle(box)"
                />
              </div>
              <div
                v-if="boxesDemo.selected.value.length > 0"
                data-widget-bar
                class="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 shadow-md"
              >
                <p class="tnum min-w-0 flex-1 basis-full text-sm sm:basis-auto">
                  <strong>{{ boxesDemo.selected.value.length }}</strong>
                  {{ boxesDemo.selected.value.length === 1 ? 'caixinha' : 'caixinhas' }} ·
                  <strong>{{ formatCents(boxesDemo.total.value) }}</strong>
                </p>
                <button type="button" class="btn-ghost-outline min-h-11 flex-1 px-3 sm:flex-none" @click="boxesDemo.clear()">
                  Cancelar
                </button>
                <button
                  type="button"
                  class="min-h-11 flex-1 rounded-[var(--radius)] px-4 text-sm font-semibold text-white sm:flex-none"
                  :style="{ background: boxesDemo.kind.value === 'withdraw' ? 'var(--expense)' : 'var(--accent)' }"
                  @click="boxesDemo.apply()"
                >
                  {{ boxesDemo.kind.value === 'withdraw' ? 'Sacar' : 'Depositar' }}
                </button>
              </div>
              <p v-else class="mt-3 flex items-center gap-1.5 text-[13px] text-[var(--dim)]" role="status">
                <MousePointerClick :size="15" aria-hidden="true" />
                {{ boxesDemo.message.value || 'Toque nas notas para selecionar várias e depositar de uma vez.' }}
              </p>
            </div>
          </article>
          <div class="order-1 min-w-0 lg:order-2">
            <p class="text-xs font-bold tracking-[0.14em] text-[var(--brand)]">CAIXINHAS</p>
            <h2 class="font-display mt-3 text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
              Notas de verdade.<br />Uma caixinha por vez.
            </h2>
            <p class="mt-3 max-w-md text-lg leading-relaxed text-[var(--dim)]">
              Cédulas de R$ 2 a R$ 200 na ordem que você quiser. Guardou, a nota fica opaca com o
              check verde.
            </p>
          </div>
        </div>
      </section>

      <!-- Medalhas -->
      <section id="medalhas" v-reveal class="hero-bg relative overflow-hidden text-white">
        <div class="relative mx-auto w-full max-w-6xl px-4 py-14 md:px-6 lg:py-20">
          <div class="max-w-2xl">
            <p class="text-xs font-bold tracking-[0.14em] text-orange-300">MEDALHAS SECRETAS</p>
            <h2 class="font-display mt-3 text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
              42 medalhas.<br />Nenhuma revelada.
            </h2>
            <p class="mt-3 text-lg leading-relaxed text-blue-100">
              Você só descobre o que cada uma pede quando conquista. Sacar pode fechar uma de
              novo — a reserva é que manda.
            </p>
          </div>
          <ul class="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <li
              v-for="medal in earnedMedals"
              :key="medal.name"
              class="rounded-3xl border border-white/15 bg-white/8 p-5 text-center backdrop-blur transition hover:-translate-y-1 hover:bg-white/12"
            >
              <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-full" style="background: var(--warn-soft); color: var(--warn)" aria-hidden="true">
                <MedalIcon :name="medal.icon" :size="28" />
              </span>
              <span class="mt-3 block text-sm leading-snug font-bold">{{ medal.name }}</span>
              <span class="mt-1 block text-xs font-semibold text-emerald-300">Conquistada</span>
            </li>
            <li
              v-for="icon in lockedMedals"
              :key="icon"
              class="rounded-3xl border border-dashed border-white/20 bg-white/4 p-5 text-center transition hover:-translate-y-1"
            >
              <span class="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-blue-200/70" aria-hidden="true">
                <MedalIcon :name="icon" :size="28" />
                <Lock :size="14" class="absolute -right-0.5 -bottom-0.5 rounded-full bg-[#12306e] p-0.5 text-blue-100" />
              </span>
              <span class="mt-3 block text-sm leading-snug font-bold text-blue-100">Medalha secreta</span>
              <span class="mt-1 block text-xs text-blue-200/80">Ainda não conquistada</span>
            </li>
          </ul>
          <p class="mt-5 text-xs text-blue-200/80">Exemplo — no app, o requisito fica no servidor.</p>
        </div>
      </section>

      <!-- CTA final -->
      <section v-reveal class="mx-auto w-full max-w-6xl px-4 py-14 text-center md:px-6 lg:py-20">
        <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl" style="background: var(--brand-soft)" aria-hidden="true">
          <BrickWall :size="30" class="text-[var(--brand)]" />
        </span>
        <h2 class="font-display mx-auto mt-5 max-w-2xl text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
          Coloque o primeiro tijolinho hoje.
        </h2>
        <p class="mx-auto mt-3 max-w-xl text-lg leading-relaxed text-[var(--dim)]">
          Crie a conta, monte o desafio do seu jeito e guarde o primeiro valor ainda hoje.
        </p>
        <div class="mx-auto mt-7 flex max-w-md gap-2.5 [&>*]:flex-1 sm:[&>*]:flex-none sm:justify-center">
          <RouterLink
            to="/cadastro"
            class="btn-primary-cfp min-h-14 rounded-xl px-6 text-base font-bold whitespace-nowrap no-underline shadow-xl shadow-blue-600/25 transition hover:-translate-y-0.5"
          >
            Começar agora
            <ArrowRight :size="19" class="ml-2 shrink-0" aria-hidden="true" />
          </RouterLink>
          <RouterLink to="/login" class="btn-ghost-outline min-h-14 rounded-xl px-6 text-base whitespace-nowrap no-underline">
            Entrar
          </RouterLink>
        </div>
        <p class="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-[var(--dim)]">
          O Tijolinho não é banco e não guarda o seu dinheiro — ele fica na sua conta, onde você
          já guarda. Leia os
          <RouterLink to="/termos" class="font-semibold text-[var(--accent)]">Termos</RouterLink>
          e a
          <RouterLink to="/privacidade" class="font-semibold text-[var(--accent)]">Privacidade</RouterLink>.
        </p>
      </section>
    </main>

    <footer class="border-t border-[var(--border)]">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-[var(--dim)] md:flex-row md:items-center md:justify-between md:px-6">
        <p class="flex items-center gap-2 font-semibold text-[var(--text)]">
          <BrickWall :size="18" class="text-[var(--brand)]" aria-hidden="true" />
          Tijolinho
          <span class="font-normal text-[var(--dim)]">— um depósito por vez.</span>
        </p>
        <nav class="flex flex-wrap items-center gap-x-4" aria-label="Rodapé">
          <RouterLink to="/termos" class="inline-flex min-h-11 items-center text-[var(--dim)] no-underline hover:text-[var(--text)]">Termos</RouterLink>
          <RouterLink to="/privacidade" class="inline-flex min-h-11 items-center text-[var(--dim)] no-underline hover:text-[var(--text)]">Privacidade</RouterLink>
          <RouterLink to="/login" class="inline-flex min-h-11 items-center text-[var(--dim)] no-underline hover:text-[var(--text)]">Entrar</RouterLink>
          <RouterLink to="/cadastro" class="inline-flex min-h-11 items-center font-semibold text-[var(--accent)] no-underline">Criar conta</RouterLink>
        </nav>
      </div>
    </footer>

    <InstallInvite public />
  </div>
</template>

<style scoped>
/* Azul profundo com padrão de tijolinhos discreto em CSS puro e
   brilho terracota da marca — presença sem virar enfeite. */
.hero-bg {
  background:
    radial-gradient(42rem 26rem at 88% -10%, rgb(194 65 12 / 0.32), transparent 62%),
    radial-gradient(50rem 32rem at -12% 108%, rgb(56 189 248 / 0.28), transparent 60%),
    linear-gradient(155deg, #081737 0%, #0d2a66 46%, #1d4ed8 100%);
}
.hero-bg::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(rgb(255 255 255 / 0.035) 1px, transparent 1px),
    linear-gradient(90deg, rgb(255 255 255 / 0.035) 1px, transparent 1px),
    linear-gradient(90deg, rgb(255 255 255 / 0.035) 1px, transparent 1px);
  background-size:
    64px 30px,
    64px 30px,
    64px 60px;
  background-position:
    0 0,
    0 0,
    32px 30px;
  mask-image: linear-gradient(180deg, black 55%, transparent 96%);
}
.hero-card {
  transition: transform 0.35s ease;
}
@media (min-width: 1024px) {
  .hero-card {
    transform: rotate(1.2deg);
  }
  .hero-card:hover {
    transform: rotate(0deg) translateY(-4px);
  }
}
.reveal {
  opacity: 0;
  transform: translateY(22px);
  transition:
    opacity 0.55s ease,
    transform 0.55s cubic-bezier(0.22, 0.9, 0.32, 1);
}
.reveal.revealed {
  opacity: 1;
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  .reveal {
    opacity: 1;
    transform: none;
    transition: none;
  }
  .hero-card {
    transform: none;
  }
}
</style>
