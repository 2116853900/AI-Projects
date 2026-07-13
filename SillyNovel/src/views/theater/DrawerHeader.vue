<template>
  <div class="drawer-header">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Drawer header container; holds DrawerToggle
</script>

<style scoped>
.drawer-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid var(--border-neutral-l1);
  padding: var(--spacer-8) var(--spacer-4);
}
</style>
