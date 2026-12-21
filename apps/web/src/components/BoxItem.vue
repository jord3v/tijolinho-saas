<script setup lang="ts">
// Uma caixinha da grade. Componente próprio com props primitivas:
// ao selecionar/deselecionar ou filtrar, o Vue só atualiza o item
// que mudou, sem re-renderizar as 200 caixinhas (delay no celular).
// Seleção direta nos dois sentidos: tocar numa pendente seleciona
// para depositar (anel azul); tocar numa já depositada seleciona
// para sacar (anel vermelho sobre a nota opaca) — a confirmação
// continua existindo, no modal do botão Sacar da barra de baixo.
import { formatCents } from '../utils'
import type { ChallengeDeposit } from '@tijolinho/shared/types'
import { NOTE_IMAGES } from '../notes'
import { Check, X } from 'lucide-vue-next'

defineProps<{
  deposit: ChallengeDeposit
  selected: boolean
  justDone: boolean
}>()
const emit = defineEmits<{
  toggleSelect: [d: ChallengeDeposit]
}>()
</script>

<template>
  <button
    type="button"
    :class="{ 'box-done': deposit.completedAt !== null, 'just-done': justDone }"
    :aria-label="
      deposit.completedAt !== null
        ? selected
          ? `Remover caixinha ${deposit.position} da seleção para sacar`
          : `Selecionar caixinha ${deposit.position} de ${formatCents(deposit.amountCents)} para sacar`
        : selected
          ? `Remover caixinha ${deposit.position} da seleção`
          : `Selecionar caixinha ${deposit.position} de ${formatCents(deposit.amountCents)} para depositar`
    "
    :aria-pressed="selected"
    class="relative block min-h-11 rounded-[var(--radius)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
    :style="
      selected
        ? deposit.completedAt !== null
          ? { boxShadow: '0 0 0 3px var(--expense)', background: 'var(--expense-soft)' }
          : { boxShadow: '0 0 0 3px var(--accent)', background: 'var(--accent-soft)' }
        : { boxShadow: '0 0 0 1px var(--border)' }
    "
    @click="emit('toggleSelect', deposit)"
  >
    <img
      :src="NOTE_IMAGES[deposit.amountCents]"
      :alt="`Nota de ${formatCents(deposit.amountCents)}`"
      loading="lazy"
      decoding="async"
      class="box-note block aspect-[577/336] w-full rounded-[var(--radius)]"
      :class="{ 'opacity-35': deposit.completedAt !== null }"
    />
    <!-- Depositada: check verde. Selecionada para sacar: × vermelho. -->
    <span
      v-if="deposit.completedAt !== null && selected"
      class="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full text-white"
      :style="{ background: 'var(--expense)' }"
      aria-hidden="true"
    >
      <X :size="14" :stroke-width="3" aria-hidden="true" />
    </span>
    <span
      v-else-if="deposit.completedAt !== null"
      class="absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full text-white"
      :style="{ background: 'var(--income)' }"
      aria-hidden="true"
    >
      <Check :size="14" :stroke-width="2.5" aria-hidden="true" />
    </span>
    <span
      v-else
      class="absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2"
      :style="
        selected
          ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }
          : { background: 'rgb(255 255 255 / .85)', borderColor: 'var(--dim)', color: 'transparent' }
      "
      aria-hidden="true"
    >
      <Check :size="14" :stroke-width="3" aria-hidden="true" />
    </span>
  </button>
</template>
