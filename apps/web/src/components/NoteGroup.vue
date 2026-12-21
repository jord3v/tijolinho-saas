<script setup lang="ts">
// Composição em cédulas, igual ao Controle Financeiro Pessoal:
// miniaturas das notas reais sobrepostas, +N quando há mais, e ao
// tocar expande a lista completa com os valores.
import { computed, ref } from 'vue'
import { formatCents, noteBreakdown } from '../utils'
import { NOTE_IMAGES, NOTE_VALUES_CENTS } from '../notes'

// `static`: sem botão de expandir (dentro do cartão selecionável da
// semana, onde o toque marca/desmarca a seleção).
const props = defineProps<{ cents: number; static?: boolean }>()
const expanded = ref(false)
const breakdown = computed(() => noteBreakdown(props.cents, NOTE_VALUES_CENTS))
const flat = computed(() =>
  breakdown.value.parts.flatMap((part) => Array.from({ length: part.count }, () => part.value))
)
const shown = computed(() => flat.value.slice(0, 2))
const extra = computed(() => breakdown.value.totalNotes - shown.value.length)
</script>

<template>
  <div v-if="breakdown.totalNotes > 0">
    <span v-if="static" class="flex items-center py-0.5" aria-hidden="true">
      <span class="flex -space-x-2.5">
        <img
          v-for="(value, index) in shown"
          :key="index"
          :src="NOTE_IMAGES[value]"
          alt=""
          loading="lazy"
          class="h-5 w-9 shrink-0 rounded-[3px] object-cover ring-2 ring-[var(--surface)]"
        />
      </span>
      <span
        v-if="extra > 0"
        class="-ml-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white ring-2 ring-[var(--surface)]"
      >
        +{{ extra }}
      </span>
    </span>
    <button
      v-else
      type="button"
      :aria-expanded="expanded"
      :aria-label="`Composição em cédulas de ${formatCents(cents)}: ${breakdown.totalNotes} ${breakdown.totalNotes === 1 ? 'nota' : 'notas'}.`"
      class="flex items-center py-0.5"
      @click="expanded = !expanded"
    >
      <span class="flex -space-x-2.5">
        <img
          v-for="(value, index) in shown"
          :key="index"
          :src="NOTE_IMAGES[value]"
          alt=""
          loading="lazy"
          class="h-5 w-9 shrink-0 rounded-[3px] object-cover ring-2 ring-[var(--surface)]"
        />
      </span>
      <span
        v-if="extra > 0"
        class="-ml-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white ring-2 ring-[var(--surface)]"
      >
        +{{ extra }}
      </span>
    </button>
    <div v-if="expanded" class="mt-1.5">
      <div class="flex flex-wrap gap-1">
        <img
          v-for="(value, index) in flat"
          :key="index"
          :src="NOTE_IMAGES[value]"
          :alt="`Nota de ${formatCents(value)}`"
          loading="lazy"
          class="h-4 w-7 rounded-[2px] object-cover"
        />
      </div>
      <ul class="mt-1.5 space-y-0.5 text-[11px] text-[var(--dim)]">
        <li v-for="part in breakdown.parts" :key="part.value" class="tnum">
          {{ part.count }} {{ part.count === 1 ? 'nota' : 'notas' }} de
          {{ formatCents(part.value) }} = {{ formatCents(part.value * part.count) }}
        </li>
        <li v-if="breakdown.remainder > 0" class="tnum">
          {{ formatCents(breakdown.remainder) }} em moedas
        </li>
        <li class="tnum font-semibold text-[var(--text)]">Total: {{ formatCents(cents) }}</li>
      </ul>
    </div>
  </div>
</template>
