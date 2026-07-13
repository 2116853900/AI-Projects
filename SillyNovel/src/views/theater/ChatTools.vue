<template>
  <div class="chat-tools">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Chat tools container — left side of toolbar (mention / attach buttons)
</script>

<style scoped>
.chat-tools {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
}
</style>
