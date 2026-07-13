<template>
  <div class="ctrl-row compact">
    <span class="ctrl-label">{{ label }}</span>
    <slot />
    <CtrlValue :text="value" />
  </div>
</template>

<script setup lang="ts">
import CtrlValue from './CtrlValue.vue'

interface Props {
  label: string
  value: string
}

defineProps<Props>()
</script>

<style scoped>
.ctrl-row.compact {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  margin-bottom: var(--spacer-4);
}

.ctrl-label {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  line-height: var(--body-xs-line-height);
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
  width: 36px;
}
</style>
