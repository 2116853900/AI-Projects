<template>
  <div class="char-chip">
    <span class="chip-avatar" :style="{ background: avatarBg }">{{ avatarText }}</span>
    <slot />
    <span class="chip-remove" @click.stop="$emit('remove')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </span>
  </div>
</template>

<script setup lang="ts">
interface Props {
  avatarText?: string
  avatarBg?: string
}

withDefaults(defineProps<Props>(), {
  avatarText: '',
  avatarBg: 'var(--bg-brand)',
})

// 点击移除按钮移除在场角色
defineEmits<{
  remove: []
}>()
</script>

<style scoped>
.char-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-4) var(--spacer-8) var(--spacer-4) var(--spacer-4);
  background: var(--bg-overlay-l3);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-full);
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  cursor: default;
}

.chip-avatar {
  width: 20px;
  height: 20px;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--body-xs-font-size);
  font-weight: 600;
  color: var(--text-onbrand);
  flex-shrink: 0;
}

.chip-remove {
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-full);
  color: var(--text-tertiary);
  cursor: pointer;
  margin-left: var(--spacer-4);
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.chip-remove:hover {
  background: var(--bg-overlay-l4);
  color: var(--text-default);
}

.chip-remove svg {
  width: 10px;
  height: 10px;
}
</style>
