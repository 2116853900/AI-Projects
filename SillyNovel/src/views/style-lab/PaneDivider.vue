<template>
  <div class="pane-divider">
    <div class="divider-grip"></div>
  </div>
</template>

<script setup lang="ts">
</script>

<style scoped>
.pane-divider {
  height: 1px;
  background: var(--border-neutral-l1);
  flex-shrink: 0;
  position: relative;
  cursor: row-resize;
  z-index: 5;
}

.pane-divider:hover,
.pane-divider:active {
  background: var(--bg-brand);
}

.divider-grip {
  width: 32px;
  height: 3px;
  border-radius: var(--radius-full);
  background: var(--border-neutral-l2);
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  opacity: 0;
  transition: opacity 0.15s ease, background 0.15s ease;
  pointer-events: none;
}

.pane-divider:hover .divider-grip {
  opacity: 1;
  background: var(--bg-brand);
}
</style>
