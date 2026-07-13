<template>
  <button
    class="drawer-icon-btn"
    :class="{ active: active }"
    :title="title"
    @click="$emit('click')"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
interface Props {
  title?: string
  active?: boolean
}

withDefaults(defineProps<Props>(), {
  title: '',
  active: false,
})

defineEmits<{
  click: []
}>()
</script>

<style scoped>
.drawer-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-6);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--icon-tertiary);
  transition: color var(--duration-normal) var(--ease-out), background var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out);
  border: none;
  background: none;
  cursor: pointer;
}

.drawer-icon-btn:hover {
  color: var(--icon-default);
  background: var(--bg-overlay-l2);
  transform: translateY(var(--button-hover-lift));
}

.drawer-icon-btn.active {
  color: var(--icon-default);
  background: var(--bg-overlay-l4);
}

.drawer-icon-btn svg {
  width: 16px;
  height: 16px;
}
</style>
