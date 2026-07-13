<template>
  <div
    class="writer-root"
    :class="{
      'context-collapsed': !contextVisible,
      'sidebar-collapsed': !sidebarVisible,
      resizing: isResizing,
    }"
    :style="{ '--sidebar-width': sidebarWidth + 'px', '--context-width': contextWidth + 'px' }"
  >
    <ChapterTree v-show="sidebarVisible" ref="sidebarRef" />
    <div class="editor">
      <EditorTabs />
      <FloatingToolbar :editor-ref="editorSurfaceRef" />
      <!-- Task 13: 深度分析入口按钮（绝对定位于工具栏右侧，不修改 FloatingToolbar 模板） -->
      <button
        type="button"
        class="deep-analysis-entry"
        title="深度分析"
        @click="deepAnalysisVisible = true"
      >
        深度分析
      </button>
      <!-- Task 6: 风格检测入口按钮（与"深度分析"按钮同模式，定位在其左侧） -->
      <button
        type="button"
        class="style-check-entry"
        title="风格检测"
        @click="styleCheckVisible = !styleCheckVisible"
      >
        风格检测
      </button>
      <EditorSurface ref="editorSurfaceRef" />
    </div>
    <ContextPanel :collapsed="!contextVisible" @collapse="toggleContext" ref="contextRef" />
    <!-- Task 13: 深度分析面板（内部 Teleport 到 body，不影响 writer-root 的 grid 布局） -->
    <DeepAnalysisPanel
      :visible="deepAnalysisVisible"
      :editor-ref="editorSurfaceRef"
      @close="deepAnalysisVisible = false"
    />
    <!-- Task 6: 风格检测面板（内部 Teleport 到 body，右侧浮动覆盖层） -->
    <StyleCheckPanel
      :visible="styleCheckVisible"
      :issues="visibleIssues"
      :has-constraint="hasConstraint"
      @close="styleCheckVisible = false"
      @ignore="onIgnore"
      @ignore-all="onIgnoreAll"
      @scroll-to="onScrollTo"
      @modify="onModify"
    />
    <!-- 沉浸式编辑器字体调节：右下角 "Aa" 快捷控件，n-popover 触发器 -->
    <NPopover trigger="click" placement="top-end" :width="260">
      <template #trigger>
        <button
          type="button"
          class="font-quick-entry"
          title="显示设置"
          aria-label="显示设置"
        >
          Aa
        </button>
      </template>
      <FontSettingsPopover />
    </NPopover>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useMessage, NPopover } from 'naive-ui'
import { useWritingStore } from '@/stores/writing'
import { useStyleStore } from '@/stores/style'
import { generateRules, scanText } from '@/services/styleChecker'
import type { StyleIssue } from '@/services/styleChecker'
import ChapterTree from './writer/ChapterTree.vue'
import EditorTabs from './writer/EditorTabs.vue'
import EditorSurface from './writer/EditorSurface.vue'
import FloatingToolbar from './writer/FloatingToolbar.vue'
import ContextPanel from './writer/ContextPanel.vue'
import DeepAnalysisPanel from './writer/DeepAnalysisPanel.vue'
import StyleCheckPanel from './writer/StyleCheckPanel.vue'
import FontSettingsPopover from './writer/FontSettingsPopover.vue'

// NaiveUI 离散消息 API（用于显示引导提示）
const message = useMessage()

// 写作 store（子组件共享此 store 实例，编辑器内容变化由 EditorSurface 同步到 store）
const store = useWritingStore()
// Task 6: 风格 store（读取 currentStyle.narrativeConstraint 生成检测规则）
const styleStore = useStyleStore()

interface Props {
  sidebarVisible?: boolean
  contextVisible?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  sidebarVisible: true,
  contextVisible: true,
})

const contextCollapsed = ref(false)

// Task 13: 深度分析面板可见性（由工具栏"深度分析"按钮控制）
const deepAnalysisVisible = ref(false)

// Task 6: 风格检测面板可见性（由工具栏"风格检测"按钮控制，点击切换显隐）
const styleCheckVisible = ref(false)
// Task 6: 风格检测结果列表（含已忽略项，面板展示时过滤）
const styleIssues = ref<StyleIssue[]>([])

// Task 6: 防抖重新扫描的定时器引用（onUnmounted 时清理）
let checkTimer: number | undefined

watch(() => props.contextVisible, (val) => {
  contextCollapsed.value = !val
})

function toggleContext() {
  contextCollapsed.value = !contextCollapsed.value
}

// ============ Task 6: 风格检测 ============

// 过滤已忽略的问题，传给面板展示
const visibleIssues = computed(() => styleIssues.value.filter(i => !i.ignored))

// 是否存在叙事约束（用于面板空状态文案区分）
// 仅当 narrativeConstraint 存在且至少一个字段非空/非"不适用"时才视为有效
const hasConstraint = computed(() => {
  const nc = styleStore.currentStyle?.narrativeConstraint
  if (!nc) return false
  const fields = ['描写精度边界', '情感呈现禁区', '信息释放节制', '对话沉默规则', '高潮收束克制'] as const
  return fields.some(f => {
    const v = nc[f]
    return typeof v === 'string' && v.trim() !== '' && v.trim() !== '不适用'
  })
})

/**
 * 执行风格检测：读取当前风格卡的叙事约束，生成规则并扫描编辑器全文
 * 无叙事约束时清空结果；有则更新 styleIssues
 */
async function runStyleCheck() {
  const nc = styleStore.currentStyle?.narrativeConstraint
  if (!nc) {
    styleIssues.value = []
    return
  }
  const rules = generateRules(nc)
  const text = store.editorContent || ''
  const newIssues = scanText(text, rules)
  // 保留旧忽略状态：按 start+type 键匹配（spec 要求忽略状态在新一轮扫描中保留）
  const oldIgnored = new Set<string>()
  for (const old of styleIssues.value) {
    if (old.ignored) oldIgnored.add(`${old.start}-${old.type}`)
  }
  for (const issue of newIssues) {
    if (oldIgnored.has(`${issue.start}-${issue.type}`)) issue.ignored = true
  }
  styleIssues.value = newIssues
}

// 面板可见时立即扫描一次
watch(styleCheckVisible, async (visible) => {
  if (visible) {
    await runStyleCheck()
  }
})

// 编辑器内容或风格卡叙事约束变化时，面板可见则防抖 500ms 重新扫描
watch(
  [() => store.editorContent, () => styleStore.currentStyle?.narrativeConstraint],
  () => {
    if (!styleCheckVisible.value) return
    window.clearTimeout(checkTimer)
    checkTimer = window.setTimeout(() => { void runStyleCheck() }, 500)
  }
)

/** 忽略单个问题：标记 issue.ignored = true（面板通过 computed 过滤自动隐藏） */
function onIgnore(id: string) {
  const issue = styleIssues.value.find(i => i.id === id)
  if (issue) issue.ignored = true
}

/** 一键忽略全部：标记所有问题 ignored = true */
function onIgnoreAll() {
  styleIssues.value.forEach(i => { i.ignored = true })
}

/** 点击问题项：滚动编辑器到违规文本位置 */
function onScrollTo(issue: StyleIssue) {
  editorSurfaceRef.value?.scrollToPosition?.(issue.start)
}

/** 修改按钮：聚焦编辑器并选中违规文本（选区高亮作为视觉反馈） */
function onModify(issue: StyleIssue) {
  editorSurfaceRef.value?.selectRange?.(issue.start, issue.end)
}

// 首次进入写作视图时显示引导提示（通过 localStorage 记录已读状态）
onMounted(() => {
  const guideKey = 'silly-guide-writer'
  if (!localStorage.getItem(guideKey)) {
    message.info('提示：工具栏点击续写扩展故事，选中文本可仿写润色')
    localStorage.setItem(guideKey, '1')
  }

  // Task 3: 初始化写作视图，加载当前项目章节并打开第一章
  if (!store.currentProjectId || store.chapters.length === 0) {
    void store.initWriter()
  }
})

// 暴露保存与取消生成方法给父组件（如标题栏保存按钮、状态栏取消按钮）
defineExpose({
  markSaved: store.markSaved,
  cancelGeneration: store.cancelGeneration,
})

// ============ 可拖拽工作区边界 ============
// 不添加独立 DOM 分隔线，而是监听 ChapterTree 右边缘和 ContextPanel 左边缘的 mousedown
// 通过 CSS 变量 --sidebar-width / --context-width 控制宽度，保持原 grid 结构
const sidebarRef = ref<InstanceType<typeof ChapterTree>>()
const contextRef = ref<InstanceType<typeof ContextPanel>>()
const editorSurfaceRef = ref<InstanceType<typeof EditorSurface>>()

// 侧边栏和上下文面板的当前宽度（px）
const sidebarWidth = ref(220)
const contextWidth = ref(280)
// 拖拽中标志（用于禁用 transition 防止卡顿）
const isResizing = ref(false)

// 边缘检测宽度（px），鼠标进入此区域显示 col-resize 光标
const EDGE_WIDTH = 4

/** 清理函数集合（onUnmounted 时调用） */
const cleanups: Array<() => void> = []

// 当前拖拽中的 document 级监听器引用（用于 onUnmounted 兜底清理，
// 防止组件在拖拽进行中卸载时残留 mousemove/mouseup 监听器）
let activeDragMove: ((ev: MouseEvent) => void) | null = null
let activeDragUp: (() => void) | null = null

onMounted(() => {
  // 获取子组件根 DOM（通过 $el）
  const sidebarEl = (sidebarRef.value as any)?.$el as HTMLElement | undefined
  const contextEl = (contextRef.value as any)?.$el as HTMLElement | undefined

  if (sidebarEl) {
    setupEdgeResize(sidebarEl, 'left')
  }
  if (contextEl) {
    setupEdgeResize(contextEl, 'right')
  }
})

onUnmounted(() => {
  cleanups.forEach((fn) => fn())
  cleanups.length = 0
  // 兜底清理拖拽中可能残留的 document 监听器
  // （若组件在拖拽进行中卸载，onDragUp 不会触发，需在此手动移除）
  if (activeDragMove) {
    document.removeEventListener('mousemove', activeDragMove)
    activeDragMove = null
  }
  if (activeDragUp) {
    document.removeEventListener('mouseup', activeDragUp)
    activeDragUp = null
  }
  // Task 6: 清理风格检测防抖定时器，避免组件卸载后回调更新已销毁状态
  window.clearTimeout(checkTimer)
})

/**
 * 为指定元素的边缘绑定拖拽事件
 * @param el 目标元素 DOM
 * @param edge 'left' 表示监听元素左边缘（ContextPanel），'right' 表示监听元素右边缘（ChapterTree）
 */
function setupEdgeResize(el: HTMLElement, edge: 'left' | 'right') {
  // 鼠标移动时：判断是否在边缘区域，切换光标
  function onMouseMove(e: MouseEvent) {
    const rect = el.getBoundingClientRect()
    const inEdge =
      edge === 'right'
        ? e.clientX > rect.right - EDGE_WIDTH && e.clientX < rect.right + EDGE_WIDTH
        : e.clientX > rect.left - EDGE_WIDTH && e.clientX < rect.left + EDGE_WIDTH
    el.style.cursor = inEdge ? 'col-resize' : ''
  }

  // 鼠标按下时：如果在边缘区域，启动拖拽
  function onMouseDown(e: MouseEvent) {
    const rect = el.getBoundingClientRect()
    const inEdge =
      edge === 'right'
        ? e.clientX > rect.right - EDGE_WIDTH && e.clientX < rect.right + EDGE_WIDTH
        : e.clientX > rect.left - EDGE_WIDTH && e.clientX < rect.left + EDGE_WIDTH
    if (!inEdge) return

    e.preventDefault()
    const startX = e.clientX
    const startWidth = edge === 'right' ? sidebarWidth.value : contextWidth.value
    isResizing.value = true

    function onDragMove(ev: MouseEvent) {
      const dx = ev.clientX - startX
      if (edge === 'right') {
        // 拖拽 sidebar 右边缘：向右拖增大宽度
        sidebarWidth.value = Math.max(160, Math.min(400, startWidth + dx))
      } else {
        // 拖拽 context 左边缘：向左拖增大宽度
        contextWidth.value = Math.max(160, Math.min(400, startWidth - dx))
      }
    }

    function onDragUp() {
      isResizing.value = false
      document.removeEventListener('mousemove', onDragMove)
      document.removeEventListener('mouseup', onDragUp)
      // 清除组件级引用，标记拖拽已结束
      activeDragMove = null
      activeDragUp = null
    }

    document.addEventListener('mousemove', onDragMove)
    document.addEventListener('mouseup', onDragUp)
    // 记录到组件级引用，供 onUnmounted 兜底清理
    activeDragMove = onDragMove
    activeDragUp = onDragUp
  }

  el.addEventListener('mousemove', onMouseMove)
  el.addEventListener('mousedown', onMouseDown)

  cleanups.push(() => {
    el.removeEventListener('mousemove', onMouseMove)
    el.removeEventListener('mousedown', onMouseDown)
  })
}
</script>

<style scoped>
.writer-root {
  display: grid;
  /* 三列 grid：章节树 | 编辑器 | 上下文面板，与 UI 规范一致 */
  grid-template-columns: var(--sidebar-width, 220px) 1fr var(--context-width, 280px);
  width: 100%;
  height: 100%;
  overflow: hidden;
  /* 折叠/展开时的平滑过渡 */
  transition: grid-template-columns var(--duration-normal) var(--ease-out);
}

/* 拖拽中禁用 transition，防止卡顿 */
.writer-root.resizing {
  transition: none;
}

/* 上下文面板折叠：右列变 0px */
.writer-root.context-collapsed {
  grid-template-columns: var(--sidebar-width, 220px) 1fr 0px;
}

/* 侧边栏折叠：左列变 0px */
.writer-root.sidebar-collapsed {
  grid-template-columns: 0px 1fr var(--context-width, 280px);
}

.editor {
  /* Task 13: 为深度分析入口按钮提供绝对定位上下文 */
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Task 13: 深度分析入口按钮（工具栏右侧，与 FloatingToolbar 按钮同高对齐） */
.deep-analysis-entry {
  position: absolute;
  /* 对齐到工具栏按钮的垂直位置：编辑器标签栏高度 + 工具栏顶部内边距 */
  top: calc(var(--height-editor-tabs) + var(--spacer-6));
  right: var(--spacer-12);
  z-index: 11;
  padding: var(--spacer-4) var(--spacer-10);
  border-radius: var(--radius-btn-pill);
  border: none;
  background: transparent;
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  font-family: var(--font-family-default);
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.deep-analysis-entry:hover {
  background: var(--bg-overlay-l2);
  transform: translateY(var(--button-hover-lift));
}

/* Task 6: 风格检测入口按钮（定位在"深度分析"按钮左侧，复用同一按钮样式） */
.style-check-entry {
  position: absolute;
  top: calc(var(--height-editor-tabs) + var(--spacer-6));
  right: calc(var(--spacer-12) + 92px);
  z-index: 11;
  padding: var(--spacer-4) var(--spacer-10);
  border-radius: var(--radius-btn-pill);
  border: none;
  background: transparent;
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  font-family: var(--font-family-default);
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.style-check-entry:hover {
  background: var(--bg-overlay-l2);
  transform: translateY(var(--button-hover-lift));
}

/* 沉浸式编辑器字体调节：右下角 "Aa" 圆形快捷控件
   fixed 定位脱离 writer-root 的 grid 布局，始终锚定到视口右下角 */
.font-quick-entry {
  position: fixed;
  bottom: 60px;
  right: 24px;
  z-index: 100;
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-neutral-l2);
  background: var(--bg-base-secondary);
  color: var(--text-default);
  font-family: var(--font-family-serif);
  font-size: var(--heading-sm-font-size);
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: background var(--duration-fast) var(--ease-out),
              border-color var(--duration-fast) var(--ease-out),
              transform var(--duration-fast) var(--ease-out);
}

.font-quick-entry:hover {
  background: var(--bg-base-tertiary);
  border-color: var(--border-neutral-l3);
  transform: scale(1.05);
}
</style>
