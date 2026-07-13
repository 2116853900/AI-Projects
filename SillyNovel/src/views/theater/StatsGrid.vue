<template>
  <div class="stats-grid">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Stats grid — 1fr 1fr two columns
</script>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacer-8);
}
</style>
