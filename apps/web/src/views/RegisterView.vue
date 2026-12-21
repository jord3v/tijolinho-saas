<script setup lang="ts">
// Cadastro aberto do Tijolinho SaaS: cartão centralizado, medidor de
// força de senha, aceite dos termos e honeypot anti-robô. Validação
// no padrão do Jorge: campo vermelho + helper em pt-BR embaixo.
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { BrickWall } from 'lucide-vue-next'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, validEmail } from '../utils'
import type { PublicUser } from '@tijolinho/shared/types'
import Field from '../components/Field.vue'
import PasswordField from '../components/PasswordField.vue'

const router = useRouter()
const store = useAppStore()
const form = reactive({
  name: '',
  email: '',
  password: '',
  passwordConfirmation: '',
  termsAccepted: false,
  website: '' // honeypot: humano não vê nem preenche
})
const errors = reactive<Record<string, string>>({})
const busy = ref(false)
const googleConfigured = ref(false)

onMounted(async () => {
  try {
    const status = await api<{ configured: boolean }>('/api/auth/google/status')
    googleConfigured.value = status.configured
  } catch {
    // Sem status, sem botão: o cadastro por e-mail segue normal.
  }
})

// Regra da senha: 10+ caracteres com letras e números. Acima disso,
// comprimento e variedade sobem o medidor para forte.
const passwordStrength = computed<'fraca' | 'média' | 'forte' | null>(() => {
  const password = form.password
  if (!password) return null
  const hasLetters = /[a-zA-ZÀ-ÿ]/.test(password)
  const hasNumbers = /\d/.test(password)
  if (password.length < 10 || !hasLetters || !hasNumbers) return 'fraca'
  const varied = /[a-zà-ÿ]/.test(password) && /[A-ZÀ-Ÿ]/.test(password)
  const hasSymbol = /[^a-zA-ZÀ-ÿ0-9]/.test(password)
  if (password.length >= 14 && (varied || hasSymbol)) return 'forte'
  return 'média'
})

const strengthSegments = computed(() => {
  const level = passwordStrength.value
  const filled = level === 'forte' ? 3 : level === 'média' ? 2 : level === 'fraca' ? 1 : 0
  const color =
    level === 'forte'
      ? 'var(--income)'
      : level === 'média'
        ? 'var(--warn)'
        : 'var(--expense)'
  return [0, 1, 2].map((index) => (index < filled ? color : 'var(--surface-2)'))
})

async function submit() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (form.name.trim().length < 2) errors.name = 'Informe o seu nome.'
  if (!validEmail(form.email)) errors.email = 'Informe um e-mail válido.'
  if (!form.password) {
    errors.password = 'Crie uma senha.'
  } else if (passwordStrength.value === 'fraca') {
    errors.password = 'Use 10 ou mais caracteres, com letras e números.'
  }
  if (!form.passwordConfirmation) {
    errors.passwordConfirmation = 'Repita a senha.'
  } else if (form.passwordConfirmation !== form.password) {
    errors.passwordConfirmation = 'As senhas não conferem.'
  }
  if (!form.termsAccepted) {
    errors.termsAccepted = 'É preciso aceitar os Termos de Uso e a Política de Privacidade.'
  }
  if (Object.keys(errors).length) return focusFirstInvalid()

  busy.value = true
  try {
    const data = await api<{ user: PublicUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        passwordConfirmation: form.passwordConfirmation,
        termsAccepted: true,
        website: form.website
      })
    })
    store.setSession(data.user)
    store.toast('Conta criada. Bem-vindo ao Tijolinho!')
    await router.replace('/visao-geral')
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      focusFirstInvalid()
    } else {
      store.toast(
        error instanceof Error ? error.message : 'Não foi possível criar a conta. Tente novamente.',
        true
      )
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-md flex-col px-4 py-6 md:py-14">
    <RouterLink
      to="/"
      class="mx-auto inline-flex items-center gap-2 text-xl font-bold text-[var(--text)] no-underline"
    >
      <BrickWall :size="28" class="text-[var(--brand)]" aria-hidden="true" />
      Tijolinho
    </RouterLink>

    <section
      class="rise mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl shadow-slate-900/5 sm:mt-6 sm:p-8"
      aria-label="Criar conta"
    >
      <h1 class="font-display text-2xl font-bold">Criar conta</h1>
      <p class="mt-1 text-sm text-[var(--dim)]">
        Grátis nesta fase. Monte seu primeiro desafio em menos de um minuto.
      </p>

      <form class="relative mt-5 sm:mt-6" @submit.prevent="submit" novalidate>
        <div class="grid gap-4">
          <Field label="Nome" span="span-12" :error="errors.name">
            <input
              id="register-name"
              v-model="form.name"
              class="cfp-input"
              type="text"
              maxlength="80"
              autocomplete="name"
              placeholder="Seu nome"
              :aria-invalid="Boolean(errors.name)"
              @input="delete errors.name"
            />
          </Field>
          <Field label="E-mail" span="span-12" :error="errors.email">
            <input
              id="register-email"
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
              id="register-password"
              v-model="form.password"
              autocomplete="new-password"
              placeholder="Crie uma senha"
              :invalid="Boolean(errors.password)"
              @input="delete errors.password"
            />
            <div v-if="passwordStrength" class="mt-2">
              <div class="flex gap-1.5" aria-hidden="true">
                <span
                  v-for="(color, index) in strengthSegments"
                  :key="index"
                  class="h-1.5 flex-1 rounded-full transition-colors"
                  :style="{ background: color }"
                />
              </div>
              <p class="mt-1.5 text-xs text-[var(--dim)]">
                Senha {{ passwordStrength }}.
                <span v-if="passwordStrength === 'fraca'">
                  Use 10 ou mais caracteres, com letras e números.
                </span>
              </p>
            </div>
            <p v-else class="mt-1.5 text-xs text-[var(--dim)]">
              Use 10 ou mais caracteres, com letras e números.
            </p>
          </Field>
          <Field label="Confirmar senha" span="span-12" :error="errors.passwordConfirmation">
            <PasswordField
              id="register-password-confirmation"
              v-model="form.passwordConfirmation"
              autocomplete="new-password"
              placeholder="Repita a senha"
              :invalid="Boolean(errors.passwordConfirmation)"
              @input="delete errors.passwordConfirmation"
            />
          </Field>
        </div>

        <div class="mt-4 sm:mt-5">
          <label class="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed">
            <input
              v-model="form.termsAccepted"
              type="checkbox"
              class="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
              :aria-invalid="Boolean(errors.termsAccepted)"
              @change="delete errors.termsAccepted"
            />
            <span>
              Li e aceito os
              <RouterLink
                to="/termos"
                target="_blank"
                rel="noopener"
                class="font-semibold text-[var(--accent)] no-underline hover:underline"
                @click.stop
              >
                Termos de Uso
              </RouterLink>
              e a
              <RouterLink
                to="/privacidade"
                target="_blank"
                rel="noopener"
                class="font-semibold text-[var(--accent)] no-underline hover:underline"
                @click.stop
              >
                Política de Privacidade</RouterLink
              >.
            </span>
          </label>
          <p v-if="errors.termsAccepted" class="field-error">{{ errors.termsAccepted }}</p>
        </div>

        <!-- Honeypot: fora da tela, robô preenche e o servidor descarta -->
        <div class="absolute top-auto -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
          <input
            v-model="form.website"
            name="website"
            type="text"
            tabindex="-1"
            autocomplete="off"
          />
        </div>

        <button type="submit" class="btn-primary-cfp mt-5 min-h-12 sm:mt-6 w-full text-base" :disabled="busy">
          {{ busy ? 'Criando conta…' : 'Criar conta' }}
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

      <p class="mt-4 text-center text-sm text-[var(--dim)] sm:mt-6">
        Já tem conta?
        <RouterLink to="/login" class="font-semibold text-[var(--accent)] no-underline hover:underline">
          Entrar
        </RouterLink>
      </p>
    </section>

    <p class="mt-4 text-center text-xs text-[var(--dim)] sm:mt-5">
      O Tijolinho organiza seus depósitos. Seu dinheiro fica no seu banco.
    </p>
  </main>
</template>
