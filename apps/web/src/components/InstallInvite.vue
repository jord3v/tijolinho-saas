<script setup lang="ts">
// Convite discreto para salvar o Tijolinho na tela inicial do celular.
// Android/Chrome: prompt nativo real (beforeinstallprompt). iOS
// Safari: instruções curtas (Compartilhar → Adicionar à Tela de
// Início). "Agora não" adia por 7 dias; nunca aparece instalado,
// em standalone ou no desktop, e nunca bloqueia a navegação nem a
// barra de seleção (some enquanto ela está ativa).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { BellRing, BrickWall, Share, X } from 'lucide-vue-next'
import {
  installPromptAvailable,
  isIos,
  isMobileViewport,
  isStandalone,
  onAppInstalled,
  onInstallPromptAvailable,
  promptInstall,
  wasJustInstalled
} from '../lib/pwa'
import { notificationPermission, pushSupport } from '../lib/push'

// `public`: na landing, sem barra inferior do app, o convite encosta
// na base da tela; logado, fica acima da navegação mobile.
const props = defineProps<{ public?: boolean }>()

const DISMISS_KEY = 'tijolinho-install-invite-dismissed-at'
const DISMISS_DAYS = 7

const route = useRoute()
const router = useRouter()
const visible = ref(false)
const mode = ref<'android' | 'ios' | 'installed'>('android')
const busy = ref(false)
let cleanups: Array<() => void> = []
let selectionObserver: MutationObserver | null = null
const selectionActive = ref(false)

const show = computed(() => visible.value && !selectionActive.value)

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0)
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

function dismiss() {
  visible.value = false
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {
    /* sem localStorage, só fecha desta vez */
  }
}

function maybeShow() {
  if (isStandalone()) {
    // Acabou de instalar e abriu pelo ícone: sugere ativar o push,
    // uma vez, se ainda não estiver permitido.
    if (
      wasJustInstalled() &&
      pushSupport() === 'ready' &&
      notificationPermission() !== 'granted' &&
      route.name !== 'notifications'
    ) {
      mode.value = 'installed'
      visible.value = true
    }
    return
  }
  if (!isMobileViewport() || dismissedRecently()) return
  if (isIos()) {
    mode.value = 'ios'
    visible.value = true
  } else if (installPromptAvailable()) {
    mode.value = 'android'
    visible.value = true
  }
}

async function install() {
  busy.value = true
  try {
    const outcome = await promptInstall()
    if (outcome === 'accepted') {
      mode.value = 'installed'
      visible.value = true
    } else {
      dismiss()
    }
  } finally {
    busy.value = false
  }
}

async function goNotifications() {
  visible.value = false
  await router.push('/notificacoes')
}

onMounted(() => {
  cleanups.push(onInstallPromptAvailable(maybeShow))
  cleanups.push(
    onAppInstalled(() => {
      if (pushSupport() === 'ready' && notificationPermission() !== 'granted') {
        mode.value = 'installed'
        visible.value = true
      } else {
        visible.value = false
      }
    })
  )
  // Some enquanto a barra de seleção (Depositar/Sacar) está ativa.
  const checkSelection = () => {
    selectionActive.value = Boolean(document.querySelector('.selection-bar, [data-widget-bar]'))
  }
  checkSelection()
  selectionObserver = new MutationObserver(checkSelection)
  selectionObserver.observe(document.body, { childList: true, subtree: true })
  // Pequeno respiro para não atropelar a primeira pintura.
  window.setTimeout(maybeShow, 1200)
})
onBeforeUnmount(() => {
  for (const cleanup of cleanups) cleanup()
  cleanups = []
  selectionObserver?.disconnect()
})
</script>

<template>
  <div
    v-if="show"
    class="install-invite fixed right-3 left-3 z-30 mx-auto max-w-[72rem] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg sm:right-4 sm:left-4"
    :class="{ 'install-invite-public': props.public }"
    role="dialog"
    aria-label="Salvar o Tijolinho na tela inicial"
  >
    <div class="flex items-start gap-3">
      <span
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]"
      >
        <BellRing v-if="mode === 'installed'" :size="20" aria-hidden="true" />
        <BrickWall v-else :size="20" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1">
        <template v-if="mode === 'installed'">
          <p class="text-sm font-semibold text-[var(--text)]">Tijolinho salvo na tela inicial</p>
          <p class="mt-0.5 text-sm text-[var(--dim)]">
            Ative as notificações para receber medalhas e depósitos vencendo neste aparelho.
          </p>
          <div class="mt-2 flex flex-wrap gap-2">
            <button type="button" class="btn-primary-cfp" @click="goNotifications">
              Ativar notificações
            </button>
            <button type="button" class="btn-ghost-outline" @click="dismiss">Agora não</button>
          </div>
        </template>
        <template v-else-if="mode === 'android'">
          <p class="text-sm font-semibold text-[var(--text)]">Salve o Tijolinho na tela inicial</p>
          <p class="mt-0.5 text-sm text-[var(--dim)]">
            Abre como aplicativo, em tela cheia, e pode avisar no celular quando um depósito
            estiver vencendo.
          </p>
          <div class="mt-2 flex flex-wrap gap-2">
            <button type="button" class="btn-primary-cfp" :disabled="busy" @click="install">
              {{ busy ? 'Instalando…' : 'Instalar o Tijolinho' }}
            </button>
            <button type="button" class="btn-ghost-outline" @click="dismiss">Agora não</button>
          </div>
        </template>
        <template v-else>
          <p class="text-sm font-semibold text-[var(--text)]">Salve o Tijolinho na Tela de Início</p>
          <p class="mt-0.5 text-sm text-[var(--dim)]">
            Toque em
            <strong class="text-[var(--text)]"
              ><Share :size="14" class="inline align-[-2px]" aria-hidden="true" /> Compartilhar</strong
            >
            e depois em <strong class="text-[var(--text)]">Adicionar à Tela de Início</strong>. Abrindo
            pelo ícone, ele funciona como aplicativo e pode notificar neste iPhone.
          </p>
          <div class="mt-2 flex flex-wrap gap-2">
            <button type="button" class="btn-ghost-outline" @click="dismiss">Agora não</button>
          </div>
        </template>
      </div>
      <button
        type="button"
        class="shrink-0 rounded-lg p-1.5 text-[var(--dim)] transition-colors hover:bg-[var(--bg)]"
        aria-label="Fechar convite"
        @click="dismiss"
      >
        <X :size="16" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.install-invite {
  bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px));
  animation: install-invite-in 0.3s ease both;
}
.install-invite-public {
  bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px));
}
@keyframes install-invite-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .install-invite {
    animation: none;
  }
}
</style>
