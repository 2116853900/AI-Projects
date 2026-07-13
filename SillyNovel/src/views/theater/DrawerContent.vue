<template>
  <div class="drawer-content" :class="{ visible: expanded }">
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
.drawer-content {
  display: none;
  flex-direction: column;
  overflow-y: auto;
  flex: 1;
}

.drawer-content.visible {
  display: flex;
}
</style>
