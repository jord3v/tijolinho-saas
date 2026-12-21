// Auto-refresh silencioso no padrão do Controle: ao voltar para a
// aba/janela (se passou de 30s) ou quando o sino detecta mudança, a
// página recarrega sem skeleton e sem descartar formulário — se há
// modal aberto ou campo em edição, adia até fechar/sair do campo.
import { onBeforeUnmount, onMounted } from 'vue'

export const REFRESH_EVENT = 'tijolinho:refresh'

function editingForm(): boolean {
  const el = document.activeElement
  if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return true
  return Boolean(document.querySelector('[role="dialog"]'))
}

export function useAutoRefresh(load: () => Promise<void> | void): void {
  let last = Date.now()
  let pendingTimer: number | undefined

  async function maybeLoad(force = false) {
    if (!force && Date.now() - last < 30_000) return
    if (editingForm()) {
      window.clearTimeout(pendingTimer)
      pendingTimer = window.setTimeout(() => void maybeLoad(true), 2000)
      return
    }
    last = Date.now()
    await load()
  }

  function onVisible() {
    if (document.visibilityState === 'visible') void maybeLoad()
  }
  function onFocus() {
    void maybeLoad()
  }
  function onRefreshEvent() {
    void maybeLoad(true)
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
    window.addEventListener(REFRESH_EVENT, onRefreshEvent)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onFocus)
    window.removeEventListener(REFRESH_EVENT, onRefreshEvent)
    window.clearTimeout(pendingTimer)
  })
}
