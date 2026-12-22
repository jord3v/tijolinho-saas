<script setup lang="ts">
// Visão geral do Tijolinho, no padrão do Controle Financeiro Pessoal
// (título+subtítulo, cartões brancos, azul): total guardado, meta,
// próximo depósito, desafios ativos e depósitos recentes — tudo
// calculado dos dados reais do usuário via /api/overview.
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { CalendarClock, ChevronRight, Flame, Lock, Medal, BrickWall } from 'lucide-vue-next'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import { formatCents, formatDateBr, todayIso } from '../utils'
import type { ChallengeSummary, Overview } from '@tijolinho/shared/types'
import { DIFFICULTY_LABELS } from '@tijolinho/shared/challenge'
import ProgressBar from '../components/ProgressBar.vue'
import PageHeader from '../components/PageHeader.vue'
import { useAutoRefresh } from '../lib/auto-refresh'
import MedalIcon from '../components/MedalIcon.vue'
import DepositActivityGraph from '../components/DepositActivityGraph.vue'

const store = useAppStore()
const overview = ref<Overview | null>(null)
const loading = ref(true)
const today = todayIso()

const activeChallenges = computed(() =>
  (overview.value?.challenges ?? []).filter(
    (c) => c.depositsCount === 0 || c.completedCount < c.depositsCount
  )
)
const finishedCount = computed(
  () =>
    (overview.value?.challenges ?? []).filter(
      (c) => c.depositsCount > 0 && c.completedCount === c.depositsCount
    ).length
)
const next = computed(() => overview.value?.nextDeposit ?? null)
const nextLate = computed(
  () => next.value?.deposit.dueDate != null && next.value.deposit.dueDate < today
)

function challengeMeta(c: ChallengeSummary): string {
  if (c.type === 'weeks52') return `52 semanas · começa em ${formatDateBr(c.startDate ?? '')}`
  return `${c.depositCount ?? c.depositsCount} caixinhas · nível ${DIFFICULTY_LABELS[c.difficulty ?? 'medium']}`
}
function depositLabel(type: string, position: number): string {
  return type === 'weeks52' ? `Semana ${position}` : `Caixinha ${position}`
}
function recentDate(timestamp: number): string {
  const date = new Date(timestamp)
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${date.getFullYear()}`
}

async function load() {
  try {
    const data = await api<{ overview: Overview }>('/api/overview')
    overview.value = data.overview
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível carregar.', true)
  } finally {
    loading.value = false
  }
}
onMounted(load)
useAutoRefresh(load)
</script>

<template>
  <main class="page">
<PageHeader title="Visão geral" subtitle="Quanto você já guardou e o que pede sua atenção." />

    <section v-if="loading" aria-hidden="true" class="mt-4 space-y-4">
      <div class="skeleton" style="height: 10rem" />
      <div class="grid gap-3 lg:grid-cols-2">
        <div class="skeleton" style="height: 8rem" />
        <div class="skeleton" style="height: 8rem" />
      </div>
      <div class="skeleton" style="height: 8rem" />
    </section>

    <div
      v-else-if="overview && overview.challenges.length === 0"
      class="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center"
    >
      <span
        class="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
        style="background: var(--brand-soft); color: var(--brand)"
        aria-hidden="true"
      >
        <BrickWall :size="34" :stroke-width="1.8" />
      </span>
      <p class="font-display mt-4 font-semibold text-[var(--text)]">Nenhum desafio ainda</p>
      <p class="mx-auto mt-1 max-w-md text-sm text-[var(--dim)]">
        Crie seu primeiro desafio — 52 semanas ou caixinhas — e acompanhe aqui quanto você já
        guardou. O dinheiro fica no seu banco; cada depósito é um tijolinho na sua reserva.
      </p>
      <RouterLink to="/desafios/novo" class="btn-primary-cfp mt-4">Criar meu primeiro desafio</RouterLink>
    </div>

    <div v-else-if="overview" class="mt-3 space-y-3">
      <section class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
        <p class="text-[13px] text-[var(--dim)]">Total guardado em desafios</p>
        <p class="font-display tnum mt-0.5 text-[1.65rem] leading-tight font-bold text-[var(--text)] sm:text-3xl">
          {{ formatCents(overview.totalSavedCents) }}
        </p>
        <div class="mt-3">
          <ProgressBar
            :saved-cents="overview.totalSavedCents"
            :total-cents="overview.totalGoalCents"
            :done-count="overview.challenges.reduce((sum, c) => sum + c.completedCount, 0)"
            :deposits-count="overview.challenges.reduce((sum, c) => sum + c.depositsCount, 0)"
          />
        </div>
        <div class="mt-3 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-3">
          <div class="min-w-0">
            <p class="text-xs text-[var(--dim)]">Meta total</p>
            <p class="tnum text-[13px] font-semibold whitespace-nowrap text-[var(--text)] min-[420px]:text-[15px] sm:text-base">
              {{ formatCents(overview.totalGoalCents) }}
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-xs text-[var(--dim)]">Falta guardar</p>
            <p class="tnum text-[13px] font-semibold whitespace-nowrap text-[var(--text)] min-[420px]:text-[15px] sm:text-base">
              {{ formatCents(overview.remainingCents) }}
            </p>
          </div>
          <div class="min-w-0">
            <p class="text-xs text-[var(--dim)]">Progresso</p>
            <p class="tnum text-[13px] font-semibold whitespace-nowrap min-[420px]:text-[15px] sm:text-base" style="color: var(--accent)">
              {{ overview.progressPercent.toLocaleString('pt-BR') }}%
            </p>
          </div>
        </div>
      </section>

      <DepositActivityGraph :activity="overview.activity ?? []" />

      <RouterLink
        to="/medalhas"
        class="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-colors hover:bg-[var(--bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          style="background: var(--warn-soft); color: var(--warn)"
          aria-hidden="true"
        >
          <Medal :size="20" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-semibold text-[var(--text)]">
            {{ overview.medals.earnedCount }} de {{ overview.medals.total }} medalhas
            <template v-if="overview.medals.currentStreak > 0">
              · sequência de {{ overview.medals.currentStreak }}
              {{ overview.medals.currentStreak === 1 ? 'semana' : 'semanas' }}
            </template>
          </span>
          <span class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-snug text-[var(--dim)]">
            <template v-if="overview.medals.recent.length > 0">
              <span
                v-for="medal in overview.medals.recent"
                :key="medal.id"
                class="flex h-6 w-6 items-center justify-center rounded-full"
                style="background: var(--warn-soft); color: var(--warn)"
                :title="medal.name"
              >
                <MedalIcon :name="medal.icon" :size="13" />
              </span>
              <span class="min-w-0">
                Última: {{ overview.medals.recent[0].name }} ·
                {{ overview.medals.secretCount }} ainda por conquistar
              </span>
            </template>
            <template v-else>
              <Lock :size="13" aria-hidden="true" />
              Medalhas esperam pelos seus depósitos.
            </template>
          </span>
        </span>
        <Flame
          v-if="overview.medals.currentStreak > 0"
          :size="18"
          class="shrink-0"
          style="color: var(--expense)"
          aria-hidden="true"
        />
        <ChevronRight :size="18" class="shrink-0 text-[var(--dim)]" aria-hidden="true" />
      </RouterLink>

      <RouterLink
        v-if="next"
        :to="`/desafios/${next.challengeId}`"
        class="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-colors hover:bg-[var(--bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
          style="background: var(--brand-soft); color: var(--brand)"
          aria-hidden="true"
        >
          <CalendarClock :size="20" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-semibold text-[var(--text)]">
            Próximo depósito: {{ formatCents(next.deposit.amountCents) }}
          </span>
          <span class="block text-xs leading-snug break-words text-[var(--dim)]">
            {{ next.challengeName }} · {{ depositLabel(next.type, next.deposit.position) }}
            <template v-if="next.deposit.dueDate">
              · {{ formatDateBr(next.deposit.dueDate) }}
              <span v-if="nextLate" style="color: var(--warn)">· atrasado</span>
            </template>
            <template v-else>· sem data, quando você quiser</template>
          </span>
        </span>
        <ChevronRight :size="18" class="shrink-0 text-[var(--dim)]" aria-hidden="true" />
      </RouterLink>

      <section>
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="font-display text-base font-semibold text-[var(--text)]">Desafios ativos</h2>
          <span class="text-xs text-[var(--dim)]">
            {{ activeChallenges.length }}
            {{ activeChallenges.length === 1 ? 'ativo' : 'ativos' }}
            <template v-if="finishedCount > 0">· {{ finishedCount }} concluído{{ finishedCount === 1 ? '' : 's' }}</template>
          </span>
        </div>
        <p
          v-if="activeChallenges.length === 0"
          class="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-center text-sm text-[var(--dim)]"
        >
          Todos os desafios concluídos. Que tal começar outro?
        </p>
        <ul v-else class="mt-3 grid gap-3 lg:grid-cols-2">
          <li
            v-for="(challenge, index) in activeChallenges"
            :key="challenge.id"
            class="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4"
            :style="{ animationDelay: `${Math.min(index, 8) * 60}ms` }"
          >
            <p class="font-display min-w-0 font-semibold break-words text-[var(--text)]">
              {{ challenge.name }}
            </p>
            <p class="mt-0.5 text-xs break-words text-[var(--dim)]">{{ challengeMeta(challenge) }}</p>
            <div class="mt-3">
              <ProgressBar
                :saved-cents="challenge.savedCents"
                :total-cents="challenge.totalCents"
                :done-count="challenge.completedCount"
                :deposits-count="challenge.depositsCount"
              />
            </div>
            <div class="mt-3 flex items-center justify-end">
              <RouterLink :to="`/desafios/${challenge.id}`" class="btn-primary-cfp">Abrir</RouterLink>
            </div>
          </li>
        </ul>
      </section>

      <section
        v-if="overview.recentDeposits.length > 0"
        class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
      >
        <h2 class="font-display text-base font-semibold text-[var(--text)]">Depósitos recentes</h2>
        <ul class="mt-2">
          <li
            v-for="recent in overview.recentDeposits"
            :key="`${recent.challengeId}-${recent.position}-${recent.completedAt}`"
            class="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5 last:border-b-0"
          >
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium text-[var(--text)]">
                {{ recent.challengeName }}
              </span>
              <span class="block text-xs text-[var(--dim)]">
                {{ depositLabel(recent.type, recent.position) }} · {{ recentDate(recent.completedAt) }}
              </span>
            </span>
            <span class="tnum shrink-0 text-sm font-semibold" style="color: var(--income)">
              +{{ formatCents(recent.amountCents) }}
            </span>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>
