<script setup lang="ts">
// Esqueci minha senha: pede o e-mail e dispara o link de redefinição.
// A resposta é sempre genérica (não revela se o e-mail tem conta).
// Se o envio de e-mail não estiver configurado no serviço, a tela
// avisa com honestidade antes do formulário.
import { reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowLeft, BrickWall, MailWarning } from 'lucide-vue-next'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, validEmail } from '../utils'
import Field from '../components/Field.vue'

const store = useAppStore()
const email = ref('')
const errors = reactive<Record<string, string>>({})
const busy = ref(false)
const sent = ref(false)
const sentEmailConfigured = ref(true)

async function submit() {
  delete errors.email
  if (!validEmail(email.value)) {
    errors.email = 'Informe um e-mail válido.'
    return focusFirstInvalid()
  }
  busy.value = true
  try {
    const data = await api<{ ok: boolean; emailConfigured: boolean }>(
      '/api/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email: email.value.trim() }) }
    )
    sentEmailConfigured.value = data.emailConfigured
    sent.value = true
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      focusFirstInvalid()
    } else {
      store.toast(error instanceof Error ? error.message : 'Não foi possível enviar.', true)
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
      <h1 class="font-display mt-5 text-2xl font-bold text-[var(--text)]">Esqueci minha senha</h1>

      <template v-if="sent">
        <p v-if="sentEmailConfigured" class="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          Se este e-mail tiver conta, você receberá um link para redefinir a senha. Confira
          também a caixa de spam.
        </p>
        <p v-else class="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          A recuperação de senha por e-mail ainda não está configurada neste serviço, então
          nenhum link foi enviado. Fale com o administrador do serviço para recuperar o acesso.
        </p>
        <RouterLink to="/login" class="btn-primary-cfp mt-6 min-h-12 w-full text-base">
          Voltar para entrar
        </RouterLink>
      </template>

      <template v-else>
        <p class="mt-1 text-sm text-[var(--dim)]">
          Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha.
        </p>

        <div
          v-if="!store.emailConfigured"
          class="mt-4 flex gap-3 rounded-lg p-3 text-sm leading-relaxed"
          style="background: var(--brand-soft); color: var(--text)"
          role="note"
        >
          <MailWarning :size="18" class="mt-0.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <p>
            A recuperação de senha por e-mail ainda não está configurada neste serviço. Enquanto
            isso, guarde bem a sua senha; se esquecer, fale com o administrador do serviço.
          </p>
        </div>

        <form class="mt-6" novalidate @submit.prevent="submit">
          <Field label="E-mail" span="span-12" :error="errors.email">
            <input
              v-model="email"
              class="cfp-input"
              type="email"
              maxlength="160"
              autocomplete="email"
              placeholder="voce@exemplo.com"
              :aria-invalid="Boolean(errors.email)"
              @input="delete errors.email"
            />
          </Field>
          <button type="submit" class="btn-primary-cfp mt-6 min-h-12 w-full text-base" :disabled="busy">
            {{ busy ? 'Enviando…' : 'Enviar link de redefinição' }}
          </button>
        </form>
      </template>
    </div>
  </main>
</template>
