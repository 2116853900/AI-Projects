<template>
  <div class="chat-toolbar">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Chat toolbar — between textarea and send area
</script>

<style scoped>
.chat-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-4) var(--spacer-8);
  border-top: 1px solid var(--border-neutral-l1);
}
</style>
