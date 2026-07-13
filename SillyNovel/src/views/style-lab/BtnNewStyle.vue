<template>
  <button type="button" class="btn-new-style" @click="$emit('new-style')">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
    <span>新建</span>
  </button>
</template>

<script setup lang="ts">
defineEmits<{
  'new-style': []
}>()
</script>

<style scoped>
.btn-new-style {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  line-height: var(--body-xs-line-height);
  color: var(--text-brand);
  padding: var(--spacer-4) var(--spacer-8);
  border: 1px solid var(--border-brand);
  border-radius: var(--radius-4);
  background: transparent;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.btn-new-style:hover {
  background: var(--bg-brand-popup);
}

.btn-new-style svg {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
}
</style>
