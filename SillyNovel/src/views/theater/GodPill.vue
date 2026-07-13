<template>
  <span class="god-pill">
    <slot />
  </span>
</template>

<script setup lang="ts">
// God pill — dark background with brand text + lightning icon
</script>

<style scoped>
.god-pill {
  padding: var(--spacer-4) var(--spacer-12);
  background: var(--bg-base-tertiary);
  border-radius: var(--radius-full);
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-brand);
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  white-space: nowrap;
  margin: 0 var(--spacer-12);
}

.god-pill :deep(svg) {
  width: 16px;
  height: 16px;
}
</style>
