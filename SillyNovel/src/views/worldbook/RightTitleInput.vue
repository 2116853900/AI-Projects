<template>
  <input
    class="right-title-input"
    type="text"
    :value="modelValue"
    aria-label="条目标题"
    spellcheck="false"
    @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
  >
</template>

<script setup lang="ts">
interface Props {
  modelValue?: string
}

withDefaults(defineProps<Props>(), {
  modelValue: '',
})

defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<style scoped>
.right-title-input {
  flex: 1;
  font-family: var(--font-family-heading);
  font-size: var(--heading-md-font-size);
  font-weight: var(--heading-md-font-weight);
  line-height: var(--heading-md-line-height);
  color: var(--text-default);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-4);
  padding: var(--spacer-4) var(--spacer-8);
  transition: border-color var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out);
  outline: none;
}

.right-title-input:hover {
  border-color: var(--border-neutral-l2);
}

.right-title-input:focus {
  border-color: var(--border-brand);
  background: var(--bg-overlay-l1);
  box-shadow: var(--input-focus-shadow);
}
</style>
