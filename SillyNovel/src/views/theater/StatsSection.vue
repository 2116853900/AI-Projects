<template>
  <div class="stats-section">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Stats section container — border-top + padding
</script>

<style scoped>
.stats-section {
  padding: 0 var(--spacer-12) var(--spacer-12);
  border-top: 1px solid var(--border-neutral-l1);
  padding-top: var(--spacer-12);
}
</style>
