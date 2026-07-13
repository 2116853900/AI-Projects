<template>
  <div class="char-card-name">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Char card name — name + role-tag + secret-indicator
</script>

<style scoped>
.char-card-name {
  font-size: var(--heading-2xs-font-size);
  font-weight: 600;
  color: var(--text-default);
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
}
</style>
