<template>
  <div class="msg-content">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Message content container (name + bubble + action)
</script>

<style scoped>
.msg-content {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}
</style>
