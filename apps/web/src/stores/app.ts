import { defineStore } from 'pinia'
import { api } from '../api'
import type { NotificationsPage, PublicUser } from '@tijolinho/shared/types'

interface Toast {
  id: number
  message: string
  error: boolean
}

interface BootstrapResponse {
  user: PublicUser | null
  emailConfigured: boolean
}

export const useAppStore = defineStore('app', {
  state: () => ({
    loaded: false,
    user: null as PublicUser | null,
    emailConfigured: false,
    googleConfigured: false,
    unreadNotifications: 0,
    toasts: [] as Toast[]
  }),
  actions: {
    async bootstrap(force = false) {
      if (this.loaded && !force) return
      const [data, google] = await Promise.all([
        api<BootstrapResponse>('/api/bootstrap'),
        api<{ configured: boolean }>('/api/auth/google/status').catch(() => ({
          configured: false
        }))
      ])
      this.user = data.user
      this.emailConfigured = data.emailConfigured
      this.googleConfigured = google.configured
      this.loaded = true
    },
    async refreshUnreadNotifications() {
      if (!this.user) {
        this.unreadNotifications = 0
        return
      }
      try {
        const page = await api<NotificationsPage>('/api/notifications?filter=unread')
        this.unreadNotifications = page.unreadCount
      } catch {
        // Sino é acessório: falha de rede não vira toast nem trava a tela.
      }
    },
    setSession(user: PublicUser) {
      this.user = user
      this.loaded = true
    },
    async logout() {
      await api('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => undefined)
      this.user = null
      this.unreadNotifications = 0
    },
    toast(message: string, error = false) {
      const id = Date.now() + Math.random()
      // Uma notificação por vez, inferior direito, sem interceptar toque.
      this.toasts = [{ id, message, error }]
      setTimeout(() => {
        this.toasts = this.toasts.filter((toast) => toast.id !== id)
      }, 4000)
    }
  }
})
