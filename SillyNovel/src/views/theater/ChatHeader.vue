<template>
  <div class="chat-header">
    <div class="chat-title">
      <slot name="title" />
    </div>
    <span class="mode-badge">
      <slot name="badge" />
    </span>
    <div class="chat-spacer"></div>
    <button type="button" class="clear-btn" @click="$emit('clear')">
      <slot name="clear" />
    </button>
  </div>
</template>

<script setup lang="ts">
// Chat header with title / mode-badge / clear-btn
defineEmits<{
  clear: []
}>()
</script>

<style scoped>
.chat-header {
  display: flex;
  align-items: center;
  padding: var(--spacer-8) var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}

.chat-title {
  font-size: var(--heading-xs-font-size);
  font-weight: 600;
  color: var(--text-default);
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}

.chat-title :deep(svg) {
  width: 20px;
  height: 20px;
  color: var(--bg-brand);
}

.mode-badge {
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-brand-popup);
  border: 1px solid var(--border-brand);
  border-radius: var(--radius-full);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  color: var(--text-brand);
  margin-left: var(--spacer-4);
}

.chat-spacer {
  flex: 1;
}

.clear-btn {
  padding: var(--spacer-4) var(--spacer-8);
  font-size: var(--body-sm-font-size);
  color: var(--text-tertiary);
  border-radius: var(--radius-6);
  transition: background var(--duration-normal) var(--ease-out), color var(--duration-normal) var(--ease-out);
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  border: none;
  background: none;
  cursor: pointer;
}

.clear-btn:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
}

.clear-btn :deep(svg) {
  width: 16px;
  height: 16px;
}
</style>
