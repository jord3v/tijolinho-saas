<script setup lang="ts">
// Layout único das telas de autenticação (entrar, criar conta,
// esqueci/redefinir senha e verificar e-mail): mesma largura de
// cartão, mesmo topo com a logo, mesmo título/subtítulo, mesmos
// espaçamentos e mesmo rodapé em todas — nada de cada tela com um
// desenho próprio.
import { RouterLink } from 'vue-router'
import { BrickWall } from 'lucide-vue-next'

defineProps<{
  title: string
  subtitle?: string
  ariaLabel?: string
}>()
</script>

<template>
  <main
    class="mx-auto flex w-full max-w-md flex-col px-4 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:py-10 md:py-14"
  >
    <RouterLink
      to="/"
      class="mx-auto inline-flex min-h-11 items-center gap-2 text-xl font-bold text-[var(--text)] no-underline"
      aria-label="Tijolinho — página inicial"
    >
      <BrickWall :size="28" class="shrink-0 text-[var(--brand)]" aria-hidden="true" />
      Tijolinho
    </RouterLink>

    <section
      class="rise mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl shadow-slate-900/5 sm:mt-6 sm:p-8"
      :aria-label="ariaLabel ?? title"
    >
      <h1 class="font-display text-2xl font-bold break-words text-[var(--text)]">{{ title }}</h1>
      <p v-if="subtitle" class="mt-1 text-sm leading-relaxed text-[var(--dim)]">{{ subtitle }}</p>

      <div class="mt-5 sm:mt-6">
        <slot />
      </div>

      <p v-if="$slots.footer" class="mt-5 text-center text-sm text-[var(--dim)] sm:mt-6">
        <slot name="footer" />
      </p>
    </section>

    <p v-if="$slots.note" class="mt-4 text-center text-xs leading-relaxed text-[var(--dim)] sm:mt-5">
      <slot name="note" />
    </p>
  </main>
</template>
