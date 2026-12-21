<script setup lang="ts">
// Verificação de e-mail a partir do link (?token=...): confirma ao
// montar a tela e mostra verificando / sucesso / erro.
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { BadgeCheck, BrickWall, LoaderCircle, MailX } from 'lucide-vue-next'
import { api } from '../api'
import { useAppStore } from '../stores/app'

const route = useRoute()
const store = useAppStore()

const token = computed(() => {
  const raw = route.query.token
  const value = Array.isArray(raw) ? raw[0] : raw
  return value?.trim() ?? ''
})

const state = ref<'checking' | 'success' | 'error'>('checking')
const errorMessage = ref('')

onMounted(async () => {
  if (!token.value) {
    state.value = 'error'
    errorMessage.value = 'Este link de verificação é inválido ou está incompleto.'
    return
  }
  try {
    await api('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: token.value })
    })
    state.value = 'success'
    // Se já estiver logado, atualiza o selo de e-mail verificado.
    if (store.user) await store.bootstrap(true).catch(() => undefined)
  } catch (error) {
    state.value = 'error'
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Não foi possível verificar o e-mail. O link pode ter vencido; peça um novo em Ajustes.'
  }
})
</script>

<template>
  <main class="mx-auto flex w-full max-w-md flex-col px-4 py-10 md:py-16">
    <div
      class="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-xl shadow-slate-900/5 sm:p-8"
    >
      <span class="inline-flex items-center gap-2 text-lg font-bold text-[var(--text)]">
        <BrickWall :size="24" class="text-[var(--brand)]" aria-hidden="true" />
        Tijolinho
      </span>

      <template v-if="state === 'checking'">
        <LoaderCircle
          :size="40"
          class="mx-auto mt-8 animate-spin text-[var(--accent)]"
          aria-hidden="true"
        />
        <h1 class="font-display mt-4 text-xl font-bold text-[var(--text)]">
          Verificando seu e-mail…
        </h1>
        <p class="mt-1 text-sm text-[var(--dim)]">Só um instante.</p>
      </template>

      <template v-else-if="state === 'success'">
        <span
          class="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-full"
          style="background: var(--accent-soft); color: var(--accent)"
          aria-hidden="true"
        >
          <BadgeCheck :size="34" :stroke-width="1.8" />
        </span>
        <h1 class="font-display mt-4 text-xl font-bold text-[var(--text)]">E-mail verificado</h1>
        <p class="mt-1 text-sm text-[var(--dim)]">
          Pronto: o e-mail da sua conta está confirmado.
        </p>
        <div class="mt-6 grid gap-2">
          <RouterLink
            v-if="store.user"
            to="/visao-geral"
            class="btn-primary-cfp min-h-12 w-full text-base"
          >
            Ir para a visão geral
          </RouterLink>
          <RouterLink v-else to="/login" class="btn-primary-cfp min-h-12 w-full text-base">
            Entrar
          </RouterLink>
          <RouterLink
            :to="store.user ? '/login' : '/visao-geral'"
            class="btn-ghost-outline min-h-11 w-full"
          >
            {{ store.user ? 'Entrar' : 'Ir para a visão geral' }}
          </RouterLink>
        </div>
      </template>

      <template v-else>
        <span
          class="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-full"
          style="background: var(--brand-soft); color: var(--brand)"
          aria-hidden="true"
        >
          <MailX :size="34" :stroke-width="1.8" />
        </span>
        <h1 class="font-display mt-4 text-xl font-bold text-[var(--text)]">
          Não deu para verificar
        </h1>
        <p class="mt-1 text-sm leading-relaxed text-[var(--dim)]">{{ errorMessage }}</p>
        <div class="mt-6 grid gap-2">
          <RouterLink to="/login" class="btn-primary-cfp min-h-12 w-full text-base">
            Entrar
          </RouterLink>
          <RouterLink to="/ajustes?group=account" class="btn-ghost-outline min-h-11 w-full">
            Reenviar em Ajustes
          </RouterLink>
        </div>
      </template>
    </div>
  </main>
</template>
