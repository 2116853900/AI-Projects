<template>
  <div class="ai-actions">
    <button type="button" class="ai-action-btn primary" @click="$emit('apply')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
      <span>采用此版本</span>
    </button>
    <button type="button" class="ai-action-btn secondary" @click="$emit('regenerate')">
      <span>重新生成</span>
    </button>
    <button type="button" class="ai-action-btn ghost" @click="$emit('edit-apply')">
      <span>编辑后采用</span>
    </button>
    <div class="ai-actions-spacer"></div>
    <button type="button" class="ai-action-btn ghost" title="复制" @click="$emit('copy')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
defineEmits<{
  apply: []
  regenerate: []
  'edit-apply': []
  copy: []
}>()
</script>

<style scoped>
.ai-actions {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  padding: var(--spacer-6) var(--spacer-16) var(--spacer-8);
  flex-shrink: 0;
  border-top: 1px solid var(--border-neutral-l1);
}

.ai-actions-spacer {
  flex: 1;
}

.ai-action-btn {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  font-family: var(--font-family-default);
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  line-height: var(--body-sm-line-height);
  padding: var(--spacer-4) var(--spacer-12);
  border-radius: var(--radius-4);
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out);
  white-space: nowrap;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  color: var(--text-default);
}

.ai-action-btn svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.ai-action-btn.primary {
  background: var(--bg-brand);
  color: var(--text-onbrand);
}

.ai-action-btn.primary:hover {
  background: var(--bg-brand-hover);
}

.ai-action-btn.secondary {
  color: var(--text-secondary);
  border-color: var(--border-neutral-l2);
}

.ai-action-btn.secondary:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
}

.ai-action-btn.ghost {
  color: var(--text-tertiary);
}

.ai-action-btn.ghost:hover {
  color: var(--text-secondary);
}
</style>
