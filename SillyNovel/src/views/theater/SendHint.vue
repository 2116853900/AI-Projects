<template>
  <span class="send-hint">
    <slot />
  </span>
</template>

<script setup lang="ts">
// Send hint — "Enter 发送"
</script>

<style scoped>
.send-hint {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  white-space: nowrap;
}
</style>
