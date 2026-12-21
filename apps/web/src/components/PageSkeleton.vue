<script setup lang="ts">
// Skeleton no formato da página (título já vem do PageHeader, imediato).
defineProps<{ cards?: number }>()
</script>

<template>
  <section aria-hidden="true" class="mt-4 space-y-4">
    <div class="skeleton" style="height: 1.25rem; max-width: 16rem" />
    <div class="grid gap-3 lg:grid-cols-2">
      <div v-for="i in cards ?? 2" :key="i" class="skeleton" style="height: 9rem" />
    </div>
  </section>
</template>
