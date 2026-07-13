<template>
  <div class="char-card" @click="$emit('click')">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Char card — hover changes background; 点击切换激活状态
defineEmits<{
  click: []
}>()
</script>

<style scoped>
.char-card {
  padding: var(--spacer-8);
  background: var(--bg-overlay-l2);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-8);
  display: flex;
  gap: var(--spacer-8);
  transition: background var(--duration-normal) var(--ease-out), border-color var(--duration-normal) var(--ease-out);
  cursor: pointer;
}

.char-card:hover {
  background: var(--bg-overlay-l3);
  border-color: var(--border-neutral-l2);
}
</style>
