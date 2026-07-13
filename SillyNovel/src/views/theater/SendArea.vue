<template>
  <div class="send-area">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Send area — right side of toolbar (hint + send button)
</script>

<style scoped>
.send-area {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}
</style>
