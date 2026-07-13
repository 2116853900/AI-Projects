<template>
  <div class="msg-god">
    <slot />
  </div>
</template>

<script setup lang="ts">
// God command message — brand popup background + brand border
</script>

<style scoped>
.msg-god {
  align-self: flex-start;
  max-width: 75%;
  padding: var(--spacer-8) var(--spacer-12);
  background: var(--bg-brand-popup);
  border: 1px solid var(--border-brand);
  border-radius: var(--radius-6);
  font-size: var(--body-md-font-size);
  color: var(--text-brand);
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}
</style>
