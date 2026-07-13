<template>
  <div class="timeline-header">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Timeline header — contains 24×24 avatar + name
</script>

<style scoped>
.timeline-header {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}
</style>
