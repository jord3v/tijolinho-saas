<script setup lang="ts">
// Mesmo modal do Controle Financeiro Pessoal: folha inferior no
// celular, cartão centralizado no desktop, fecha com Esc ou toque fora.
import { onMounted, onUnmounted } from 'vue'
import { X } from 'lucide-vue-next'

defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
    role="dialog"
    aria-modal="true"
    :aria-label="title"
    @click.self="emit('close')"
  >
    <div
      class="modal-sheet max-h-[92vh] w-full max-w-lg min-w-0 overflow-x-hidden overflow-y-auto rounded-t-2xl bg-[var(--surface)] p-5 shadow-xl sm:rounded-2xl"
    >
      <div class="mb-4 flex min-w-0 items-center justify-between gap-3 -mr-2">
        <h2
          class="font-display min-w-0 flex-1 truncate text-lg font-semibold text-[var(--text)]"
          :title="title"
        >
          {{ title }}
        </h2>
        <button
          type="button"
          aria-label="Fechar"
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)]"
          @click="emit('close')"
        >
          <X :size="18" aria-hidden="true" />
        </button>
      </div>
      <slot />
    </div>
  </div>
</template>
