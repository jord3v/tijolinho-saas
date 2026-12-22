<script setup lang="ts">
// Landing pública do Tijolinho SaaS como vitrine do produto: os
// widgets abaixo são as funcionalidades de verdade, com os mesmos
// componentes do app (ProgressBar, BoxItem com as cédulas reais,
// NoteGroup, MedalIcon) e seleção direta que funciona aqui mesmo,
// com dados de exemplo marcados. Branco + azul SaaS, terracota
// discreto da marca, ícones Lucide.
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowRight,
  Bell,
  BellRing,
  BrickWall,
  CalendarClock,
  Check,
  ChevronRight,
  Flame,
  LayoutGrid,
  Lock,
  Medal,
  MousePointerClick,
  ShieldCheck,
  Smartphone,
  X
} from 'lucide-vue-next'
import ProgressBar from '../components/ProgressBar.vue'
import BoxItem from '../components/BoxItem.vue'
import NoteGroup from '../components/NoteGroup.vue'
import MedalIcon from '../components/MedalIcon.vue'
import InstallInvite from '../components/InstallInvite.vue'
import { formatCents } from '../utils'
import type { ChallengeDeposit } from '@tijolinho/shared/types'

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
  { icon: 'Flame', name: 'Sequência acesa' }
]
const lockedMedals = ['Trophy', 'Vault', 'Mountain', 'Crown', 'Gem']

const notifications = [
  {
    icon: CalendarClock,
    title: 'Depósito de amanhã: R$ 30,00',
    body: 'Reserva 2027 · Semana 6 · sexta-feira',
    when: 'hoje, 9h'
  },
  {
    icon: Medal,
    title: 'Medalha desbloqueada',
    body: 'Você conquistou uma medalha secreta. Abra para ver qual foi.',
    when: 'ontem'
  },
  {
    icon: Flame,
    title: 'Sua sequência continua',
    body: 'Guarde nesta semana para manter a sequência de 5 semanas.',
    when: 'segunda'
  }
]
</script>

<template>
  <div class="min-h-screen bg-[var(--surface)] text-[var(--text)]">
    <header
      class="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur"
      style="padding-top: env(safe-area-inset-top, 0px)"
    >
      <div class="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2.5 md:px-6">
        <RouterLink
          to="/"
          class="inline-flex min-h-11 shrink-0 items-center gap-2 text-base font-bold text-[var(--text)] no-underline"
        >
          <span class="flex h-8 w-8 items-center justify-center rounded-lg" style="background: var(--brand-soft)">
            <BrickWall :size="20" class="text-[var(--brand)]" aria-hidden="true" />
          </span>
          Tijolinho
        </RouterLink>
        <nav class="ml-4 hidden items-center gap-1 text-sm font-medium lg:flex" aria-label="Seções">
          <a href="#desafios" class="rounded-lg px-3 py-2 text-[var(--dim)] no-underline hover:bg-[var(--bg)] hover:text-[var(--text)]">Desafios</a>
          <a href="#medalhas" class="rounded-lg px-3 py-2 text-[var(--dim)] no-underline hover:bg-[var(--bg)] hover:text-[var(--text)]">Medalhas</a>
          <a href="#celular" class="rounded-lg px-3 py-2 text-[var(--dim)] no-underline hover:bg-[var(--bg)] hover:text-[var(--text)]">No celular</a>
          <a href="#como-funciona" class="rounded-lg px-3 py-2 text-[var(--dim)] no-underline hover:bg-[var(--bg)] hover:text-[var(--text)]">Como funciona</a>
        </nav>
        <div class="ml-auto flex shrink-0 items-center gap-2">
          <RouterLink to="/login" class="btn-ghost-outline no-underline">Entrar</RouterLink>
          <RouterLink to="/cadastro" class="btn-primary-cfp no-underline">
            Criar conta<span class="hidden sm:inline">&nbsp;grátis</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <main>
      <!-- Hero com prévia fiel da Visão geral -->
      <section class="border-b border-[var(--border)]" style="background: var(--bg)">
        <div class="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 py-8 md:px-6 lg:grid-cols-2 lg:gap-12 lg:py-14">
          <div class="min-w-0">
            <p
              class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-[var(--brand)]"
              style="background: var(--brand-soft)"
            >
              <BrickWall :size="14" aria-hidden="true" />
              Desafios de economia
            </p>
            <h1 class="font-display mt-4 text-[1.9rem] leading-[1.15] font-bold break-words sm:text-5xl">
              Construa sua reserva, um tijolinho por vez.
            </h1>
            <p class="mt-3 max-w-lg leading-relaxed text-[var(--dim)] sm:text-lg">
              Desafios de 52 semanas e caixinhas com as cédulas reais do real para você guardar
              toda semana, sem planilha. O dinheiro fica no seu banco; aqui você organiza os
              depósitos e vê a reserva crescer.
            </p>
            <div class="mt-5 flex gap-2.5 [&>*]:flex-1 sm:[&>*]:flex-none">
              <RouterLink to="/cadastro" class="btn-primary-cfp min-h-12 px-5 text-base whitespace-nowrap no-underline">
                Criar conta grátis
                <ArrowRight :size="18" class="ml-2 shrink-0" aria-hidden="true" />
              </RouterLink>
              <a href="#desafios" class="btn-ghost-outline min-h-12 px-5 text-base whitespace-nowrap no-underline">
                Ver funcionando
              </a>
            </div>
            <ul class="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--dim)]">
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-[var(--income)]" aria-hidden="true" /> Grátis nesta fase
              </li>
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-[var(--income)]" aria-hidden="true" /> Sem cartão de crédito
              </li>
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-[var(--income)]" aria-hidden="true" /> Seu dinheiro fica no seu banco
              </li>
            </ul>
            <dl class="mt-7 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-5">
              <div>
                <dt class="text-xs text-[var(--dim)]">Desafio do ano</dt>
                <dd class="tnum mt-0.5 text-base font-bold whitespace-nowrap sm:text-lg">52 semanas</dd>
              </div>
              <div>
                <dt class="text-xs text-[var(--dim)]">Cédulas reais</dt>
                <dd class="tnum mt-0.5 text-base font-bold whitespace-nowrap sm:text-lg">R$ 2 a 200</dd>
              </div>
              <div>
                <dt class="text-xs text-[var(--dim)]">Medalhas secretas</dt>
                <dd class="tnum mt-0.5 text-base font-bold whitespace-nowrap sm:text-lg">42</dd>
              </div>
            </dl>
          </div>

          <!-- Prévia da Visão geral, igual à tela do app -->
          <div class="min-w-0" aria-label="Exemplo da Visão geral do Tijolinho">
            <div class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl shadow-slate-900/5">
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
                <div>
                  <p class="font-display text-lg leading-tight font-bold">Visão geral</p>
                  <p class="text-[13px] text-[var(--dim)]">Quanto você já guardou e o que pede sua atenção.</p>
                </div>
                <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p class="text-[13px] text-[var(--dim)]">Total guardado em desafios</p>
                  <p class="tnum mt-0.5 text-[1.7rem] leading-tight font-bold">R$ 1.377,00</p>
                  <div class="mt-3">
                    <ProgressBar :saved-cents="137700" :total-cents="300000" :done-count="24" :deposits-count="82" />
                  </div>
                  <div class="mt-3 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-3">
                    <div class="min-w-0">
                      <p class="text-xs text-[var(--dim)]">Meta total</p>
                      <p class="tnum text-sm font-semibold whitespace-nowrap">R$ 3.000,00</p>
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs text-[var(--dim)]">Falta guardar</p>
                      <p class="tnum text-sm font-semibold whitespace-nowrap">R$ 1.623,00</p>
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs text-[var(--dim)]">Progresso</p>
                      <p class="tnum text-sm font-semibold whitespace-nowrap text-[var(--accent)]">45,9%</p>
                    </div>
                  </div>
                </div>
                <div class="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style="background: var(--warn-soft); color: var(--warn)" aria-hidden="true">
                    <Medal :size="20" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold">9 de 42 medalhas · sequência de 5 semanas</span>
                    <span class="mt-0.5 block text-xs text-[var(--dim)]">Última: Primeira parede · 33 ainda por conquistar</span>
                  </span>
                  <Flame :size="18" class="shrink-0" style="color: var(--expense)" aria-hidden="true" />
                  <ChevronRight :size="18" class="shrink-0 text-[var(--dim)]" aria-hidden="true" />
                </div>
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
            <p class="mt-3 text-center text-xs text-[var(--dim)]">Exemplo da interface, com valores ilustrativos.</p>
          </div>
        </div>
      </section>

      <!-- Widgets interativos dos dois desafios -->
      <section id="desafios" class="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-10 md:px-6 lg:py-14">
        <div class="max-w-2xl">
          <h2 class="font-display text-2xl font-bold sm:text-3xl">Toque e veja como funciona</h2>
          <p class="mt-2 leading-relaxed text-[var(--dim)]">
            Estes são os widgets de verdade, com dados de exemplo. Toque nas semanas ou nas
            caixinhas para selecionar e depositar vários de uma vez — igual dentro do app, sem
            modo de seleção e sem formulário.
          </p>
        </div>

        <div class="mt-7 grid items-start gap-5 lg:grid-cols-2">
          <!-- Widget 52 semanas -->
          <article class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <div class="flex items-start gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style="background: var(--accent-soft); color: var(--accent)" aria-hidden="true">
                <CalendarClock :size="20" />
              </span>
              <div class="min-w-0 flex-1">
                <h3 class="font-display text-base font-bold">Desafio 52 semanas</h3>
                <p class="text-[13px] leading-snug text-[var(--dim)]">
                  Um valor por semana, crescendo até o fim do ano. Começando com R$ 5 e somando
                  R$ 5, a semana 52 é R$ 260 e o ano fecha em {{ formatCents(weeksYearTotal) }}.
                </p>
              </div>
              <span class="badge badge-muted shrink-0">Exemplo</span>
            </div>
            <div class="px-4 py-4 sm:px-5" style="background: var(--bg)">
              <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <div class="flex items-baseline justify-between gap-3">
                  <p class="text-sm font-semibold">Reserva 2027</p>
                  <p class="tnum text-xs text-[var(--dim)]">
                    {{ weeksDemo.doneCount.value }} de 52 semanas
                  </p>
                </div>
                <div class="mt-2.5">
                  <ProgressBar
                    :saved-cents="weeksDemo.saved.value"
                    :total-cents="weeksYearTotal"
                    :done-count="weeksDemo.doneCount.value"
                    :deposits-count="52"
                  />
                </div>
                <p class="mt-4 mb-2 text-xs font-semibold tracking-wide text-[var(--dim)] uppercase">
                  Primeiras 12 semanas
                </p>
                <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  <button
                    v-for="week in weeks"
                    :key="week.id"
                    type="button"
                    data-widget-item
                    :aria-pressed="weeksDemo.selected.value.includes(week.id)"
                    :aria-label="`Semana ${week.position}, ${formatCents(week.amountCents)}${week.completedAt !== null ? ', depositada' : ''}`"
                    class="relative min-h-16 rounded-[var(--radius)] border p-2 text-left transition"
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
                <p v-if="weeksDemo.selected.value.length > 0 && weeksDemo.message.value" class="sr-only" role="status">
                  {{ weeksDemo.message.value }}
                </p>
              </div>
            </div>
          </article>

          <!-- Widget Caixinhas -->
          <article class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <div class="flex items-start gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style="background: var(--brand-soft); color: var(--brand)" aria-hidden="true">
                <LayoutGrid :size="20" />
              </span>
              <div class="min-w-0 flex-1">
                <h3 class="font-display text-base font-bold">Caixinhas com cédulas reais</h3>
                <p class="text-[13px] leading-snug text-[var(--dim)]">
                  Uma grade de notas de R$ 2 a R$ 200, na ordem que você quiser guardar. Nota
                  depositada fica opaca, com o check verde.
                </p>
              </div>
              <span class="badge badge-muted shrink-0">Exemplo</span>
            </div>
            <div class="px-4 py-4 sm:px-5" style="background: var(--bg)">
              <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <div class="flex items-baseline justify-between gap-3">
                  <p class="text-sm font-semibold">Caixinhas da viagem</p>
                  <p class="tnum text-xs text-[var(--dim)]">
                    {{ boxesDemo.doneCount.value }} de {{ boxes.length }} caixinhas
                  </p>
                </div>
                <div class="mt-2.5">
                  <ProgressBar
                    :saved-cents="boxesDemo.saved.value"
                    :total-cents="boxesTotal"
                    :done-count="boxesDemo.doneCount.value"
                    :deposits-count="boxes.length"
                  />
                </div>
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
              <ul class="mt-3 grid gap-1.5 text-[13px] text-[var(--dim)] sm:grid-cols-2">
                <li class="flex items-center gap-1.5">
                  <Check :size="15" class="shrink-0 text-[var(--income)]" aria-hidden="true" />
                  Depositar e sacar em lote, com total na hora
                </li>
                <li class="flex items-center gap-1.5">
                  <Check :size="15" class="shrink-0 text-[var(--income)]" aria-hidden="true" />
                  Ocultar as depositadas para focar no que falta
                </li>
              </ul>
            </div>
          </article>
        </div>
      </section>

      <!-- Medalhas + notificações/celular -->
      <section class="border-y border-[var(--border)]" style="background: var(--bg)">
        <div class="mx-auto grid w-full max-w-6xl items-start gap-5 px-4 py-10 md:px-6 lg:grid-cols-2 lg:py-14">
          <article id="medalhas" class="scroll-mt-24 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <div class="flex items-start gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style="background: var(--warn-soft); color: var(--warn)" aria-hidden="true">
                <Medal :size="20" />
              </span>
              <div class="min-w-0 flex-1">
                <h2 class="font-display text-base font-bold">42 medalhas secretas</h2>
                <p class="text-[13px] leading-snug text-[var(--dim)]">
                  Você não sabe o que cada uma pede até conquistar. Sacar pode fechar uma medalha
                  de novo — a reserva é que manda.
                </p>
              </div>
              <span class="badge badge-muted shrink-0">Exemplo</span>
            </div>
            <div class="px-4 py-4 sm:px-5">
              <div class="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] p-3.5" style="background: var(--bg)">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style="background: var(--warn-soft); color: var(--warn)" aria-hidden="true">
                  <Medal :size="20" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-semibold">9 de 42 medalhas conquistadas</span>
                  <span class="block text-xs text-[var(--dim)]">Sequência atual de 5 semanas guardando</span>
                </span>
                <Flame :size="18" class="shrink-0" style="color: var(--expense)" aria-hidden="true" />
              </div>
              <ul class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <li
                  v-for="medal in earnedMedals"
                  :key="medal.name"
                  class="rounded-[var(--radius)] border border-[var(--border)] p-3 text-center"
                >
                  <span class="mx-auto flex h-11 w-11 items-center justify-center rounded-full" style="background: var(--warn-soft); color: var(--warn)" aria-hidden="true">
                    <MedalIcon :name="medal.icon" :size="22" />
                  </span>
                  <span class="mt-2 block text-xs leading-snug font-semibold">{{ medal.name }}</span>
                  <span class="mt-0.5 block text-[11px] font-medium text-[var(--income)]">Conquistada</span>
                </li>
                <li
                  v-for="icon in lockedMedals"
                  :key="icon"
                  class="rounded-[var(--radius)] border border-dashed border-[var(--border)] p-3 text-center"
                >
                  <span class="relative mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-2)] text-slate-400" aria-hidden="true">
                    <MedalIcon :name="icon" :size="22" />
                    <Lock :size="12" class="absolute -right-0.5 -bottom-0.5 rounded-full bg-[var(--surface)] p-px text-slate-400" />
                  </span>
                  <span class="mt-2 block text-xs leading-snug font-semibold text-[var(--dim)]">Medalha secreta</span>
                  <span class="mt-0.5 block text-[11px] text-[var(--dim)]">Ainda não conquistada</span>
                </li>
              </ul>
              <p class="mt-3 text-[13px] text-[var(--dim)]">
                No app, medalha bloqueada mostra só o ícone cinza: o requisito fica no servidor e
                só aparece quando você conquista.
              </p>
            </div>
          </article>

          <article id="celular" class="scroll-mt-24 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <div class="flex items-start gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style="background: var(--accent-soft); color: var(--accent)" aria-hidden="true">
                <Smartphone :size="20" />
              </span>
              <div class="min-w-0 flex-1">
                <h2 class="font-display text-base font-bold">Lembretes e app no celular</h2>
                <p class="text-[13px] leading-snug text-[var(--dim)]">
                  Instale na tela de início e receba aviso no dia do depósito e quando uma medalha
                  abrir. Sem instalar, a central de notificações guarda tudo.
                </p>
              </div>
              <span class="badge badge-muted shrink-0">Exemplo</span>
            </div>
            <div class="px-4 py-4 sm:px-5">
              <div class="flex items-center justify-between gap-3">
                <p class="flex items-center gap-2 text-sm font-semibold">
                  <BellRing :size="17" class="text-[var(--accent)]" aria-hidden="true" />
                  Notificações
                </p>
                <span class="badge badge-muted">2 não lidas</span>
              </div>
              <ul class="mt-3 divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)]">
                <li v-for="item in notifications" :key="item.title" class="flex gap-3 p-3.5">
                  <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style="background: var(--accent-soft); color: var(--accent)" aria-hidden="true">
                    <component :is="item.icon" :size="18" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="flex items-baseline justify-between gap-3">
                      <span class="text-sm font-semibold">{{ item.title }}</span>
                      <span class="shrink-0 text-[11px] text-[var(--dim)]">{{ item.when }}</span>
                    </span>
                    <span class="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">{{ item.body }}</span>
                  </span>
                </li>
              </ul>
              <ol class="mt-4 grid gap-2 text-[13px] sm:grid-cols-2">
                <li class="rounded-[var(--radius)] border border-[var(--border)] p-3" style="background: var(--bg)">
                  <strong class="block text-sm">iPhone (Safari)</strong>
                  <span class="text-[var(--dim)]">Compartilhar → Adicionar à Tela de Início, depois ative as notificações dentro do app.</span>
                </li>
                <li class="rounded-[var(--radius)] border border-[var(--border)] p-3" style="background: var(--bg)">
                  <strong class="block text-sm">Android (Chrome)</strong>
                  <span class="text-[var(--dim)]">Toque em Instalar quando o Tijolinho sugerir, ou no menu do navegador.</span>
                </li>
              </ol>
            </div>
          </article>
        </div>
      </section>

      <!-- Como funciona -->
      <section id="como-funciona" class="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-10 md:px-6 lg:py-14">
        <h2 class="font-display text-2xl font-bold sm:text-3xl">Como funciona</h2>
        <ol class="mt-6 grid gap-4 sm:grid-cols-3">
          <li class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <span class="tnum flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white" style="background: var(--accent)">1</span>
            <h3 class="font-display mt-3 font-bold">Crie sua conta e um desafio</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
              Escolha 52 semanas ou caixinhas, o valor de partida e o dia da semana do depósito.
              Leva menos de um minuto.
            </p>
          </li>
          <li class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <span class="tnum flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white" style="background: var(--accent)">2</span>
            <h3 class="font-display mt-3 font-bold">Guarde no seu banco</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
              Transfira o valor da semana para a sua poupança, caixinha do banco ou onde você já
              guarda. O Tijolinho não movimenta dinheiro.
            </p>
          </li>
          <li class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <span class="tnum flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white" style="background: var(--accent)">3</span>
            <h3 class="font-display mt-3 font-bold">Marque e veja crescer</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
              Toque na semana ou nas caixinhas, deposite em lote e acompanhe progresso, sequência
              e medalhas na Visão geral.
            </p>
          </li>
        </ol>

        <div class="mt-5 grid gap-4 rounded-2xl border border-[var(--border)] p-5 sm:grid-cols-[auto_1fr] sm:gap-5 sm:p-6" style="background: var(--bg)">
          <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--surface)]" style="color: var(--accent)" aria-hidden="true">
            <ShieldCheck :size="22" />
          </span>
          <div class="min-w-0">
            <h2 class="font-display text-lg font-bold">Sem letra miúda</h2>
            <ul class="mt-2 grid gap-x-8 gap-y-2 text-sm leading-relaxed text-[var(--dim)] md:grid-cols-2">
              <li><strong class="text-[var(--text)]">Não é banco</strong> e não guarda o seu dinheiro: ele fica na sua conta, rendendo onde você já guarda.</li>
              <li><strong class="text-[var(--text)]">Sem cartão</strong> para criar conta e sem cobrança nesta fase.</li>
              <li><strong class="text-[var(--text)]">Seus dados são seus:</strong> exporte tudo em JSON e exclua a conta quando quiser, em Ajustes.</li>
              <li><strong class="text-[var(--text)]">Só o necessário:</strong> nome, e-mail e os depósitos que você marca. Nada de extrato bancário.</li>
            </ul>
            <p class="mt-3 text-sm text-[var(--dim)]">
              Leia os
              <RouterLink to="/termos" class="font-semibold text-[var(--accent)]">Termos de Uso</RouterLink>
              e a
              <RouterLink to="/privacidade" class="font-semibold text-[var(--accent)]">Política de Privacidade</RouterLink>.
            </p>
          </div>
        </div>
      </section>

      <!-- CTA final -->
      <section class="border-t border-[var(--border)]" style="background: var(--accent-soft)">
        <div class="mx-auto flex w-full max-w-6xl flex-col items-start gap-5 px-4 py-10 md:px-6 lg:flex-row lg:items-center lg:justify-between lg:py-12">
          <div class="min-w-0">
            <h2 class="font-display text-2xl font-bold sm:text-3xl">Comece com o primeiro tijolinho</h2>
            <p class="mt-1.5 max-w-xl leading-relaxed text-[var(--dim)]">
              Crie a conta, monte o desafio do seu jeito e guarde o primeiro valor ainda hoje.
            </p>
          </div>
          <div class="flex w-full gap-2.5 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
            <RouterLink to="/cadastro" class="btn-primary-cfp min-h-12 px-5 text-base whitespace-nowrap no-underline">
              Criar conta grátis
              <ArrowRight :size="18" class="ml-2 shrink-0" aria-hidden="true" />
            </RouterLink>
            <RouterLink to="/login" class="btn-ghost-outline min-h-12 bg-[var(--surface)] px-5 text-base whitespace-nowrap no-underline">
              Entrar
            </RouterLink>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-[var(--border)]">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-[var(--dim)] md:flex-row md:items-center md:justify-between md:px-6">
        <p class="flex items-center gap-2 font-semibold text-[var(--text)]">
          <BrickWall :size="18" class="text-[var(--brand)]" aria-hidden="true" />
          Tijolinho
          <span class="font-normal text-[var(--dim)]">— construa sua reserva um depósito por vez.</span>
        </p>
        <nav class="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Rodapé">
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
