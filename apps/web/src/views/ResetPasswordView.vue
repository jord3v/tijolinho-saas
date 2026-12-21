<script setup lang="ts">
// Redefinir senha a partir do link do e-mail (?token=...). Sem token,
// a tela explica que o link é inválido em vez de mostrar o formulário.
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeft, BrickWall, Link2Off } from 'lucide-vue-next'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid } from '../utils'
import Field from '../components/Field.vue'
import PasswordField from '../components/PasswordField.vue'

const route = useRoute()
const router = useRouter()
const store = useAppStore()

const token = computed(() => {
  const raw = route.query.token
  const value = Array.isArray(raw) ? raw[0] : raw
  return value?.trim() ?? ''
})

const form = reactive({ password: '', passwordConfirmation: '' })
const errors = reactive<Record<string, string>>({})
const busy = ref(false)

async function submit() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (
    form.password.length < 10 ||
    !/[a-zA-Z]/.test(form.password) ||
    !/\d/.test(form.password)
  ) {
    errors.password = 'Use pelo menos 10 caracteres, com letras e números.'
  }
  if (form.passwordConfirmation !== form.password) {
    errors.passwordConfirmation = 'A confirmação não confere com a nova senha.'
  }
  if (Object.keys(errors).length) return focusFirstInvalid()
  busy.value = true
  try {
    await api('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        token: token.value,
        password: form.password,
        passwordConfirmation: form.passwordConfirmation
      })
    })
    store.toast('Senha redefinida. Entre com a nova senha.')
    await router.replace('/login')
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      focusFirstInvalid()
    } else {
      // Token vencido/usado cai aqui: mensagem do servidor, sem campo.
      errors.password =
        error instanceof Error
          ? error.message
          : 'Não foi possível redefinir a senha. Peça um novo link.'
      focusFirstInvalid()
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-md flex-col px-4 py-10 md:py-16">
    <RouterLink
      to="/login"
      class="mb-4 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-[var(--dim)] no-underline hover:text-[var(--text)]"
    >
      <ArrowLeft :size="16" aria-hidden="true" />
      Voltar para entrar
    </RouterLink>

    <div
      class="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl shadow-slate-900/5 sm:p-8"
    >
      <span class="inline-flex items-center gap-2 text-lg font-bold text-[var(--text)]">
        <BrickWall :size="24" class="text-[var(--brand)]" aria-hidden="true" />
        Tijolinho
      </span>
      <h1 class="font-display mt-5 text-2xl font-bold text-[var(--text)]">Criar nova senha</h1>

      <template v-if="!token">
        <div class="mt-4 flex gap-3 text-sm leading-relaxed text-[var(--dim)]">
          <Link2Off :size="18" class="mt-0.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <p>
            Este link de redefinição é inválido ou está incompleto. Peça um novo link na tela
            de esqueci minha senha.
          </p>
        </div>
        <RouterLink to="/esqueci-senha" class="btn-primary-cfp mt-6 min-h-12 w-full text-base">
          Pedir novo link
        </RouterLink>
      </template>

      <template v-else>
        <p class="mt-1 text-sm text-[var(--dim)]">
          Escolha uma senha com pelo menos 10 caracteres, com letras e números.
        </p>
        <form class="mt-6 grid gap-4" novalidate @submit.prevent="submit">
          <Field label="Nova senha" span="span-12" :error="errors.password">
            <PasswordField
              id="reset-password"
              v-model="form.password"
              autocomplete="new-password"
              placeholder="Pelo menos 10 caracteres, com letras e números"
              :invalid="Boolean(errors.password)"
              @input="delete errors.password"
            />
          </Field>
          <Field label="Confirmar nova senha" span="span-12" :error="errors.passwordConfirmation">
            <PasswordField
              id="reset-password-confirmation"
              v-model="form.passwordConfirmation"
              autocomplete="new-password"
              :invalid="Boolean(errors.passwordConfirmation)"
              @input="delete errors.passwordConfirmation"
            />
          </Field>
          <button type="submit" class="btn-primary-cfp mt-2 min-h-12 w-full text-base" :disabled="busy">
            {{ busy ? 'Salvando…' : 'Salvar nova senha' }}
          </button>
        </form>
      </template>
    </div>
  </main>
</template>
