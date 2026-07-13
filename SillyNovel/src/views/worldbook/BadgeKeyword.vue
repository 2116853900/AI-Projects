<template>
  <span class="badge-keyword"><slot /></span>
</template>

<script setup lang="ts">
// 静态徽章组件
</script>

<style scoped>
.badge-keyword {
  font-size: var(--body-xs-font-size);
  padding: var(--spacer-2) var(--spacer-6);
  border-radius: var(--radius-full);
  background: var(--bg-overlay-l2);
  color: var(--text-tertiary);
  line-height: 14px;
  white-space: nowrap;
  flex-shrink: 0;
}
</style>
