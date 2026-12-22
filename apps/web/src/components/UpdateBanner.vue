<script setup lang="ts">
// Aviso discreto de nova versão: aparece quando um deploy novo
// assume o service worker com o app aberto (principalmente o app
// salvo na tela inicial, que fica suspenso sem navegar). Não
// recarrega sozinho para não descartar formulário ou seleção;
// quem toca em "Atualizar" recarrega na hora.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RefreshCw, X } from 'lucide-vue-next'
import { onUpdateAvailable, reloadForUpdate } from '../lib/pwa'

const visible = ref(false)
let cleanup: (() => void) | null = null
onMounted(() => {
  cleanup = onUpdateAvailable(() => {
    visible.value = true
  })
})
onBeforeUnmount(() => cleanup?.())
</script>

<template>
  <div
    v-if="visible"
    class="update-banner fixed right-3 left-3 z-50 mx-auto max-w-md rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg sm:right-4 sm:left-auto sm:mx-0"
    role="status"
  >
    <div class="flex items-center gap-3">
      <span
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]"
      >
        <RefreshCw :size="20" aria-hidden="true" />
      </span>
      <p class="min-w-0 flex-1 text-sm text-[var(--text)]">
        <strong class="font-semibold">Nova versão do Tijolinho</strong>
        <span class="block text-[var(--dim)]">Atualize para ver as melhorias.</span>
      </p>
      <button type="button" class="btn-primary-cfp shrink-0" @click="reloadForUpdate">
        Atualizar
      </button>
      <button
        type="button"
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] transition-colors hover:bg-[var(--bg)]"
        aria-label="Fechar aviso de nova versão"
        @click="visible = false"
      >
        <X :size="18" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.update-banner {
  bottom: calc(4.75rem + env(safe-area-inset-bottom, 0px));
  animation: update-banner-in 0.3s ease both;
}
@media (min-width: 1024px) {
  .update-banner {
    bottom: 1rem;
  }
}
@keyframes update-banner-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .update-banner {
    animation: none;
  }
}
</style>
