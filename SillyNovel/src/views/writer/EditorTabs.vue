<template>
  <div class="editor-tabs">
    <div
      v-for="pid in projectTabs"
      :key="pid"
      class="tab"
      :class="{ active: pid === activeProject }"
      :title="getProjectName(pid)"
      @click="switchProject(pid)"
      @dblclick="handleRename(pid)"
    >
      <svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
      <span class="tab-title">{{ getProjectName(pid) }}</span>
      <svg class="tab-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" @click.stop="closeProject(pid)">
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
      <svg class="tab-rename" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" title="双击标签或点击此按钮重命名项目" @click.stop="handleRename(pid)">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </div>
    <button type="button" class="tab-new" title="新建项目" @click="newProject">
      <svg class="icon-16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, h, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useDialog, NInput } from 'naive-ui'
import { useWritingStore } from '@/stores/writing'

// 写作 store
const store = useWritingStore()
const dialog = useDialog()

const instance = getCurrentInstance()

// 项目标签：从 store.openProjectIds 派生
const projectTabs = computed<string[]>(() => store.openProjectIds)

// 当前激活项目
const activeProject = computed(() => store.currentProjectId || '')

// 获取项目名称
function getProjectName(pid: string): string {
  const p = store.projects.find((proj) => proj.id === pid)
  return p?.name || '未命名项目'
}

// 切换项目
function switchProject(pid: string) {
  if (pid && pid !== store.currentProjectId) {
    void store.loadProject(pid)
  }
}

// 新建项目
function newProject() {
  void store.createProject('新项目')
}

// 关闭项目标签（不删除数据库）
function closeProject(pid: string) {
  void store.closeProjectTag(pid)
}

// 重命名项目（双击标签或点击编辑按钮触发）
function handleRename(pid: string) {
  const currentName = getProjectName(pid)
  let inputValue = currentName
  dialog.create({
    title: '重命名项目',
    content: () => h(NInput, {
      defaultValue: currentName,
      placeholder: '请输入新的项目名称',
      autofocus: true,
      'onUpdate:value': (val: string) => { inputValue = val }
    }),
    positiveText: '确认',
    negativeText: '取消',
    onPositiveClick: () => {
      const trimmed = inputValue.trim()
      if (!trimmed) {
        return false
      }
      if (trimmed === currentName) return
      void store.renameProject(pid, trimmed)
    }
  })
}

// ===== dirty class 更新（保留，基于 store.isDirty） =====
function updateDirtyClass() {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  const tabEls = rootEl.querySelectorAll<HTMLElement>('.tab')
  tabEls.forEach((tabEl) => {
    if (tabEl.classList.contains('active') && store.isDirty) {
      tabEl.classList.add('dirty')
    } else {
      tabEl.classList.remove('dirty')
    }
  })
}

watch(() => store.isDirty, () => {
  nextTick(updateDirtyClass)
})

watch(activeProject, () => {
  nextTick(updateDirtyClass)
})

// ===== 字数显示（保留原有逻辑） =====
let wcEl: HTMLSpanElement | null = null

// Task 83: Ctrl+Tab/Ctrl+Shift+Tab 键盘快捷键切换项目标签
function handleTabSwitch(e: KeyboardEvent) {
  if (!e.ctrlKey || e.key !== 'Tab') return
  e.preventDefault()
  const tabs = projectTabs.value
  if (tabs.length < 2) return
  const currentIdx = tabs.indexOf(activeProject.value)
  if (currentIdx === -1) return
  // Ctrl+Shift+Tab 向前切换，Ctrl+Tab 向后切换（循环）
  const nextIdx = e.shiftKey
    ? (currentIdx - 1 + tabs.length) % tabs.length
    : (currentIdx + 1) % tabs.length
  switchProject(tabs[nextIdx])
}

onMounted(() => {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  wcEl = document.createElement('span')
  wcEl.className = 'silly-wc-display'
  wcEl.textContent = formatWordCount(store.wordCount)
  rootEl.appendChild(wcEl)
  // Task 83: 注册 Ctrl+Tab/Ctrl+Shift+Tab 键盘快捷键
  document.addEventListener('keydown', handleTabSwitch)
})

onUnmounted(() => {
  if (wcEl) {
    wcEl.remove()
    wcEl = null
  }
  // Task 83: 清理键盘快捷键监听器
  document.removeEventListener('keydown', handleTabSwitch)
})

watch(() => store.wordCount, (count) => {
  if (wcEl) {
    wcEl.textContent = formatWordCount(count)
  }
})

/** 格式化字数为展示文本（千分位 + "字" 后缀） */
function formatWordCount(count: number): string {
  return `字数 ${count.toLocaleString()}`
}
</script>

<style scoped>
.editor-tabs {
  display: flex;
  align-items: center;
  height: var(--height-editor-tabs);
  background: var(--bg-base-secondary);
  border-bottom: 1px solid var(--border-neutral-l1);
  overflow-x: auto;
  flex-shrink: 0;
}

.editor-tabs::-webkit-scrollbar {
  height: 0;
}

.tab {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  padding: 0 var(--spacer-12);
  height: 100%;
  cursor: pointer;
  color: var(--text-secondary);
  font-size: var(--body-sm-font-size);
  border-right: 1px solid var(--border-neutral-l1);
  white-space: nowrap;
  position: relative;
  /* 浏览器标签页风格：未满时固定 220px，满了自动压缩，最小 120px 后滚动 */
  flex: 0 1 220px;
  min-width: 120px;
  transition: color var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out);
}

.tab:hover {
  color: var(--text-default);
  background: var(--bg-overlay-l1);
}

.tab.active {
  color: var(--text-default);
  background: var(--bg-base-default);
}

.tab.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: var(--height-tab-active-bar);
  background: var(--bg-brand);
}

.tab .tab-icon {
  width: var(--size-icon-sm);
  height: var(--size-icon-sm);
  color: var(--icon-tertiary);
  flex-shrink: 0;
}

.tab.active .tab-icon {
  color: var(--icon-brand);
}

.tab .tab-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1 1 auto;
}

.tab .tab-close {
  width: var(--size-icon-md);
  height: var(--size-icon-md);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-2);
  color: var(--icon-tertiary);
  cursor: pointer;
  opacity: 0;
  flex-shrink: 0;
  transition: opacity var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.tab:hover .tab-close,
.tab.active .tab-close {
  opacity: 1;
}

.tab .tab-close:hover {
  background: var(--bg-overlay-l3);
  color: var(--icon-default);
}

.tab .tab-rename {
  width: var(--size-icon-md);
  height: var(--size-icon-md);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-2);
  color: var(--icon-tertiary);
  cursor: pointer;
  opacity: 0;
  flex-shrink: 0;
  transition: opacity var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.tab:hover .tab-rename,
.tab.active .tab-rename {
  opacity: 1;
}

.tab .tab-rename:hover {
  background: var(--bg-overlay-l3);
  color: var(--icon-default);
}

.tab-new {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--width-tab-new);
  height: 100%;
  cursor: pointer;
  color: var(--icon-tertiary);
  border: none;
  background: transparent;
  flex-shrink: 0;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.tab-new:hover {
  background: var(--bg-overlay-l1);
  color: var(--icon-default);
}

.icon-16 {
  width: var(--size-icon-md);
  height: var(--size-icon-md);
}

/* === 未保存红点（dirty class 通过 watch(isDirty) 动态添加到 .tab.active）=== */
.tab.dirty::before {
  content: '';
  position: absolute;
  top: var(--spacer-4);
  right: var(--spacer-4);
  width: var(--size-dot);
  height: var(--size-dot);
  border-radius: var(--radius-full);
  background: var(--status-error-default);
  z-index: 1;
}
</style>

<!-- 字数显示全局样式（DOM 通过 document.createElement 创建，scoped 样式无法生效） -->
<style>
.silly-wc-display {
  margin-left: auto;
  flex-shrink: 0;
  align-self: center;
  padding: 0 var(--spacer-12);
  font-size: var(--body-sm-font-size);
  color: var(--text-tertiary);
  font-family: var(--font-family-default);
  white-space: nowrap;
  user-select: none;
}
</style>
