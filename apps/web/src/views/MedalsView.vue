<script setup lang="ts">
// Galeria de medalhas com requisitos ocultos: conquistadas coloridas
// com feito e data; as demais mostram nome e ícone em cinza (para
// identificar a medalha), sem requisito nem progresso — a API nem
// entrega esses dados das bloqueadas.
import { onMounted, ref } from 'vue'
import { Flame, Medal } from 'lucide-vue-next'
import { api } from '../api'
import PageHeader from '../components/PageHeader.vue'
import { useAutoRefresh } from '../lib/auto-refresh'
import { useAppStore } from '../stores/app'
import type { MedalsGallery } from '@tijolinho/shared/types'
import MedalIcon from '../components/MedalIcon.vue'

const store = useAppStore()
const gallery = ref<MedalsGallery | null>(null)
const loading = ref(true)

function earnedDate(timestamp: number): string {
  const date = new Date(timestamp)
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${date.getFullYear()}`
}

async function load() {
  try {
    const data = await api<{ medals: MedalsGallery }>('/api/medals')
    gallery.value = data.medals
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível carregar.', true)
  } finally {
    loading.value = false
  }
}
onMounted(load)
useAutoRefresh(load)
</script>

<template>
  <main class="page">
<PageHeader title="Medalhas" subtitle="Conquistas dos seus depósitos de verdade. As cinzas ainda faltam — o requisito é segredo, continue guardando." />

    <section v-if="loading" aria-hidden="true" class="mt-4 space-y-4">
      <div class="skeleton" style="height: 6rem" />
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <div v-for="n in 8" :key="n" class="skeleton" style="height: 9rem" />
      </div>
    </section>

    <template v-else-if="gallery">
      <section
        class="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
      >
        <div class="flex items-center gap-3">
          <span
            class="flex h-11 w-11 items-center justify-center rounded-full"
            style="background: var(--warn-soft); color: var(--warn)"
            aria-hidden="true"
          >
            <Medal :size="22" />
          </span>
          <div>
            <p class="font-display tnum text-lg leading-tight font-bold text-[var(--text)]">
              {{ gallery.earnedCount }} de {{ gallery.total }}
            </p>
            <p class="text-xs text-[var(--dim)]">medalhas conquistadas</p>
          </div>
        </div>
        <div v-if="gallery.currentStreak > 0" class="flex items-center gap-3">
          <span
            class="flex h-11 w-11 items-center justify-center rounded-full"
            style="background: var(--expense-soft); color: var(--expense)"
            aria-hidden="true"
          >
            <Flame :size="22" />
          </span>
          <div>
            <p class="font-display tnum text-lg leading-tight font-bold text-[var(--text)]">
              {{ gallery.currentStreak }}
              {{ gallery.currentStreak === 1 ? 'semana' : 'semanas' }}
            </p>
            <p class="text-xs text-[var(--dim)]">de sequência guardando</p>
          </div>
        </div>
        <p class="w-full border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-[var(--dim)] sm:ml-auto sm:w-auto sm:max-w-56 sm:border-t-0 sm:pt-0">
          Sacar um depósito recalcula as medalhas: o que foi desfeito volta a ficar cinza.
        </p>
      </section>

      <ul class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <li
          v-for="(medal, index) in gallery.earned"
          :key="medal.id"
          class="rise rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
          :style="{ animationDelay: `${Math.min(index, 8) * 50}ms` }"
        >
          <span
            class="flex h-11 w-11 items-center justify-center rounded-full"
            style="background: var(--warn-soft); color: var(--warn)"
            aria-hidden="true"
          >
            <MedalIcon :name="medal.icon" :size="22" />
          </span>
          <p class="mt-3 text-sm font-semibold text-[var(--text)]">{{ medal.name }}</p>
          <p class="mt-0.5 text-xs text-[var(--dim)]">{{ medal.description }}</p>
          <p class="mt-2 text-xs font-medium" style="color: var(--warn)">
            Conquistada em {{ earnedDate(medal.earnedAt) }}
          </p>
        </li>
        <li
          v-for="medal in gallery.locked"
          :key="medal.name"
          class="rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-4"
          :aria-label="`${medal.name} — ainda não conquistada`"
        >
          <span
            class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-2)] text-slate-400 grayscale"
            aria-hidden="true"
          >
            <MedalIcon :name="medal.icon" :size="22" />
          </span>
          <p class="mt-3 text-sm font-semibold text-slate-400">{{ medal.name }}</p>
          <p class="mt-0.5 text-xs text-slate-400">Ainda não conquistada</p>
        </li>
      </ul>
    </template>
  </main>
</template>
