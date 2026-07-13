<template>
  <div class="chat-input-area" @input="$emit('input')">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Chat input area container
defineEmits<{
  input: []
}>()
</script>

<style scoped>
.chat-input-area {
  padding: var(--spacer-12) var(--spacer-16) var(--spacer-16);
  border-top: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}
</style>
