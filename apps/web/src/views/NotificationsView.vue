<script setup lang="ts">
// Central de notificações: histórico completo, filtro Todas | Não
// lidas, marcar uma ou todas como lidas. Clicar leva ao lugar certo
// (desafio ou medalhas).
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { BellOff, CheckCheck } from 'lucide-vue-next'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import PushSettings from '../components/PushSettings.vue'
import PageHeader from '../components/PageHeader.vue'
import { useAutoRefresh } from '../lib/auto-refresh'
import type { AppNotification, NotificationsPage } from '@tijolinho/shared/types'

const store = useAppStore()
const router = useRouter()
const filter = ref<'all' | 'unread'>('all')
const notifications = ref<AppNotification[]>([])
const loading = ref(true)

function when(timestamp: number): string {
  const date = new Date(timestamp)
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${day}/${month}/${date.getFullYear()} às ${hour}:${minute}`
}

async function load(quiet = false) {
  if (!quiet) loading.value = true
  try {
    const page = await api<NotificationsPage>(
      filter.value === 'unread' ? '/api/notifications?filter=unread' : '/api/notifications'
    )
    notifications.value = page.notifications
    store.unreadNotifications = page.unreadCount
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível carregar.', true)
  } finally {
    loading.value = false
  }
}

async function setFilter(value: 'all' | 'unread') {
  filter.value = value
  await load()
}

async function markRead(notification: AppNotification) {
  if (notification.readAt !== null) return
  await api(`/api/notifications/${notification.id}/read`, {
    method: 'PATCH',
    body: '{}'
  }).catch(() => undefined)
  notification.readAt = Date.now()
  store.unreadNotifications = Math.max(0, store.unreadNotifications - 1)
  if (filter.value === 'unread') {
    notifications.value = notifications.value.filter((item) => item.id !== notification.id)
  }
}

async function openNotification(notification: AppNotification) {
  await markRead(notification)
  await router.push(notification.href)
}

async function markAllRead() {
  await api('/api/notifications/read-all', { method: 'POST', body: '{}' }).catch(
    () => undefined
  )
  store.unreadNotifications = 0
  await load()
}

onMounted(() => load())
useAutoRefresh(() => load(true))
</script>

<template>
  <main class="page">
<PageHeader title="Notificações" subtitle="Medalhas, desafios concluídos e depósitos vencendo — sem spam, um aviso por evento.">
      <template #actions>
      <button
        v-if="store.unreadNotifications > 0"
        type="button"
        class="btn btn-outline"
        @click="markAllRead"
      >
        <CheckCheck :size="16" aria-hidden="true" />
        Marcar todas como lidas
      </button>
      </template>
    </PageHeader>

    <PushSettings />

    <div class="toggle mt-4" role="tablist" aria-label="Filtrar notificações">
      <button
        type="button"
        role="tab"
        :aria-selected="filter === 'all'"
        :class="{ active: filter === 'all' }"
        @click="setFilter('all')"
      >
        Todas
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="filter === 'unread'"
        :class="{ active: filter === 'unread' }"
        @click="setFilter('unread')"
      >
        Não lidas
      </button>
    </div>

    <section v-if="loading" aria-hidden="true" class="mt-4 space-y-3">
      <div v-for="n in 3" :key="n" class="skeleton" style="height: 4.5rem" />
    </section>

    <div
      v-else-if="notifications.length === 0"
      class="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center"
    >
      <BellOff :size="28" class="mx-auto text-[var(--dim)]" aria-hidden="true" />
      <p class="mt-3 text-sm font-semibold text-[var(--text)]">
        {{ filter === 'unread' ? 'Nenhuma notificação não lida.' : 'Nenhuma notificação ainda.' }}
      </p>
      <p class="mt-1 text-sm text-[var(--dim)]">
        Quando você desbloquear uma medalha ou um depósito estiver vencendo, o aviso aparece aqui.
      </p>
    </div>

    <ul
      v-else
      class="mt-4 divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]"
    >
      <li v-for="notification in notifications" :key="notification.id">
        <div class="px-4 py-3">
          <button
            type="button"
            class="min-w-0 flex-1 text-left"
            @click="openNotification(notification)"
          >
            <span class="flex items-start gap-2">
              <span
                v-if="notification.readAt === null"
                class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]"
                aria-hidden="true"
              />
              <span class="min-w-0">
                <span
                  class="block text-sm text-[var(--text)]"
                  :class="notification.readAt === null ? 'font-bold' : 'font-medium'"
                >
                  {{ notification.title }}
                </span>
                <span class="mt-0.5 block text-sm text-[var(--dim)]">{{ notification.body }}</span>
                <span class="mt-1 block text-xs text-[var(--dim)]">
                  {{ when(notification.createdAt) }}
                </span>
              </span>
            </span>
          </button>
          <button
            v-if="notification.readAt === null"
            type="button"
            class="mt-1 -ml-2 inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            @click="markRead(notification)"
          >
            Marcar como lida
          </button>
        </div>
      </li>
    </ul>
  </main>
</template>
