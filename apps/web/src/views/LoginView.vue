<script setup lang="ts">
// Login do Tijolinho SaaS no layout único de autenticação
// (AuthLayout), igual a cadastro e recuperação. Erro sempre
// genérico, no campo da senha, sem revelar se o e-mail existe.
import { onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, validEmail } from '../utils'
import type { PublicUser } from '@tijolinho/shared/types'
import Field from '../components/Field.vue'
import PasswordField from '../components/PasswordField.vue'
import AuthLayout from '../components/AuthLayout.vue'

const router = useRouter()
const route = useRoute()
const store = useAppStore()
const form = reactive({ email: '', password: '' })
const errors = reactive<Record<string, string>>({})
const busy = ref(false)
const googleConfigured = ref(false)

// Volta do login com Google (ou de outro fluxo) pode trazer ?error=:
// a mensagem aparece no campo da senha, como qualquer erro de login.
if (typeof route.query.error === 'string' && route.query.error) {
  errors.password = route.query.error
}

onMounted(async () => {
  try {
    const status = await api<{ configured: boolean }>('/api/auth/google/status')
    googleConfigured.value = status.configured
  } catch {
    // Sem status, sem botão: o login por e-mail segue normal.
  }
})

async function submit() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (!validEmail(form.email)) errors.email = 'Informe um e-mail válido.'
  if (!form.password) errors.password = 'Informe a senha.'
  if (Object.keys(errors).length) return focusFirstInvalid()
  busy.value = true
  try {
    const data = await api<{ user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: form.email.trim(), password: form.password })
    })
    store.setSession(data.user)
    await router.replace('/visao-geral')
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
    } else {
      // Erro genérico: nunca revela se o e-mail existe.
      errors.password = error instanceof Error ? error.message : 'E-mail ou senha inválidos.'
    }
    focusFirstInvalid()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthLayout
    title="Entrar"
    subtitle="Acesse sua conta para ver seus desafios."
    aria-label="Entrar"
  >
    <form @submit.prevent="submit" novalidate>
      <div class="grid gap-4">
        <Field label="E-mail" span="span-12" html-for="login-email" :error="errors.email">
          <input
            id="login-email"
            v-model="form.email"
            class="cfp-input"
            type="email"
            maxlength="160"
            autocomplete="email"
            placeholder="voce@exemplo.com"
            :aria-invalid="Boolean(errors.email)"
            @input="delete errors.email"
          />
        </Field>
        <Field label="Senha" span="span-12" html-for="login-password" :error="errors.password">
          <PasswordField
            id="login-password"
            v-model="form.password"
            autocomplete="current-password"
            placeholder="Sua senha"
            :invalid="Boolean(errors.password)"
            @input="delete errors.password"
          />
        </Field>
      </div>
      <p class="mt-2 text-right text-sm">
        <RouterLink
          to="/esqueci-senha"
          class="inline-flex min-h-11 items-center font-medium text-[var(--accent)] no-underline hover:underline"
        >
          Esqueci minha senha
        </RouterLink>
      </p>
      <button type="submit" class="btn-primary-cfp min-h-12 w-full text-base" :disabled="busy">
        {{ busy ? 'Entrando…' : 'Entrar' }}
      </button>
    </form>

    <template v-if="googleConfigured">
      <div class="mt-6 flex items-center gap-3 text-xs text-[var(--dim)]" aria-hidden="true">
        <span class="h-px flex-1" style="background: var(--border)" />
        ou
        <span class="h-px flex-1" style="background: var(--border)" />
      </div>
      <a href="/api/auth/google" class="btn-ghost-outline mt-4 min-h-12 w-full text-base no-underline">
        Continuar com o Google
      </a>
    </template>

    <template #footer>
      Ainda não tem conta?
      <RouterLink
        to="/cadastro"
        class="font-semibold whitespace-nowrap text-[var(--accent)] no-underline hover:underline"
      >
        Criar conta grátis
      </RouterLink>
    </template>
    <template #note>
      O Tijolinho organiza seus depósitos. Seu dinheiro fica no seu banco.
    </template>
  </AuthLayout>
</template>
