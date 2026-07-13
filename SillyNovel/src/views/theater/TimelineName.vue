<template>
  <div class="timeline-name">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Timeline name — 11px secondary + timestamp
</script>

<style scoped>
.timeline-name {
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
}
</style>
