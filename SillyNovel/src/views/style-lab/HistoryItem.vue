<template>
  <div class="history-item">
    <span class="history-icon-dot" :class="type"></span>
    <span class="history-time">{{ time }}</span>
    <span class="history-label">{{ label }}</span>
    <span class="history-preview">{{ preview }}</span>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, getCurrentInstance } from 'vue'

interface Props {
  type: 'continue' | 'rewrite' | 'transfer'
  time: string
  label: string
  preview: string
}

defineProps<Props>()

// 当前组件实例（用于访问根 DOM 节点与 props）
const instance = getCurrentInstance()

// 使用 AbortController 统一管理原生 DOM 监听器
const abortController = new AbortController()

onMounted(() => {
  const el = instance?.proxy?.$el as HTMLElement | undefined
  const props = instance?.props as Props | undefined
  if (!el || !props) return
  // 标记为可点击
  el.style.cursor = 'pointer'
  // 绑定 click：派发冒泡的 history-load 事件，由祖先组件（StyleLabView）监听并加载
  el.addEventListener('click', () => {
    el.dispatchEvent(new CustomEvent('history-load', {
      detail: {
        type: props.type,
        time: props.time,
        label: props.label,
        preview: props.preview,
      },
      bubbles: true,
    }))
  }, { signal: abortController.signal })
})

onUnmounted(() => {
  abortController.abort()
})
</script>

<style scoped>
.history-item {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  padding: var(--spacer-4) var(--spacer-6);
  border-radius: var(--radius-4);
  min-height: 24px;
  opacity: 0;
  animation: fade-in-up var(--animation-enter-duration) var(--ease-out) forwards;
  transition: background var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.history-item:nth-child(1) { animation-delay: 0ms; }
.history-item:nth-child(2) { animation-delay: calc(var(--animation-stagger-step) * 1); }
.history-item:nth-child(3) { animation-delay: calc(var(--animation-stagger-step) * 2); }
.history-item:nth-child(4) { animation-delay: calc(var(--animation-stagger-step) * 3); }
.history-item:nth-child(5) { animation-delay: calc(var(--animation-stagger-step) * 4); }
.history-item:nth-child(6) { animation-delay: calc(var(--animation-stagger-step) * 5); }
.history-item:nth-child(7) { animation-delay: calc(var(--animation-stagger-step) * 6); }
.history-item:nth-child(8) { animation-delay: calc(var(--animation-stagger-step) * 7); }

.history-item:hover {
  background: var(--bg-overlay-l1);
  transform: translateY(var(--button-hover-lift));
}

.history-icon-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
}

.history-icon-dot.continue {
  background: var(--bg-brand);
}

.history-icon-dot.rewrite {
  background: var(--accent-amber);
}

.history-icon-dot.transfer {
  background: var(--accent-cyan);
}

.history-time {
  font-family: var(--font-family-mono);
  font-size: var(--font-size-wc-badge);
  font-weight: 400;
  line-height: 1;
  color: var(--text-tertiary);
  flex-shrink: 0;
  width: 32px;
}

.history-label {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  line-height: var(--body-xs-line-height);
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
  max-width: 120px;
}

.history-preview {
  font-family: var(--font-family-serif);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  line-height: var(--body-xs-line-height);
  color: var(--text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}
</style>
