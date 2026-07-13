<template>
  <div class="app-statusbar" :class="`variant-${variant}`" role="status" aria-live="polite">
    <template v-for="(item, idx) in items" :key="(item.text || item.type || 'item') + '-' + idx">
      <div v-if="item.type === 'separator'" class="status-separator"></div>
      <div v-else class="status-item">
        <span
          v-if="item.dot"
          class="status-dot"
          :class="`dot-${item.dot}`"
        ></span>
        <svg
          v-if="item.icon"
          aria-hidden="true"
          class="status-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <component :is="item.icon" />
        </svg>
        <span class="status-text">{{ item.text }}</span>
      </div>
    </template>
    <div class="status-spacer"></div>
    <div
      v-if="progress"
      class="word-progress"
      role="progressbar"
      :aria-valuenow="progress"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="progressText || '进度'"
    >
      <div class="word-progress-bar" :style="{ width: `${progress}%` }"></div>
    </div>
    <div v-if="progressText" class="status-item progress-text">{{ progressText }}</div>
  </div>
</template>

<script setup lang="ts">
// Task 139: 移除未使用的 h 导入和 void h hack（h 未在模板或脚本中使用）
import { type Component } from 'vue'

type StatusDot = 'saved' | 'ai-active' | 'primary' | 'success' | 'alert' | 'error'

interface StatusItem {
  type?: 'item' | 'separator'
  text?: string
  icon?: Component
  dot?: StatusDot
}

interface Props {
  variant?: 'default' | 'brand'
  items?: StatusItem[]
  progress?: number
  progressText?: string
}

withDefaults(defineProps<Props>(), {
  variant: 'default',
  items: () => [
    { text: '已保存', dot: 'saved' },
    { type: 'separator' },
    { text: 'AI 待命', dot: 'ai-active' },
  ],
  progress: 0,
  progressText: '',
})

// Task 139: 移除 void h hack（h 导入已移除）
</script>

<style scoped>
.app-statusbar {
  grid-column: 1 / -1;
  grid-row: 2;
  display: flex;
  align-items: center;
  gap: var(--spacer-12);
  height: 24px;
  padding: 0 var(--spacer-12);
  background: var(--bg-base-secondary);
  color: var(--text-tertiary);
  font-size: var(--body-sm-font-size);
  font-family: var(--font-family-default);
  user-select: none;
  overflow: hidden;
}

.app-statusbar.variant-brand {
  background: var(--bg-brand);
  color: var(--text-onbrand);
}

.status-item {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  white-space: nowrap;
}

.status-icon {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
}

.status-text {
  line-height: 1;
}

.status-separator {
  width: 1px;
  height: 12px;
  background: var(--border-neutral-l2);
  flex-shrink: 0;
}

.app-statusbar.variant-brand .status-separator {
  background: var(--bg-overlay-l3);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
  background: var(--text-tertiary);
}

.status-dot.dot-saved {
  background: var(--status-success-default);
}

.status-dot.dot-ai-active,
.status-dot.dot-primary {
  background: var(--status-primary-default);
  animation: pulse-dot 2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
}

.status-dot.dot-success {
  background: var(--status-success-default);
}

.status-dot.dot-alert {
  background: var(--status-alert-default);
}

.status-dot.dot-error {
  background: var(--status-error-default);
}

.status-spacer {
  flex: 1;
}

.word-progress {
  width: 80px;
  height: 2px;
  background: var(--bg-overlay-l3);
  border-radius: var(--radius-full);
  overflow: hidden;
}

.app-statusbar.variant-brand .word-progress {
  background: var(--bg-overlay-l4);
}

.word-progress-bar {
  height: 100%;
  background: var(--bg-brand);
  border-radius: var(--radius-full);
  transition: width var(--duration-slow) var(--ease-out);
}

.app-statusbar.variant-brand .word-progress-bar {
  background: var(--text-onbrand);
}

.progress-text {
  font-family: var(--font-family-mono);
  font-size: var(--body-xs-font-size);
}

@keyframes pulse-dot {
  0%,
  100% {
    opacity: 0.5;
  }
  50% {
    opacity: 1;
  }
}
</style>
