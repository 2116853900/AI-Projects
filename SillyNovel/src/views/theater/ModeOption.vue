<template>
  <div class="mode-option" :class="{ active: active }" @click="$emit('click')">
    <div class="mode-radio"></div>
    <div>
      <div class="mode-label">{{ label }}</div>
      <div class="mode-desc">{{ desc }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  label?: string
  desc?: string
  active?: boolean
}

withDefaults(defineProps<Props>(), {
  label: '',
  desc: '',
  active: false,
})

// 点击切换模式
defineEmits<{
  click: []
}>()
</script>

<style scoped>
.mode-option {
  display: flex;
  align-items: flex-start;
  gap: var(--spacer-8);
  padding: var(--spacer-8);
  border-radius: var(--radius-6);
  cursor: pointer;
  transition: background var(--duration-normal) var(--ease-out), border-color var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out);
  border: 1px solid transparent;
  margin-bottom: var(--spacer-4);
}

.mode-option:hover {
  background: var(--bg-overlay-l2);
  transform: translateY(var(--button-hover-lift));
}

.mode-option.active {
  background: var(--bg-brand-popup);
  border-color: var(--border-brand);
}

.mode-radio {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin-top: 1px;
  border: 2px solid var(--text-tertiary);
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color var(--duration-normal) var(--ease-out);
}

.mode-option.active .mode-radio {
  border-color: var(--bg-brand);
}

.mode-option.active .mode-radio::after {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--bg-brand);
}

.mode-label {
  font-size: var(--body-md-font-size);
  font-weight: 500;
  color: var(--text-default);
}

.mode-desc {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  margin-top: var(--spacer-4);
}
</style>
