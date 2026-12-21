<script setup lang="ts">
// Verificação de e-mail a partir do link (?token=...): confirma ao
// montar a tela e mostra verificando / sucesso / erro.
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { BadgeCheck, LoaderCircle, MailX } from 'lucide-vue-next'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import AuthLayout from '../components/AuthLayout.vue'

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
  <AuthLayout
    :title="
      state === 'checking'
        ? 'Verificando seu e-mail…'
        : state === 'success'
          ? 'E-mail verificado'
          : 'Não deu para verificar'
    "
    :subtitle="
      state === 'checking'
        ? 'Só um instante.'
        : state === 'success'
          ? 'Pronto: o e-mail da sua conta está confirmado.'
          : errorMessage
    "
    aria-label="Verificação de e-mail"
  >
    <div class="flex justify-center" aria-hidden="true">
      <LoaderCircle
        v-if="state === 'checking'"
        :size="40"
        class="animate-spin text-[var(--accent)]"
      />
      <span
        v-else-if="state === 'success'"
        class="flex h-16 w-16 items-center justify-center rounded-full"
        style="background: var(--accent-soft); color: var(--accent)"
      >
        <BadgeCheck :size="34" :stroke-width="1.8" />
      </span>
      <span
        v-else
        class="flex h-16 w-16 items-center justify-center rounded-full"
        style="background: var(--brand-soft); color: var(--brand)"
      >
        <MailX :size="34" :stroke-width="1.8" />
      </span>
    </div>

    <div v-if="state === 'success'" class="mt-6 grid gap-2">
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
        :to="store.user ? '/login' : '/cadastro'"
        class="btn-ghost-outline min-h-12 w-full text-base no-underline"
      >
        {{ store.user ? 'Entrar' : 'Criar conta grátis' }}
      </RouterLink>
    </div>

    <div v-else-if="state === 'error'" class="mt-6 grid gap-2">
      <RouterLink to="/login" class="btn-primary-cfp min-h-12 w-full text-base">
        Entrar
      </RouterLink>
      <RouterLink
        to="/ajustes?group=account"
        class="btn-ghost-outline min-h-12 w-full text-base no-underline"
      >
        Reenviar em Ajustes
      </RouterLink>
    </div>

    <template #note>
      O Tijolinho organiza seus depósitos. Seu dinheiro fica no seu banco.
    </template>
  </AuthLayout>
</template>
