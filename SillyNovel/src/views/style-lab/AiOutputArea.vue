<template>
  <div class="ai-output-area">
    <div class="ai-text">{{ text }}<AiCursor /></div>
  </div>
</template>

<script setup lang="ts">
import AiCursor from './AiCursor.vue'

interface Props {
  text: string
}

defineProps<Props>()
</script>

<style scoped>
.ai-output-area {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-12) var(--spacer-24);
}

.ai-text {
  font-family: var(--font-family-serif);
  font-size: var(--body-base-font-size);
  font-weight: 400;
  line-height: var(--line-height-ai-output);
  color: var(--text-secondary);
  white-space: pre-wrap;
}
</style>
