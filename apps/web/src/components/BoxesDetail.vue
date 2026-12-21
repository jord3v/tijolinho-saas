<script setup lang="ts">
// Grade das caixinhas igual à do Controle Financeiro Pessoal: só a
// imagem real da nota (efígie, sem texto), 4 por linha no celular,
// depositada opaca com check verde.
// O "Ocultar as já depositadas" é salvo por desafio (no servidor),
// mas aplica na tela na hora: todas as caixinhas ficam montadas e
// o filtro é só CSS (display:none nas depositadas), sem montar/
// desmontar 200 imagens nem esperar a rede — era o delay que o
// Jorge sentiu no celular.
// Seleção direta nos dois sentidos: tocar numa pendente seleciona
// para depositar (anel azul, sem opacidade) e tocar numa depositada
// seleciona para sacar (anel vermelho sobre a nota opaca); a
// barra de baixo aparece com Depositar ou Sacar, 1 ou várias.
import { computed } from 'vue'
import type { ChallengeDeposit, ChallengeDetail } from '@tijolinho/shared/types'
import BoxItem from './BoxItem.vue'

const props = defineProps<{
  challenge: ChallengeDetail
  justDoneIds: Set<string>
  selectedIds: Set<string>
}>()
const emit = defineEmits<{
  toggleHide: [hide: boolean]
  toggleSelect: [d: ChallengeDeposit]
}>()

function onToggle(event: Event) {
  emit('toggleHide', (event.target as HTMLInputElement).checked)
}

const doneCount = computed(
  () => props.challenge.deposits.filter((d) => d.completedAt !== null).length
)
const allDoneHidden = computed(
  () =>
    props.challenge.deposits.length > 0 &&
    props.challenge.hideCompleted &&
    doneCount.value === props.challenge.deposits.length
)
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <label class="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
        <input
          type="checkbox"
          aria-label="Ocultar as já depositadas"
          :checked="challenge.hideCompleted"
          class="h-5 w-5 shrink-0"
          :style="{ accentColor: 'var(--accent)' }"
          @change="onToggle"
        />
        Ocultar as já depositadas
      </label>
      <span class="tnum text-xs text-[var(--dim)]">
        {{ doneCount }} de {{ challenge.deposits.length }} depositadas
      </span>
    </div>
    <p
      v-if="challenge.deposits.length === 0 || allDoneHidden"
      class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center text-sm text-[var(--dim)]"
    >
      {{
        challenge.deposits.length === 0
          ? 'Este desafio ainda não tem caixinhas.'
          : 'Todas as caixinhas já foram depositadas. Desmarque a opção acima para ver as notas de novo.'
      }}
    </p>
    <div
      v-else
      class="grid grid-cols-4 gap-3 sm:grid-cols-5 sm:gap-4 lg:grid-cols-6"
      :class="{ 'hide-completed': challenge.hideCompleted }"
    >
      <BoxItem
        v-for="d in challenge.deposits"
        :key="d.id"
        :deposit="d"
        :selected="selectedIds.has(d.id)"
        :just-done="justDoneIds.has(d.id)"
        @toggle-select="emit('toggleSelect', $event)"
      />
    </div>
  </div>
</template>
