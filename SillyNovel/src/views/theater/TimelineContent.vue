<template>
  <div class="timeline-content">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Timeline content — margin-left 24px to clear the dot
</script>

<style scoped>
.timeline-content {
  margin-left: var(--spacer-24);
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}
</style>
