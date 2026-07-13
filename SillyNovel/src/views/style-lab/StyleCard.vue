<template>
  <div class="style-card" :class="{ active }" @click="$emit('click')">
    <div class="style-card-name">{{ name }}</div>
    <div class="style-card-excerpt">{{ excerpt }}</div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, getCurrentInstance } from 'vue'

interface Props {
  name: string
  excerpt: string
  active?: boolean
}

defineProps<Props>()
defineEmits<{
  click: []
}>()

// 当前组件实例（用于访问根 DOM 节点与 props）
const instance = getCurrentInstance()

// 使用 AbortController 统一管理原生 DOM 监听器
const abortController = new AbortController()

onMounted(() => {
  const el = instance?.proxy?.$el as HTMLElement | undefined
  const props = instance?.props as Props | undefined
  if (!el || !props) return

  // 根节点需要 relative 定位以承载绝对定位的删除按钮
  el.style.position = 'relative'

  // 创建 hover 删除按钮（参考 CharacterCard 的 CardHoverActions 模式）
  const delBtn = document.createElement('button')
  delBtn.type = 'button'
  delBtn.className = 'style-card-delete'
  delBtn.title = '删除该风格卡'
  delBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2 3h8M5 3V2h2v1M3 3l.5 7h5L9 3" stroke="currentColor" stroke-width="1" stroke-linecap="round"/></svg>'
  // 使用 design tokens 设置内联样式（无法写入 <style scoped>）
  delBtn.style.cssText = [
    'position: absolute',
    'top: 4px',
    'right: 4px',
    'width: 18px',
    'height: 18px',
    'display: flex',
    'align-items: center',
    'justify-content: center',
    'background: var(--bg-base-default)',
    'border: 1px solid var(--border-neutral-l1)',
    'border-radius: var(--radius-4)',
    'color: var(--text-secondary)',
    'cursor: pointer',
    'padding: 0',
    'opacity: 0',
    'transition: opacity var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out)',
    'transform: translateY(0)',
    'z-index: 1',
  ].join(';')

  // hover 时显示删除按钮
  el.addEventListener('mouseenter', () => { delBtn.style.opacity = '1' }, { signal: abortController.signal })
  el.addEventListener('mouseleave', () => { delBtn.style.opacity = '0' }, { signal: abortController.signal })
  // 删除按钮自身的 hover 效果
  delBtn.addEventListener('mouseenter', () => {
    delBtn.style.color = 'var(--status-error-default)'
    delBtn.style.background = 'var(--bg-overlay-l3)'
    delBtn.style.transform = 'translateY(var(--button-hover-lift))'
  }, { signal: abortController.signal })
  delBtn.addEventListener('mouseleave', () => {
    delBtn.style.color = 'var(--text-secondary)'
    delBtn.style.background = 'var(--bg-base-default)'
    delBtn.style.transform = 'translateY(0)'
  }, { signal: abortController.signal })
  // 点击删除：阻止冒泡（避免触发风格卡 @click），派发 style-delete 事件
  delBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    el.dispatchEvent(new CustomEvent('style-delete', {
      detail: { name: props.name },
      bubbles: true,
    }))
  }, { signal: abortController.signal })

  el.appendChild(delBtn)
})

onUnmounted(() => {
  abortController.abort()
})
</script>

<style scoped>
.style-card {
  border: 1px solid transparent;
  border-left: 2px solid transparent;
  border-radius: var(--radius-4);
  padding: var(--spacer-6) var(--spacer-8);
  cursor: pointer;
  opacity: 0;
  animation: fade-in-up var(--animation-enter-duration) var(--ease-out) forwards;
  transition: background var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  flex-shrink: 0;
}

.style-card:nth-child(1) { animation-delay: 0ms; }
.style-card:nth-child(2) { animation-delay: calc(var(--animation-stagger-step) * 1); }
.style-card:nth-child(3) { animation-delay: calc(var(--animation-stagger-step) * 2); }
.style-card:nth-child(4) { animation-delay: calc(var(--animation-stagger-step) * 3); }
.style-card:nth-child(5) { animation-delay: calc(var(--animation-stagger-step) * 4); }
.style-card:nth-child(6) { animation-delay: calc(var(--animation-stagger-step) * 5); }
.style-card:nth-child(7) { animation-delay: calc(var(--animation-stagger-step) * 6); }
.style-card:nth-child(8) { animation-delay: calc(var(--animation-stagger-step) * 7); }

.style-card:hover {
  background: var(--bg-overlay-l1);
  border-color: var(--border-neutral-l1);
  transform: translateY(var(--card-hover-lift));
  border-left-color: var(--border-neutral-l2);
}

.style-card.active {
  background: var(--bg-brand-popup);
  border-color: var(--border-brand);
  border-left-color: var(--border-brand);
}

.style-card-name {
  font-family: var(--font-family-heading);
  font-size: var(--heading-2xs-font-size);
  font-weight: 600;
  line-height: 16px;
  color: var(--text-default);
  margin-bottom: var(--spacer-2);
}

.style-card.active .style-card-name {
  color: var(--text-brand);
}

.style-card-excerpt {
  font-family: var(--font-family-serif);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  line-height: 14px;
  color: var(--text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
