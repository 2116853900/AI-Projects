<template>
  <div class="char-chips">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Char chips container — wraps CharChip and CharChipAdd
</script>

<style scoped>
.char-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-4);
  margin-top: var(--spacer-4);
}
</style>
