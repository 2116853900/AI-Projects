<template>
  <button
    type="button"
    class="ctrl-toggle"
    :class="{ on: modelValue }"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="ariaLabel"
    @click="$emit('update:modelValue', !modelValue)"
  ></button>
</template>

<script setup lang="ts">
interface Props {
  modelValue?: boolean
  ariaLabel?: string
}

withDefaults(defineProps<Props>(), {
  modelValue: false,
  ariaLabel: '',
})

defineEmits<{
  'update:modelValue': [value: boolean]
}>()
</script>

<style scoped>
.ctrl-toggle {
  width: 28px;
  height: 16px;
  background: var(--border-neutral-l2);
  border-radius: var(--radius-full);
  position: relative;
  cursor: pointer;
  transition: background var(--duration-normal) var(--ease-out);
  border: none;
  flex-shrink: 0;
  padding: 0;
}

.ctrl-toggle.on {
  background: var(--bg-brand);
}

.ctrl-toggle::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  background: var(--text-default);
  transition: transform var(--duration-normal) var(--ease-out), background var(--duration-normal) var(--ease-out);
}

.ctrl-toggle.on::after {
  transform: translateX(12px);
  background: var(--text-onbrand);
}
</style>
