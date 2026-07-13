<template>
  <!-- 四层风格指纹升级: 叙事约束指纹折叠编辑区 -->
  <div v-if="styleStore.currentStyle" class="substyle-section">
    <details class="substyle-details">
      <summary class="substyle-summary">
        <span class="substyle-title">叙事约束指纹（克制与留白规则）</span>
        <svg
          class="substyle-arrow"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M6 4l4 4-4 4" />
        </svg>
      </summary>
      <div class="substyle-body">
        <div v-for="field in fields" :key="field.key" class="fingerprint-field">
          <label class="fingerprint-label">{{ field.label }}</label>
          <textarea
            v-model="field.model"
            class="fingerprint-textarea"
            v-auto-resize
            rows="3"
            :placeholder="field.placeholder"
          ></textarea>
        </div>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, watch, onUnmounted } from 'vue'
import vAutoResize from '@/directives/autoResize'
import { useStyleStore } from '@/stores/style'
import type { NarrativeConstraint } from '@/stores/style'

const styleStore = useStyleStore()

/**
 * 确保 currentStyle.narrativeConstraint 已初始化为 5 字段空字符串对象
 * 避免逐字段 v-model 写入时因 narrativeConstraint 为 undefined 而报错
 */
function ensureNarrativeConstraint(): void {
  const style = styleStore.currentStyle
  if (!style) return
  if (!style.narrativeConstraint) {
    const init: NarrativeConstraint = {
      '描写精度边界': '',
      '情感呈现禁区': '',
      '信息释放节制': '',
      '对话沉默规则': '',
      '高潮收束克制': '',
    }
    style.narrativeConstraint = init
  }
}

// 5 个叙事约束字段的双向绑定 computed
// get 读取 styleStore.currentStyle.narrativeConstraint 对应字段
// set 时若 narrativeConstraint 不存在则初始化为 5 字段空字符串对象
const precisionModel = computed<string>({
  get: () => styleStore.currentStyle?.narrativeConstraint?.['描写精度边界'] ?? '',
  set: (v) => {
    ensureNarrativeConstraint()
    if (styleStore.currentStyle?.narrativeConstraint) {
      styleStore.currentStyle.narrativeConstraint['描写精度边界'] = v
    }
  },
})
const emotionModel = computed<string>({
  get: () => styleStore.currentStyle?.narrativeConstraint?.['情感呈现禁区'] ?? '',
  set: (v) => {
    ensureNarrativeConstraint()
    if (styleStore.currentStyle?.narrativeConstraint) {
      styleStore.currentStyle.narrativeConstraint['情感呈现禁区'] = v
    }
  },
})
const infoModel = computed<string>({
  get: () => styleStore.currentStyle?.narrativeConstraint?.['信息释放节制'] ?? '',
  set: (v) => {
    ensureNarrativeConstraint()
    if (styleStore.currentStyle?.narrativeConstraint) {
      styleStore.currentStyle.narrativeConstraint['信息释放节制'] = v
    }
  },
})
const dialogueModel = computed<string>({
  get: () => styleStore.currentStyle?.narrativeConstraint?.['对话沉默规则'] ?? '',
  set: (v) => {
    ensureNarrativeConstraint()
    if (styleStore.currentStyle?.narrativeConstraint) {
      styleStore.currentStyle.narrativeConstraint['对话沉默规则'] = v
    }
  },
})
const climaxModel = computed<string>({
  get: () => styleStore.currentStyle?.narrativeConstraint?.['高潮收束克制'] ?? '',
  set: (v) => {
    ensureNarrativeConstraint()
    if (styleStore.currentStyle?.narrativeConstraint) {
      styleStore.currentStyle.narrativeConstraint['高潮收束克制'] = v
    }
  },
})

// 字段配置: label / placeholder / 对应的 computed model
// 使用 reactive 包裹使 v-model 能正确解包 model ref(ref 嵌套在 reactive 对象中自动解包)
const fields = reactive([
  {
    key: '描写精度边界',
    label: '描写精度边界',
    placeholder: "描述作者在什么场景使用高精度描写，在什么场景使用低精度描写。重点指出被刻意避免的描写类型。如不适用，填写'不适用'。",
    model: precisionModel,
  },
  {
    key: '情感呈现禁区',
    label: '情感呈现禁区',
    placeholder: "描述角色情绪强烈时作者的呈现方式（内心独白/外部行为/对话/环境）。重点指出被刻意压抑的情感类型。如不适用，填写'不适用'。",
    model: emotionModel,
  },
  {
    key: '信息释放节制',
    label: '信息释放节制',
    placeholder: "描述作者在何处密集释放信息，在何处刻意留白。重点指出被刻意延迟或省略的信息类型。如不适用，填写'不适用'。",
    model: infoModel,
  },
  {
    key: '对话沉默规则',
    label: '对话沉默规则',
    placeholder: "描述对白长度、密度及沉默的作用。重点指出对话中的沉默、中断或答非所问。如不适用，填写'不适用'。",
    model: dialogueModel,
  },
  {
    key: '高潮收束克制',
    label: '高潮收束克制',
    placeholder: "描述场景/故事高潮如何处理，结局倾向（闭合升华/平静悬置）。重点指出被刻意避免的收束方式。如不适用，填写'不适用'。",
    model: climaxModel,
  },
])

// 防抖 600ms 持久化,复用 styleStore.saveStyleCard(内部已捕获错误并提示)
let saveTimer: number | undefined
function scheduleSave(): void {
  const style = styleStore.currentStyle
  if (!style) return
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    void styleStore.saveStyleCard(style)
  }, 600)
}

// 监听 5 个字段变化,防抖 600ms 后保存(与 StructuralStyleEditor 节奏一致)
watch([precisionModel, emotionModel, infoModel, dialogueModel, climaxModel], () => {
  scheduleSave()
})

onUnmounted(() => {
  window.clearTimeout(saveTimer)
})
</script>

<style scoped>
.substyle-section {
  flex-shrink: 0;
  border-bottom: 1px solid var(--border-neutral-l1);
  background: var(--bg-base-default);
}

.substyle-details {
  padding: 0 var(--spacer-8);
  display: grid;
  grid-template-rows: auto 0fr;
  transition: grid-template-rows var(--duration-normal) var(--ease-out);
}

.substyle-details[open] {
  grid-template-rows: auto 1fr;
}

.substyle-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-8) 0;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.substyle-summary::-webkit-details-marker {
  display: none;
}

.substyle-title {
  font-family: var(--font-family-default);
  font-size: var(--body-sm-strong-font-size);
  font-weight: 600;
  color: var(--text-default);
  letter-spacing: 0.2px;
}

.substyle-arrow {
  width: 14px;
  height: 14px;
  color: var(--text-secondary);
  transition: transform var(--duration-fast) var(--ease-out);
  flex-shrink: 0;
}

.substyle-details[open] .substyle-arrow {
  transform: rotate(90deg);
}

.substyle-body {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
  padding-bottom: var(--spacer-8);
  min-height: 0;
  overflow: hidden;
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.substyle-details[open] .substyle-body {
  opacity: 1;
  transform: translateY(0);
}

.fingerprint-field {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-2);
}

.fingerprint-label {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  color: var(--text-secondary);
}

.fingerprint-textarea {
  width: 100%;
  min-height: 2lh;
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  padding: var(--spacer-4) var(--spacer-8);
  color: var(--text-default);
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  line-height: var(--body-sm-line-height);
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}

.fingerprint-textarea:focus {
  border-color: var(--border-brand);
}

.fingerprint-textarea::placeholder {
  color: var(--text-tertiary);
}
</style>
