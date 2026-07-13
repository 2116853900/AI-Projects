<template>
  <div class="sidebar">
    <!-- 统一工具栏 -->
    <div class="sidebar-header">
      <h3>目录</h3>
      <div class="sidebar-actions">
        <button type="button" title="新建章节" @click="createNewChapter">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </svg>
        </button>
        <button type="button" title="新建卷" @click="newTopLevelHeading">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
          </svg>
        </button>
      </div>
    </div>

    <!-- 统一树视图：章节 + 当前章节大纲 -->
    <div class="sidebar-tree">
      <div v-if="store.chapters.length === 0" class="ui-empty-state">
        暂无章节，点击新建按钮创建
      </div>
      <template v-for="ch in store.chapters" :key="ch.id">
        <!-- 章节节点 -->
        <div
          class="tree-chapter"
          :class="{ active: ch.id === store.currentChapterId }"
          :data-chapter-id="ch.id"
          :title="ch.title"
          @click="switchToChapter(ch.id)"
        >
          <svg class="file-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          <span class="chapter-title">{{ ch.title }}</span>
          <span class="chapter-words" v-if="ch.wordCount > 0">{{ formatWordCount(ch.wordCount) }}</span>
        </div>

        <!-- 当前章节的大纲（仅展开时显示） -->
        <div
          v-if="ch.id === store.currentChapterId && isChapterExpanded(ch.id)"
          class="chapter-outline"
        >
          <div v-if="visibleHeadings.length === 0" class="outline-empty">
            暂无标题，在编辑器中使用 # / ## / ### 标记标题
          </div>
          <div
            v-for="h in visibleHeadings"
            :key="h.lineIndex"
            class="tree-heading"
            :class="[`level-${h.level}`]"
            :data-line-index="h.lineIndex"
            :data-level="h.level"
            :title="h.title"
            @click="jumpToHeading(h.title)"
          >
            <svg
              v-if="h.hasChildren"
              class="chevron"
              :class="{ collapsed: collapsedHeadings.has(h.lineIndex) }"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              @click.stop="toggleHeading(h.lineIndex)"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
            <span v-else class="chevron-spacer"></span>
            <span class="heading-marker" :class="`marker-${h.level}`"></span>
            <span class="heading-title">{{ h.title }}</span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, h, onMounted, onUnmounted, ref } from 'vue'
import { useMessage, useDialog, NInput } from 'naive-ui'
import { useWritingStore } from '@/stores/writing'

// NaiveUI 离散消息/对话框 API（用于删除确认与操作提示）
const message = useMessage()
const dialog = useDialog()

interface HeadingNode {
  level: 1 | 2 | 3
  title: string
  lineIndex: number
  startPos: number
  lineEndPos: number
  parentLineIndex: number | null
  hasChildren: boolean
}

// 写作 store（共享编辑器内容与当前章节）
const store = useWritingStore()

// 从 editorContent 解析三级 Markdown 标题（# 卷 / ## 章 / ### 节）
const headings = computed<HeadingNode[]>(() => {
  const content = store.editorContent
  const lines = content.split('\n')
  const result: HeadingNode[] = []
  const stack: Array<{ level: number; lineIndex: number }> = []
  let pos = 0

  lines.forEach((line, idx) => {
    const match = line.match(/^(#{1,3})\s+(.+)$/)
    if (match) {
      const level = match[1].length as 1 | 2 | 3
      while (stack.length && stack[stack.length - 1].level >= level) {
        stack.pop()
      }
      const parentLineIndex = stack.length ? stack[stack.length - 1].lineIndex : null
      result.push({
        level,
        title: match[2].trim(),
        lineIndex: idx,
        startPos: pos,
        lineEndPos: pos + line.length,
        parentLineIndex,
        hasChildren: false,
      })
      stack.push({ level, lineIndex: idx })
    }
    pos += line.length + 1
  })

  // 计算每个节点是否有子节点
  for (let i = 0; i < result.length; i++) {
    const node = result[i]
    node.hasChildren = result.slice(i + 1).some((child) => child.parentLineIndex === node.lineIndex)
  }

  return result
})

// 折叠状态
const collapsedHeadings = ref<Set<number>>(new Set())

// 当前章节的大纲始终展开，无需折叠
function isChapterExpanded(chapterId: string): boolean {
  return chapterId === store.currentChapterId
}

function toggleHeading(lineIndex: number) {
  const next = new Set(collapsedHeadings.value)
  if (next.has(lineIndex)) {
    next.delete(lineIndex)
  } else {
    next.add(lineIndex)
  }
  collapsedHeadings.value = next
}

// 可见标题：所有祖先节点均处于展开状态
const visibleHeadings = computed<HeadingNode[]>(() => {
  const collapsed = collapsedHeadings.value
  return headings.value.filter((h) => {
    let parent = h.parentLineIndex
    while (parent !== null) {
      if (collapsed.has(parent)) return false
      const parentNode = headings.value.find((node) => node.lineIndex === parent)
      if (!parentNode) break
      parent = parentNode.parentLineIndex
    }
    return true
  })
})

// 格式化字数显示
function formatWordCount(count: number): string {
  if (count >= 10000) return (count / 10000).toFixed(1) + '万'
  if (count >= 1000) return (count / 1000).toFixed(1) + 'k'
  return count + '字'
}

// 点击标题：通过 store 通知编辑器跳转
function jumpToHeading(title: string) {
  store.pendingJumpHeading = title
}

// 顶部工具栏：在文档末尾插入顶层 # 新卷
function newTopLevelHeading() {
  const content = store.editorContent
  const suffix = content.endsWith('\n') ? '\n# 新卷\n\n' : '\n\n# 新卷\n\n'
  store.setEditorContent(content + suffix)
  store.pendingJumpHeading = '新卷'
}

// 切换到指定章节
function switchToChapter(chapterId: string) {
  if (chapterId && chapterId !== store.currentChapterId) {
    void store.switchChapter(chapterId)
  }
}

// 新建章节
async function createNewChapter() {
  await store.createChapter()
}

// ============================================================
// 右键菜单：插入子标题 / 插入同级标题 / 重命名 / 删除
// ============================================================

const instance = getCurrentInstance()
let ctxMenuEl: HTMLDivElement | null = null
let rootCtxController: AbortController | null = null
let menuClickController: AbortController | null = null
// Task 80: 跟踪 setTimeout ID，在 closeHeadingMenu/onUnmounted 中清理
let menuClickTimer: number | undefined

onMounted(() => {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return

  rootCtxController = new AbortController()
  rootEl.addEventListener(
    'contextmenu',
    (e: MouseEvent) => {
      const target = e.target as HTMLElement

      // 优先匹配章节列表项（.tree-chapter[data-chapter-id]）
      const chapterEl = target.closest<HTMLElement>('.tree-chapter[data-chapter-id]')
      if (chapterEl) {
        const chapterId = chapterEl.dataset.chapterId
        const ch = store.chapters.find((c) => c.id === chapterId)
        if (ch) {
          e.preventDefault()
          showChapterMenu(e.clientX, e.clientY, ch)
        }
        return
      }

      // 其次匹配大纲标题项（.tree-heading[data-line-index]）
      const itemEl = target.closest<HTMLElement>('.tree-heading[data-line-index]')
      if (!itemEl) return
      const lineIndex = Number(itemEl.dataset.lineIndex)
      const heading = headings.value.find((h) => h.lineIndex === lineIndex)
      if (!heading) return
      e.preventDefault()
      showHeadingMenu(e.clientX, e.clientY, heading)
    },
    { signal: rootCtxController.signal },
  )
})

onUnmounted(() => {
  rootCtxController?.abort()
  menuClickController?.abort()
  // Task 80: closeHeadingMenu 已清理 menuClickTimer，此处确保组件卸载时定时器被清除
  closeHeadingMenu()
})

// ============================================================
// 章节右键菜单：重命名 / 删除
// ============================================================

interface ChapterItem {
  id: string
  title: string
}

function showChapterMenu(x: number, y: number, ch: ChapterItem) {
  closeHeadingMenu()

  const items: Array<{ label: string; action: () => void }> = [
    { label: '重命名', action: () => renameChapter(ch) },
    { label: '删除', action: () => deleteChapter(ch) },
  ]

  const menu = document.createElement('div')
  menu.className = 'silly-heading-ctx-menu'
  menu.style.top = `${y}px`
  menu.style.left = `${x}px`

  for (const item of items) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'silly-heading-ctx-item'
    btn.textContent = item.label
    btn.addEventListener('click', () => {
      closeHeadingMenu()
      item.action()
    })
    menu.appendChild(btn)
  }

  document.body.appendChild(menu)
  ctxMenuEl = menu

  menuClickController = new AbortController()
  // Task 80: 跟踪 setTimeout ID，避免组件卸载后定时器仍触发添加监听器
  menuClickTimer = window.setTimeout(() => {
    document.addEventListener(
      'click',
      () => {
        closeHeadingMenu()
      },
      { once: true, signal: menuClickController?.signal },
    )
  }, 0)
}

/** 重命名章节（调用 store.renameChapter） */
function renameChapter(ch: ChapterItem) {
  let inputValue = ch.title
  dialog.create({
    title: '重命名章节',
    content: () => h(NInput, {
      defaultValue: ch.title,
      placeholder: '请输入新的章节标题',
      autofocus: true,
      'onUpdate:value': (val: string) => { inputValue = val }
    }),
    positiveText: '确认',
    negativeText: '取消',
    onPositiveClick: () => {
      const trimmed = inputValue.trim()
      if (!trimmed) {
        message.warning('章节标题不能为空')
        return false
      }
      if (trimmed === ch.title) return
      void store.renameChapter(ch.id, trimmed)
    }
  })
}

/** 删除章节（调用 store.deleteChapter，含确认对话框） */
function deleteChapter(ch: ChapterItem) {
  dialog.warning({
    title: '确认删除章节',
    content: `确定要删除章节「${ch.title}」吗？该操作可在回收站恢复。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: () => {
      void store.deleteChapter(ch.id)
    },
  })
}

function showHeadingMenu(x: number, y: number, heading: HeadingNode) {
  closeHeadingMenu()

  const items: Array<{ label: string; action: () => void }> = []
  if (heading.level < 3) {
    items.push({ label: '插入子标题', action: () => insertChildHeading(heading) })
  }
  items.push(
    { label: '在下方插入同级标题', action: () => insertSiblingHeading(heading) },
    { label: '重命名', action: () => renameHeading(heading) },
    { label: '删除', action: () => deleteHeading(heading) },
  )

  const menu = document.createElement('div')
  menu.className = 'silly-heading-ctx-menu'
  menu.style.top = `${y}px`
  menu.style.left = `${x}px`

  for (const item of items) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'silly-heading-ctx-item'
    btn.textContent = item.label
    btn.addEventListener('click', () => {
      closeHeadingMenu()
      item.action()
    })
    menu.appendChild(btn)
  }

  document.body.appendChild(menu)
  ctxMenuEl = menu

  menuClickController = new AbortController()
  // Task 80: 跟踪 setTimeout ID，避免组件卸载后定时器仍触发添加监听器
  menuClickTimer = window.setTimeout(() => {
    document.addEventListener(
      'click',
      () => {
        closeHeadingMenu()
      },
      { once: true, signal: menuClickController?.signal },
    )
  }, 0)
}

function closeHeadingMenu() {
  // Task 80: 清理 setTimeout，避免菜单关闭后定时器仍触发添加监听器
  window.clearTimeout(menuClickTimer)
  menuClickTimer = undefined
  menuClickController?.abort()
  menuClickController = null
  if (ctxMenuEl) {
    ctxMenuEl.remove()
    ctxMenuEl = null
  }
}

/** 在当前标题下方插入一级更深的标题 */
function insertChildHeading(heading: HeadingNode) {
  const content = store.editorContent
  const prefix = '#'.repeat(heading.level + 1)
  const before = content.slice(0, heading.lineEndPos)
  const after = content.slice(heading.lineEndPos)
  store.setEditorContent(`${before}\n\n${prefix} 新小节${after}`)
  store.pendingJumpHeading = '新小节'
}

/** 找到当前标题的兄弟边界：下一个同级或更高级标题的位置，或文档末尾 */
function findSiblingBoundary(heading: HeadingNode): number {
  const idx = headings.value.findIndex((h) => h.lineIndex === heading.lineIndex)
  for (let i = idx + 1; i < headings.value.length; i++) {
    if (headings.value[i].level <= heading.level) {
      return headings.value[i].startPos
    }
  }
  return store.editorContent.length
}

/** 在当前章节下方插入同级标题 */
function insertSiblingHeading(heading: HeadingNode) {
  const content = store.editorContent
  const boundary = findSiblingBoundary(heading)
  const prefix = '#'.repeat(heading.level)
  const before = content.slice(0, boundary)
  const after = content.slice(boundary)
  store.setEditorContent(`${before}${prefix} 新章节\n\n${after}`)
  store.pendingJumpHeading = '新章节'
}

/** 重命名当前标题 */
function renameHeading(heading: HeadingNode) {
  let inputValue = heading.title
  dialog.create({
    title: '重命名标题',
    content: () => h(NInput, {
      defaultValue: heading.title,
      placeholder: '请输入新的标题',
      autofocus: true,
      'onUpdate:value': (val: string) => { inputValue = val }
    }),
    positiveText: '确认',
    negativeText: '取消',
    onPositiveClick: () => {
      const trimmed = inputValue.trim()
      if (!trimmed) {
        message.warning('标题不能为空')
        return false
      }
      if (trimmed === heading.title) return
      const content = store.editorContent
      const before = content.slice(0, heading.startPos)
      const after = content.slice(heading.lineEndPos)
      const newContent = `${before}${'#'.repeat(heading.level)} ${trimmed}${after}`
      store.setEditorContent(newContent)
    }
  })
}

/** 删除当前标题行（其下正文保留） */
function deleteHeading(heading: HeadingNode) {
  dialog.warning({
    title: '确认删除标题',
    content: `确定要删除标题「${heading.title}」吗？其下内容将保留为正文。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: () => {
      const content = store.editorContent
      const before = content.slice(0, heading.startPos)
      const after = heading.lineEndPos < content.length ? content.slice(heading.lineEndPos + 1) : ''
      const newContent = before + after
      store.setEditorContent(newContent)
    },
  })
}
</script>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-secondary);
  border-right: 1px solid var(--border-neutral-l1);
  overflow: hidden;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-12) var(--spacer-12) var(--spacer-8);
  user-select: none;
  flex-shrink: 0;
}

.sidebar-header h3 {
  font-size: var(--heading-3xs-font-size);
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.sidebar-actions {
  display: flex;
  gap: var(--spacer-4);
}

.sidebar-actions button {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-4);
  border: none;
  background: transparent;
  color: var(--icon-tertiary);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.sidebar-actions button svg {
  width: 14px;
  height: 14px;
}

.sidebar-actions button:hover {
  background: var(--bg-overlay-l2);
  color: var(--icon-default);
}

/* 统一树视图 */
.sidebar-tree {
  flex: 1;
  overflow-y: auto;
  padding: 0 var(--spacer-8) var(--spacer-16);
  scrollbar-width: thin;
  scrollbar-color: var(--border-neutral-l2) transparent;
}

.sidebar-tree::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.sidebar-tree::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
  border-radius: var(--radius-scrollbar-thumb);
  min-height: 40px;
}

.sidebar-tree::-webkit-scrollbar-thumb:hover {
  background: var(--border-neutral-l3);
}

/* 章节节点 */
.tree-chapter {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-6) var(--spacer-8);
  border-radius: var(--radius-4);
  cursor: pointer;
  color: var(--text-secondary);
  font-size: var(--body-sm-font-size);
  white-space: nowrap;
  overflow: hidden;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.tree-chapter:hover {
  background: var(--bg-overlay-l1);
  color: var(--text-default);
}

.tree-chapter.active {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
  font-weight: 500;
}

.tree-chapter.active .file-icon {
  color: var(--icon-brand);
}

.tree-chapter .chapter-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-chapter .chapter-words {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.tree-chapter .file-icon {
  width: var(--size-icon-sm);
  height: var(--size-icon-sm);
  color: var(--icon-tertiary);
  flex-shrink: 0;
}

/* 章节大纲容器 */
.chapter-outline {
  padding-left: var(--spacer-12);
}

.outline-empty {
  padding: var(--spacer-4) var(--spacer-8);
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  font-style: italic;
}

/* 大纲标题节点 */
.tree-heading {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-4) var(--spacer-8);
  border-radius: var(--radius-4);
  cursor: pointer;
  color: var(--text-secondary);
  font-size: var(--body-sm-font-size);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out);
}

.tree-heading:hover {
  background: var(--bg-overlay-l1);
  color: var(--text-default);
}

/* 排版协同：不同标题层级在列表中有视觉区分 */
.tree-heading.level-1 {
  color: var(--text-default);
  font-weight: 600;
  font-size: var(--body-sm-strong-font-size);
}

.tree-heading.level-2 {
  padding-left: var(--spacer-16);
  color: var(--text-default);
  font-weight: 500;
}

.tree-heading.level-3 {
  padding-left: var(--spacer-24);
  color: var(--text-tertiary);
  font-size: var(--body-xs-font-size);
}

.tree-heading svg {
  flex-shrink: 0;
}

.tree-heading .chevron {
  width: var(--size-icon-md);
  height: var(--size-icon-md);
  color: var(--icon-tertiary);
  transition: transform var(--duration-fast) var(--ease-out);
}

.tree-heading .chevron.collapsed {
  transform: rotate(-90deg);
}

.tree-heading .chevron-spacer {
  width: var(--size-icon-md);
  flex-shrink: 0;
}

/* 标题层级标记（排版协同：不同层级用不同颜色的圆点标记） */
.heading-marker {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
}

.heading-marker.marker-1 {
  background: var(--bg-brand);
}

.heading-marker.marker-2 {
  background: var(--border-neutral-l3);
}

.heading-marker.marker-3 {
  background: var(--border-neutral-l2);
}

.tree-heading .heading-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<!-- 标题右键菜单全局样式（菜单 DOM 追加到 document.body，scoped 样式无法生效） -->
<style>
.silly-heading-ctx-menu {
  position: fixed;
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-6);
  box-shadow: 0 4px 12px var(--border-neutral-l2);
  padding: var(--spacer-4);
  z-index: 9999;
  min-width: 140px;
  font-family: var(--font-family-default);
}

.silly-heading-ctx-item {
  display: block;
  width: 100%;
  padding: var(--spacer-6) var(--spacer-12);
  background: transparent;
  border: none;
  border-radius: var(--radius-4);
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  cursor: pointer;
  text-align: left;
  font-family: var(--font-family-default);
  transition: background var(--duration-normal) var(--ease-out);
}

.silly-heading-ctx-item:hover {
  background: var(--bg-overlay-l2);
}
</style>
