<template>
  <div class="char-list">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Char list — 8px gap column of CharCards
</script>

<style scoped>
.char-list {
  padding: 0 var(--spacer-12) var(--spacer-12);
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
}
</style>
