<template>
  <div class="editor-label">
    <div class="editor-label-left">
      <svg
        class="editor-label-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <template v-if="variant === 'source'">
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
          <polyline points="14 2 14 8 20 8" />
        </template>
        <template v-else>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
        </template>
      </svg>
      <span class="editor-label-text">{{ labelText }}</span>
      <GenBadge v-if="variant === 'output'" />
    </div>
    <div class="editor-label-right">
      <span class="char-count">{{ charCount }}</span>
      <div class="editor-label-sep"></div>
      <button type="button" class="editor-action-btn">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <template v-if="variant === 'source'">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 9h18" />
            <path d="M9 21V9" />
          </template>
          <template v-else>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </template>
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, watch, getCurrentInstance } from 'vue'
import GenBadge from './GenBadge.vue'
import { useWritingStore } from '@/stores/writing'

interface Props {
  labelText: string
  charCount: string
  variant?: 'source' | 'output'
}

withDefaults(defineProps<Props>(), {
  variant: 'source',
})

// 写作 store（读取 isGenerating 状态控制 GenBadge 显示）
const writingStore = useWritingStore()

// 当前组件实例（用于访问根 DOM 及 props）
const instance = getCurrentInstance()

/**
 * 根据生成状态控制 GenBadge 的显示
 * - 仅 output 变体渲染了 GenBadge（模板中 v-if="variant === 'output'"）
 * - 生成中：显示徽标；生成结束：隐藏徽标
 * 与 GenBadge 内部的 watch 形成双重保障，确保显示状态正确
 */
function syncGenBadgeDisplay(generating: boolean) {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  // 仅 output 变体存在 .gen-badge 元素
  const badge = rootEl.querySelector<HTMLElement>('.gen-badge')
  if (!badge) return
  badge.style.display = generating ? '' : 'none'
}

onMounted(() => {
  syncGenBadgeDisplay(writingStore.isGenerating)
})

watch(() => writingStore.isGenerating, syncGenBadgeDisplay)
</script>

<style scoped>
.editor-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-4) var(--spacer-16);
  flex-shrink: 0;
  border-bottom: 1px solid var(--border-neutral-l1);
  min-height: 28px;
}

.editor-label-left {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
}

.editor-label-icon {
  width: 16px;
  height: 16px;
  color: var(--icon-tertiary);
  flex-shrink: 0;
}

.editor-label-text {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 600;
  line-height: var(--body-xs-line-height);
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.editor-label-right {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
}

.editor-label-sep {
  width: 1px;
  height: 12px;
  background: var(--border-neutral-l1);
}

.char-count {
  font-family: var(--font-family-mono);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  line-height: var(--body-xs-line-height);
  color: var(--text-tertiary);
}

.editor-action-btn {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-4);
  transition: background 0.12s ease;
  border: none;
  background: transparent;
  cursor: pointer;
  color: inherit;
  padding: 0;
}

.editor-action-btn:hover {
  background: var(--bg-overlay-l2);
}

.editor-action-btn svg {
  width: 14px;
  height: 14px;
  color: var(--icon-tertiary);
}
</style>
