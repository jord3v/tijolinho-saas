<script setup lang="ts">
// Formulário de desafio em página dedicada em etapas (Tipo e nome ->
// Configuração -> Revisão), padrão do Jorge: etapa validada antes de
// avançar, barra de ações no fluxo da página, excluir só com modal,
// trava de edição depois do primeiro depósito.
import { computed, reactive, ref } from 'vue'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { centsToMask, focusFirstInvalid, formatCents, maskMoney, moneyToCents, todayIso } from '../utils'
import {
  DIFFICULTY_DESCRIPTIONS,
  DIFFICULTY_LABELS,
  NOTE_VALUES_CENTS,
  parseDate,
  type ChallengeType,
  type Difficulty
} from '@tijolinho/shared/challenge'
import type { ChallengeDetail, ChallengeSummary } from '@tijolinho/shared/types'
import { NOTE_IMAGES } from '../notes'
import { Check } from 'lucide-vue-next'
import Modal from './Modal.vue'
import Stepper from './Stepper.vue'

const props = defineProps<{ challenge?: ChallengeSummary; initialType?: ChallengeType }>()
const emit = defineEmits<{
  done: [challenge: ChallengeDetail]
  deleted: []
  close: []
}>()
const store = useAppStore()

const editing = computed(() => props.challenge != null)
const locked = computed(() => editing.value && (props.challenge?.completedCount ?? 0) > 0)
const name = ref(props.challenge?.name ?? '')
const type = ref<ChallengeType>(props.challenge?.type ?? props.initialType ?? 'weeks52')
const baseAmount = ref(
  props.challenge?.initialAmountCents != null
    ? centsToMask(props.challenge.initialAmountCents)
    : ''
)
const startDate = ref(props.challenge?.startDate ?? todayIso())
const count = ref(props.challenge?.depositCount ?? 100)
const notes = ref<number[]>(
  props.challenge?.notesCents?.length ? [...props.challenge.notesCents] : [...NOTE_VALUES_CENTS]
)
const difficulty = ref<Difficulty>(props.challenge?.difficulty ?? 'medium')
const errors = reactive<Record<string, string>>({})
const pending = ref(false)
const confirmingDelete = ref(false)
const step = ref(0)
const STEPS = ['Tipo e nome', 'Configuração', 'Revisão']

function validateStep(target: number): boolean {
  for (const key of Object.keys(errors)) delete errors[key]
  if (target === 0) {
    if (!name.value.trim()) errors.name = 'Informe o nome do desafio.'
  } else if (target === 1 && !locked.value) {
    if (type.value === 'weeks52') {
      if (baseCents.value <= 0) errors.initialAmountCents = 'Informe o valor do depósito da semana 1, maior que zero.'
      else if (baseCents.value > 1_000_000) errors.initialAmountCents = 'O valor da semana 1 pode ser de até R$ 10.000,00.'
      if (!parseDate(startDate.value)) errors.startDate = 'Informe a data inicial do desafio.'
    } else {
      if (!Number.isInteger(count.value) || count.value < 1 || count.value > 500)
        errors.depositCount = 'A quantidade de depósitos deve ser entre 1 e 500.'
      if (notes.value.length === 0) errors.notesCents = 'Selecione ao menos uma nota.'
    }
  }
  if (Object.keys(errors).length) {
    focusFirstInvalid()
    return false
  }
  return true
}
function nextStep() {
  if (validateStep(step.value)) step.value = Math.min(2, step.value + 1)
}
function selectStep(index: number) {
  if (index < step.value) step.value = index
  else if (index === step.value + 1) nextStep()
}

const baseCents = computed(() => moneyToCents(baseAmount.value))
const previewTotal = computed(() =>
  type.value === 'weeks52' && baseCents.value > 0 ? (baseCents.value * 52 * 53) / 2 : null
)

function toggleNote(value: number) {
  if (locked.value) return
  notes.value = notes.value.includes(value)
    ? notes.value.filter((n) => n !== value)
    : [...notes.value, value]
  delete errors.notesCents
}

function onAmountInput(event: Event) {
  const input = event.target as HTMLInputElement
  baseAmount.value = maskMoney(input.value)
  input.value = baseAmount.value
  delete errors.initialAmountCents
}

async function submit() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (!name.value.trim()) errors.name = 'Informe o nome do desafio.'
  let payload: Record<string, unknown>
  if (type.value === 'weeks52') {
    if (baseCents.value <= 0) {
      errors.initialAmountCents = 'Informe o valor do depósito da semana 1, maior que zero.'
    } else if (baseCents.value > 1_000_000) {
      errors.initialAmountCents = 'O valor da semana 1 pode ser de até R$ 10.000,00.'
    }
    const start = parseDate(startDate.value)
    if (!start) errors.startDate = 'Informe a data inicial do desafio.'
    if (Object.keys(errors).length) return focusFirstInvalid()
    // Igual ao Controle: depósito a cada 7 dias da data inicial.
    // Travado, só o nome muda: os demais valores vão como já estavam.
    payload = locked.value
      ? {
          type: 'weeks52',
          name: name.value.trim(),
          initialAmountCents: props.challenge!.initialAmountCents,
          startDate: props.challenge!.startDate,
          depositWeekday: props.challenge!.depositWeekday
        }
      : {
          type: 'weeks52',
          name: name.value.trim(),
          initialAmountCents: baseCents.value,
          startDate: startDate.value,
          depositWeekday: start!.getUTCDay()
        }
  } else {
    if (!Number.isInteger(count.value) || count.value < 1 || count.value > 500) {
      errors.depositCount = 'A quantidade de depósitos deve ser entre 1 e 500.'
    }
    if (notes.value.length === 0) errors.notesCents = 'Selecione ao menos uma nota.'
    if (Object.keys(errors).length) return focusFirstInvalid()
    payload = locked.value
      ? {
          type: 'boxes',
          name: name.value.trim(),
          depositCount: props.challenge!.depositCount,
          notesCents: props.challenge!.notesCents,
          difficulty: props.challenge!.difficulty
        }
      : {
          type: 'boxes',
          name: name.value.trim(),
          depositCount: count.value,
          notesCents: [...notes.value].sort((a, b) => a - b),
          difficulty: difficulty.value
        }
  }

  pending.value = true
  try {
    const data = editing.value
      ? await api<{ challenge: ChallengeDetail }>(`/api/challenges/${props.challenge!.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        })
      : await api<{ challenge: ChallengeDetail; unlockedMedals?: { name: string }[] }>('/api/challenges', {
          method: 'POST',
          body: JSON.stringify(payload)
        })
    const unlocked =
      'unlockedMedals' in data ? ((data as { unlockedMedals?: { name: string }[] }).unlockedMedals ?? []) : []
    const baseMessage = editing.value
      ? `Desafio atualizado: ${name.value.trim()}.`
      : `Desafio criado: ${name.value.trim()}.`
    store.toast(
      unlocked.length === 0
        ? baseMessage
        : unlocked.length === 1
          ? `Medalha desbloqueada: ${unlocked[0].name}. ${baseMessage}`
          : `${unlocked.length} medalhas desbloqueadas: ${unlocked.map((m) => m.name).join(', ')}. ${baseMessage}`
    )
    emit('done', data.challenge)
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      focusFirstInvalid()
    } else {
      store.toast(error instanceof Error ? error.message : 'Não foi possível salvar.', true)
    }
  } finally {
    pending.value = false
  }
}

async function remove() {
  if (!props.challenge) return
  pending.value = true
  try {
    await api(`/api/challenges/${props.challenge.id}`, { method: 'DELETE' })
    store.toast('Desafio excluído.')
    emit('deleted')
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível excluir.', true)
  } finally {
    pending.value = false
    confirmingDelete.value = false
  }
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <Stepper :steps="STEPS" :current="step" @select="selectStep" />
    <template v-if="step === 0">
    <div>
      <label class="cfp-label" for="ch-name">Nome do desafio</label>
      <input
        id="ch-name"
        v-model="name"
        class="cfp-input"
        type="text"
        required
        maxlength="80"
        placeholder="Ex.: Reserva de emergência, Viagem…"
        :aria-invalid="Boolean(errors.name)"
        @input="delete errors.name"
      />
      <p v-if="errors.name" class="field-error">{{ errors.name }}</p>
    </div>

    <div v-if="!editing">
      <span class="cfp-label">Tipo de desafio</span>
      <div class="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de desafio">
        <button
          type="button"
          :aria-pressed="type === 'weeks52'"
          class="relative min-h-11 rounded-lg border px-3 py-3 text-left"
          :style="
            type === 'weeks52'
              ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border)', color: 'var(--dim)' }
          "
          @click="type = 'weeks52'"
        >
          <span
            v-if="type === 'weeks52'"
            class="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full text-white"
            style="background: var(--accent)"
            aria-hidden="true"
          >
            <Check :size="12" :stroke-width="3" />
          </span>
          <span class="block pr-6 font-medium">52 semanas</span>
          <span class="block text-xs">Depósito semanal que cresce toda semana</span>
        </button>
        <button
          type="button"
          :aria-pressed="type === 'boxes'"
          class="relative min-h-11 rounded-lg border px-3 py-3 text-left"
          :style="
            type === 'boxes'
              ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border)', color: 'var(--dim)' }
          "
          @click="type = 'boxes'"
        >
          <span
            v-if="type === 'boxes'"
            class="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full text-white"
            style="background: var(--accent)"
            aria-hidden="true"
          >
            <Check :size="12" :stroke-width="3" />
          </span>
          <span class="block pr-6 font-medium">Caixinhas</span>
          <span class="block text-xs">Depósitos com valores sorteados de notas</span>
        </button>
      </div>
    </div>

    </template>
    <template v-if="step === 1">
    <p
      v-if="locked"
      class="rounded-lg bg-[var(--warn-soft)] px-3 py-2 text-sm text-[var(--warn)]"
    >
      Já há depósitos feitos neste desafio — por aqui, só o nome pode mudar.
    </p>

    <template v-if="type === 'weeks52'">
      <div class="grid gap-4 min-[420px]:grid-cols-2 min-[420px]:gap-3">
        <div>
          <label class="cfp-label" for="ch-base">Valor da semana 1</label>
          <input
            id="ch-base"
            :value="baseAmount"
            class="cfp-input"
            type="text"
            inputmode="numeric"
            maxlength="13"
            placeholder="R$ 0,00"
            :disabled="locked"
            :aria-invalid="Boolean(errors.initialAmountCents)"
            @input="onAmountInput"
          />
          <p v-if="errors.initialAmountCents" class="field-error">
            {{ errors.initialAmountCents }}
          </p>
        </div>
        <div>
          <label class="cfp-label" for="ch-start">Data inicial</label>
          <input
            id="ch-start"
            v-model="startDate"
            class="cfp-input"
            type="date"
            maxlength="10"
            :disabled="locked"
            required
            :aria-invalid="Boolean(errors.startDate)"
            @input="delete errors.startDate"
          />
          <p v-if="errors.startDate" class="field-error">{{ errors.startDate }}</p>
        </div>
      </div>
      <p class="text-xs text-[var(--dim)]">
        Toda semana o valor sobe: semana 1 é o valor informado, semana 2 é o dobro, e assim por
        diante, sempre 7 dias depois da anterior.<template v-if="previewTotal != null">
          No fim, você terá guardado {{ formatCents(previewTotal) }}.</template
        >
      </p>
    </template>

    <template v-else>
      <div>
        <label class="cfp-label" for="ch-count">Quantidade de depósitos (caixinhas)</label>
        <input
          id="ch-count"
          v-model.number="count"
          class="cfp-input"
          type="number"
          inputmode="numeric"
          min="1"
          max="500"
          maxlength="3"
          :disabled="locked"
          :aria-invalid="Boolean(errors.depositCount)"
          @input="delete errors.depositCount"
        />
        <p v-if="errors.depositCount" class="field-error">{{ errors.depositCount }}</p>
      </div>
      <fieldset :disabled="locked">
        <legend class="cfp-label">Notas que podem ser sorteadas</legend>
        <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
          <button
            v-for="value in NOTE_VALUES_CENTS"
            :key="value"
            type="button"
            :aria-pressed="notes.includes(value)"
            :aria-label="`Nota de ${formatCents(value)}`"
            class="overflow-hidden rounded-lg border text-center"
            :style="
              notes.includes(value)
                ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                : { borderColor: 'var(--border)', color: 'var(--dim)', opacity: 0.55 }
            "
            @click="toggleNote(value)"
          >
            <img
              :src="NOTE_IMAGES[value]"
              alt=""
              loading="lazy"
              class="block aspect-[577/336] w-full object-cover"
            />
            <span class="block px-2 py-1 text-sm font-medium">{{ formatCents(value) }}</span>
          </button>
        </div>
        <p v-if="errors.notesCents" class="field-error">{{ errors.notesCents }}</p>
      </fieldset>
      <fieldset :disabled="locked">
        <legend class="cfp-label">Nível</legend>
        <div class="space-y-2" role="group" aria-label="Nível">
          <button
            v-for="d in (Object.keys(DIFFICULTY_LABELS) as Difficulty[])"
            :key="d"
            type="button"
            :aria-pressed="difficulty === d"
            class="flex min-h-11 w-full items-start gap-2.5 rounded-lg border border-[var(--border)] px-3 py-2.5 text-left"
            :style="
              difficulty === d
                ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                : undefined
            "
            @click="difficulty = d"
          >
            <span
              class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
              :style="
                difficulty === d
                  ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }
                  : { borderColor: 'var(--dim)', color: 'transparent' }
              "
              aria-hidden="true"
            >
              <Check :size="12" :stroke-width="3" />
            </span>
            <span class="min-w-0">
              <span class="block text-sm font-medium text-[var(--text)]">
                {{ DIFFICULTY_LABELS[d] }}
              </span>
              <span class="block text-xs text-[var(--dim)]">
                {{ DIFFICULTY_DESCRIPTIONS[d] }}
              </span>
            </span>
          </button>
        </div>
      </fieldset>
    </template>

    </template>
    <template v-if="step === 2">
      <dl class="review-list">
        <div class="review-row"><dt>Nome</dt><dd>{{ name }}</dd></div>
        <div class="review-row"><dt>Tipo</dt><dd>{{ type === 'weeks52' ? '52 semanas' : 'Caixinhas' }}</dd></div>
        <template v-if="type === 'weeks52'">
          <div class="review-row"><dt>Semana 1</dt><dd>{{ formatCents(baseCents) }}</dd></div>
          <div class="review-row"><dt>Semana 52</dt><dd>{{ formatCents(baseCents * 52) }}</dd></div>
          <div class="review-row"><dt>Total ao fim</dt><dd>{{ previewTotal != null ? formatCents(previewTotal) : '—' }}</dd></div>
          <div class="review-row"><dt>Data inicial</dt><dd>{{ startDate }}</dd></div>
        </template>
        <template v-else>
          <div class="review-row"><dt>Caixinhas</dt><dd>{{ count }}</dd></div>
          <div class="review-row"><dt>Notas</dt><dd>{{ [...notes].sort((a, b) => a - b).map((n) => formatCents(n)).join(', ') }}</dd></div>
          <div class="review-row"><dt>Nível</dt><dd>{{ DIFFICULTY_LABELS[difficulty] }}</dd></div>
        </template>
      </dl>
    </template>

    <p v-if="!editing && step === 2" class="text-xs text-[var(--dim)]">
      O dinheiro fica guardado no seu banco — o Tijolinho só registra cada depósito e incentiva
      você a continuar. Guardar não é despesa: o valor continua seu, só fica separado.
    </p>

    <div class="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <button
        v-if="editing"
        type="button"
        class="btn-danger-outline w-full sm:w-auto"
        :disabled="pending"
        @click="confirmingDelete = true"
      >
        Excluir
      </button>
      <span v-else class="hidden sm:block" />
      <div class="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
        <button type="button" class="btn-ghost-outline" :disabled="pending" @click="emit('close')">
          Cancelar
        </button>
        <button v-if="step > 0" type="button" class="btn-ghost-outline" :disabled="pending" @click="step -= 1">
          Voltar
        </button>
        <button v-if="step < 2" type="button" class="btn-primary-cfp" :disabled="pending" @click="nextStep">
          Avançar
        </button>
        <button v-else type="submit" class="btn-primary-cfp" :disabled="pending">
          {{ editing ? 'Salvar alterações' : 'Criar desafio' }}
        </button>
      </div>
    </div>

    <Teleport to="body">
      <Modal v-if="confirmingDelete" title="Confirmar exclusão" @close="confirmingDelete = false">
        <p class="text-sm text-[var(--text)]">Excluir este desafio?</p>
        <p class="mt-2 text-xs text-[var(--dim)]">Esta ação não pode ser desfeita.</p>
        <div class="mt-5 flex gap-2 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">
          <button
            type="button"
            class="btn-ghost-outline"
            :disabled="pending"
            @click="confirmingDelete = false"
          >
            Cancelar
          </button>
          <button type="button" class="btn-danger-outline" :disabled="pending" @click="remove">
            {{ pending ? 'Excluindo…' : 'Confirmar exclusão' }}
          </button>
        </div>
      </Modal>
    </Teleport>
  </form>
</template>
