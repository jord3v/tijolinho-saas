<script setup lang="ts">
// Esqueci minha senha: pede o e-mail e dispara o link de redefinição.
// A resposta é sempre genérica (não revela se o e-mail tem conta).
// Se o envio de e-mail não estiver configurado no serviço, a tela
// avisa com honestidade antes do formulário.
import { reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { MailWarning } from 'lucide-vue-next'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, validEmail } from '../utils'
import Field from '../components/Field.vue'
import AuthLayout from '../components/AuthLayout.vue'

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
  <AuthLayout
    title="Esqueci minha senha"
    subtitle="Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha."
    aria-label="Esqueci minha senha"
  >
    <template v-if="sent">
      <p v-if="sentEmailConfigured" class="text-sm leading-relaxed text-[var(--dim)]">
        Se este e-mail tiver conta, você receberá um link para redefinir a senha. Confira
        também a caixa de spam.
      </p>
      <p v-else class="text-sm leading-relaxed text-[var(--dim)]">
        A recuperação de senha por e-mail ainda não está configurada neste serviço, então
        nenhum link foi enviado. Fale com o administrador do serviço para recuperar o acesso.
      </p>
      <RouterLink to="/login" class="btn-primary-cfp mt-6 min-h-12 w-full text-base">
        Voltar para entrar
      </RouterLink>
    </template>

    <template v-else>
      <div
        v-if="!store.emailConfigured"
        class="mb-5 flex gap-3 rounded-lg p-3 text-sm leading-relaxed"
        style="background: var(--brand-soft); color: var(--text)"
        role="note"
      >
        <MailWarning :size="18" class="mt-0.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
        <p>
          A recuperação de senha por e-mail ainda não está configurada neste serviço. Enquanto
          isso, guarde bem a sua senha; se esquecer, fale com o administrador do serviço.
        </p>
      </div>

      <form novalidate @submit.prevent="submit">
        <Field label="E-mail" span="span-12" html-for="forgot-email" :error="errors.email">
          <input
            id="forgot-email"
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
        <button type="submit" class="btn-primary-cfp mt-5 min-h-12 w-full text-base sm:mt-6" :disabled="busy">
          {{ busy ? 'Enviando…' : 'Enviar link de redefinição' }}
        </button>
      </form>
    </template>

    <template #footer>
      Lembrou a senha?
      <RouterLink to="/login" class="font-semibold whitespace-nowrap text-[var(--accent)] no-underline hover:underline">
        Entrar
      </RouterLink>
    </template>
    <template #note>
      O Tijolinho organiza seus depósitos. Seu dinheiro fica no seu banco.
    </template>
  </AuthLayout>
</template>
