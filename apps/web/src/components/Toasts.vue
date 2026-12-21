<script setup lang="ts">
import { useAppStore } from '../stores/app'

const store = useAppStore()
</script>

<template>
  <TransitionGroup name="toast" tag="div" class="toast-wrap" aria-live="polite">
    <div v-for="toast in store.toasts" :key="toast.id" class="toast" :class="{ error: toast.error }">
      {{ toast.message }}
    </div>
  </TransitionGroup>
</template>
