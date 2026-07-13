<template>
  <button type="button" class="ui-btn-primary" @click="$emit('click')">
    <slot />
  </button>
</template>

<script setup lang="ts">
// Brand-filled button — "一键插入正文"
defineEmits<{
  click: []
}>()
</script>

<style scoped>
/* 基础按钮样式由共享类 .ui-btn-primary 提供，此处仅保留图标尺寸 */
.ui-btn-primary :deep(svg) {
  width: 20px;
  height: 20px;
}
</style>
