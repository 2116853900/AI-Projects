<template>
  <div class="insert-all-row">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Insert-all row — flex-end aligned, margin-left 24px to align with timeline content
</script>

<style scoped>
.insert-all-row {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--spacer-8);
  margin-left: var(--spacer-24);
}
</style>
