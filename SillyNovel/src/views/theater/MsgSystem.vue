<template>
  <div class="msg-system">
    <slot />
  </div>
</template>

<script setup lang="ts">
// System message — centered, gray background
</script>

<style scoped>
.msg-system {
  text-align: center;
  font-size: var(--body-sm-font-size);
  color: var(--text-tertiary);
  padding: var(--spacer-4) var(--spacer-16);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-full);
  align-self: center;
  max-width: 80%;
}
</style>
