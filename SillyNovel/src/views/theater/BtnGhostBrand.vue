<template>
  <button type="button" class="ui-btn-ghost" @click="$emit('click')">
    <slot />
  </button>
</template>

<script setup lang="ts">
// Insert-into-novel button — transparent bg + brand border
defineEmits<{
  click: []
}>()
</script>

<style scoped>
/* 基础按钮样式由共享类 .ui-btn-ghost 提供，此处仅保留图标尺寸 */
.ui-btn-ghost :deep(svg) {
  width: var(--size-icon-button);
  height: var(--size-icon-button);
}
</style>
