<template>
  <span class="secret-indicator" title="隐藏秘密">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
  </span>
</template>

<script setup lang="ts">
// Secret indicator — eye icon
</script>

<style scoped>
.secret-indicator {
  width: 16px;
  height: 16px;
  color: var(--icon-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
}

.secret-indicator svg {
  width: 16px;
  height: 16px;
}
</style>
