<script setup lang="ts">
// Notificações no celular: ativa o Web Push deste aparelho. Fica na
// central de notificações (e acessível pelo sino/menu). No iPhone só
// funciona aberto pelo ícone da Tela de Início — os estados abaixo
// explicam isso sem pedir permissão sozinho.
import { computed, onMounted, ref } from 'vue'
import { Bell, BellOff, BellRing, Share, Smartphone } from 'lucide-vue-next'
import { useAppStore } from '../stores/app'
import {
  currentSubscription,
  disablePush,
  enablePush,
  getPushStatus,
  notificationPermission,
  pushSupport,
  sendPushTest,
  syncPushSubscription,
  type PushSupport
} from '../lib/push'
import { isIos } from '../lib/pwa'

const store = useAppStore()

type State = 'loading' | 'needs-home-screen' | 'unsupported' | 'denied' | 'ready' | 'enabled'

const state = ref<State>('loading')
const support = ref<PushSupport>('unsupported')
const devices = ref(0)
const endpoint = ref<string | null>(null)
const busy = ref(false)
const error = ref('')
const result = ref('')
const deviceInfo = ref<{ subscribedSince: number; lastSentAt: number | null } | null>(null)
const serverRecognizes = ref(false)
const vapidValid = ref(true)

function fmtWhen(ms: number): string {
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const stateText = computed(() => {
  switch (state.value) {
    case 'needs-home-screen':
      return 'Para receber avisos no iPhone, o Tijolinho precisa estar na Tela de Início e aberto pelo ícone dele.'
    case 'unsupported':
      return 'Este navegador não recebe notificações push. No iPhone, adicione o Tijolinho à Tela de Início e abra pelo ícone; no Android, use o Chrome atualizado.'
    case 'denied':
      return isIos()
        ? 'As notificações estão bloqueadas para este app. Para liberar, abra os Ajustes do iPhone, toque em Notificações, ache o Tijolinho e permita os avisos. Depois volte aqui.'
        : 'As notificações estão bloqueadas neste navegador. Libere nas configurações do site (cadeado na barra de endereço) e volte aqui.'
    case 'ready':
      return 'Ative para receber neste aparelho os avisos da central: medalha desbloqueada, desafio concluído, depósito vencendo ou atrasado e sequência em risco — mesmo com o app fechado.'
    case 'enabled':
      return devices.value > 1
        ? `No total, ${devices.value} aparelhos recebem os avisos da sua conta.`
        : 'Os avisos da central chegam aqui mesmo com o app fechado.'
    default:
      return ''
  }
})

async function load() {
  error.value = ''
  support.value = pushSupport()
  if (support.value === 'needs-home-screen') {
    state.value = 'needs-home-screen'
    return
  }
  if (support.value === 'unsupported') {
    state.value = 'unsupported'
    return
  }
  if (notificationPermission() === 'denied') {
    state.value = 'denied'
    return
  }
  try {
    await syncPushSubscription()
    const sub = await currentSubscription()
    endpoint.value = sub?.endpoint ?? null
    const status = await getPushStatus(endpoint.value)
    devices.value = status.devices
    deviceInfo.value = status.device
    serverRecognizes.value = status.subscribed
    vapidValid.value = status.vapidValid
    state.value =
      sub && status.subscribed && notificationPermission() === 'granted' ? 'enabled' : 'ready'
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível conferir este aparelho.'
    state.value = 'ready'
  }
}
onMounted(load)

async function enable() {
  busy.value = true
  error.value = ''
  result.value = ''
  try {
    endpoint.value = await enablePush()
    await load()
    store.toast('Notificações ativadas neste aparelho.')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível ativar.'
    await load()
  } finally {
    busy.value = false
  }
}

async function test() {
  if (!endpoint.value) return
  busy.value = true
  error.value = ''
  result.value = ''
  try {
    const res = await sendPushTest(endpoint.value)
    const when = new Date(res.sentAt).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
    result.value = `Teste aceito pelo serviço de notificações às ${when}. A notificação deve aparecer neste aparelho agora.`
    store.toast('Notificação de teste enviada para este aparelho.')
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível enviar o teste.'
    await load()
  } finally {
    busy.value = false
  }
}

async function disable() {
  busy.value = true
  error.value = ''
  result.value = ''
  try {
    await disablePush()
    endpoint.value = null
    await load()
    store.toast('Notificações desativadas neste aparelho.')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível desativar.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    class="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
    aria-label="Notificações no celular"
  >
    <h2 class="text-base font-semibold text-[var(--text)]">Notificações no celular</h2>
    <p class="mt-1 text-sm text-[var(--dim)]">
      Os mesmos avisos do sino, chegando na tela do aparelho mesmo com o app fechado. Cada
      aparelho ativa por si: ativar aqui não ativa nos outros.
    </p>

    <p
      v-if="error"
      class="mt-3 rounded-lg px-3 py-2 text-sm"
      style="background: var(--expense-soft); color: var(--expense)"
      role="alert"
    >
      {{ error }}
    </p>

    <div class="mt-4 flex min-w-0 items-start gap-3">
      <span
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]"
      >
        <BellRing v-if="state === 'enabled'" :size="20" aria-hidden="true" />
        <Smartphone v-else-if="state === 'needs-home-screen'" :size="20" aria-hidden="true" />
        <BellOff
          v-else-if="state === 'unsupported' || state === 'denied'"
          :size="20"
          aria-hidden="true"
        />
        <Bell v-else :size="20" aria-hidden="true" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium text-[var(--text)]">
          <template v-if="state === 'loading'">Conferindo este aparelho…</template>
          <template v-else-if="state === 'enabled'">Ativadas neste aparelho</template>
          <template v-else-if="state === 'needs-home-screen'">Falta adicionar à Tela de Início</template>
          <template v-else-if="state === 'unsupported'">Não disponível neste navegador</template>
          <template v-else-if="state === 'denied'">Bloqueadas neste aparelho</template>
          <template v-else>Desativadas neste aparelho</template>
        </p>
        <p v-if="stateText" class="mt-1 text-sm text-[var(--dim)]">{{ stateText }}</p>
        <p v-if="state === 'enabled' && deviceInfo" class="mt-1 text-sm text-[var(--dim)]">
          Este aparelho:
          {{ serverRecognizes ? 'assinatura reconhecida pelo servidor' : 'assinatura ainda não reconhecida pelo servidor' }},
          ativado em {{ fmtWhen(deviceInfo.subscribedSince) }}<template v-if="deviceInfo.lastSentAt"
            >, último envio aceito em {{ fmtWhen(deviceInfo.lastSentAt) }}</template
          ><template v-else>, nenhum envio aceito ainda — toque em enviar teste</template>.
        </p>
        <p v-if="!vapidValid && state !== 'loading'" class="mt-1 text-sm" style="color: var(--expense)">
          A chave de envio do servidor está inválida. Desative e ative de novo neste aparelho.
        </p>
        <p
          v-if="result"
          class="mt-3 rounded-lg px-3 py-2 text-sm"
          style="background: var(--accent-soft); color: var(--text)"
          role="status"
        >
          {{ result }}
        </p>

        <ol v-if="state === 'needs-home-screen'" class="mt-2 list-decimal space-y-1 pl-5 text-sm text-[var(--dim)]">
          <li>
            Toque em
            <strong class="text-[var(--text)]"><Share :size="14" class="inline align-[-2px]" aria-hidden="true" /> Compartilhar</strong>
            no Safari.
          </li>
          <li>Toque em <strong class="text-[var(--text)]">Adicionar à Tela de Início</strong>.</li>
          <li>Abra o Tijolinho pelo ícone novo, entre na sua conta e volte aqui para ativar.</li>
        </ol>

        <div v-if="state === 'ready'" class="mt-3 flex flex-wrap gap-2">
          <button type="button" class="btn-primary-cfp" :disabled="busy" @click="enable">
            {{ busy ? 'Ativando…' : 'Ativar notificações neste aparelho' }}
          </button>
        </div>
        <div v-else-if="state === 'enabled'" class="mt-3 flex flex-wrap gap-2">
          <button type="button" class="btn-ghost-outline" :disabled="busy" @click="test">
            {{ busy ? 'Enviando…' : 'Enviar notificação de teste' }}
          </button>
          <button type="button" class="btn-danger-outline" :disabled="busy" @click="disable">
            Desativar neste aparelho
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
