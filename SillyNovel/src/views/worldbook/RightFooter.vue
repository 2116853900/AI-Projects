<template>
  <div class="right-footer">
    <div class="right-footer-left">
      <button class="btn-save" type="button" @click="$emit('save')">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
          <path d="M3 1.5h7.5l3 3v7.5a1 1 0 01-1 1h-9a1 1 0 01-1-1v-10.5a1 1 0 011-1z" />
          <path d="M6 1.5v4.5h4" />
        </svg>
        保存
      </button>
      <button class="btn-secondary" type="button" @click="$emit('export')">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
          <path d="M3 11V6l4.5-3.5L12 6v5a.5.5 0 01-.5.5H11V8H5v3.5h-.5a.5.5 0 01-.5-.5z" />
        </svg>
        导出
      </button>
    </div>
    <div class="right-footer-right">
      <button class="btn-danger" type="button" @click="$emit('delete')">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
          <path d="M3.5 4h9M6 4V3a.5.5 0 01.5-.5h3a.5.5 0 01.5.5v1M12 4l-.5 7.5a1 1 0 01-1 1h-5a1 1 0 01-1-1L4 4" />
        </svg>
        删除
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineEmits<{
  'save': []
  'delete': []
  'export': []
}>()
</script>

<style scoped>
.right-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-12) var(--spacer-24);
  border-top: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
  background: var(--bg-base-secondary);
}

.right-footer-left {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}

.right-footer-right {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}

.btn-save {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-6) var(--spacer-16);
  border-radius: var(--radius-4);
  background: var(--bg-brand);
  color: var(--text-onbrand);
  font-size: var(--body-md-font-size);
  font-weight: 500;
  cursor: pointer;
  border: none;
  transition: background var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  font-family: var(--font-family-default);
}

.btn-save:hover {
  background: var(--bg-brand-hover);
  transform: translateY(var(--button-hover-lift));
}

.btn-save:active {
  background: var(--bg-brand);
}

.btn-save svg {
  width: 16px;
  height: 16px;
}

.btn-secondary {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-6) var(--spacer-12);
  border-radius: var(--radius-4);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--body-md-font-size);
  border: 1px solid var(--border-neutral-l2);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  font-family: var(--font-family-default);
}

.btn-secondary:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
  border-color: var(--border-neutral-l3);
  transform: translateY(var(--button-hover-lift));
}

.btn-secondary:active {
  background: var(--bg-overlay-l3);
}

.btn-secondary svg {
  width: 16px;
  height: 16px;
}

.btn-danger {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-6) var(--spacer-12);
  border-radius: var(--radius-4);
  background: transparent;
  color: var(--status-error-default);
  font-size: var(--body-md-font-size);
  border: 1px solid var(--border-neutral-l2);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  font-family: var(--font-family-default);
}

.btn-danger:hover {
  background: var(--status-error-surface-l1);
  border-color: var(--status-error-default);
  transform: translateY(var(--button-hover-lift));
}

.btn-danger:active {
  background: var(--status-error-surface-l2);
}

.btn-danger svg {
  width: 16px;
  height: 16px;
}
</style>
