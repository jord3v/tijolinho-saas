<script setup lang="ts">
// Modal "Fazer depósito" igual ao do Controle Financeiro Pessoal,
// sem a conta de origem (no Tijolinho não há contas: o dinheiro fica
// no banco da pessoa e aqui só se registra). A data do depósito é
// informada, como lá, e vai para a API como data de conclusão.
// Com vários depósitos selecionados, o mesmo modal resume a seleção
// e confirma todos de uma vez (uma data para todos), com um toast só.
import { computed, ref } from 'vue'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import { formatCents, todayIso } from '../utils'
import { parseDate } from '@tijolinho/shared/challenge'
import type { ChallengeDeposit, ChallengeDetail } from '@tijolinho/shared/types'
import Modal from './Modal.vue'
import NoteGroup from './NoteGroup.vue'

const props = defineProps<{ challenge: ChallengeDetail; deposits: ChallengeDeposit[] }>()
const emit = defineEmits<{ close: []; done: [challenge: ChallengeDetail] }>()
const store = useAppStore()

const date = ref(todayIso())
const error = ref<string | null>(null)
const pending = ref(false)

const multiple = computed(() => props.deposits.length > 1)
const totalCents = computed(() =>
  props.deposits.reduce((sum, deposit) => sum + deposit.amountCents, 0)
)
const sorted = computed(() => [...props.deposits].sort((a, b) => a.position - b.position))
const itemLabel = (deposit: ChallengeDeposit) =>
  props.challenge.type === 'weeks52'
    ? `Semana ${deposit.position}`
    : `Caixinha ${deposit.position}`

async function submit() {
  error.value = null
  if (!date.value || !parseDate(date.value)) {
    error.value = 'Informe a data do depósito.'
    return
  }
  pending.value = true
  try {
    // Sempre pelo lote (tudo ou nada), mesmo para um único item:
    // o toque seleciona, o botão Depositar confirma aqui.
    const data = await api<{
      challenge: ChallengeDetail
      unlockedMedals?: { name: string }[]
    }>(
      `/api/challenges/${props.challenge.id}/deposits/batch`,
      {
        method: 'POST',
        body: JSON.stringify({
          depositIds: props.deposits.map((deposit) => deposit.id),
          completedDate: date.value
        })
      }
    )
    const depositMessage = multiple.value
      ? `${props.deposits.length} depósitos feitos no desafio ${props.challenge.name} · ${formatCents(totalCents.value)}.`
      : `Depósito de ${formatCents(props.deposits[0].amountCents)} feito no desafio ${props.challenge.name}.`
    // Um toast só: medalha desbloqueada entra na mesma mensagem.
    const unlocked = data.unlockedMedals ?? []
    store.toast(
      unlocked.length === 0
        ? depositMessage
        : unlocked.length === 1
          ? `Medalha desbloqueada: ${unlocked[0].name}. ${depositMessage}`
          : `${unlocked.length} medalhas desbloqueadas: ${unlocked.map((m) => m.name).join(', ')}. ${depositMessage}`
    )
    emit('done', data.challenge)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Não foi possível concluir. Tente novamente.'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <Modal :title="multiple ? 'Fazer depósitos' : 'Fazer depósito'" @close="emit('close')">
    <form class="space-y-4" @submit.prevent="submit">
      <p v-if="!multiple" class="text-sm text-[var(--dim)]">
        {{ itemLabel(deposits[0]) }} ·
        <strong class="tnum text-[var(--text)]">{{ formatCents(deposits[0].amountCents) }}</strong>
      </p>
      <div v-else>
        <p class="text-sm text-[var(--dim)]">
          <strong class="tnum text-[var(--text)]">{{ deposits.length }} depósitos</strong>
          selecionados ·
          <strong class="tnum text-[var(--text)]">{{ formatCents(totalCents) }}</strong>
          no total
        </p>
        <ul
          class="mt-2 max-h-44 space-y-1 overflow-y-auto rounded-lg border border-[var(--border)] px-3 py-2"
          aria-label="Depósitos selecionados"
        >
          <li
            v-for="deposit in sorted"
            :key="deposit.id"
            class="flex items-baseline justify-between gap-3 text-sm"
          >
            <span class="text-[var(--dim)]">{{ itemLabel(deposit) }}</span>
            <span class="tnum font-medium text-[var(--text)]">
              {{ formatCents(deposit.amountCents) }}
            </span>
          </li>
        </ul>
      </div>
      <div v-if="challenge.type === 'weeks52'">
        <p class="mb-1 text-xs font-medium text-[var(--dim)]">
          Composição das cédulas para depósito
        </p>
        <NoteGroup :cents="totalCents" />
      </div>
      <p class="text-sm text-[var(--dim)]">
        O valor fica guardado no seu banco; aqui você só registra que guardou. É dinheiro
        guardado, não uma despesa.
      </p>
      <div>
        <label class="cfp-label" for="dep-date">Data do depósito</label>
        <input
          id="dep-date"
          v-model="date"
          class="cfp-input"
          type="date"
          maxlength="10"
          required
          :aria-invalid="Boolean(error)"
        />
        <p v-if="error" class="field-error">{{ error }}</p>
      </div>
      <div class="flex gap-2 pt-1 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">
        <button type="button" class="btn-ghost-outline" :disabled="pending" @click="emit('close')">
          Cancelar
        </button>
        <button type="submit" class="btn-primary-cfp" :disabled="pending">
          {{ pending ? 'Confirmando…' : multiple ? 'Confirmar depósitos' : 'Confirmar depósito' }}
        </button>
      </div>
    </form>
  </Modal>
</template>
