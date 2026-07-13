<template>
  <div class="editor-toolbar">
    <button
      type="button"
      class="toolbar-btn primary"
      :class="{ breathing: store.isGenerating }"
      :disabled="store.isGenerating"
      title="续写扩展故事"
      @click="handleContinue"
    >
      续写
    </button>
    <button
      type="button"
      class="toolbar-btn"
      :class="{ breathing: store.isGenerating }"
      :disabled="store.isGenerating"
      title="分支生成（生成多个情节方向）"
      @click="handleBranch"
    >
      分支
    </button>
    <div class="toolbar-divider"></div>
    <button
      type="button"
      class="toolbar-btn primary"
      :class="{ breathing: store.isGenerating }"
      title="仿写润色"
      @click="handlePolish"
    >
      仿写
    </button>
    <button
      type="button"
      class="toolbar-btn"
      :class="{ breathing: store.isGenerating }"
      title="询问角色"
      @click="askCharacter"
    >
      询问角色
    </button>
    <button
      type="button"
      class="toolbar-btn"
      :class="{ breathing: store.isGenerating }"
      title="插入世界书条目"
      @click="openWorldbook"
    >
      世界书
    </button>
    <div class="toolbar-divider"></div>
    <button
      type="button"
      class="toolbar-btn"
      :class="{ breathing: store.formatting }"
      :disabled="store.formatting"
      title="智能排版"
      @click="handleFormat"
    >
      <span v-if="store.formatting" class="format-spinner">↻</span>
      <span v-else>¶</span>
      排版
    </button>
    <!-- 显示设置：齿轮按钮，n-popover 触发器，内容为 FontSettingsPopover -->
    <div class="toolbar-divider"></div>
    <NPopover trigger="click" placement="bottom-end" :width="260">
      <template #trigger>
        <button
          type="button"
          class="toolbar-btn icon-btn"
          title="显示设置"
          aria-label="显示设置"
        >
          <svg
            class="settings-icon"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm0 1a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z" />
            <path d="M8 0a.8.8 0 0 1 .8.8v1.07a5.7 5.7 0 0 1 1.43.6l.76-.76a.8.8 0 0 1 1.13 1.13l-.76.76a5.7 5.7 0 0 1 .6 1.43h1.07a.8.8 0 0 1 0 1.6h-1.07a5.7 5.7 0 0 1-.6 1.43l.76.76a.8.8 0 0 1-1.13 1.13l-.76-.76a5.7 5.7 0 0 1-1.43.6v1.07a.8.8 0 0 1-1.6 0v-1.07a5.7 5.7 0 0 1-1.43-.6l-.76.76a.8.8 0 1 1-1.13-1.13l.76-.76a5.7 5.7 0 0 1-.6-1.43H1.8a.8.8 0 0 1 0-1.6h1.07a5.7 5.7 0 0 1 .6-1.43l-.76-.76a.8.8 0 1 1 1.13-1.13l.76.76a5.7 5.7 0 0 1 1.43-.6V.8A.8.8 0 0 1 8 0z" />
          </svg>
        </button>
      </template>
      <FontSettingsPopover />
    </NPopover>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useMessage, NPopover } from 'naive-ui'
import { useWritingStore } from '@/stores/writing'
import FontSettingsPopover from './FontSettingsPopover.vue'

// NaiveUI 离散消息 API（用于显示中文错误/成功提示）
const message = useMessage()

// 写作 store（用于读取 isGenerating 生成状态、调用续写/仿写）
const store = useWritingStore()
// 路由（用于跳转到交互剧场、世界书房）
const router = useRouter()

// 编辑器暴露的 API，由 WriterView 通过模板 ref 传入
interface EditorApi {
  getCursorContext: () => string
  getSelectedText: () => string
}

interface Props {
  editorRef?: EditorApi | null
}

const props = withDefaults(defineProps<Props>(), {
  editorRef: null,
})

/**
 * 续写：基于当前编辑器内容（或光标上下文）调用 AI 流式续写
 * 生成完成后结果自动追加到编辑器末尾
 */
async function handleContinue() {
  if (store.isGenerating) {
    message.warning('正在生成中，请稍候...')
    return
  }
  const cursorContext = props.editorRef?.getCursorContext() ?? ''
  try {
    await store.continueWriting(cursorContext)
  } catch (e) {
    message.error('续写失败，请重试')
    console.error('[FloatingToolbar] 续写失败:', e)
  }
}

/**
 * 分支生成：基于当前光标上下文生成 3 个情节方向供用户选择
 * 生成结果存入 store.branches，由分支展示面板消费
 */
async function handleBranch() {
  if (store.isGenerating) {
    message.warning('正在生成中，请稍候...')
    return
  }
  const cursorContext = props.editorRef?.getCursorContext() ?? ''
  if (!cursorContext.trim()) {
    message.warning('编辑器中没有内容，无法生成分支')
    return
  }
  try {
    const branches = await store.generateBranches(cursorContext)
    if (branches && branches.length > 0) {
      message.success(`已生成 ${branches.length} 个分支方向`)
    }
  } catch (e) {
    message.error('分支生成失败，请重试')
    console.error('[FloatingToolbar] 分支生成失败:', e)
  }
}

/**
 * 仿写润色：获取选中文本并调用 store 仿写
 * 仿写结果通过仿写对比面板展示，由用户选择"替换原文"或"追加到末尾"
 */
async function handlePolish() {
  const selectedText = props.editorRef?.getSelectedText() ?? window.getSelection()?.toString() ?? ''
  // P1-05: 前端校验选中文本非空（含纯空格），避免发送无效 LLM 请求
  if (!selectedText || !selectedText.trim()) {
    message.warning('请先选中要仿写的文本')
    return
  }
  if (store.isGenerating) {
    message.warning('正在生成中，请稍候...')
    return
  }
  // 计算选中文本在 editorContent 中的字符范围（用于"替换原文"功能）
  const start = store.editorContent.indexOf(selectedText)
  const range = start >= 0 ? { start, end: start + selectedText.length } : null
  try {
    const polished = await store.polishText(selectedText, null)
    // Task 8: 项目切换后 polishText 返回空字符串,跳过打开对比面板
    if (!polished) return
    store.setPolishCompare(selectedText, polished, range)
  } catch (e) {
    message.error('仿写失败，请重试')
    console.error('[FloatingToolbar] 仿写失败:', e)
  }
}

/**
 * 询问角色：跳转到交互剧场页面
 */
function askCharacter() {
  try {
    router.push('/theater')
  } catch (e) {
    message.error('跳转失败，请重试')
    console.error('[FloatingToolbar] 跳转交互剧场失败:', e)
  }
}

/**
 * 世界书：跳转到世界书房页面
 */
function openWorldbook() {
  try {
    router.push('/worldbook')
  } catch (e) {
    message.error('跳转失败，请重试')
    console.error('[FloatingToolbar] 跳转世界书房失败:', e)
  }
}

/**
 * 智能排版：对当前编辑器内容调用 AI 排版
 * 排版期间禁用重复触发
 */
async function handleFormat() {
  if (store.formatting) return
  if (!store.editorContent.trim()) return
  try {
    await store.formatDocument()
  } catch (e) {
    message.error('排版失败，请重试')
    console.error('[FloatingToolbar] 排版失败:', e)
  }
}
</script>

<style scoped>
.editor-toolbar {
  position: relative;
  background: var(--bg-base-tertiary);
  border-bottom: 1px solid var(--border-neutral-l2);
  padding: var(--spacer-6) var(--spacer-10);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacer-4);
  flex-shrink: 0;
  user-select: none;
  z-index: 10;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  padding: var(--spacer-4) var(--spacer-10);
  border-radius: var(--radius-btn-pill);
  border: none;
  background: transparent;
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  cursor: pointer;
  white-space: nowrap;
  font-family: var(--font-family-default);
  transition: background var(--duration-fast) var(--ease-out);
}

.toolbar-btn:hover {
  background: var(--bg-overlay-l2);
}

.toolbar-btn.primary {
  background: var(--bg-brand);
  color: var(--text-onbrand);
  font-weight: 500;
}

.toolbar-btn.primary:hover {
  background: var(--bg-brand-hover);
}

.toolbar-divider {
  width: var(--width-divider);
  height: var(--spacer-12);
  background: var(--border-neutral-l2);
  flex-shrink: 0;
}

/* 显示设置齿轮按钮：方形图标按钮，与文本按钮等高对齐 */
.toolbar-btn.icon-btn {
  padding: var(--spacer-4);
  width: var(--spacer-24);
  height: var(--spacer-24);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-4);
}

.settings-icon {
  display: block;
  pointer-events: none;
}

@keyframes breathing {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.7; transform: scale(1.05); }
}

.toolbar-btn.breathing {
  animation: breathing 2s var(--ease-spring) infinite;
}

/* 排版按钮加载旋转图标 */
.format-spinner {
  display: inline-block;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
