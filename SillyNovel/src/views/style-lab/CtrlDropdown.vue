<template>
  <select
    class="ctrl-dropdown"
    :value="modelValue"
    @change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
  >
    <option v-for="opt in options" :key="opt" :value="opt" :selected="opt === modelValue">
      {{ opt }}
    </option>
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
.ctrl-dropdown {
  width: 100%;
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  padding: var(--spacer-6) 28px var(--spacer-6) var(--spacer-8);
  color: var(--text-default);
  font-family: var(--font-family-default);
  font-size: var(--body-sm-font-size);
  font-weight: 400;
  line-height: var(--body-sm-line-height);
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239599A6' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 8px center;
  transition: border-color var(--duration-normal) var(--ease-out), box-shadow var(--duration-normal) var(--ease-out);
}

.ctrl-dropdown:hover {
  border-color: var(--border-neutral-l3);
}

.ctrl-dropdown:focus {
  border-color: var(--bg-brand);
  box-shadow: var(--input-focus-shadow);
  outline: none;
}

.ctrl-dropdown option {
  background: var(--bg-base-secondary);
  color: var(--text-default);
}
</style>
