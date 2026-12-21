<script setup lang="ts">
defineProps<{
  label: string
  error?: string
  span?: string
}>()
</script>

<template>
  <div :class="span ?? 'span-6'">
    <label class="label">{{ label }}</label>
    <slot />
    <p v-if="error" class="field-error">{{ error }}</p>
  </div>
</template>
