<script setup lang="ts">
defineProps<{ steps: string[]; current: number }>()
const emit = defineEmits<{ select: [index: number] }>()
</script>

<template>
  <nav class="stepper" aria-label="Etapas">
    <button
      v-for="(step, index) in steps"
      :key="step"
      type="button"
      class="step"
      :class="{ active: index === current, done: index < current }"
      @click="emit('select', index)"
    >
      {{ index + 1 }}. {{ step }}
    </button>
  </nav>
</template>
