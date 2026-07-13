<template>
  <div class="toolbar">
    <!-- 第一排：标题 + 角色数量 -->
    <div class="toolbar-row toolbar-title-row">
      <h1>角色工坊</h1>
      <span class="toolbar-count">{{ count }}</span>
    </div>
    <!-- 第二排：新建、导入、搜索 -->
    <div class="toolbar-row toolbar-actions-row">
      <button
        class="btn btn-outline"
        type="button"
        title="新建角色"
        @click="$emit('new-character')"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M8 3v10M3 8h10" />
        </svg>
        新建
      </button>
      <button
        class="btn btn-outline"
        type="button"
        title="导入角色卡"
        aria-label="导入角色卡"
        @click="$emit('import-character')"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M8 2v10M4 5l4-3 4 3" />
          <path d="M2 12v1h12v-1" />
        </svg>
        导入
      </button>
      <div class="toolbar-search">
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          aria-hidden="true"
        >
          <circle cx="6.5" cy="6.5" r="4.5" />
          <path d="M10 10l3.5 3.5" stroke-linecap="round" />
        </svg>
        搜索角色...
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, getCurrentInstance } from 'vue'

interface Props {
  count: number
}

defineProps<Props>()

// 新增 search 事件（实际通信通过原生 CustomEvent 冒泡到 CharacterWorkshop）
defineEmits<{
  'new-character': []
  'import-character': []
  'search': [query: string]
}>()

// 在 setup 顶层捕获实例
const instance = getCurrentInstance()

// 使用 AbortController 统一管理原生 DOM 监听器
const abortController = new AbortController()

onMounted(() => {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  const searchEl = rootEl.querySelector('.toolbar-search') as HTMLElement | null
  if (!searchEl) return

  // 保留搜索图标 SVG，移除静态文本
  const svg = searchEl.querySelector('svg')
  searchEl.textContent = ''
  if (svg) searchEl.appendChild(svg)

  // 动态创建真实 input 元素替换装饰性静态文本
  const input = document.createElement('input')
  input.type = 'text'
  input.placeholder = '搜索角色...'
  input.style.background = 'transparent'
  input.style.border = 'none'
  input.style.outline = 'none'
  input.style.color = 'var(--text-default)'
  input.style.fontSize = 'inherit'
  input.style.fontFamily = 'inherit'
  input.style.flex = '1'
  input.style.minWidth = '0'
  searchEl.appendChild(input)

  // 点击搜索框任意位置聚焦 input
  searchEl.addEventListener('click', () => {
    input.focus()
  }, { signal: abortController.signal })

  // 监听输入，通过 CustomEvent 冒泡到 CharacterWorkshop
  input.addEventListener('input', () => {
    rootEl.dispatchEvent(
      new CustomEvent('toolbar-search', {
        bubbles: true,
        detail: { query: input.value },
      }),
    )
  }, { signal: abortController.signal })
})

onUnmounted(() => {
  abortController.abort()
})
</script>

<style scoped>
.toolbar {
  /* 垂直两排布局：标题排 + 按钮排 */
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  padding: var(--spacer-12) var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  background: var(--bg-base-secondary);
}

.toolbar-row {
  display: flex;
  align-items: center;
}

/* 第一排：标题 + 数量徽章 */
.toolbar-title-row {
  gap: var(--spacer-8);
}

.toolbar-title-row h1 {
  font-family: var(--font-family-heading);
  font-size: var(--heading-2xs-font-size);
  font-weight: 600;
  color: var(--text-default);
  white-space: nowrap;
  line-height: 1.2;
}

.toolbar-count {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  background: var(--bg-overlay-l3);
  padding: 1px var(--spacer-6);
  border-radius: var(--radius-full);
  line-height: 16px;
  flex-shrink: 0;
}

/* 第二排：新建、导入、搜索按钮 */
.toolbar-actions-row {
  gap: var(--spacer-6);
  flex-wrap: wrap;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-4) var(--spacer-8);
  border-radius: var(--radius-4);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  cursor: pointer;
  border: none;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  white-space: nowrap;
}

.btn:hover {
  transform: translateY(var(--button-hover-lift));
}

.btn svg {
  flex-shrink: 0;
}

.btn-primary {
  background: var(--bg-brand);
  color: var(--text-onbrand);
}

.btn-primary:hover {
  background: var(--bg-brand-hover);
}

.btn-outline {
  background: none;
  border: 1px solid var(--border-neutral-l2);
  color: var(--text-default);
}

.btn-outline:hover {
  border-color: var(--border-neutral-l3);
  background: var(--bg-overlay-l2);
}

.toolbar-search {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-4);
  color: var(--text-tertiary);
  font-size: var(--body-xs-font-size);
  flex: 1;
  min-width: 80px;
  max-width: 160px;
}

.toolbar-search:hover {
  border-color: var(--border-neutral-l2);
}

.toolbar-search svg {
  flex-shrink: 0;
}

.shortcut-hint {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  background: var(--bg-overlay-l3);
  border: 1px solid var(--border-neutral-l1);
  padding: 0 var(--spacer-4);
  border-radius: var(--radius-2);
  line-height: 16px;
  margin-left: var(--spacer-4);
  font-family: var(--font-family-mono);
  letter-spacing: 0.02em;
}

.shortcut-hint--brand {
  color: var(--text-onbrand);
  background: var(--border-neutral-l2);
  border-color: var(--border-neutral-l2);
}
</style>
