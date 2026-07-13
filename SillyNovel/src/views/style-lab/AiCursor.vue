<template>
  <span class="ai-cursor"></span>
</template>

<script setup lang="ts">
</script>

<style scoped>
.ai-cursor {
  display: inline-block;
  width: 2px;
  height: 18px;
  background: var(--bg-brand);
  vertical-align: text-bottom;
  margin-left: 1px;
  animation: blink 1s step-end infinite;
}
</style>
