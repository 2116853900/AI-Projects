<template>
  <div class="stat-card">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Stat card — small card with value + label
</script>

<style scoped>
.stat-card {
  padding: var(--spacer-8);
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-6);
  text-align: center;
}
</style>
