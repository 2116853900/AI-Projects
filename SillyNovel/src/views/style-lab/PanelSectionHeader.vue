<template>
  <div class="panel-section-header" :class="{ 'branch-header': branch, 'history-header': history }">
    <span class="panel-title">{{ title }}</span>
    <slot name="actions" />
    <slot name="icon" />
  </div>
</template>

<script setup lang="ts">
interface Props {
  title: string
  branch?: boolean
  history?: boolean
}

defineProps<Props>()
</script>

<style scoped>
.panel-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-8) var(--spacer-12) var(--spacer-6);
  flex-shrink: 0;
}

.panel-title {
  font-family: var(--font-family-heading);
  font-size: var(--body-sm-strong-font-size);
  font-weight: 600;
  line-height: var(--body-sm-strong-line-height);
  color: var(--text-default);
}

.panel-section-header.branch-header {
  margin-top: var(--spacer-4);
}

.panel-section-header.history-header {
  margin-top: var(--spacer-4);
}

:slotted(.section-icon) {
  width: 16px;
  height: 16px;
  color: var(--icon-tertiary);
  flex-shrink: 0;
}
</style>
