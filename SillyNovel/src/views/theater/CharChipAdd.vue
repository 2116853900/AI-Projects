<template>
  <button type="button" class="chip-add" title="添加角色" @click="$emit('click')">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
  </button>
</template>

<script setup lang="ts">
// 28×28 dashed border circle + plus icon — 点击弹出角色选择
defineEmits<{
  click: []
}>()
</script>

<style scoped>
.chip-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: var(--bg-overlay-l1);
  border: 1px dashed var(--border-neutral-l2);
  border-radius: var(--radius-full);
  color: var(--text-tertiary);
  cursor: pointer;
  transition: border-color var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.chip-add:hover {
  border-color: var(--text-secondary);
  color: var(--text-secondary);
  transform: translateY(var(--button-hover-lift));
}

.chip-add svg {
  width: 12px;
  height: 12px;
}
</style>
