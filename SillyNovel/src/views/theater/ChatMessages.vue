<template>
  <div class="chat-messages scroll-hover">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Scrollable chat messages container
</script>

<style scoped>
.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-16);
  display: flex;
  flex-direction: column;
  gap: var(--spacer-12);
}
</style>
