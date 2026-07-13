<template>
  <div
    class="msg-avatar"
    :class="`size-${size}`"
    :style="{ background: bg }"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  bg?: string
  size?: 'md' | 'sm'
}

withDefaults(defineProps<Props>(), {
  bg: 'var(--bg-brand)',
  size: 'md',
})
</script>

<style scoped>
.msg-avatar {
  flex-shrink: 0;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  color: var(--text-onbrand);
}

.msg-avatar.size-md {
  width: 32px;
  height: 32px;
  font-size: var(--heading-xs-font-size);
}

/* Timeline header uses 24×24 avatar */
.msg-avatar.size-sm {
  width: 24px;
  height: 24px;
  font-size: var(--body-xs-font-size);
}
</style>
