<template>
  <button
    class="drawer-toggle"
    :class="{ expanded: expanded }"
    :title="expanded ? '折叠场景设定' : '展开场景设定'"
    @click="$emit('toggle')"
  >
    <svg class="icon-expand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/></svg>
    <svg class="icon-collapse" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/></svg>
  </button>
</template>

<script setup lang="ts">
interface Props {
  expanded?: boolean
}

withDefaults(defineProps<Props>(), {
  expanded: false,
})

defineEmits<{
  toggle: []
}>()
</script>

<style scoped>
.drawer-toggle {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-6);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--icon-tertiary);
  transition: background var(--duration-normal) var(--ease-out), color var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out);
  border: none;
  background: none;
  cursor: pointer;
}

.drawer-toggle:hover {
  background: var(--bg-overlay-l2);
  color: var(--icon-default);
  transform: translateY(var(--button-hover-lift));
}

.drawer-toggle svg {
  width: 16px;
  height: 16px;
}

/* Show expand icon by default, hide collapse icon */
.icon-collapse {
  display: none;
}

.drawer-toggle.expanded .icon-expand {
  display: none;
}

.drawer-toggle.expanded .icon-collapse {
  display: block;
}
</style>
