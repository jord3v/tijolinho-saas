<script setup lang="ts">
// Campo de senha com mostrar/ocultar, no padrão visual do app.
import { ref } from 'vue'
import { Eye, EyeOff } from 'lucide-vue-next'

defineProps<{
  id: string
  autocomplete: string
  invalid?: boolean
  placeholder?: string
}>()
const model = defineModel<string>({ required: true })
const emit = defineEmits<{ input: [] }>()
const visible = ref(false)
</script>

<template>
  <div class="relative">
    <input
      :id="id"
      v-model="model"
      class="cfp-input pr-12"
      :type="visible ? 'text' : 'password'"
      maxlength="128"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :aria-invalid="Boolean(invalid)"
      @input="emit('input')"
    />
    <button
      type="button"
      class="absolute top-1/2 right-0.5 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--dim)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
      :aria-label="visible ? 'Ocultar senha' : 'Mostrar senha'"
      :aria-pressed="visible"
      @click="visible = !visible"
    >
      <EyeOff v-if="visible" :size="18" aria-hidden="true" />
      <Eye v-else :size="18" aria-hidden="true" />
    </button>
  </div>
</template>
