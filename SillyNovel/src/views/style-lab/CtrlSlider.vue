<template>
  <input
    type="range"
    class="ctrl-slider"
    role="slider"
    :min="min"
    :max="max"
    :value="modelValue"
    :aria-valuenow="modelValue"
    :aria-valuetext="ariaValueText || String(modelValue)"
    :aria-label="ariaLabel"
    @input="$emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
  />
</template>

<script setup lang="ts">
interface Props {
  modelValue?: number
  min?: number
  max?: number
  ariaLabel?: string
  ariaValueText?: string
}

withDefaults(defineProps<Props>(), {
  modelValue: 0,
  min: 0,
  max: 100,
  ariaLabel: '',
  ariaValueText: '',
})

defineEmits<{
  'update:modelValue': [value: number]
}>()
</script>

<style scoped>
.ctrl-slider {
  -webkit-appearance: none;
  appearance: none;
  flex: 1;
  height: 3px;
  background: var(--border-neutral-l2);
  border-radius: var(--radius-full);
  outline: none;
  cursor: pointer;
}

.ctrl-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  background: var(--bg-brand);
  border: 2px solid var(--bg-base-default);
  box-shadow: 0 0 0 1px var(--bg-brand);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-out);
}

.ctrl-slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
}

.ctrl-slider::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  background: var(--bg-brand);
  border: 2px solid var(--bg-base-default);
  box-shadow: 0 0 0 1px var(--bg-brand);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-out);
}

.ctrl-slider::-moz-range-thumb:hover {
  transform: scale(1.2);
}

.ctrl-slider::-moz-range-track {
  height: 3px;
  background: var(--border-neutral-l2);
  border-radius: var(--radius-full);
}
</style>
