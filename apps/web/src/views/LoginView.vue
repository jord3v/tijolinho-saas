<script setup lang="ts">
// Login do Tijolinho SaaS em dois painéis no desktop (apresentação +
// formulário) e empilhado no celular. Erro sempre genérico, no campo
// da senha, sem revelar se o e-mail existe.
import { onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { BellRing, BrickWall, Medal, ShieldCheck } from 'lucide-vue-next'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, validEmail } from '../utils'
import type { PublicUser } from '@tijolinho/shared/types'
import Field from '../components/Field.vue'
import PasswordField from '../components/PasswordField.vue'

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
  <main class="mx-auto w-full max-w-6xl px-4 py-8 md:px-6 lg:py-14">
    <div
      class="rise grid overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl shadow-slate-900/5 lg:grid-cols-2"
    >
      <section
        class="order-2 p-6 sm:p-10 lg:order-1 lg:border-r lg:border-[var(--border)]"
        style="background: var(--bg)"
        aria-label="Sobre o Tijolinho"
      >
        <RouterLink
          to="/"
          class="inline-flex items-center gap-2 text-xl font-bold text-[var(--text)] no-underline"
        >
          <BrickWall :size="28" class="text-[var(--brand)]" aria-hidden="true" />
          Tijolinho
        </RouterLink>
        <h1 class="font-display mt-6 text-3xl leading-tight font-bold">
          Construa sua reserva, um tijolinho por vez.
        </h1>
        <p class="mt-3 max-w-md leading-relaxed text-[var(--dim)]">
          Desafios de 52 semanas e caixinhas com as cédulas reais do real. O dinheiro fica no seu
          banco; aqui cada depósito vira um tijolinho na sua reserva.
        </p>
        <ul class="mt-6 space-y-2.5 text-sm text-[var(--dim)]">
          <li class="flex items-center gap-2">
            <ShieldCheck :size="16" class="shrink-0 text-[var(--accent)]" aria-hidden="true" />
            Não é banco e não guarda seu dinheiro: ele fica na sua conta.
          </li>
          <li class="flex items-center gap-2">
            <Medal :size="16" class="shrink-0 text-[var(--accent)]" aria-hidden="true" />
            42 medalhas secretas para manter a constância.
          </li>
          <li class="flex items-center gap-2">
            <BellRing :size="16" class="shrink-0 text-[var(--accent)]" aria-hidden="true" />
            Lembrete no celular no dia do depósito, se você quiser.
          </li>
        </ul>
      </section>

      <section
        class="order-1 border-b border-[var(--border)] p-6 sm:p-10 lg:order-2 lg:border-b-0"
        aria-label="Entrar"
      >
        <h2 class="font-display text-2xl font-bold">Entrar</h2>
        <p class="mt-1 text-sm text-[var(--dim)]">Acesse sua conta para ver seus desafios.</p>
        <form class="mt-6" @submit.prevent="submit" novalidate>
          <div class="grid gap-4">
            <Field label="E-mail" span="span-12" :error="errors.email">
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
            <Field label="Senha" span="span-12" :error="errors.password">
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
          <p class="mt-3 text-right text-sm">
            <RouterLink
              to="/esqueci-senha"
              class="font-medium text-[var(--accent)] no-underline hover:underline"
            >
              Esqueci minha senha
            </RouterLink>
          </p>
          <button type="submit" class="btn-primary-cfp mt-4 min-h-12 w-full text-base" :disabled="busy">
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

        <p class="mt-6 text-center text-sm text-[var(--dim)]">
          Ainda não tem conta?
          <RouterLink
            to="/cadastro"
            class="font-semibold text-[var(--accent)] no-underline hover:underline"
          >
            Criar conta grátis
          </RouterLink>
        </p>
      </section>
    </div>
  </main>
</template>
