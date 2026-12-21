<script setup lang="ts">
// Cabeçalho compartilhado no padrão do Controle Financeiro Pessoal:
// título + subtítulo à esquerda, ações à direita, igual em toda página.
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0">
      <h1 class="font-display text-xl font-bold break-words text-[var(--text)]">{{ title }}</h1>
      <p v-if="subtitle" class="mt-0.5 text-sm text-[var(--dim)]">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
