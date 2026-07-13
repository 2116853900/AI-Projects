<template>
  <div class="right-triggered-badge">
    <div class="right-triggered-badge-dot"></div>
    {{ text }}
  </div>
</template>

<script setup lang="ts">
import { getCurrentInstance, onMounted, onUnmounted, watch } from 'vue'

interface Props {
  text?: string
  triggered?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  text: '注入中',
  triggered: false,
})

const instance = getCurrentInstance()
let dotEl: HTMLElement | null = null
let pulseTimer: ReturnType<typeof setTimeout> | null = null

// 控制 dot 元素的脉冲动画播放状态（数据驱动，避免无意义常亮）
function setPulse(active: boolean) {
  if (!dotEl) return
  if (active) {
    dotEl.style.animationPlayState = 'running'
    dotEl.classList.add('pulse-active')
  } else {
    dotEl.style.animationPlayState = 'paused'
    dotEl.classList.remove('pulse-active')
  }
}

// 监听 triggered prop：触发时脉冲，3 秒后自动停止
watch(() => props.triggered, (val) => {
  if (val) {
    setPulse(true)
    if (pulseTimer) clearTimeout(pulseTimer)
    pulseTimer = setTimeout(() => {
      setPulse(false)
      pulseTimer = null
    }, 3000)
  } else {
    setPulse(false)
    if (pulseTimer) {
      clearTimeout(pulseTimer)
      pulseTimer = null
    }
  }
})

onMounted(() => {
  const root = instance?.proxy?.$el as HTMLElement | null
  if (!root) return
  dotEl = root.querySelector('.right-triggered-badge-dot')
  // 默认暂停动画，等待 triggered 信号驱动
  setPulse(false)
})

onUnmounted(() => {
  if (pulseTimer) {
    clearTimeout(pulseTimer)
    pulseTimer = null
  }
})
</script>

<style scoped>
.right-triggered-badge {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-4) var(--spacer-10);
  border-radius: var(--radius-full);
  background: var(--bg-brand-popup);
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--accent-coral);
  flex-shrink: 0;
}

.right-triggered-badge-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--bg-brand);
  animation: dotPulse 2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
}

@keyframes dotPulse {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}
</style>
