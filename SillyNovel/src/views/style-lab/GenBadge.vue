<template>
  <span class="gen-badge">{{ text }}</span>
</template>

<script setup lang="ts">
import { onMounted, watch, getCurrentInstance } from 'vue'
import { useWritingStore } from '@/stores/writing'

interface Props {
  text?: string
}

withDefaults(defineProps<Props>(), {
  text: '生成中',
})

// 写作 store（读取 isGenerating 状态驱动徽标显示）
const writingStore = useWritingStore()

// 当前组件实例（用于在 onMounted 中访问根 DOM 节点）
const instance = getCurrentInstance()

/**
 * 根据生成状态切换徽标的显示与脉冲 class
 * - 生成中：显示徽标并添加 .gen-badge-active 标记 class（CSS 动画保持脉冲）
 * - 生成结束：隐藏徽标（display: none），避免无限脉冲误导用户
 */
function syncBadgeState(generating: boolean) {
  const el = instance?.proxy?.$el as HTMLElement | undefined
  if (!el) return
  if (generating) {
    el.style.display = ''
    el.classList.add('gen-badge-active')
  } else {
    el.style.display = 'none'
    el.classList.remove('gen-badge-active')
  }
}

onMounted(() => {
  // 初始按当前生成状态设置显示
  syncBadgeState(writingStore.isGenerating)
})

// 监听生成状态变化，实时切换徽标显示
watch(() => writingStore.isGenerating, syncBadgeState)
</script>

<style scoped>
.gen-badge {
  font-family: var(--font-family-default);
  font-size: var(--font-size-wc-badge);
  font-weight: 500;
  line-height: 12px;
  color: var(--text-onbrand);
  background: var(--bg-brand);
  padding: 1px var(--spacer-6);
  border-radius: var(--radius-full);
  animation: gen-badge-pulse 2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
}

@keyframes gen-badge-pulse {
  0%,
  100% {
    opacity: 0.85;
  }
  50% {
    opacity: 1;
  }
}
</style>
