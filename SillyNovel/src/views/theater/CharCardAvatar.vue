<template>
  <div class="char-card-avatar" :style="{ background: bg }">
    <slot />
    <span class="status-dot" :style="statusDotBg ? { background: statusDotBg } : {}"></span>
  </div>
</template>

<script setup lang="ts">
interface Props {
  bg?: string
  statusDotBg?: string
}

withDefaults(defineProps<Props>(), {
  bg: 'var(--bg-brand)',
  statusDotBg: '',
})
</script>

<style scoped>
.char-card-avatar {
  width: var(--size-avatar-md);
  height: var(--size-avatar-md);
  flex-shrink: 0;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--heading-2xs-font-size);
  font-weight: 600;
  color: var(--text-onbrand);
  position: relative;
}

.status-dot {
  position: absolute;
  bottom: -1px;
  right: -1px;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--status-success-default);
  border: 2px solid var(--bg-base-secondary);
}
</style>
