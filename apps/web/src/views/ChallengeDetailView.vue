<script setup lang="ts">
// Detalhe do desafio igual ao do Controle Financeiro Pessoal:
// "Todos os desafios", cartão de cabeçalho com progresso; 52 semanas
// agrupadas por mês com composição em cédulas e "atrasado";
// caixinhas em grade de notas com ocultar as depositadas. Ao
// confirmar o depósito, só o toast padrão de baixo (o Jorge pediu
// para remover o cartão de celebração do centro da tela).
// Seleção direta (sugestão do Jorge): sem botão "Selecionar" nem
// modo separado — tocar numa semana/caixinha pendente já seleciona
// e faz a barra fixa de baixo aparecer (quantidade, total,
// Cancelar, Depositar); tocar em outras soma à seleção, tocar de
// novo deseleciona. Depositar abre o modal, para 1 ou vários.
// Sacar em massa, no mesmo espírito: tocar numa já depositada
// seleciona para sacar (vermelho) e a barra mostra Sacar,
// que abre o modal de confirmação. A seleção é OU para depositar
// OU para sacar: tocar no outro tipo troca a seleção para ele.
// Sacar um só segue o mesmo fluxo (1 item selecionado -> Sacar ->
// confirmação). Sem linha informativa acima da grade: o Jorge
// pediu para tirar a dica e os atalhos; seleção + barra bastam.
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import { formatCents, formatDateBr, monthLabel, todayIso } from '../utils'
import type { ChallengeDeposit, ChallengeDetail } from '@tijolinho/shared/types'
import Modal from '../components/Modal.vue'
import DepositModal from '../components/DepositModal.vue'
import NoteGroup from '../components/NoteGroup.vue'
import ProgressBar from '../components/ProgressBar.vue'
import BoxesDetail from '../components/BoxesDetail.vue'
import { DIFFICULTY_LABELS } from '@tijolinho/shared/challenge'
import { ArrowLeft, Check, Pencil, X } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const store = useAppStore()
const challenge = ref<ChallengeDetail | null>(null)
const loading = ref(true)
const depositTargets = ref<ChallengeDeposit[] | null>(null)
const undoTargets = ref<ChallengeDeposit[] | null>(null)
const justDoneIds = ref<string[]>([])
let justDoneTimer: ReturnType<typeof setTimeout> | undefined
const today = todayIso()

// --- Seleção direta: a seleção existe enquanto houver item marcado ---
// O tipo é definido pelo primeiro toque: pendente = depositar
// (azul), depositada = sacar (vermelho). Nunca mistura os dois.
const selectedIds = ref<string[]>([])
const selectionKind = ref<'deposit' | 'undo' | null>(null)
const hasSelection = computed(() => selectedIds.value.length > 0)
// Set para consulta O(1) por item: includes() em cada uma das 200
// caixinhas a cada toque era parte do delay percebido no celular.
const selectedSet = computed(() => new Set(selectedIds.value))
const justDoneSet = computed(() => new Set(justDoneIds.value))

const selectedDeposits = computed(() =>
  (challenge.value?.deposits ?? []).filter((d) => selectedSet.value.has(d.id))
)
const selectedTotalCents = computed(() =>
  selectedDeposits.value.reduce((sum, d) => sum + d.amountCents, 0)
)

function toggleSelect(deposit: ChallengeDeposit) {
  const kind = deposit.completedAt !== null ? 'undo' : 'deposit'
  if (hasSelection.value && selectionKind.value !== kind) {
    // Tocou no outro tipo: a seleção troca para ele, começando
    // neste item — é o que o toque quis dizer, sem misturar.
    selectionKind.value = kind
    selectedIds.value = [deposit.id]
    return
  }
  selectionKind.value = kind
  selectedIds.value = selectedIds.value.includes(deposit.id)
    ? selectedIds.value.filter((id) => id !== deposit.id)
    : [...selectedIds.value, deposit.id]
  if (selectedIds.value.length === 0) selectionKind.value = null
}
function clearSelection() {
  selectedIds.value = []
  selectionKind.value = null
}

const groups = computed(() => {
  const map = new Map<string, { label: string; deposits: ChallengeDeposit[] }>()
  for (const deposit of challenge.value?.deposits ?? []) {
    if (!deposit.dueDate) continue
    const key = deposit.dueDate.slice(0, 7)
    const [year = '0', month = '0'] = key.split('-')
    const entry = map.get(key) ?? { label: monthLabel(Number(year), Number(month)), deposits: [] }
    entry.deposits.push(deposit)
    map.set(key, entry)
  }
  return [...map.values()]
})

onMounted(async () => {
  try {
    const data = await api<{ challenge: ChallengeDetail }>(`/api/challenges/${route.params.id}`)
    challenge.value = data.challenge
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Desafio não encontrado.', true)
    await router.replace('/desafios')
  } finally {
    loading.value = false
  }
})

function isLate(deposit: ChallengeDeposit): boolean {
  return deposit.completedAt === null && deposit.dueDate !== null && deposit.dueDate < today
}

const challengeMeta = computed(() => {
  const c = challenge.value
  if (!c) return ''
  if (c.type === 'weeks52') {
    return `Semana 1 de ${formatCents(c.initialAmountCents ?? 0)} · início em ${formatDateBr(c.startDate ?? '')}`
  }
  return `${c.depositCount ?? c.deposits.length} caixinhas · notas de ${c.notesCents
    .map((v) => formatCents(v))
    .join(', ')} · nível ${DIFFICULTY_LABELS[c.difficulty ?? 'medium']}`
})

// Aplica o desafio vindo do servidor reaproveitando os objetos de
// depósito já na tela (identidade estável): só os itens que mudaram
// re-renderizam, em vez da grade inteira com as 200 notas.
function applyServerChallenge(updated: ChallengeDetail) {
  const current = challenge.value
  if (!current || current.id !== updated.id) {
    challenge.value = updated
    return
  }
  const byId = new Map(current.deposits.map((d) => [d.id, d]))
  const deposits = updated.deposits.map((fresh) => {
    const existing = byId.get(fresh.id)
    if (!existing) return fresh
    Object.assign(existing, fresh)
    return existing
  })
  Object.assign(current, updated, { deposits })
}

let hideSeq = 0
function onToggleHide(hide: boolean) {
  if (!challenge.value) return
  // Ocultar as depositadas esconde justamente os itens de uma
  // seleção de sacar: limpa a seleção para não ficar barra
  // apontando para itens invisíveis.
  if (hide && selectionKind.value === 'undo') clearSelection()
  // Otimista: o filtro aplica na tela na hora (só CSS) e a
  // persistência vai em segundo plano, sem refetch do desafio
  // inteiro — esperar a rede era o delay que o Jorge sentiu.
  const seq = ++hideSeq
  const previous = challenge.value.hideCompleted
  challenge.value.hideCompleted = hide
  api(`/api/challenges/${challenge.value.id}/preferences`, {
    method: 'PATCH',
    body: JSON.stringify({ hideCompleted: hide })
  }).catch((error) => {
    if (seq !== hideSeq || !challenge.value) return
    challenge.value.hideCompleted = previous
    store.toast(
      error instanceof Error ? error.message : 'Não foi possível salvar a preferência.',
      true
    )
  })
}

function onDepositDone(updated: ChallengeDetail) {
  const targets = depositTargets.value ?? []
  applyServerChallenge(updated)
  depositTargets.value = null
  clearSelection()
  // Sem cartão de celebração: o toast de baixo (DepositModal) é a única
  // notificação; aqui só o preenchimento suave das semanas/caixinhas.
  if (targets.length > 0) {
    justDoneIds.value = targets.map((d) => d.id)
    clearTimeout(justDoneTimer)
    justDoneTimer = setTimeout(() => {
      justDoneIds.value = []
    }, 900)
  }
}

// Sacar pede confirmação primeiro (1 ou vários): o Jorge
// clicava e desfazia direto, sem nenhuma confirmação.
const undoTotalCents = computed(() =>
  (undoTargets.value ?? []).reduce((sum, d) => sum + d.amountCents, 0)
)
const undoSorted = computed(() =>
  [...(undoTargets.value ?? [])].sort((a, b) => a.position - b.position)
)

async function confirmUndo() {
  const targets = undoTargets.value
  if (!challenge.value || !targets || targets.length === 0) return
  undoTargets.value = null
  // Otimista: voltam a pendentes na hora, progresso/total
  // atualizam e o toast já aparece; a API confirma em seguida, sem
  // refetch do desafio inteiro. Em erro, reverte tudo e avisa.
  const previous = targets.map((d) => d.completedAt)
  const totalCents = targets.reduce((sum, d) => sum + d.amountCents, 0)
  for (const deposit of targets) deposit.completedAt = null
  challenge.value.completedCount -= targets.length
  challenge.value.savedCents -= totalCents
  clearSelection()
  store.toast(
    targets.length === 1
      ? `Depósito sacado · ${formatCents(totalCents)}.`
      : `${targets.length} depósitos sacados · ${formatCents(totalCents)}.`
  )
  try {
    await api(`/api/challenges/${challenge.value.id}/deposits/undo-batch`, {
      method: 'POST',
      body: JSON.stringify({ depositIds: targets.map((d) => d.id) })
    })
  } catch (error) {
    targets.forEach((deposit, index) => {
      deposit.completedAt = previous[index] ?? null
    })
    if (challenge.value) {
      challenge.value.completedCount += targets.length
      challenge.value.savedCents += totalCents
    }
    store.toast(error instanceof Error ? error.message : 'Não foi possível sacar.', true)
  }
}

</script>

<template>
  <main class="page" :style="hasSelection ? { paddingBottom: '8rem' } : undefined">
    <section v-if="loading" aria-hidden="true" class="space-y-4">
      <div class="skeleton" style="height: 1.25rem; max-width: 12rem" />
      <div class="skeleton" style="height: 8rem" />
      <div class="skeleton" style="height: 14rem" />
    </section>

    <div v-else-if="challenge" class="space-y-4">
      <RouterLink
        to="/desafios"
        class="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-[var(--accent)]"
      >
        <ArrowLeft :size="16" aria-hidden="true" />
        Todos os desafios
      </RouterLink>

      <section class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <h1 class="font-display text-lg font-bold break-words text-[var(--text)]">
              {{ challenge.name }}
            </h1>
            <p class="mt-0.5 text-xs break-words text-[var(--dim)]">{{ challengeMeta }}</p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <span
              v-if="challenge.completedCount === challenge.deposits.length"
              class="text-xs font-medium"
              :style="{ color: 'var(--income)' }"
            >
              Concluído
            </span>
            <button
              type="button"
              class="btn-ghost-outline"
              @click="router.push(`/desafios/${challenge.id}/editar`)"
            >
              <span class="inline-flex items-center gap-1.5">
                <Pencil :size="14" aria-hidden="true" />
                Editar
              </span>
            </button>
          </div>
        </div>
        <div class="mt-3">
          <ProgressBar
            :saved-cents="challenge.savedCents"
            :total-cents="challenge.totalCents"
            :done-count="challenge.completedCount"
            :deposits-count="challenge.deposits.length"
          />
        </div>
      </section>

      <BoxesDetail
        v-if="challenge.type === 'boxes'"
        :challenge="challenge"
        :just-done-ids="justDoneSet"
        :selected-ids="selectedSet"
        @toggle-hide="onToggleHide"
        @toggle-select="toggleSelect"
      />

      <section
        v-for="group in challenge.type === 'weeks52' ? groups : []"
        :key="group.label"
        class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2 py-2">
          <h4 class="font-display text-base font-semibold text-[var(--text)]">{{ group.label }}</h4>
          <span class="tnum text-xs text-[var(--dim)]">
            {{
              formatCents(
                group.deposits.reduce(
                  (sum, deposit) => sum + (deposit.completedAt !== null ? deposit.amountCents : 0),
                  0
                )
              )
            }}
            de
            {{ formatCents(group.deposits.reduce((sum, deposit) => sum + deposit.amountCents, 0)) }}
          </span>
        </div>
        <div class="grid grid-cols-3 items-start gap-2 pb-3 sm:grid-cols-4 lg:grid-cols-6">
          <!-- Semana inteira é o botão de selecionar: pendente para
               depositar (azul), depositada para sacar (vermelho). -->
          <button
            v-for="deposit in group.deposits"
            :key="deposit.id"
            type="button"
            class="week-card min-h-11 rounded-lg border p-2 text-left"
            :class="{ 'just-done': justDoneSet.has(deposit.id) }"
            :aria-pressed="selectedSet.has(deposit.id)"
            :aria-label="
              deposit.completedAt !== null
                ? selectedSet.has(deposit.id)
                  ? `Remover semana ${deposit.position} da seleção para sacar`
                  : `Selecionar semana ${deposit.position} de ${formatCents(deposit.amountCents)} para sacar`
                : selectedSet.has(deposit.id)
                  ? `Remover semana ${deposit.position} da seleção`
                  : `Selecionar semana ${deposit.position} de ${formatCents(deposit.amountCents)} para depositar`
            "
            :style="
              selectedSet.has(deposit.id)
                ? deposit.completedAt !== null
                  ? {
                      borderColor: 'var(--expense)',
                      borderWidth: '2px',
                      background: 'var(--expense-soft)'
                    }
                  : {
                      borderColor: 'var(--accent)',
                      borderWidth: '2px',
                      background: 'var(--accent-soft)'
                    }
                : deposit.completedAt !== null
                  ? { borderColor: 'var(--border)', background: 'var(--income-soft)' }
                  : { borderColor: 'var(--border)' }
            "
            @click="toggleSelect(deposit)"
          >
            <span class="flex items-center justify-between gap-1">
              <span class="text-[11px] font-medium text-[var(--dim)]">
                Sem. {{ deposit.position }}
              </span>
              <span
                v-if="deposit.completedAt !== null && selectedSet.has(deposit.id)"
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                :style="{ background: 'var(--expense)' }"
                aria-hidden="true"
              >
                <X :size="12" :stroke-width="3" aria-hidden="true" />
              </span>
              <Check
                v-else-if="deposit.completedAt !== null"
                :size="13"
                :stroke-width="2.5"
                aria-hidden="true"
                :style="{ color: 'var(--income)' }"
              />
              <span
                v-else
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                :style="
                  selectedSet.has(deposit.id)
                    ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }
                    : { borderColor: 'var(--dim)', color: 'transparent' }
                "
                aria-hidden="true"
              >
                <Check :size="12" :stroke-width="3" aria-hidden="true" />
              </span>
            </span>
            <span class="tnum block text-sm font-semibold text-[var(--text)]">
              {{ formatCents(deposit.amountCents) }}
            </span>
            <NoteGroup :cents="deposit.amountCents" static />
            <span
              class="mt-1 block text-[10px]"
              :style="{ color: isLate(deposit) ? 'var(--warn)' : 'var(--dim)' }"
            >
              {{ formatDateBr(deposit.dueDate ?? '').slice(0, 5) }}{{ isLate(deposit) ? ' · atrasado' : '' }}
            </span>
          </button>
        </div>
      </section>

      <!-- Barra da seleção: fixa embaixo, acima da navegação inferior
           mobile e da área segura, sem
           cobrir o conteúdo. Azul para depositar, vermelha para sacar. -->
      <div
        v-if="hasSelection"
        class="selection-bar fixed right-3 left-3 z-40 mx-auto flex max-w-[72rem] items-center gap-2 rounded-[var(--radius)] border bg-[var(--surface)] px-3 py-2 shadow-lg sm:right-4 sm:left-4"
        :style="{ borderColor: selectionKind === 'undo' ? 'var(--expense)' : 'var(--border)' }"
        role="region"
        :aria-label="
          selectionKind === 'undo' ? 'Depósitos selecionados para sacar' : 'Depósitos selecionados'
        "
      >
        <p class="tnum min-w-0 flex-1 text-sm text-[var(--text)]" aria-live="polite">
          <strong>{{ selectedIds.length }}</strong>
          {{ selectedIds.length === 1 ? 'selecionado' : 'selecionados' }} ·
          <strong>{{ formatCents(selectedTotalCents) }}</strong>
        </p>
        <button type="button" class="btn-ghost-outline shrink-0" @click="clearSelection">
          Cancelar
        </button>
        <button
          v-if="selectionKind === 'undo'"
          type="button"
          class="btn-danger-cfp shrink-0"
          @click="undoTargets = selectedDeposits"
        >
          Sacar
        </button>
        <button
          v-else
          type="button"
          class="btn-primary-cfp shrink-0"
          @click="depositTargets = selectedDeposits"
        >
          Depositar
        </button>
      </div>

      <Modal
        v-if="undoTargets && undoTargets.length > 0"
        :title="
          undoTargets.length === 1
            ? 'Sacar depósito?'
            : `Sacar ${undoTargets.length} depósitos?`
        "
        @close="undoTargets = null"
      >
        <p v-if="undoTargets.length === 1" class="text-sm text-[var(--text)]">
          {{
            challenge.type === 'weeks52'
              ? `A Semana ${undoTargets[0].position}`
              : `A Caixinha ${undoTargets[0].position}`
          }}
          · {{ formatCents(undoTargets[0].amountCents) }} voltará a ficar pendente e sairá do
          total guardado.
        </p>
        <div v-else>
          <p class="text-sm text-[var(--text)]">
            <strong class="tnum">{{ undoTargets.length }} depósitos</strong> ·
            <strong class="tnum">{{ formatCents(undoTotalCents) }}</strong> voltarão a ficar
            pendentes e sairão do total guardado.
          </p>
          <ul
            class="mt-3 max-h-44 space-y-1 overflow-y-auto rounded-lg border border-[var(--border)] px-3 py-2"
            aria-label="Depósitos selecionados para sacar"
          >
            <li
              v-for="deposit in undoSorted"
              :key="deposit.id"
              class="flex items-baseline justify-between gap-3 text-sm"
            >
              <span class="text-[var(--dim)]">
                {{
                  challenge.type === 'weeks52'
                    ? `Semana ${deposit.position}`
                    : `Caixinha ${deposit.position}`
                }}
              </span>
              <span class="tnum font-medium text-[var(--text)]">
                {{ formatCents(deposit.amountCents) }}
              </span>
            </li>
          </ul>
        </div>
        <div class="mt-5 flex gap-2 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">
          <button type="button" class="btn-ghost-outline" @click="undoTargets = null">
            Cancelar
          </button>
          <button type="button" class="btn-danger-outline" @click="confirmUndo">
            Sacar
          </button>
        </div>
      </Modal>

      <DepositModal
        v-if="depositTargets && depositTargets.length > 0"
        :challenge="challenge"
        :deposits="depositTargets"
        @close="depositTargets = null"
        @done="onDepositDone"
      />
 
    </div>
  </main>
</template>
