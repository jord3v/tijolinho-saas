<script setup lang="ts">
// Sino da central de notificações: badge de não lidas e painel com
// as recentes. Fica no topo, sem gastar uma aba da navegação.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Bell } from 'lucide-vue-next'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import type { AppNotification, NotificationsPage } from '@tijolinho/shared/types'

const store = useAppStore()
const route = useRoute()
const router = useRouter()
const open = ref(false)
const loading = ref(false)
const recent = ref<AppNotification[]>([])
const root = ref<HTMLElement | null>(null)

async function load() {
  loading.value = true
  try {
    const page = await api<NotificationsPage>('/api/notifications')
    recent.value = page.notifications.slice(0, 8)
    store.unreadNotifications = page.unreadCount
  } catch {
    recent.value = []
  } finally {
    loading.value = false
  }
}

async function toggle() {
  open.value = !open.value
  if (open.value) await load()
}

async function openNotification(notification: AppNotification) {
  open.value = false
  if (notification.readAt === null) {
    await api(`/api/notifications/${notification.id}/read`, {
      method: 'PATCH',
      body: '{}'
    }).catch(() => undefined)
    store.unreadNotifications = Math.max(0, store.unreadNotifications - 1)
  }
  await router.push(notification.href)
}

async function markAllRead() {
  await api('/api/notifications/read-all', { method: 'POST', body: '{}' }).catch(
    () => undefined
  )
  store.unreadNotifications = 0
  recent.value = recent.value.map((item) => ({ ...item, readAt: item.readAt ?? Date.now() }))
}

function onDocumentClick(event: MouseEvent) {
  if (open.value && root.value && !root.value.contains(event.target as Node)) {
    open.value = false
  }
}

watch(
  () => route.fullPath,
  () => {
    open.value = false
    void store.refreshUnreadNotifications()
  }
)

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  void store.refreshUnreadNotifications()
})
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="relative flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-[var(--surface-2)] hover:text-slate-900"
      :aria-label="
        store.unreadNotifications > 0
          ? `Notificações, ${store.unreadNotifications} não lidas`
          : 'Notificações'
      "
      :aria-expanded="open"
      @click="toggle"
    >
      <Bell :size="20" aria-hidden="true" />
      <span
        v-if="store.unreadNotifications > 0"
        class="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white"
        aria-hidden="true"
      >
        {{ store.unreadNotifications > 99 ? '99+' : store.unreadNotifications }}
      </span>
    </button>

    <div
      v-if="open"
      class="fixed inset-x-4 top-[4.25rem] z-50 rounded-xl border border-[var(--border)] bg-white shadow-xl shadow-slate-900/10 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[22rem]"
      role="dialog"
      aria-label="Notificações recentes"
    >
      <div class="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <p class="text-sm font-bold text-[var(--text)]">Notificações</p>
        <button
          v-if="store.unreadNotifications > 0"
          type="button"
          class="text-xs font-semibold text-[var(--accent)] hover:underline"
          @click="markAllRead"
        >
          Marcar como lidas
        </button>
      </div>
      <p v-if="loading" class="px-4 py-6 text-center text-sm text-[var(--dim)]">Carregando…</p>
      <p v-else-if="recent.length === 0" class="px-4 py-6 text-center text-sm text-[var(--dim)]">
        Nenhuma notificação por aqui.
      </p>
      <ul v-else class="max-h-80 overflow-y-auto">
        <li v-for="notification in recent" :key="notification.id">
          <button
            type="button"
            class="block w-full px-4 py-3 text-left transition-colors hover:bg-[var(--bg)]"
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
                <span class="mt-0.5 block text-xs text-[var(--dim)]">{{ notification.body }}</span>
              </span>
            </span>
          </button>
        </li>
      </ul>
      <div class="flex border-t border-[var(--border)]">
        <RouterLink
          to="/notificacoes"
          class="block flex-1 px-4 py-3 text-center text-sm font-semibold text-[var(--accent)] no-underline hover:bg-[var(--bg)]"
          @click="open = false"
        >
          Ver todas
        </RouterLink>
        <RouterLink
          to="/notificacoes"
          class="block flex-1 border-l border-[var(--border)] px-4 py-3 text-center text-sm font-semibold text-[var(--accent)] no-underline hover:bg-[var(--bg)]"
          @click="open = false"
        >
          Avisos no celular
        </RouterLink>
      </div>
    </div>
  </div>
</template>
