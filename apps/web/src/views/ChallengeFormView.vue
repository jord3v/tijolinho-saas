<script setup lang="ts">
// Criar/editar desafio em página dedicada em etapas (largura total,
// navegação visível), como no padrão do Jorge — nada de modal.
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import type { ChallengeDetail } from '@tijolinho/shared/types'
import type { ChallengeType } from '@tijolinho/shared/challenge'
import ChallengeForm from '../components/ChallengeForm.vue'
import PageHeader from '../components/PageHeader.vue'
import PageSkeleton from '../components/PageSkeleton.vue'

const route = useRoute()
const router = useRouter()
const store = useAppStore()
const editing = computed(() => route.name === 'challenge-edit')
const challenge = ref<ChallengeDetail | null>(null)
const loading = ref(editing.value)
const initialType = computed<ChallengeType>(() =>
  route.query.type === 'boxes' ? 'boxes' : 'weeks52'
)

onMounted(async () => {
  if (!editing.value) return
  try {
    const data = await api<{ challenge: ChallengeDetail }>(`/api/challenges/${route.params.id}`)
    challenge.value = data.challenge
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Desafio não encontrado.', true)
    await router.replace('/desafios')
  } finally {
    loading.value = false
  }
})

async function onDone(saved: ChallengeDetail) {
  await router.replace(`/desafios/${saved.id}`)
}
async function onDeleted() {
  await router.replace('/desafios')
}
async function onClose() {
  if (editing.value && challenge.value) await router.replace(`/desafios/${challenge.value.id}`)
  else await router.replace('/desafios')
}
</script>

<template>
  <main class="page">
    <PageHeader
      :title="editing ? 'Editar desafio' : 'Novo desafio'"
      :subtitle="
        editing
          ? 'Ajuste o desafio. Depois do primeiro depósito, só o nome pode mudar.'
          : 'Escolha o tipo, configure e revise antes de criar.'
      "
    />
    <PageSkeleton v-if="loading" :cards="1" />
    <section
      v-else-if="!editing || challenge"
      class="card card-pad mt-4"
      aria-label="Formulário do desafio"
    >
      <ChallengeForm
        :challenge="challenge ?? undefined"
        :initial-type="editing ? undefined : initialType"
        @done="onDone"
        @deleted="onDeleted"
        @close="onClose"
      />
    </section>
  </main>
</template>
