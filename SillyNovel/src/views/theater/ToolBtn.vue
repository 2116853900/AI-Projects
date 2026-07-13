<template>
  <button type="button" class="tool-btn" :title="title" @click="$emit('click')">
    <slot />
  </button>
</template>

<script setup lang="ts">
interface Props {
  title?: string
}

withDefaults(defineProps<Props>(), {
  title: '',
})

defineEmits<{
  click: []
}>()
</script>

<style scoped>
.tool-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-4);
  color: var(--icon-tertiary);
  transition: background var(--duration-normal) var(--ease-out), color var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out);
  border: none;
  background: none;
  cursor: pointer;
}

.tool-btn:hover {
  background: var(--bg-overlay-l3);
  color: var(--icon-default);
  transform: translateY(var(--button-hover-lift));
}

.tool-btn :deep(svg) {
  width: 20px;
  height: 20px;
}
</style>
