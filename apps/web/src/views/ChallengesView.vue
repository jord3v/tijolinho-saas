<script setup lang="ts">
// Lista de desafios igual à do Controle Financeiro Pessoal:
// cabeçalho título+subtítulo, abas 52 semanas | Caixinhas com
// contador (aba na URL, ?type=weeks|boxes), linha de resumo, estado
// vazio explicativo e cards em grade com Editar/Abrir. Rendimento
// (terceira aba de lá) entra na Parte 3.
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import { formatCents, formatDateBr } from '../utils'
import type { ChallengeSummary } from '@tijolinho/shared/types'
import { DIFFICULTY_LABELS, type ChallengeType } from '@tijolinho/shared/challenge'
import PageHeader from '../components/PageHeader.vue'
import PageSkeleton from '../components/PageSkeleton.vue'
import { useAutoRefresh } from '../lib/auto-refresh'
import ProgressBar from '../components/ProgressBar.vue'
import { BrickWall } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const store = useAppStore()
const challenges = ref<ChallengeSummary[]>([])
const loading = ref(true)
type ChallengeTab = 'weeks' | 'boxes'
const TABS: { id: ChallengeTab; label: string; type: ChallengeType }[] = [
  { id: 'weeks', label: '52 semanas', type: 'weeks52' },
  { id: 'boxes', label: 'Caixinhas', type: 'boxes' }
]
const activeTab = computed<ChallengeTab>(() => {
  const raw = route.query.type
  if (raw === 'weeks' || raw === 'boxes') return raw
  // Sem aba na URL: abre no tipo que já tem desafio (caixinhas
  // primeiro, como no Controle); sem nenhum, 52 semanas.
  if (challenges.value.some((c) => c.type === 'boxes')) return 'boxes'
  return 'weeks'
})
const activeType = computed<ChallengeType>(() =>
  activeTab.value === 'boxes' ? 'boxes' : 'weeks52'
)
const tabChallenges = computed(() =>
  challenges.value.filter((c) => c.type === activeType.value)
)
function tabCount(tab: ChallengeTab): number {
  const type = TABS.find((t) => t.id === tab)!.type
  return challenges.value.filter((c) => c.type === type).length
}
function selectTab(tab: ChallengeTab) {
  if (tab === activeTab.value && route.query.type === tab) return
  void router.push({ query: { ...route.query, type: tab } })
}
function openNew() {
  void router.push(`/desafios/novo?type=${activeTab.value}`)
}
function challengeMetaShort(c: ChallengeSummary): string {
  if (c.type === 'weeks52') return `52 semanas · começa em ${formatDateBr(c.startDate ?? '')}`
  return `${c.depositCount ?? c.depositsCount} caixinhas · nível ${DIFFICULTY_LABELS[c.difficulty ?? 'medium']}`
}


const savedTotal = computed(() =>
  tabChallenges.value.reduce((sum, challenge) => sum + challenge.savedCents, 0)
)

async function load() {
  try {
    const data = await api<{ challenges: ChallengeSummary[] }>('/api/challenges')
    challenges.value = data.challenges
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
    <PageHeader title="Desafios" subtitle="Guarde dinheiro com as 52 semanas ou com as caixinhas.">
      <template #actions>
        <button type="button" class="btn-primary-cfp" @click="openNew">Novo desafio</button>
      </template>
    </PageHeader>

    <div
      role="tablist"
      aria-label="Tipos de desafio"
      class="mt-3 flex min-w-0 flex-wrap gap-x-1 border-b border-[var(--border)]"
    >
      <button
        v-for="tab in TABS"
        :key="tab.id"
        type="button"
        role="tab"
        :aria-selected="activeTab === tab.id"
        class="-mb-px min-h-11 border-b-2 px-2 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors sm:px-3"
        :style="
          activeTab === tab.id
            ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
            : { borderColor: 'transparent', color: 'var(--dim)' }
        "
        @click="selectTab(tab.id)"
      >
        {{ tab.label }}
        <span
          class="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 align-middle text-[11px] leading-none font-bold"
          :style="
            activeTab === tab.id
              ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
              : { background: 'var(--surface-2)', color: 'var(--dim)' }
          "
        >
          {{ tabCount(tab.id) }}
        </span>
      </button>
    </div>

    <PageSkeleton v-if="loading" />

    <div v-else class="mt-4 space-y-4">
      <p class="text-sm text-[var(--dim)]">
        {{
          tabChallenges.length === 0
            ? activeTab === 'weeks'
              ? 'Nenhum desafio de 52 semanas ainda'
              : 'Nenhum desafio de caixinhas ainda'
            : `${tabChallenges.length} ${tabChallenges.length === 1 ? 'desafio' : 'desafios'} · ${formatCents(savedTotal)} guardados`
        }}
      </p>

      <div
        v-if="tabChallenges.length === 0"
        class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center"
      >
        <span
          class="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
          style="background: var(--brand-soft); color: var(--brand)"
          aria-hidden="true"
        >
          <BrickWall :size="34" :stroke-width="1.8" />
        </span>
        <p v-if="activeTab === 'weeks'" class="mx-auto mt-3 max-w-md text-sm text-[var(--dim)]">
          No desafio das <strong>52 semanas</strong>, você guarda um valor que cresce toda semana:
          na semana 1 guarda o valor inicial, na semana 2 o dobro, e assim por diante até a
          semana 52.
        </p>
        <p v-else class="mx-auto mt-3 max-w-md text-sm text-[var(--dim)]">
          No desafio das <strong>caixinhas</strong>, cada depósito tem o valor de uma cédula de
          real sorteada das notas que você escolher — é só tocar na caixinha para guardar.
        </p>
        <button type="button" class="btn-primary-cfp mt-4" @click="openNew">
          {{ activeTab === 'weeks' ? 'Criar desafio de 52 semanas' : 'Criar desafio de caixinhas' }}
        </button>
      </div>

      <ul v-else class="grid gap-3 lg:grid-cols-2">
        <li
          v-for="(challenge, index) in tabChallenges"
          :key="challenge.id"
          class="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
          :style="{ animationDelay: `${Math.min(index, 8) * 60}ms` }"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="font-display min-w-0 font-semibold break-words text-[var(--text)]">
              {{ challenge.name }}
            </p>
            <span
              v-if="challenge.depositsCount > 0 && challenge.completedCount === challenge.depositsCount"
              class="shrink-0 text-xs font-medium"
              :style="{ color: 'var(--income)' }"
            >
              Concluído
            </span>
          </div>
          <p class="mt-0.5 text-xs break-words text-[var(--dim)]">
            {{ challengeMetaShort(challenge) }}
          </p>
          <div class="mt-3">
            <ProgressBar
              :saved-cents="challenge.savedCents"
              :total-cents="challenge.totalCents"
              :done-count="challenge.completedCount"
              :deposits-count="challenge.depositsCount"
            />
          </div>
          <div class="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              class="-ml-2 inline-flex min-h-11 items-center px-2 text-sm font-medium text-[var(--accent)]"
              :aria-label="`Editar desafio ${challenge.name}`"
              @click="router.push(`/desafios/${challenge.id}/editar`)"
            >
              Editar
            </button>
            <RouterLink :to="`/desafios/${challenge.id}`" class="btn-primary-cfp">Abrir</RouterLink>
          </div>
        </li>
      </ul>
    </div>
 
  </main>
</template>
