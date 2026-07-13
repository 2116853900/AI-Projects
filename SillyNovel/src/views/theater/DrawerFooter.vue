<template>
  <div class="drawer-footer" :class="{ visible: expanded }">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  expanded?: boolean
}

withDefaults(defineProps<Props>(), {
  expanded: false,
})
</script>

<style scoped>
.drawer-footer {
  display: none;
  border-top: 1px solid var(--border-neutral-l1);
  padding: var(--spacer-12);
  flex-shrink: 0;
}

.drawer-footer.visible {
  display: block;
}
</style>
