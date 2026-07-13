<template>
  <div class="continue-panel" ref="panelRef">
    <!-- 上框：续写上下文（编辑器内容预览，只读，可滚动） -->
    <div class="context-frame" :style="{ flexBasis: splitRatio + '%' }">
      <div class="frame-header">
        <span class="frame-title">续写上下文</span>
        <span class="frame-info">{{ contextWordCount }} 字</span>
      </div>
      <div class="frame-body scrollable">
        <textarea v-model="userContextText" class="context-textarea" placeholder="在此编辑续写所需的上下文..."></textarea>
      </div>
    </div>

    <!-- 可调节分隔条 -->
    <div
      class="frame-divider"
      @mousedown="startDrag"
      @keydown="onDividerKeydown"
      tabindex="0"
      role="separator"
      aria-orientation="horizontal"
      :aria-valuenow="splitRatio"
      aria-valuemin="15"
      aria-valuemax="85"
      aria-label="续写面板上下框比例调节"
    >
      <div class="divider-handle"></div>
    </div>

    <!-- 下框：续写内容（AI 输出，可滚动） -->
    <div class="output-frame">
      <div class="frame-header">
        <span class="frame-title">续写内容</span>
        <span class="frame-info" v-if="store.isGenerating">正在生成…（{{ store.generatedWordCount }} 字）</span>
        <span class="frame-info" v-else-if="store.outputContent">{{ outputWordCount }} 字</span>
      </div>
      <div class="frame-body scrollable">
        <div v-if="!store.outputContent && !store.isGenerating" class="frame-empty">
          点击「重新续写」开始生成
        </div>
        <p v-for="(para, i) in outputParagraphs" :key="i">{{ para }}</p>
        <span class="streaming-cursor" v-if="store.isGenerating">▋</span>
      </div>
      <div class="frame-footer">
        <n-button
          type="primary"
          :loading="store.isGenerating"
          :disabled="store.isGenerating"
          @click="onRegenerate"
        >
          {{ store.isGenerating ? '续写中...' : '重新续写' }}
        </n-button>
        <n-button
          v-if="store.isGenerating"
          type="error"
          @click="store.cancelGeneration"
        >
          取消
        </n-button>
        <n-button
          v-if="store.outputContent && !store.isGenerating"
          type="primary"
          @click="onInsert"
        >
          插入正文
        </n-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
import { NButton } from 'naive-ui'
import { useCreationStore } from '@/stores/creation'
import { useWritingStore } from '@/stores/writing'

const store = useCreationStore()
const writingStore = useWritingStore()
// Task 20: 初始值从编辑器内容加载，用户仍可在 textarea 中修改
const userContextText = ref(writingStore.editorContent || '')

// ===== 上下分框可调节 =====
const panelRef = ref<HTMLElement | null>(null)
const splitRatio = ref(40) // 上框初始占 40%

let dragAbort: AbortController | null = null

function resetDragStyle() {
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
}

function startDrag(e: MouseEvent) {
  e.preventDefault()
  const panel = panelRef.value
  if (!panel) return

  // 终止上一次拖拽（安全兜底）
  dragAbort?.abort()
  dragAbort = new AbortController()

  const onMove = (ev: MouseEvent) => {
    const rect = panel.getBoundingClientRect()
    const offsetY = ev.clientY - rect.top
    const percentage = (offsetY / rect.height) * 100
    splitRatio.value = Math.max(15, Math.min(85, percentage))
  }

  const onUp = () => {
    dragAbort?.abort()
    dragAbort = null
    resetDragStyle()
  }

  document.body.style.cursor = 'row-resize'
  document.body.style.userSelect = 'none'
  document.addEventListener('mousemove', onMove, { signal: dragAbort.signal })
  document.addEventListener('mouseup', onUp, { signal: dragAbort.signal })
}

// OMNI-H0028: 分隔条键盘操作支持(ArrowUp/ArrowDown 调节比例,步长 5%)
function onDividerKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    splitRatio.value = Math.max(15, splitRatio.value - 5)
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    splitRatio.value = Math.min(85, splitRatio.value + 5)
  }
}

onUnmounted(() => {
  dragAbort?.abort()
  dragAbort = null
  resetDragStyle()
})

// ===== 上框：续写上下文（编辑器内容） =====
const contextWordCount = computed(() => {
  return userContextText.value.replace(/\s/g, '').length
})

// ===== 下框：续写输出 =====
const outputParagraphs = computed(() => {
  const text = store.outputContent
  if (!text) return []
  return text.split(/\n{2,}/).filter(p => p.trim())
})

const outputWordCount = computed(() => {
  return (store.outputContent || '').replace(/\s/g, '').length
})

// ===== 操作按钮 =====
function onRegenerate() {
  void store.generateContinue(userContextText.value)
}

function onInsert() {
  store.appendToEditor()
}
</script>

<style scoped>
.continue-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

/* ===== 上框：续写上下文 ===== */
.context-frame {
  display: flex;
  flex-direction: column;
  flex-grow: 0;
  flex-shrink: 0;
  overflow: hidden;
  min-height: 60px;
}

/* ===== 可调节分隔条 ===== */
.frame-divider {
  flex-shrink: 0;
  height: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: row-resize;
  background: var(--bg-base-secondary);
  border-top: 1px solid var(--border-neutral-l1);
  border-bottom: 1px solid var(--border-neutral-l1);
  transition: background var(--duration-fast) var(--ease-out);
}

.frame-divider:hover {
  background: var(--bg-overlay-l2);
}

.frame-divider:focus-visible {
  outline: 2px solid var(--icon-brand);
  outline-offset: -2px;
}

.divider-handle {
  width: 32px;
  height: 2px;
  border-radius: var(--radius-full);
  background: var(--border-neutral-l3);
  transition: background var(--duration-fast) var(--ease-out);
}

.frame-divider:hover .divider-handle {
  background: var(--icon-brand);
}

/* ===== 下框：续写内容 ===== */
.output-frame {
  display: flex;
  flex-direction: column;
  flex: 1;
  overflow: hidden;
  min-height: 60px;
}

/* ===== 通用帧样式 ===== */
.frame-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-8) var(--spacer-16);
  flex-shrink: 0;
}

.frame-title {
  font-family: var(--font-family-default);
  font-size: var(--heading-xs-font-size);
  font-weight: 600;
  color: var(--text-default);
}

.frame-info {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
}

.frame-body {
  flex: 1;
  overflow-y: auto;
  padding: 0 var(--spacer-16) var(--spacer-16);
  /* 字号字体与编辑区一致 */
  font-family: var(--editor-font-family, var(--font-family-serif));
  font-size: var(--editor-font-size, var(--font-size-novel-body));
  line-height: var(--editor-line-height, var(--line-height-novel-body));
  color: var(--text-default);
  text-align: justify;
  scrollbar-width: thin;
  scrollbar-color: var(--border-neutral-l2) transparent;
}

.frame-body::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.frame-body::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
  border-radius: var(--radius-scrollbar-thumb);
  min-height: 40px;
}

.frame-body::-webkit-scrollbar-thumb:hover {
  background: var(--border-neutral-l3);
}

.frame-body p {
  margin-bottom: var(--spacer-16);
  text-indent: 2em;
}

.frame-empty {
  color: var(--text-tertiary);
  font-size: var(--body-sm-font-size);
  text-align: center;
  padding: var(--spacer-24) 0;
  text-indent: 0;
}

.streaming-cursor {
  display: inline-block;
  color: var(--text-brand);
  animation: blink 1s step-end infinite;
}

/* ===== 下框底部按钮 ===== */
.frame-footer {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  padding: var(--spacer-8) var(--spacer-16);
  flex-shrink: 0;
  border-top: 1px solid var(--border-neutral-l1);
}

/* ===== 2K 分辨率字号适配 ===== */
@media (min-width: 1920px) and (min-resolution: 1.5dppx) {
  .frame-title {
    font-size: var(--heading-sm-font-size);
  }
}

.context-textarea {
  width: 100%;
  height: 100%;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  color: var(--text-default);
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  scrollbar-width: thin;
  scrollbar-color: var(--border-neutral-l2) transparent;
}

.context-textarea::placeholder {
  color: var(--text-tertiary);
}

.context-textarea::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.context-textarea::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
  border-radius: var(--radius-scrollbar-thumb);
  min-height: 40px;
}

.context-textarea::-webkit-scrollbar-thumb:hover {
  background: var(--border-neutral-l3);
}
</style>
