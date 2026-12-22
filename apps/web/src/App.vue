<script setup lang="ts">
// Navegação no mesmo padrão do Controle Financeiro Pessoal: topo com
// logo + nome do app, sino e avatar/menu do usuário; no computador a
// navegação fica numa segunda linha do topo (pílulas), no celular é
// barra inferior fixa com ícone + rótulo. Login e setup têm cabeçalho
// próprio e ficam fora deste layout.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { LayoutDashboard, Medal, BrickWall, Settings } from 'lucide-vue-next'
import { useAppStore } from './stores/app'
import Toasts from './components/Toasts.vue'
import NotificationsBell from './components/NotificationsBell.vue'
import InstallInvite from './components/InstallInvite.vue'
import UpdateBanner from './components/UpdateBanner.vue'
import { syncPushSubscription } from './lib/push'

const route = useRoute()
const router = useRouter()
const store = useAppStore()

// Quatro destinos equilibrados na barra mobile e no topo desktop.
// Ajustes aqui é a conta/perfil do próprio usuário (e notificações);
// a administração continua dentro de Ajustes, só para admin, fora da
// navegação principal — como no Controle Financeiro Pessoal.
const TABS = [
  { id: 'home', label: 'Visão geral', icon: LayoutDashboard, to: '/visao-geral' },
  { id: 'challenges', label: 'Desafios', icon: BrickWall, to: '/desafios' },
  { id: 'medals', label: 'Medalhas', icon: Medal, to: '/medalhas' },
  { id: 'settings', label: 'Ajustes', icon: Settings, to: '/ajustes?group=account' }
]

const currentTab = computed(() => {
  if (route.path.startsWith('/desafios')) return 'challenges'
  if (route.path.startsWith('/medalhas')) return 'medals'
  if (route.path.startsWith('/ajustes')) return 'settings'
  if (route.path.startsWith('/notificacoes')) return ''
  return 'home'
})

const publicRoute = computed(() =>
  ['landing', 'login', 'register', 'forgot-password', 'reset-password', 'verify-email', 'terms', 'privacy'].includes(String(route.name))
)

// Menu do usuário (avatar): só Sair por enquanto, como o menu do
// Controle. Fecha ao clicar fora, com Escape e ao navegar.
const userMenuOpen = ref(false)
const userMenuRoot = ref<HTMLElement | null>(null)

function userInitials(): string {
  const src = (store.user?.name || store.user?.email || '?').trim()
  const parts = src.split(/\s+/)
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
  return src.slice(0, 2).toUpperCase()
}

function onDocumentClick(event: MouseEvent) {
  if (!userMenuOpen.value) return
  const target = event.target as Node
  if (target.isConnected && userMenuRoot.value && !userMenuRoot.value.contains(target)) {
    userMenuOpen.value = false
  }
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') userMenuOpen.value = false
}
watch(
  () => route.fullPath,
  () => {
    userMenuOpen.value = false
  }
)
onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
  // Reconcilia a assinatura de push deste aparelho (chave trocada,
  // troca de conta) sem pedir permissão nem mostrar erro.
  if (store.user) void syncPushSubscription()
})
watch(
  () => store.user?.id,
  (id) => {
    if (id) void syncPushSubscription()
  }
)
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
})

async function logout() {
  userMenuOpen.value = false
  await store.logout()
  await router.replace('/')
}
</script>

<template>
  <div
    class="min-h-dvh overflow-x-clip bg-[var(--bg)]"
    :class="publicRoute ? '' : 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0'"
  >
    <header
      v-if="!publicRoute && store.user"
      class="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]"
      style="padding-top: env(safe-area-inset-top, 0px)"
    >
      <div class="mx-auto flex max-w-6xl items-center gap-1.5 px-3 py-1.5 sm:gap-3 sm:px-4">
        <RouterLink
          to="/visao-geral"
          class="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 font-bold text-[var(--text)] no-underline lg:flex-none"
          aria-label="Tijolinho — Visão geral"
        >
          <span
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[var(--brand-soft)]"
          >
            <BrickWall :size="19" class="text-[var(--brand)]" aria-hidden="true" />
          </span>
          <span class="min-w-0 text-sm leading-[1.15] whitespace-nowrap sm:text-base">Tijolinho</span>
        </RouterLink>
        <span class="hidden flex-1 lg:block" />
        <NotificationsBell />
        <div ref="userMenuRoot" class="relative shrink-0">
          <button
            type="button"
            class="flex min-h-11 items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-[var(--bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            aria-haspopup="menu"
            :aria-expanded="userMenuOpen"
            :aria-label="`Menu de ${store.user.name || store.user.email}`"
            :title="store.user.email"
            @click="userMenuOpen = !userMenuOpen"
          >
            <span
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-xs font-bold text-[var(--accent)]"
            >
              {{ userInitials() }}
            </span>
            <span class="hidden max-w-[180px] truncate text-sm font-medium text-[var(--text)] lg:inline">
              {{ store.user.name || store.user.email }}
            </span>
          </button>
          <div
            v-if="userMenuOpen"
            role="menu"
            aria-label="Menu do usuário"
            class="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1.5 shadow-xl"
          >
            <p class="truncate px-4 pt-2 pb-1 text-sm font-semibold text-[var(--text)]">
              {{ store.user.name }}
            </p>
            <p class="truncate px-4 pb-2 text-xs text-[var(--dim)]">{{ store.user.email }}</p>
            <RouterLink
              to="/ajustes?group=account"
              role="menuitem"
              class="block border-t border-[var(--border)] px-4 py-3 text-sm font-medium text-[var(--text)] no-underline transition-colors hover:bg-[var(--bg)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"
              @click="userMenuOpen = false"
            >
              Ajustes
            </RouterLink>
            <RouterLink
              to="/ajustes?group=notifications"
              role="menuitem"
              class="block px-4 py-3 text-sm font-medium text-[var(--text)] no-underline transition-colors hover:bg-[var(--bg)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"
              @click="userMenuOpen = false"
            >
              Notificações no celular
            </RouterLink>
            <button
              type="button"
              role="menuitem"
              class="block w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--bg)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"
              @click="logout"
            >
              Sair
            </button>
          </div>
        </div>
      </div>
      <div class="hidden border-t border-[var(--border)] lg:block">
        <nav aria-label="Navegação principal" class="mx-auto flex max-w-6xl items-center gap-1.5 px-4 py-2">
          <RouterLink
            v-for="tab in TABS"
            :key="tab.id"
            :to="tab.to"
            class="flex min-h-10 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap no-underline transition-colors"
            :aria-current="currentTab === tab.id ? 'page' : undefined"
            :style="
              currentTab === tab.id
                ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
                : { color: 'var(--dim)' }
            "
          >
            <component :is="tab.icon" :size="17" aria-hidden="true" />
            {{ tab.label }}
          </RouterLink>
        </nav>
      </div>
    </header>

    <RouterView v-slot="{ Component, route: viewRoute }">
      <Transition name="page" mode="out-in">
        <component :is="Component" :key="viewRoute.fullPath" />
      </Transition>
    </RouterView>

    <nav
      v-if="!publicRoute && store.user"
      aria-label="Navegação principal"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] lg:hidden"
      style="padding-bottom: env(safe-area-inset-bottom, 0px)"
    >
      <div class="mx-auto grid max-w-md grid-cols-4 px-1">
        <RouterLink
          v-for="tab in TABS"
          :key="tab.id"
          :to="tab.to"
          :aria-label="tab.label"
          class="flex min-h-[3.5rem] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 no-underline"
          :aria-current="currentTab === tab.id ? 'page' : undefined"
          :style="{ color: currentTab === tab.id ? 'var(--accent)' : 'var(--dim)' }"
        >
          <span
            class="flex h-7 w-12 items-center justify-center rounded-full transition-colors"
            :style="currentTab === tab.id ? { background: 'var(--accent-soft)' } : undefined"
          >
            <component :is="tab.icon" :size="20" aria-hidden="true" />
          </span>
          <span
            class="text-[11px] leading-tight whitespace-nowrap"
            :class="currentTab === tab.id ? 'font-semibold' : 'font-medium'"
          >
            {{ tab.label }}
          </span>
        </RouterLink>
      </div>
    </nav>
  </div>
  <InstallInvite v-if="!publicRoute && store.user" />
  <UpdateBanner />
  <Toasts />
</template>
