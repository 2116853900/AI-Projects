<template>
  <div class="app-rail bg-default">
    <button
      v-for="item in mainItems"
      :key="item.key"
      type="button"
      class="rail-icon"
      :class="{ active: active === item.key, 'with-label': true }"
      :title="item.title"
      :aria-label="item.title"
      @click="navigateTo(item.key)"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <component :is="item.icon" />
      </svg>
      <span class="rail-item-label">{{ item.label }}</span>
    </button>
    <div class="rail-spacer"></div>
    <!-- 窗口控制按钮（替代已移除的顶部标题栏） -->
    <div class="rail-win-controls">
      <button
        type="button"
        class="rail-win-btn"
        title="最小化"
        @click="handleMinimize"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </button>
      <button
        type="button"
        class="rail-win-btn"
        title="最大化/还原"
        aria-label="最大化/还原"
        @click="handleMaximize"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        </svg>
      </button>
      <button
        type="button"
        class="rail-win-btn rail-win-close"
        title="关闭"
        @click="handleClose"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
    <button type="button" class="rail-icon" :class="{ active: active === 'settings' }" title="设置" aria-label="设置" @click="navigateTo('settings')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { h, type Component } from 'vue'
import { useRouter } from 'vue-router'

interface RailItem {
  key: string
  title: string
  icon: Component
  label: string
}

const PenIcon = () => [
  h('path', { d: 'M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z' }),
  h('path', { d: 'm15 5 4 4' }),
]
const CreationIcon = () => [
  h('path', { d: 'M12 2L9.5 8.5L3 11l6.5 2.5L12 20l2.5-6.5L21 11l-6.5-2.5L12 2z' }),
]
const UserIcon = () => [
  h('path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }),
  h('circle', { cx: 12, cy: 7, r: 4 }),
]
const BookIcon = () => [
  h('path', { d: 'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20' }),
]
const StyleIcon = () => [
  h('circle', { cx: 13.5, cy: 6.5, r: 2.5 }),
  h('circle', { cx: 17.5, cy: 10.5, r: 2.5 }),
  h('circle', { cx: 8.5, cy: 7.5, r: 2.5 }),
  h('circle', { cx: 6.5, cy: 12.5, r: 2.5 }),
  h('path', {
    d:
      'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z',
  }),
]
const TheaterIcon = () => [
  h('path', { d: 'M7.9 20A9 9 0 1 0 4 16.1' }),
  h('path', { d: 'M2 2l8 18' }),
  h('path', { d: 'M6 12l4-2' }),
  h('path', { d: 'M7.5 7.5 11 10' }),
]

interface Props {
  active?: string
}

withDefaults(defineProps<Props>(), {
  active: 'writer',
})

const router = useRouter()

function navigateTo(key: string) {
  router.push(`/${key}`)
}

/** 窗口最小化 */
function handleMinimize() {
  try {
    window.silly?.window?.minimize?.()
  } catch (e) {
    console.error('[AppRail] 最小化窗口失败:', e)
  }
}

/** 窗口最大化/还原 */
function handleMaximize() {
  try {
    window.silly?.window?.maximize?.()
  } catch (e) {
    console.error('[AppRail] 最大化/还原窗口失败:', e)
  }
}

/** 窗口关闭 */
function handleClose() {
  try {
    window.silly?.window?.close?.()
  } catch (e) {
    console.error('[AppRail] 关闭窗口失败:', e)
  }
}

const mainItems: RailItem[] = [
  { key: 'writer', title: '写作编辑器', icon: PenIcon, label: '写作' },
  { key: 'creation', title: '创作', icon: CreationIcon, label: '创作' },
  { key: 'characters', title: '角色工坊', icon: UserIcon, label: '角色' },
  { key: 'worldbook', title: '世界书房', icon: BookIcon, label: '世界书' },
  { key: 'style-lab', title: '风格实验室', icon: StyleIcon, label: '风格' },
  { key: 'theater', title: '交互剧场', icon: TheaterIcon, label: '剧场' },
]
</script>

<style scoped>
.app-rail {
  grid-column: 1;
  grid-row: 1 / -1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--spacer-12) 0;
  border-right: 1px solid var(--border-neutral-l1);
  /* 无原生标题栏时，AppRail 作为窗口拖拽区域 */
  -webkit-app-region: drag;
}

.app-rail.bg-default {
  background: var(--bg-base-default);
}

.rail-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-6);
  border: none;
  background: transparent;
  color: var(--icon-secondary);
  cursor: pointer;
  position: relative;
  margin-bottom: var(--spacer-4);
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  /* 拖拽区域内的按钮需排除，否则无法点击 */
  -webkit-app-region: no-drag;
}

.rail-icon:hover {
  background: var(--bg-overlay-l2);
  color: var(--icon-default);
  transform: translateY(var(--button-hover-lift));
}

.rail-icon.active {
  background: var(--bg-brand-popup);
  color: var(--icon-brand);
}

.rail-icon.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 2px;
  height: 20px;
  background: var(--bg-brand);
  border-radius: 0 2px 2px 0;
}

.rail-icon svg {
  width: 18px;
  height: 18px;
}

.rail-icon.with-label {
  flex-direction: column;
  gap: var(--spacer-2);
}

.rail-item-label {
  font-size: var(--body-xs-font-size);
  line-height: 1;
  color: var(--text-tertiary);
  white-space: nowrap;
  opacity: 0;
  transform: translateY(2px);
  transition: opacity var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.rail-icon:hover .rail-item-label,
.rail-icon.active .rail-item-label {
  opacity: 1;
  transform: translateY(0);
}

/* Task 94: 键盘聚焦时显示焦点轮廓和标签，提升可访问性 */
.rail-icon:focus-visible {
  outline: 2px solid var(--bg-brand);
  outline-offset: 2px;
}

.rail-icon:focus-visible .rail-item-label {
  opacity: 1;
  transform: translateY(0);
}

.rail-win-btn:focus-visible {
  outline: 2px solid var(--bg-brand);
  outline-offset: 2px;
}

.rail-icon.active .rail-item-label {
  color: var(--text-brand);
}

.rail-spacer {
  flex: 1;
}

/* === 窗口控制按钮（替代顶部标题栏） === */
.rail-win-controls {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacer-2);
  margin-bottom: var(--spacer-4);
  padding-bottom: var(--spacer-4);
  border-bottom: 1px solid var(--border-neutral-l2);
}

.rail-win-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-4);
  border: none;
  background: transparent;
  color: var(--icon-tertiary);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  /* 拖拽区域内的按钮需排除，否则无法点击 */
  -webkit-app-region: no-drag;
}

.rail-win-btn:hover {
  background: var(--bg-overlay-l2);
  color: var(--icon-default);
  transform: translateY(var(--button-hover-lift));
}

.rail-win-btn.rail-win-close:hover {
  background: var(--status-error-default);
  color: var(--text-onbrand);
}

.rail-win-btn svg {
  width: 14px;
  height: 14px;
}
</style>
