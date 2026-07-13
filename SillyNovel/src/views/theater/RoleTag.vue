<template>
  <span class="role-tag">
    <slot />
  </span>
</template>

<script setup lang="ts">
// Role tag — 主角/配角/反派
</script>

<style scoped>
.role-tag {
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-overlay-l4);
  border-radius: var(--radius-full);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  color: var(--text-secondary);
}
</style>
