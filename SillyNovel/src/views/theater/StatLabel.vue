<template>
  <div class="stat-label">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Stat label — 10px tertiary
</script>

<style scoped>
.stat-label {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  margin-top: var(--spacer-4);
}
</style>
