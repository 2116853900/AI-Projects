<template>
  <div class="god-icon-circle">
    <slot />
  </div>
</template>

<script setup lang="ts">
// 24×24 brand circle icon container for god command
</script>

<style scoped>
.god-icon-circle {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-full);
  background: var(--bg-brand);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-onbrand);
  flex-shrink: 0;
}

.god-icon-circle :deep(svg) {
  width: 16px;
  height: 16px;
  color: var(--text-onbrand);
}
</style>
