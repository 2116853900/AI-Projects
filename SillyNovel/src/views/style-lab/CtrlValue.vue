<template>
  <span class="ctrl-value">{{ text }}</span>
</template>

<script setup lang="ts">
interface Props {
  text: string
}

defineProps<Props>()
</script>

<style scoped>
.ctrl-value {
  font-family: var(--font-family-mono);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  line-height: var(--body-xs-line-height);
  color: var(--text-default);
  background: var(--bg-overlay-l2);
  padding: 1px var(--spacer-6);
  border-radius: var(--radius-full);
  flex-shrink: 0;
  min-width: 36px;
  text-align: center;
}
</style>
