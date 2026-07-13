<template>
  <div class="chat-input-box" @input="$emit('input')">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Chat input box — focus-within toggles border to brand color
defineEmits<{
  input: []
}>()
</script>

<style scoped>
.chat-input-box {
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-8);
  overflow: hidden;
  transition: border-color var(--duration-normal) var(--ease-out), box-shadow var(--duration-normal) var(--ease-out);
}

.chat-input-box:focus-within {
  border-color: var(--border-brand);
  box-shadow: var(--input-focus-shadow);
}
</style>
