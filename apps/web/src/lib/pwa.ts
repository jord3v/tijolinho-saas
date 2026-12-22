// PWA: registro do service worker e convite para salvar na tela
// inicial. O SW não guarda cache de HTML/JS/API (ver public/sw.js):
// deploy novo nunca fica preso em versão velha.

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const promptListeners = new Set<() => void>()
let justInstalled = false
const installedListeners = new Set<() => void>()

export function isIos(): boolean {
  const ua = navigator.userAgent
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function isMobileViewport(): boolean {
  return window.matchMedia('(max-width: 1023px)').matches && navigator.maxTouchPoints > 0
}

export function installPromptAvailable(): boolean {
  return deferredPrompt !== null
}

export function onInstallPromptAvailable(listener: () => void): () => void {
  promptListeners.add(listener)
  return () => promptListeners.delete(listener)
}

export function wasJustInstalled(): boolean {
  return justInstalled
}

export function onAppInstalled(listener: () => void): () => void {
  installedListeners.add(listener)
  return () => installedListeners.delete(listener)
}

/** Dispara o prompt nativo de instalação (Android/Chrome). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable'
  const event = deferredPrompt
  deferredPrompt = null
  await event.prompt()
  const choice = await event.userChoice
  return choice.outcome
}

// Nova versão do app: quando um service worker novo assume uma
// página que já tinha controlador, avisamos a interface para
// oferecer recarregar — sem recarregar sozinho e descartar
// formulário ou seleção em andamento.
let updateAvailable = false
const updateListeners = new Set<() => void>()
export function onUpdateAvailable(listener: () => void): () => void {
  updateListeners.add(listener)
  if (updateAvailable) listener()
  return () => updateListeners.delete(listener)
}
export function reloadForUpdate(): void {
  window.location.reload()
}

/** Chamado uma vez no main.ts, antes de montar o app. */
export function initPwa(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Segura o prompt para mostrar no nosso convite, no momento certo.
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    for (const listener of promptListeners) listener()
  })
  window.addEventListener('appinstalled', () => {
    justInstalled = true
    deferredPrompt = null
    for (const listener of installedListeners) listener()
  })
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Primeira instalação não é atualização; troca de controlador
      // numa página já controlada é deploy novo assumindo.
      if (!hadController || updateAvailable) return
      updateAvailable = true
      for (const listener of updateListeners) listener()
    })
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((registration) => {
          // O app salvo na tela inicial pode ficar dias suspenso sem
          // navegar: confere versão nova ao abrir e ao voltar para
          // ele, em vez de esperar o navegador decidir.
          const check = () => {
            registration.update().catch(() => undefined)
          }
          check()
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') check()
          })
          window.addEventListener('focus', check)
        })
        .catch(() => undefined)
    })
  }
}
