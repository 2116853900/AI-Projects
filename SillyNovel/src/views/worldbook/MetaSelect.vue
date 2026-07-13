<template>
  <select
    class="meta-select"
    :value="modelValue"
    @change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
  >
    <option
      v-for="opt in options"
      :key="opt"
      :value="opt"
      :selected="opt === modelValue"
    >{{ opt }}</option>
  </select>
</template>

<script setup lang="ts">
interface Props {
  modelValue?: string
  options?: string[]
}

withDefaults(defineProps<Props>(), {
  modelValue: '',
  options: () => [],
})

defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<style scoped>
.meta-select {
  font-size: var(--body-md-font-size);
  color: var(--text-default);
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  padding: var(--spacer-4) 28px var(--spacer-4) var(--spacer-8);
  outline: none;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg width='10' height='6' viewBox='0 0 10 6' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1L5 5L9 1' stroke='%23666B75' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 8px center;
  transition: border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out);
  font-family: var(--font-family-default);
}

.meta-select:hover {
  border-color: var(--border-neutral-l3);
}

.meta-select:focus {
  border-color: var(--border-brand);
  box-shadow: var(--input-focus-shadow);
}
</style>
