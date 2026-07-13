<template>
  <div class="editor-surface">
    <div class="editor-content">
      <!-- P1-08: 续写内容被截断时的黄色警告横幅（可手动关闭，10 秒后自动消失） -->
      <Transition name="truncated-fade">
        <div v-if="store.truncatedWarning" class="truncated-warning">
          <span class="truncated-warning-text">{{ store.truncatedWarning }}</span>
          <button
            type="button"
            class="truncated-warning-close"
            aria-label="关闭警告"
            @click="store.truncatedWarning = null"
          >×</button>
        </div>
      </Transition>
      <div class="novel-title">{{ store.activeChapter }}</div>
      <!-- H0004 修复: 生成期间通过 pointer-events:none 彻底锁定编辑器(与 Milkdown editable=false/contenteditable=false 三重保险),
           防止用户拖拽/粘贴/快捷键等绕过 editable 检查污染生成内容 -->
      <div class="novel-body" :class="{ 'editor-locked': store.isGenerating }"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { createApp, getCurrentInstance, onMounted, onUnmounted, ref, watch, type App as VueApp } from 'vue'
import { useMessage, useDialog } from 'naive-ui'
import { getActivePinia } from 'pinia'
import { useRouter } from 'vue-router'
// Milkdown 核心与插件
import { Editor, rootCtx, defaultValueCtx, editorViewCtx, serializerCtx } from '@milkdown/core'
import { commonmark } from '@milkdown/preset-commonmark'
import { nord } from '@milkdown/theme-nord'
import { $prose, getMarkdown, replaceAll, insert } from '@milkdown/utils'
import { Plugin, TextSelection } from '@milkdown/prose/state'
import '@milkdown/theme-nord/style.css'
import { useWritingStore, startCrashRecoverySnapshot, stopCrashRecoverySnapshot } from '@/stores/writing'
import { useWorldbookStore } from '@/stores/worldbook'
// C12: 仿写对比面板（通过 createApp 独立挂载到 body，避免修改模板）
import PolishComparePanel from './PolishComparePanel.vue'

// NaiveUI 离散消息 API（无需 NMessageProvider 包裹即可调用）
const message = useMessage()
// Task 133: 大文本全量替换确认对话框
const dialog = useDialog()

// 写作 store（共享编辑器内容、当前章节、生成状态）
const store = useWritingStore()
// 路由（右键菜单"询问角色"跳转到交互剧场）
const router = useRouter()
// 世界书 store（右键菜单"添加到世界书"创建新条目）
const worldbookStore = useWorldbookStore()

// 当前组件实例（用于在 onMounted 中通过 $el 访问根 DOM 节点，
// 进而 querySelector 定位到 .novel-body 作为 Milkdown 挂载点，
// 避免修改模板添加 ref）
const instance = getCurrentInstance()

// Milkdown 编辑器实例（在 onMounted 中创建）
let editor: Editor | null = null

// 防反馈循环标志：当从 store 同步内容到 Milkdown 时为 true，跳过 listener 回写
let isUpdatingFromStore = false
// 初始化标志：编辑器创建完成前为 false，跳过 listener 的初始化触发
let isInitialized = false

// DYN-0008: 组件挂载状态标志，用于在卸载期间缓冲 onChunk 事件（页面切换返回时增量内容不丢失）
const isMounted = ref(false)
// DYN-0008: 卸载期间累积的 chunk 缓冲区，remount 时 flush 到 store
const chunkBuffer: string[] = []

// Milkdown 挂载点 DOM 引用（onMounted 中赋值，watch(isGenerating) 中用于切换 contenteditable）
let editorMountPoint: HTMLElement | null = null

// 右键上下文菜单 DOM 元素引用（动态创建/销毁，追加到 document.body）
let ctxMenuEl: HTMLDivElement | null = null
// Task 81: 跟踪右键菜单点击监听器的 setTimeout ID，在 closeContextMenu/onUnmounted 中清理
let ctxMenuClickTimer: number | undefined
// contextmenu 事件处理函数引用（用于 onUnmounted 时移除监听）
let contextmenuHandler: ((e: MouseEvent) => void) | null = null
// §7 阶段 4 任务 7:角色卡拖入正文入口的 dragover/drop 处理函数引用
// 用于 onUnmounted 时移除监听
let dragoverHandler: ((e: DragEvent) => void) | null = null
let dropHandler: ((e: DragEvent) => void) | null = null

// C12: 仿写对比面板的独立 Vue 应用实例和挂载宿主
// 通过 createApp 挂载到 body 末尾，避免修改 EditorSurface 模板
let polishPanelApp: VueApp | null = null
let polishPanelHost: HTMLDivElement | null = null

/**
 * 自定义监听插件（替代未安装的 @milkdown/plugin-listener）
 * 通过 ProseMirror Plugin 的 view.update 回调监听文档变化，
 * 序列化为 Markdown 后同步到 store。
 */
const listenerPlugin = $prose((ctx) => new Plugin({
  view(_view) {
    return {
      update(view, prevState) {
        // 从 store 同步触发的更新，跳过回写
        if (isUpdatingFromStore) return
        // 编辑器初始化阶段，跳过
        if (!isInitialized) return
        // 文档未变化时跳过
        if (view.state.doc.eq(prevState.doc)) return
        // 序列化当前文档为 Markdown
        const serializer = ctx.get(serializerCtx)
        const markdown = serializer(view.state.doc)
        // 仅在内容实际变化时更新 store（避免循环）
        if (markdown !== store.editorContent) {
          store.setEditorContent(markdown)
        }
      },
    }
  },
}))

onMounted(async () => {
  // DYN-0008: 标记组件已挂载，并 flush 卸载期间缓冲的 chunk
  isMounted.value = true
  if (chunkBuffer.length > 0) {
    const buffered = chunkBuffer.splice(0)
    // 将缓冲的增量内容追加到 store.editorContent（与 onDone 追加语义一致）
    if (buffered.length > 0) {
      store.setEditorContent(store.editorContent + buffered.join(''))
    }
  }
  // 通过组件实例的 $el 获取根 DOM 节点，再查询 .novel-body 作为 Milkdown 挂载点
  // 这样无需在模板中添加 ref，完全保留原始模板结构
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) {
    message.error('编辑器容器未找到')
    return
  }
  const mountPoint = rootEl.querySelector('.novel-body') as HTMLElement | null
  if (!mountPoint) {
    message.error('编辑器容器未找到')
    return
  }
  // 记录挂载点引用，供 watch(isGenerating) 切换 contenteditable 使用
  editorMountPoint = mountPoint
  // 清空原始占位内容（模板中的示例段落），交由 Milkdown 接管该容器
  mountPoint.innerHTML = ''

  // 读取编辑器字体设置（由 FontSettingsPopover 写入 localStorage）
  // 通过 document.documentElement.style 上的 CSS 变量实时生效，
  // .novel-body / .novel-title 样式中以 var(--editor-font-*, fallback) 形式引用
  const preset = localStorage.getItem('sillynovel-editor-preset')
  if (preset) {
    try {
      const settings = JSON.parse(preset)
      if (settings.fontFamily) document.documentElement.style.setProperty('--editor-font-family', settings.fontFamily)
      if (settings.fontSize) document.documentElement.style.setProperty('--editor-font-size', settings.fontSize + 'px')
      if (settings.lineHeight) document.documentElement.style.setProperty('--editor-line-height', settings.lineHeight)
    } catch {
      // JSON 解析失败时静默回退到默认 design tokens
    }
  }

  try {
    // 创建 Milkdown 编辑器实例
    editor = await Editor.make()
      .config((ctx) => {
        // 设置挂载根节点
        ctx.set(rootCtx, mountPoint)
        // 设置初始内容（从 store 读取，store 默认为空字符串）
        ctx.set(defaultValueCtx, store.editorContent)
      })
      .config(nord) // nord 主题是配置函数（返回 void），需通过 .config 注入而非 .use
      .use(commonmark)
      .use(listenerPlugin)
      .create()
    // 标记初始化完成，后续文档变化开始同步到 store
    isInitialized = true
  } catch (e) {
    message.error('编辑器初始化失败：' + (e instanceof Error ? e.message : String(e)))
  }

  // 注册右键上下文菜单（选中文本时显示仿写/询问角色/添加到世界书选项）
  // 由于不能修改模板，通过 addEventListener('contextmenu') 注册原生事件
  contextmenuHandler = (e: MouseEvent) => {
    const selectedText = window.getSelection()?.toString().trim() || ''
    if (!selectedText) return  // 无选中文本时不拦截默认右键菜单
    e.preventDefault()
    showContextMenu(e.clientX, e.clientY, selectedText)
  }
  rootEl.addEventListener('contextmenu', contextmenuHandler)

  // §7 阶段 4 任务 7:角色卡拖入正文入口
  // 监听来自 CharacterCard 的拖拽(dragstart 写入 application/x-character),
  // drop 时在光标位置插入 {{char:ID}} 占位符,ContextWeaver 会按 §5.3 规则展开为角色扩展指令
  dragoverHandler = (e: DragEvent) => {
    // dragover 期间浏览器禁止读取 dataTransfer 数据内容,只能检查类型
    if (!e.dataTransfer) return
    if (e.dataTransfer.types.includes('application/x-character')) {
      // 必须 preventDefault 才能触发后续 drop 事件
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }
  dropHandler = (e: DragEvent) => {
    if (!e.dataTransfer) return
    const raw = e.dataTransfer.getData('application/x-character')
    // 非角色卡拖入(如外部文件)放行默认行为
    if (!raw) return
    e.preventDefault()
    // R-05 红线:流式生成期间锁定编辑器,禁止拖入操作
    if (store.isGenerating) {
      message.warning('正在生成中，请稍候...')
      return
    }
    let payload: { id: string; name: string }
    try {
      payload = JSON.parse(raw)
    } catch {
      return
    }
    if (!payload.id) return
    if (!editor) {
      // 编辑器未初始化时降级追加到 store 内容末尾
      store.setEditorContent(store.editorContent + `\n\n{{char:${payload.id}}}`)
      message.success(`已插入角色 ${payload.name} 占位符`)
      return
    }
    editor.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      // 通过 drop 坐标获取文档位置,失败时回退到当前选区
      const coords = view.posAtCoords({ left: e.clientX, top: e.clientY })
      const insertPos = coords?.pos ?? view.state.selection.from
      // 在指定位置插入 {{char:ID}} 占位符文本
      const tr = view.state.tr.insertText(`{{char:${payload.id}}}`, insertPos)
      view.dispatch(tr)
      view.focus()
    })
    message.success(`已插入角色 ${payload.name} 占位符`)
  }
  rootEl.addEventListener('dragover', dragoverHandler)
  rootEl.addEventListener('drop', dropHandler)

  // C12: 挂载仿写对比面板到 document.body
  // 通过 createApp 独立挂载，共享当前活跃的 Pinia 实例以访问 writing store
  // 避免修改 EditorSurface 模板（约束 1: 不修改现有 Vue 组件模板结构）
  polishPanelHost = document.createElement('div')
  document.body.appendChild(polishPanelHost)
  polishPanelApp = createApp(PolishComparePanel)
  const activePinia = getActivePinia()
  if (activePinia) {
    polishPanelApp.use(activePinia)
  }
  polishPanelApp.mount(polishPanelHost)
  // Task 9: 启动崩溃恢复快照定时器（每 5 秒将 editorContent 写入 localStorage）
  // Task 144: 传入 currentProjectId，快照包含项目归属信息
  startCrashRecoverySnapshot(() => store.editorContent, () => store.currentChapterId, () => store.currentProjectId)
})

onUnmounted(async () => {
  // DYN-0008: 标记组件已卸载，后续 onChunk 事件将缓冲到 chunkBuffer，待 remount 时 flush
  isMounted.value = false
  // 移除右键上下文菜单事件监听并关闭已显示的菜单
  if (contextmenuHandler) {
    const rootEl = instance?.proxy?.$el as HTMLElement | undefined
    rootEl?.removeEventListener('contextmenu', contextmenuHandler)
    contextmenuHandler = null
  }
  // 移除角色卡拖入相关事件监听
  if (dragoverHandler || dropHandler) {
    const rootEl = instance?.proxy?.$el as HTMLElement | undefined
    if (dragoverHandler) {
      rootEl?.removeEventListener('dragover', dragoverHandler)
      dragoverHandler = null
    }
    if (dropHandler) {
      rootEl?.removeEventListener('drop', dropHandler)
      dropHandler = null
    }
  }
  closeContextMenu()
  // C12: 卸载仿写对比面板（销毁独立 Vue 应用实例并移除宿主 DOM）
  if (polishPanelApp) {
    polishPanelApp.unmount()
    polishPanelApp = null
  }
  if (polishPanelHost) {
    polishPanelHost.remove()
    polishPanelHost = null
  }
  // 组件卸载时销毁编辑器，释放资源
  if (editor) {
    try {
      await editor.destroy()
    } catch {
      // 销毁失败时静默处理
    }
    editor = null
  }
  // Task 9: 停止崩溃恢复快照定时器
  stopCrashRecoverySnapshot()
})

// Task 133: 大文本全量替换阈值（字符数），超过此值时弹出确认对话框
const LARGE_TEXT_REPLACE_THRESHOLD = 100_000
// Task 146: 大文本警告日志阈值（字符数），超过此值时记录 warn 日志
const LARGE_TEXT_WARN_THRESHOLD = 50_000

// 监听 store.editorContent 变化（外部修改，如 AI 续写追加）
// 将外部变更同步到 Milkdown 编辑器
watch(() => store.editorContent, (newContent) => {
  // 触发防抖自动保存（30 秒后落盘到 DB，无 currentChapterId 时静默跳过）
  store.scheduleAutoSave()
  if (!editor) return
  // 获取编辑器当前 Markdown，内容相同时跳过
  const currentMarkdown = editor.action(getMarkdown())
  if (currentMarkdown === newContent) return
  // 大文本场景下记录 warn 日志（Milkdown replaceAll 在 10 万字以上可能卡顿）
  if (newContent.length > LARGE_TEXT_WARN_THRESHOLD) {
    console.warn(`[EditorSurface] 大文本全量替换, length=${newContent.length}`)
  }
  // Task 133: 大文本（超过阈值）全量替换前弹出确认对话框，避免编辑器卡顿打断用户
  if (newContent.length > LARGE_TEXT_REPLACE_THRESHOLD) {
    dialog.warning({
      title: '大文本替换确认',
      content: `即将替换约 ${Math.round(newContent.length / 1000)}K 字符的内容，可能导致编辑器短暂卡顿（1-2 秒）。是否继续？`,
      positiveText: '替换',
      negativeText: '取消',
      onPositiveClick: () => {
        // 异步回调中需重新检查 editor 是否仍然有效（组件可能已卸载）
        if (!editor) return
        isUpdatingFromStore = true
        try {
          editor.action(replaceAll(newContent))
        } finally {
          isUpdatingFromStore = false
        }
      },
    })
    return
  }
  // 设置标志，防止 listener 回写 store 形成循环
  isUpdatingFromStore = true
  try {
    editor.action(replaceAll(newContent))
  } finally {
    isUpdatingFromStore = false
  }
})

// R-05 红线：流式生成期间锁定编辑器，防止用户误操作污染生成内容
// 生成开始时设置 editable=false（Milkdown API + contenteditable 双保险）
// 生成结束后恢复 editable=true
watch(() => store.isGenerating, (isGenerating) => {
  if (!editor) return
  try {
    editor.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      // 通过 Milkdown/ProseMirror API 切换 editable 状态
      view.setProps({ editable: () => !isGenerating })
    })
  } catch {
    // Milkdown API 失败时回退到原生 contenteditable 属性
    if (editorMountPoint) {
      editorMountPoint.setAttribute('contenteditable', String(!isGenerating))
    }
  }
  // 双保险：同步设置挂载点的 contenteditable（覆盖 Milkdown 内部 DOM 异常情况）
  if (editorMountPoint) {
    if (isGenerating) {
      editorMountPoint.setAttribute('contenteditable', 'false')
    } else {
      // 恢复时移除属性而非设为 true，避免与 Milkdown 内部管理冲突
      editorMountPoint.removeAttribute('contenteditable')
    }
  }
})

// 监听 store.activeChapter 变化（章节树点击导航）
// 滚动到编辑器中对应标题位置
watch(() => store.activeChapter, (chapter) => {
  if (chapter && editor) {
    scrollToHeading(chapter)
  }
})

// Task 4: 监听大纲点击触发的待跳转标题，跳转后清空该状态
watch(() => store.pendingJumpHeading, (title) => {
  if (title && editor) {
    scrollToHeading(title)
    store.pendingJumpHeading = null
  }
})

/**
 * 插入文本到当前光标位置
 * 供外部组件（如分支插入）通过 defineExpose 调用
 */
function insertText(text: string) {
  if (!editor) return
  editor.action(insert(text))
}

/**
 * 获取光标前 500 字作为上下文
 * 用于 AI 续写时提供前文语境
 */
function getCursorContext(): string {
  if (!editor) return store.editorContent.slice(-500)
  return editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    const from = view.state.selection.from
    // 获取文档开头到光标位置的全部文本
    const text = view.state.doc.textBetween(0, from, '\n')
    return text.slice(-500)
  })
}

/**
 * 获取当前选中的文本
 * 用于仿写润色功能
 */
function getSelectedText(): string {
  if (!editor) return ''
  return editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    const { from, to } = view.state.selection
    if (from === to) return ''
    return view.state.doc.textBetween(from, to, '\n')
  })
}

/**
 * Task 6: 根据字符偏移量滚动到编辑器对应位置
 * 从 editorContent 偏移位置提取文本锚点，在 ProseMirror 文档中搜索匹配位置并滚动
 * 字符偏移量基于 store.editorContent（Markdown），与 ProseMirror 文档位置非一一对应，
 * 因此通过搜索锚点文本间接定位（简化方案，见 Task 6 说明）
 * @param charOffset 字符偏移量（基于 store.editorContent Markdown 文本）
 */
function scrollToPosition(charOffset: number) {
  if (!editor) return
  const content = store.editorContent
  // 从偏移位置提取 30 字符窗口，去除 Markdown 语法字符后取前 6 字作为搜索锚点
  const windowText = content.slice(charOffset, charOffset + 30)
  const anchor = windowText.replace(/[#*\-`>\[\]()!]/g, '').trim().slice(0, 6)
  if (!anchor) return
  editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    let targetPos = -1
    view.state.doc.descendants((node, pos) => {
      if (targetPos !== -1) return false
      if (node.isText && node.text) {
        const idx = node.text.indexOf(anchor)
        if (idx >= 0) {
          targetPos = pos + idx
          return false
        }
      }
      return true
    })
    if (targetPos === -1) return
    // 滚动匹配位置到视口中部
    const domInfo = view.domAtPos(targetPos)
    const element: HTMLElement | null = domInfo.node instanceof HTMLElement
      ? domInfo.node
      : domInfo.node.parentElement
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })
}

/**
 * Task 6: 选中编辑器中指定范围的文本
 * 从 editorContent 提取 [start, end) 区间的文本片段，在 ProseMirror 文档中搜索匹配并选中
 * 选中后聚焦编辑器，利用 ProseMirror 默认选区高亮作为视觉反馈
 * @param start 起始字符偏移量（基于 store.editorContent Markdown 文本）
 * @param end 结束字符偏移量（基于 store.editorContent Markdown 文本）
 */
function selectRange(start: number, end: number) {
  if (!editor) return
  const segment = store.editorContent.slice(start, end)
  if (!segment) return
  editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    let rangeStart = -1
    let rangeEnd = -1
    // 精确匹配：在文本节点中搜索完整片段
    view.state.doc.descendants((node, pos) => {
      if (rangeStart !== -1) return false
      if (node.isText && node.text) {
        const idx = node.text.indexOf(segment)
        if (idx >= 0) {
          rangeStart = pos + idx
          rangeEnd = pos + idx + segment.length
          return false
        }
      }
      return true
    })
    // 模糊匹配：精确匹配失败时去除 Markdown 语法字符取前 6 字再搜
    if (rangeStart === -1) {
      const prefix = segment.replace(/[#*\-`>\[\]()!]/g, '').trim().slice(0, 6)
      if (prefix) {
        view.state.doc.descendants((node, pos) => {
          if (rangeStart !== -1) return false
          if (node.isText && node.text) {
            const idx = node.text.indexOf(prefix)
            if (idx >= 0) {
              rangeStart = pos + idx
              rangeEnd = pos + idx + prefix.length
              return false
            }
          }
          return true
        })
      }
    }
    if (rangeStart === -1) return
    // 限制位置在文档范围内
    const docSize = view.state.doc.content.size
    const safeStart = Math.max(0, Math.min(rangeStart, docSize))
    const safeEnd = Math.max(safeStart, Math.min(rangeEnd, docSize))
    const tr = view.state.tr.setSelection(TextSelection.create(view.state.doc, safeStart, safeEnd))
    view.dispatch(tr)
    view.focus()
    // 滚动选区到视口中部
    const domInfo = view.domAtPos(safeStart)
    const element: HTMLElement | null = domInfo.node instanceof HTMLElement
      ? domInfo.node
      : domInfo.node.parentElement
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })
}

/**
 * 滚动到指定标题文本位置并将光标放置在该标题末尾
 * 通过遍历文档节点查找匹配的 heading，滚动其 DOM 元素到视口顶部
 */
function scrollToHeading(title: string) {
  if (!editor) return
  editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    let targetPos = -1
    let targetNodeSize = 0
    // 遍历文档节点，查找标题文本匹配的 heading
    view.state.doc.descendants((node, pos) => {
      if (targetPos !== -1) return false
      if (node.type.name === 'heading' && node.textContent.trim() === title.trim()) {
        targetPos = pos
        targetNodeSize = node.nodeSize
        return false
      }
      return true
    })
    if (targetPos === -1) return
    // 将光标移动到标题内容末尾
    const endPos = targetPos + 1 + (targetNodeSize > 2 ? targetNodeSize - 2 : 0)
    const tr = view.state.tr
    tr.setSelection(TextSelection.create(view.state.doc, Math.min(endPos, view.state.doc.content.size)))
    view.dispatch(tr)
    view.focus()
    // 获取标题对应的 DOM 元素并滚动到视口顶部
    const domInfo = view.domAtPos(targetPos + 1)
    const element: HTMLElement | null = domInfo.node instanceof HTMLElement
      ? domInfo.node
      : domInfo.node.parentElement
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  })
}

/**
 * 显示右键上下文菜单
 * 在鼠标位置创建菜单 DOM，提供仿写、询问角色、添加到世界书三个操作
 * 菜单追加到 document.body，使用全局 CSS 类 silly-editor-ctx-* 样式
 */
function showContextMenu(x: number, y: number, selectedText: string) {
  // 先关闭已有菜单
  closeContextMenu()

  const menu = document.createElement('div')
  menu.className = 'silly-editor-ctx-menu'
  menu.style.top = `${y}px`
  menu.style.left = `${x}px`

  // 菜单项定义
  const items: Array<{ label: string; action: () => void }> = [
    { label: '仿写', action: () => handleCtxPolish(selectedText) },
    { label: '询问角色', action: () => router.push('/theater') },
    { label: '添加到世界书', action: () => handleCtxAddToWorldbook(selectedText) },
  ]

  for (const item of items) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'silly-editor-ctx-item'
    btn.textContent = item.label
    btn.addEventListener('click', () => {
      closeContextMenu()
      item.action()
    })
    menu.appendChild(btn)
  }

  document.body.appendChild(menu)
  ctxMenuEl = menu

  // 点击其他地方关闭菜单（setTimeout 避免当前 contextmenu 事件冒泡触发关闭）
  // Task 81: 跟踪 setTimeout ID，在 closeContextMenu/onUnmounted 中清理
  ctxMenuClickTimer = window.setTimeout(() => {
    document.addEventListener('click', closeContextMenu, { once: true })
  }, 0)
}

/** 关闭右键上下文菜单（移除 DOM 元素） */
function closeContextMenu() {
  // Task 81: 清理 setTimeout，避免菜单关闭后定时器仍触发添加监听器
  window.clearTimeout(ctxMenuClickTimer)
  ctxMenuClickTimer = undefined
  if (ctxMenuEl) {
    ctxMenuEl.remove()
    ctxMenuEl = null
  }
}

/**
 * 右键菜单 — 仿写选中文本
 * 调用 store.polishText 进行 AI 润色，打开仿写对比面板由用户选择替换或追加
 */
async function handleCtxPolish(selectedText: string) {
  if (store.isGenerating) {
    message.warning('正在生成中，请稍候...')
    return
  }
  // P1-05: 前端校验选中文本非空，避免发送无效 LLM 请求
  if (!selectedText || !selectedText.trim()) {
    message.warning('请先选中要仿写的文本')
    return
  }
  // C12: 计算选中文本在 editorContent 中的字符范围（用于"替换原文"功能）
  // 若选中文本不在 editorContent 中（如 markdown 格式差异），range 为 null
  const start = store.editorContent.indexOf(selectedText)
  const range = start >= 0 ? { start, end: start + selectedText.length } : null
  try {
    const polished = await store.polishText(selectedText, null)
    // Task 8: 项目切换后 polishText 返回空字符串,跳过打开对比面板
    if (!polished) return
    // C12: 打开仿写对比面板，由用户选择"替换原文"或"追加到末尾"
    store.setPolishCompare(selectedText, polished, range)
  } catch (e) {
    message.error('仿写失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

/**
 * 右键菜单 — 添加到世界书
 * 创建新世界书条目，将选中文本作为条目内容
 */
async function handleCtxAddToWorldbook(selectedText: string) {
  try {
    if (!store.currentProjectId) {
      message.error('添加到世界书失败：当前未选择项目')
      return
    }
    const now = Date.now()
    const newEntry = {
      id: `wb-${now}-${Math.random().toString(36).slice(2, 8)}`,
      projectId: store.currentProjectId || '',
      title: '从编辑器添加',
      content: selectedText,
      keywords: [] as string[],
      priority: 'p2' as const,
      injectPos: 'system' as const,
      scope: 'global' as const,
      createdAt: now,
      updatedAt: now,
    }
    await worldbookStore.saveEntry(newEntry)
    message.success('已添加到世界书')
  } catch (e) {
    message.error('添加到世界书失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// 暴露方法给父组件和子组件使用
defineExpose({ insertText, getCursorContext, getSelectedText, scrollToHeading, scrollToPosition, selectRange })
</script>

<style scoped>
.editor-surface {
  position: relative;
  flex: 1;
  overflow-y: auto;
  display: flex;
  justify-content: center;
  padding: var(--spacer-40) var(--spacer-48) var(--spacer-80);
  background: var(--bg-base-default);
  scrollbar-width: thin;
  scrollbar-color: var(--border-neutral-l2) transparent;
}

.editor-surface::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.editor-surface::-webkit-scrollbar-track {
  background: transparent;
}

.editor-surface::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
  border-radius: var(--radius-scrollbar-thumb);
  min-height: 40px;
}

.editor-surface::-webkit-scrollbar-thumb:hover {
  background: var(--border-neutral-l3);
}

.editor-content {
  max-width: var(--width-editor-content);
  width: 100%;
}

.novel-title {
  font-family: var(--editor-font-family, var(--font-family-serif));
  font-size: var(--font-size-novel-title);
  font-weight: 400;
  color: var(--text-default);
  text-align: center;
  margin-bottom: var(--spacer-32);
  line-height: var(--line-height-novel-title);
}

.novel-body {
  font-family: var(--editor-font-family, var(--font-family-serif));
  font-size: var(--editor-font-size, var(--font-size-novel-body));
  line-height: var(--editor-line-height, var(--line-height-novel-body));
  color: var(--text-default);
  text-align: justify;
}

/* H0004 修复: 生成期间彻底锁定编辑器,阻断所有指针事件(点击/拖拽/粘贴),与 Milkdown editable=false 双保险 */
.novel-body.editor-locked {
  pointer-events: none;
  user-select: none;
}

/* 覆盖 Milkdown nord 主题的字号/行高/字体设置，使 --editor-* CSS 变量生效 */
/* 使用 :deep() 穿透 scoped 边界，因为 Milkdown 动态创建的 .ProseMirror/p 元素没有 data-v-xxx 属性 */
.novel-body :deep(.milkdown-theme-nord.prose.ProseMirror),
.novel-body :deep(.ProseMirror) {
  font-family: var(--editor-font-family, var(--font-family-serif));
  font-size: var(--editor-font-size, var(--font-size-novel-body));
  line-height: var(--editor-line-height, var(--line-height-novel-body));
}

.novel-body :deep(.milkdown-theme-nord p),
.novel-body :deep(.ProseMirror p) {
  font-size: inherit;
  line-height: inherit;
}

.novel-body :deep(.milkdown-theme-nord h1),
.novel-body :deep(.milkdown-theme-nord h2),
.novel-body :deep(.milkdown-theme-nord h3),
.novel-body :deep(.milkdown-theme-nord h4),
.novel-body :deep(.milkdown-theme-nord h5),
.novel-body :deep(.milkdown-theme-nord h6),
.novel-body :deep(.ProseMirror h1),
.novel-body :deep(.ProseMirror h2),
.novel-body :deep(.ProseMirror h3),
.novel-body :deep(.ProseMirror h4),
.novel-body :deep(.ProseMirror h5),
.novel-body :deep(.ProseMirror h6) {
  font-family: inherit;
  line-height: inherit;
}

.novel-body :deep(.milkdown-theme-nord blockquote),
.novel-body :deep(.ProseMirror blockquote) {
  font-family: inherit;
}

.novel-body :deep(p) {
  margin-bottom: var(--spacer-16);
  text-indent: 2em;
}

.novel-body .selection-highlight {
  background: var(--bg-brand-popup);
  border-radius: var(--radius-2);
  padding: 0 1px;
}

.novel-body .cursor {
  display: inline-block;
  width: var(--width-cursor);
  height: 1.2em;
  background: var(--bg-brand);
  vertical-align: text-bottom;
  animation: blink 1s step-end infinite;
}

/* P1-08: 截断警告横幅 —— 全部使用 design tokens，无硬编码颜色 */
.truncated-warning {
  background: var(--status-warning-surface-l1);
  color: var(--status-warning-default);
  border: 1px solid var(--status-warning-surface-l3);
  padding: var(--spacer-8) var(--spacer-12);
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacer-12);
  margin-bottom: var(--spacer-16);
  font-size: var(--body-sm-font-size);
  line-height: var(--body-sm-line-height);
}

.truncated-warning-text {
  flex: 1;
}

.truncated-warning-close {
  flex-shrink: 0;
  width: var(--size-icon-sm);
  height: var(--size-icon-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  color: var(--status-warning-default);
  cursor: pointer;
  font-size: var(--body-md-font-size);
  line-height: 1;
  border-radius: var(--radius-2);
  transition: background var(--duration-normal) var(--ease-out);
}

.truncated-warning-close:hover {
  background: var(--status-warning-surface-l2);
}

.truncated-fade-enter-active,
.truncated-fade-leave-active {
  transition: opacity var(--duration-normal) var(--ease-out);
}

.truncated-fade-enter-from,
.truncated-fade-leave-to {
  opacity: 0;
}
</style>

<!-- 右键上下文菜单全局样式（菜单 DOM 追加到 document.body，scoped 样式无法生效） -->
<style>
.silly-editor-ctx-menu {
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

.silly-editor-ctx-item {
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

.silly-editor-ctx-item:hover {
  background: var(--bg-overlay-l2);
}
</style>
