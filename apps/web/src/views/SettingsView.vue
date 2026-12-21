<script setup lang="ts">
// Ajustes no padrão do Controle Financeiro Pessoal: abas de grupo no
// topo em largura total (sem navegação lateral), um grupo por vez.
// Conta e segurança | Notificações | Usuários (só admin).
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Bell,
  Download,
  MonitorSmartphone,
  Search,
  ShieldCheck,
  Trash2,
  Users
} from 'lucide-vue-next'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid } from '../utils'
import type { AdminOverview, AdminUserRow, PublicUser, SessionInfo } from '@tijolinho/shared/types'
import Field from '../components/Field.vue'
import Modal from '../components/Modal.vue'
import PasswordField from '../components/PasswordField.vue'
import PushSettings from '../components/PushSettings.vue'
import PageHeader from '../components/PageHeader.vue'

type Group = 'account' | 'notifications' | 'users'

const route = useRoute()
const router = useRouter()
const store = useAppStore()

const isAdmin = computed(() => store.user?.role === 'admin')

// Links antigos em português (?grupo=conta) são aceitos e reescritos
// para o inglês (?group=account).
const LEGACY_GROUPS: Record<string, Group> = {
  conta: 'account',
  notificacoes: 'notifications',
  usuarios: 'users'
}

function groupFromQuery(): Group {
  const raw = route.query.group
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === 'account' || value === 'notifications' || value === 'users') return value
  const legacyRaw = route.query.grupo
  const legacy = Array.isArray(legacyRaw) ? legacyRaw[0] : legacyRaw
  if (legacy && LEGACY_GROUPS[legacy]) return LEGACY_GROUPS[legacy]
  return 'account'
}

const group = computed<Group>(() => {
  const wanted = groupFromQuery()
  return wanted === 'users' && !isAdmin.value ? 'account' : wanted
})

async function setGroup(next: Group) {
  const query: Record<string, string | string[] | null | undefined> = {
    ...route.query,
    group: next
  }
  delete query.grupo
  await router.replace({ query })
}

// Reescreve ?grupo=... para ?group=... sem recarregar a página.
watch(
  () => route.query.grupo,
  async (legacy) => {
    if (legacy) await setGroup(groupFromQuery())
  },
  { immediate: true }
)

const tabs = computed<
  { id: Group; label: string; shortLabel: string; icon: typeof ShieldCheck }[]
>(() => {
  const base: { id: Group; label: string; shortLabel: string; icon: typeof ShieldCheck }[] = [
    { id: 'account', label: 'Conta e segurança', shortLabel: 'Conta', icon: ShieldCheck },
    { id: 'notifications', label: 'Notificações', shortLabel: 'Avisos', icon: Bell }
  ]
  if (isAdmin.value)
    base.push({ id: 'users', label: 'Usuários', shortLabel: 'Usuários', icon: Users })
  return base
})

function fmtDateTime(timestamp: number | null): string {
  if (!timestamp) return '—'
  return new Date(timestamp).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function fmtDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('pt-BR')
}

function applyFieldErrors(errors: Record<string, string>, error: unknown): boolean {
  if (error instanceof ApiError && Object.keys(error.fields).length) {
    Object.assign(errors, error.fields)
    focusFirstInvalid()
    return true
  }
  return false
}

// ---------- Perfil ----------
const profileName = ref(store.user?.name ?? '')
const profileErrors = reactive<Record<string, string>>({})
const savingProfile = ref(false)
const resendingVerification = ref(false)

watch(
  () => store.user?.name,
  (name) => {
    if (name !== undefined && document.activeElement?.id !== 'settings-name') {
      profileName.value = name
    }
  }
)

async function saveProfile() {
  delete profileErrors.name
  if (profileName.value.trim().length < 2) {
    profileErrors.name = 'Informe seu nome (pelo menos 2 letras).'
    return focusFirstInvalid()
  }
  savingProfile.value = true
  try {
    const data = await api<{ user: PublicUser }>('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify({ name: profileName.value.trim() })
    })
    store.setSession(data.user)
    profileName.value = data.user.name
    store.toast('Perfil atualizado.')
  } catch (error) {
    if (!applyFieldErrors(profileErrors, error)) {
      store.toast(error instanceof Error ? error.message : 'Não foi possível salvar.', true)
    }
  } finally {
    savingProfile.value = false
  }
}

async function resendVerification() {
  resendingVerification.value = true
  try {
    await api('/api/auth/resend-verification', { method: 'POST', body: '{}' })
    store.toast('E-mail de verificação reenviado. Confira sua caixa de entrada.')
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível reenviar.', true)
  } finally {
    resendingVerification.value = false
  }
}

// ---------- Senha ----------
const passwordForm = reactive({ currentPassword: '', newPassword: '', newPasswordConfirmation: '' })
const passwordErrors = reactive<Record<string, string>>({})
const changingPassword = ref(false)

const passwordStrength = computed(() => {
  const value = passwordForm.newPassword
  if (!value) return 0
  let score = 0
  if (value.length >= 10) score++
  if (/[a-zA-Z]/.test(value) && /\d/.test(value)) score++
  if (value.length >= 14) score++
  if (/[^a-zA-Z0-9]/.test(value)) score++
  return score
})
const strengthLabel = computed(
  () => ['', 'Fraca', 'Razoável', 'Boa', 'Forte'][passwordStrength.value] ?? ''
)

function validNewPassword(value: string): boolean {
  return value.length >= 10 && /[a-zA-Z]/.test(value) && /\d/.test(value)
}

async function changePassword() {
  for (const key of Object.keys(passwordErrors)) delete passwordErrors[key]
  if (!passwordForm.currentPassword) passwordErrors.currentPassword = 'Informe a senha atual.'
  if (!validNewPassword(passwordForm.newPassword)) {
    passwordErrors.newPassword = 'Use pelo menos 10 caracteres, com letras e números.'
  }
  if (passwordForm.newPasswordConfirmation !== passwordForm.newPassword) {
    passwordErrors.newPasswordConfirmation = 'A confirmação não confere com a nova senha.'
  }
  if (Object.keys(passwordErrors).length) return focusFirstInvalid()
  changingPassword.value = true
  try {
    await api('/api/account/change-password', {
      method: 'POST',
      body: JSON.stringify(passwordForm)
    })
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.newPasswordConfirmation = ''
    store.toast('Senha alterada. As outras sessões foram encerradas.')
    await loadSessions()
  } catch (error) {
    if (!applyFieldErrors(passwordErrors, error)) {
      store.toast(error instanceof Error ? error.message : 'Não foi possível trocar a senha.', true)
    }
  } finally {
    changingPassword.value = false
  }
}

// ---------- Sessões ----------
const sessions = ref<SessionInfo[]>([])
const loadingSessions = ref(true)
const revokingId = ref<string | null>(null)
const revokingOthers = ref(false)

function browserSummary(userAgent: string | null): string {
  if (!userAgent) return 'Aparelho desconhecido'
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /OPR\//.test(userAgent)
      ? 'Opera'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Chrome\//.test(userAgent)
          ? 'Chrome'
          : /Safari\//.test(userAgent)
            ? 'Safari'
            : 'Navegador'
  const os = /iPhone|iPad/.test(userAgent)
    ? 'iPhone/iPad'
    : /Android/.test(userAgent)
      ? 'Android'
      : /Windows/.test(userAgent)
        ? 'Windows'
        : /Mac OS/.test(userAgent)
          ? 'Mac'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : ''
  return os ? `${browser} · ${os}` : browser
}

async function loadSessions() {
  loadingSessions.value = true
  try {
    const data = await api<{ sessions: SessionInfo[] }>('/api/account/sessions')
    sessions.value = data.sessions
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível carregar as sessões.', true)
  } finally {
    loadingSessions.value = false
  }
}

async function revokeSession(session: SessionInfo) {
  revokingId.value = session.id
  try {
    const data = await api<{ revokedCurrent?: boolean }>(`/api/account/sessions/${session.id}`, {
      method: 'DELETE'
    })
    if (data.revokedCurrent) {
      await store.logout()
      await router.replace('/login')
      store.toast('Sessão encerrada.')
      return
    }
    sessions.value = sessions.value.filter((item) => item.id !== session.id)
    store.toast('Sessão encerrada.')
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível encerrar a sessão.', true)
  } finally {
    revokingId.value = null
  }
}

async function revokeOtherSessions() {
  revokingOthers.value = true
  try {
    await api('/api/account/sessions/revoke-others', { method: 'POST', body: '{}' })
    store.toast('As outras sessões foram encerradas.')
    await loadSessions()
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível encerrar as sessões.', true)
  } finally {
    revokingOthers.value = false
  }
}

// ---------- Meus dados / excluir conta ----------
const exporting = ref(false)

async function exportData() {
  exporting.value = true
  try {
    const response = await fetch('/api/account/export')
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      throw new Error(data.error ?? 'Não foi possível exportar seus dados.')
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'tijolinho-meus-dados.json'
    link.click()
    URL.revokeObjectURL(url)
    store.toast('Exportação baixada.')
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível exportar.', true)
  } finally {
    exporting.value = false
  }
}

const deleteOpen = ref(false)
const deleteForm = reactive({ password: '', confirmation: '' })
const deleteErrors = reactive<Record<string, string>>({})
const deleting = ref(false)

function openDelete() {
  deleteForm.password = ''
  deleteForm.confirmation = ''
  for (const key of Object.keys(deleteErrors)) delete deleteErrors[key]
  deleteOpen.value = true
}

async function deleteAccount() {
  for (const key of Object.keys(deleteErrors)) delete deleteErrors[key]
  if (!deleteForm.password) deleteErrors.password = 'Informe sua senha para confirmar.'
  if (deleteForm.confirmation !== 'EXCLUIR') {
    deleteErrors.confirmation = 'Digite EXCLUIR para confirmar.'
  }
  if (Object.keys(deleteErrors).length) return focusFirstInvalid()
  deleting.value = true
  try {
    await api('/api/account/delete', {
      method: 'POST',
      body: JSON.stringify({ password: deleteForm.password, confirmation: 'EXCLUIR' })
    })
    deleteOpen.value = false
    await store.logout()
    await router.replace('/')
    store.toast('Sua conta foi excluída.')
  } catch (error) {
    if (!applyFieldErrors(deleteErrors, error)) {
      store.toast(error instanceof Error ? error.message : 'Não foi possível excluir a conta.', true)
    }
  } finally {
    deleting.value = false
  }
}

// ---------- Usuários (admin) ----------
const overview = ref<AdminOverview | null>(null)
const adminUsers = ref<AdminUserRow[]>([])
const loadingAdmin = ref(false)
const adminLoaded = ref(false)
const userSearch = ref('')
const userStatus = ref<'all' | 'active' | 'disabled'>('all')
let searchTimer: ReturnType<typeof setTimeout> | undefined

const metrics = computed(() => {
  const o = overview.value
  if (!o) return []
  return [
    { label: 'Usuários', value: String(o.usersTotal) },
    { label: 'Ativos (7 dias)', value: String(o.usersActive7d) },
    { label: 'Ativos (30 dias)', value: String(o.usersActive30d) },
    { label: 'Desafios', value: String(o.challengesTotal) },
    { label: 'Depósitos feitos / total', value: `${o.depositsCompleted} / ${o.depositsTotal}` },
    { label: 'Cadastros (30 dias)', value: String(o.signupsLast30d) },
    { label: 'Desativados', value: String(o.usersDisabled) }
  ]
})

async function loadAdminUsers() {
  const params = new URLSearchParams()
  if (userSearch.value.trim()) params.set('q', userSearch.value.trim())
  if (userStatus.value !== 'all') params.set('status', userStatus.value)
  const query = params.toString()
  const data = await api<{ users: AdminUserRow[] }>(
    `/api/admin/users${query ? `?${query}` : ''}`
  )
  adminUsers.value = data.users
}

async function loadAdmin() {
  loadingAdmin.value = true
  try {
    const [overviewData] = await Promise.all([
      api<{ overview: AdminOverview }>('/api/admin/overview'),
      loadAdminUsers()
    ])
    overview.value = overviewData.overview
    adminLoaded.value = true
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível carregar os usuários.', true)
  } finally {
    loadingAdmin.value = false
  }
}

function onUserSearch() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    loadAdminUsers().catch((error: unknown) =>
      store.toast(error instanceof Error ? error.message : 'Não foi possível buscar.', true)
    )
  }, 300)
}

async function setUserStatusFilter(status: 'all' | 'active' | 'disabled') {
  userStatus.value = status
  try {
    await loadAdminUsers()
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível filtrar.', true)
  }
}

const statusTarget = ref<AdminUserRow | null>(null)
const changingStatus = ref(false)

async function confirmUserStatus() {
  const target = statusTarget.value
  if (!target) return
  const nextStatus = target.status === 'disabled' ? 'active' : 'disabled'
  changingStatus.value = true
  try {
    await api(`/api/admin/users/${target.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus })
    })
    statusTarget.value = null
    store.toast(
      nextStatus === 'disabled'
        ? `Conta de ${target.name} desativada.`
        : `Conta de ${target.name} reativada.`
    )
    await loadAdmin()
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível alterar o status.', true)
  } finally {
    changingStatus.value = false
  }
}

watch(group, (value) => {
  if (value === 'users' && isAdmin.value && !adminLoaded.value) void loadAdmin()
})

onMounted(() => {
  void loadSessions()
  if (group.value === 'users' && isAdmin.value) void loadAdmin()
})
</script>

<template>
  <main class="page">
    <PageHeader
      title="Ajustes"
      :subtitle="`Sua conta, segurança, notificações${isAdmin ? ' e os usuários do serviço' : ''}.`"
    />

    <div
      class="mt-4 grid w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-1"
      :style="{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }"
      role="tablist"
      aria-label="Grupos de ajustes"
    >
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        :aria-selected="group === tab.id"
        class="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold transition-colors sm:gap-2 sm:px-3 sm:text-sm"
        :class="
          group === tab.id
            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
        "
        @click="setGroup(tab.id)"
      >
        <component :is="tab.icon" :size="17" class="hidden shrink-0 min-[420px]:block" aria-hidden="true" />
        <span class="truncate sm:hidden">{{ tab.shortLabel }}</span>
        <span class="hidden truncate sm:inline">{{ tab.label }}</span>
      </button>
    </div>

    <!-- Conta e segurança -->
    <section v-if="group === 'account'" class="mt-4 space-y-4">
      <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 class="font-display font-semibold text-[var(--text)]">Perfil</h2>
        <form class="mt-4 grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="saveProfile">
          <Field label="Nome" span="span-12" :error="profileErrors.name">
            <input
              id="settings-name"
              v-model="profileName"
              class="cfp-input"
              type="text"
              maxlength="80"
              autocomplete="name"
              :aria-invalid="Boolean(profileErrors.name)"
              @input="delete profileErrors.name"
            />
          </Field>
          <Field label="E-mail" span="span-12">
            <input
              class="cfp-input"
              type="email"
              :value="store.user?.email ?? ''"
              readonly
              aria-readonly="true"
            />
          </Field>
        </form>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <span
            v-if="store.user?.emailVerified"
            class="badge"
            style="background: var(--accent-soft); color: var(--accent)"
          >
            E-mail verificado
          </span>
          <span
            v-else
            class="badge"
            style="background: var(--brand-soft); color: var(--brand)"
          >
            E-mail não verificado
          </span>
          <button
            v-if="!store.user?.emailVerified && store.emailConfigured"
            type="button"
            class="btn-ghost-outline"
            :disabled="resendingVerification"
            @click="resendVerification"
          >
            {{ resendingVerification ? 'Reenviando…' : 'Reenviar verificação' }}
          </button>
        </div>
        <p v-if="!store.user?.emailVerified && !store.emailConfigured" class="mt-2 text-sm text-[var(--dim)]">
          O envio de e-mail ainda não está configurado; a verificação fica pendente por enquanto.
        </p>
        <div class="mt-5 flex justify-end">
          <button type="button" class="btn-primary-cfp" :disabled="savingProfile" @click="saveProfile">
            {{ savingProfile ? 'Salvando…' : 'Salvar perfil' }}
          </button>
        </div>
      </div>

      <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 class="font-display font-semibold text-[var(--text)]">Senha</h2>
        <p class="mt-1 text-sm text-[var(--dim)]">
          Ao trocar a senha, as outras sessões da sua conta são encerradas.
        </p>
        <form class="mt-4 grid gap-4" novalidate @submit.prevent="changePassword">
          <Field label="Senha atual" span="span-12" :error="passwordErrors.currentPassword">
            <PasswordField
              id="settings-current-password"
              v-model="passwordForm.currentPassword"
              autocomplete="current-password"
              :invalid="Boolean(passwordErrors.currentPassword)"
              @input="delete passwordErrors.currentPassword"
            />
          </Field>
          <Field label="Nova senha" span="span-12" :error="passwordErrors.newPassword">
            <PasswordField
              id="settings-new-password"
              v-model="passwordForm.newPassword"
              autocomplete="new-password"
              placeholder="Pelo menos 10 caracteres, com letras e números"
              :invalid="Boolean(passwordErrors.newPassword)"
              @input="delete passwordErrors.newPassword"
            />
            <div v-if="passwordForm.newPassword" class="mt-2 flex items-center gap-2" aria-hidden="true">
              <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
                <div
                  class="h-full rounded-full transition-all"
                  :style="{
                    width: `${passwordStrength * 25}%`,
                    background: passwordStrength <= 1 ? 'var(--expense)' : 'var(--accent)'
                  }"
                />
              </div>
              <span class="text-xs font-medium text-[var(--dim)]">{{ strengthLabel }}</span>
            </div>
          </Field>
          <Field
            label="Confirmar nova senha"
            span="span-12"
            :error="passwordErrors.newPasswordConfirmation"
          >
            <PasswordField
              id="settings-new-password-confirmation"
              v-model="passwordForm.newPasswordConfirmation"
              autocomplete="new-password"
              :invalid="Boolean(passwordErrors.newPasswordConfirmation)"
              @input="delete passwordErrors.newPasswordConfirmation"
            />
          </Field>
          <div class="flex justify-end">
            <button type="submit" class="btn-primary-cfp" :disabled="changingPassword">
              {{ changingPassword ? 'Alterando…' : 'Alterar senha' }}
            </button>
          </div>
        </form>
      </div>

      <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-display font-semibold text-[var(--text)]">Sessões ativas</h2>
            <p class="mt-1 text-sm text-[var(--dim)]">
              Aparelhos com acesso à sua conta. Encerre os que você não reconhece.
            </p>
          </div>
          <button
            v-if="sessions.length > 1"
            type="button"
            class="btn-ghost-outline shrink-0"
            :disabled="revokingOthers"
            @click="revokeOtherSessions"
          >
            {{ revokingOthers ? 'Encerrando…' : 'Encerrar as outras' }}
          </button>
        </div>

        <div v-if="loadingSessions" class="mt-4 space-y-3" aria-hidden="true">
          <div class="skeleton" style="height: 3.5rem" />
          <div class="skeleton" style="height: 3.5rem" />
        </div>
        <ul v-else class="mt-4 divide-y divide-[var(--border)]">
          <li
            v-for="session in sessions"
            :key="session.id"
            class="flex flex-wrap items-center gap-3 py-3"
          >
            <MonitorSmartphone :size="20" class="shrink-0 text-[var(--dim)]" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--text)]">
                {{ browserSummary(session.userAgent) }}
                <span
                  v-if="session.current"
                  class="badge"
                  style="background: var(--accent-soft); color: var(--accent)"
                >
                  Este aparelho
                </span>
              </p>
              <p class="mt-0.5 text-xs text-[var(--dim)]">
                Entrou em {{ fmtDateTime(session.createdAt) }}
                <template v-if="session.lastSeenAt">
                  · visto por último em {{ fmtDateTime(session.lastSeenAt) }}
                </template>
              </p>
            </div>
            <button
              type="button"
              class="btn-danger-outline shrink-0"
              :disabled="revokingId === session.id"
              @click="revokeSession(session)"
            >
              {{ revokingId === session.id ? 'Encerrando…' : 'Encerrar' }}
            </button>
          </li>
          <li v-if="!sessions.length" class="py-3 text-sm text-[var(--dim)]">
            Nenhuma sessão ativa encontrada.
          </li>
        </ul>
      </div>

      <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 class="font-display font-semibold text-[var(--text)]">Meus dados</h2>
        <p class="mt-1 text-sm text-[var(--dim)]">
          Baixe uma cópia dos seus dados (perfil, desafios e depósitos) em JSON.
        </p>
        <button
          type="button"
          class="btn-ghost-outline mt-4"
          :disabled="exporting"
          @click="exportData"
        >
          <Download :size="16" aria-hidden="true" />
          {{ exporting ? 'Preparando…' : 'Exportar meus dados' }}
        </button>
      </div>

      <div
        class="rounded-[var(--radius)] border bg-[var(--surface)] p-5"
        style="border-color: var(--expense)"
      >
        <h2 class="font-display font-semibold" style="color: var(--expense)">Zona de perigo</h2>
        <p class="mt-1 text-sm text-[var(--dim)]">
          Excluir a conta apaga seu perfil, desafios, depósitos e medalhas. Não dá para desfazer.
        </p>
        <button type="button" class="btn-danger-outline mt-4" @click="openDelete">
          <Trash2 :size="16" aria-hidden="true" />
          Excluir minha conta
        </button>
      </div>
    </section>

    <!-- Notificações -->
    <section v-else-if="group === 'notifications'" class="mt-4">
      <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 class="font-display font-semibold text-[var(--text)]">Notificações neste aparelho</h2>
        <p class="mt-1 mb-4 text-sm text-[var(--dim)]">
          Avisos de medalha desbloqueada, depósito vencendo ou atrasado e desafio concluído.
        </p>
        <PushSettings />
      </div>
    </section>

    <!-- Usuários (admin) -->
    <section v-else-if="group === 'users' && isAdmin" class="mt-4 space-y-4">
      <div v-if="loadingAdmin && !adminLoaded" class="space-y-4" aria-hidden="true">
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div v-for="n in 4" :key="n" class="skeleton" style="height: 5.5rem" />
        </div>
        <div class="skeleton" style="height: 12rem" />
      </div>

      <template v-else>
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div
            v-for="metric in metrics"
            :key="metric.label"
            class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <p class="text-xs font-semibold tracking-wide text-[var(--dim)] uppercase">
              {{ metric.label }}
            </p>
            <p class="font-display mt-1 text-2xl font-bold text-[var(--text)]">{{ metric.value }}</p>
          </div>
        </div>

        <div class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div class="search-input min-w-0 sm:flex-1">
              <Search :size="17" aria-hidden="true" />
              <input
                v-model="userSearch"
                class="cfp-input"
                type="search"
                maxlength="120"
                placeholder="Buscar por nome ou e-mail"
                aria-label="Buscar usuários"
                @input="onUserSearch"
              />
            </div>
            <div class="grid grid-cols-3 overflow-hidden rounded-lg border border-[var(--border)] sm:flex" role="group" aria-label="Filtrar por status">
              <button
                v-for="option in [
                  { id: 'all', label: 'Todos' },
                  { id: 'active', label: 'Ativos' },
                  { id: 'disabled', label: 'Desativados' }
                ] as const"
                :key="option.id"
                type="button"
                class="min-h-11 min-w-0 px-1 text-xs font-semibold transition-colors sm:px-3 sm:text-sm"
                :class="
                  userStatus === option.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--surface)] text-[var(--dim)] hover:bg-[var(--surface-2)]'
                "
                :aria-pressed="userStatus === option.id"
                @click="setUserStatusFilter(option.id)"
              >
                {{ option.label }}
              </button>
            </div>
          </div>

          <ul class="mt-4 divide-y divide-[var(--border)]">
            <li
              v-for="adminUser in adminUsers"
              :key="adminUser.id"
              class="flex flex-wrap items-center gap-3 py-3"
            >
              <div class="min-w-0 flex-1">
                <p class="flex flex-wrap items-center gap-2 text-sm font-semibold break-words text-[var(--text)]">
                  {{ adminUser.name }}
                  <span
                    v-if="adminUser.role === 'admin'"
                    class="badge"
                    style="background: var(--accent-soft); color: var(--accent)"
                  >
                    Admin
                  </span>
                  <span
                    v-if="adminUser.status === 'disabled'"
                    class="badge"
                    style="background: var(--brand-soft); color: var(--brand)"
                  >
                    Desativado
                  </span>
                  <span v-if="adminUser.id === store.user?.id" class="badge badge-muted">Você</span>
                </p>
                <p class="mt-0.5 text-xs break-all text-[var(--dim)]">{{ adminUser.email }}</p>
                <p class="mt-1 text-xs text-[var(--dim)]">
                  Cadastro em {{ fmtDate(adminUser.createdAt) }} · último acesso
                  {{ adminUser.lastLoginAt ? fmtDateTime(adminUser.lastLoginAt) : 'nunca' }} ·
                  {{ adminUser.challengesCount }} desafio(s) ·
                  {{ adminUser.completedDepositsCount }}/{{ adminUser.depositsCount }} depósitos feitos
                </p>
              </div>
              <button
                v-if="adminUser.id !== store.user?.id"
                type="button"
                :class="adminUser.status === 'disabled' ? 'btn-ghost-outline' : 'btn-danger-outline'"
                class="w-full shrink-0 sm:w-auto"
                @click="statusTarget = adminUser"
              >
                {{ adminUser.status === 'disabled' ? 'Reativar' : 'Desativar' }}
              </button>
            </li>
            <li v-if="!adminUsers.length" class="py-6 text-center text-sm text-[var(--dim)]">
              Nenhum usuário encontrado para esse filtro.
            </li>
          </ul>
        </div>
      </template>
    </section>

    <Modal v-if="deleteOpen" title="Excluir minha conta" @close="deleteOpen = false">
      <p class="text-sm text-[var(--dim)]">
        Isso apaga sua conta e todos os seus dados de forma definitiva. Para confirmar, informe
        sua senha e digite <strong class="text-[var(--text)]">EXCLUIR</strong>.
      </p>
      <form class="mt-4 grid gap-4" novalidate @submit.prevent="deleteAccount">
        <Field label="Sua senha" span="span-12" :error="deleteErrors.password">
          <PasswordField
            id="settings-delete-password"
            v-model="deleteForm.password"
            autocomplete="current-password"
            :invalid="Boolean(deleteErrors.password)"
            @input="delete deleteErrors.password"
          />
        </Field>
        <Field label="Digite EXCLUIR" span="span-12" :error="deleteErrors.confirmation">
          <input
            v-model="deleteForm.confirmation"
            class="cfp-input"
            type="text"
            maxlength="7"
            autocomplete="off"
            placeholder="EXCLUIR"
            :aria-invalid="Boolean(deleteErrors.confirmation)"
            @input="delete deleteErrors.confirmation"
          />
        </Field>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn-ghost-outline" @click="deleteOpen = false">
            Cancelar
          </button>
          <button type="submit" class="btn-danger-cfp" :disabled="deleting">
            {{ deleting ? 'Excluindo…' : 'Excluir conta' }}
          </button>
        </div>
      </form>
    </Modal>

    <Modal
      v-if="statusTarget"
      :title="statusTarget.status === 'disabled' ? 'Reativar usuário' : 'Desativar usuário'"
      @close="statusTarget = null"
    >
      <p class="text-sm text-[var(--dim)]">
        <template v-if="statusTarget.status === 'disabled'">
          Reativar a conta de <strong class="text-[var(--text)]">{{ statusTarget.name }}</strong>?
          A pessoa volta a conseguir entrar normalmente.
        </template>
        <template v-else>
          Desativar a conta de <strong class="text-[var(--text)]">{{ statusTarget.name }}</strong>?
          A pessoa não conseguirá entrar até a conta ser reativada. Os dados dela são mantidos.
        </template>
      </p>
      <div class="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" class="btn-ghost-outline" @click="statusTarget = null">
          Cancelar
        </button>
        <button
          type="button"
          :class="statusTarget.status === 'disabled' ? 'btn-primary-cfp' : 'btn-danger-cfp'"
          :disabled="changingStatus"
          @click="confirmUserStatus"
        >
          {{
            changingStatus
              ? 'Salvando…'
              : statusTarget.status === 'disabled'
                ? 'Reativar'
                : 'Desativar'
          }}
        </button>
      </div>
    </Modal>
  </main>
</template>
