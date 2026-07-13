<template>
  <div class="main-body">
    <div class="panel-left scroll-hover">
      <StyleListWrapper @new-style="onNewStyle" />
      <!-- deep-style-engine Task 7: 风格指纹（精准风格指令）编辑区 -->
      <div class="fingerprint-section">
        <div class="fingerprint-header">风格指纹（精准风格指令）</div>
        <div class="analyze-row">
          <textarea
            v-model="analyzeText"
            class="ui-textarea"
            placeholder="粘贴待分析的文本，点击「分析风格」自动填充下方字段..."
            rows="3"
            v-auto-resize
          ></textarea>
          <button
            type="button"
            class="ui-btn-primary analyze-btn"
            :disabled="isAnalyzing"
            @click="handleAnalyzeStyle"
          >
            {{ isAnalyzing ? '分析中...' : '分析风格' }}
          </button>
        </div>
        <!-- Task 12: 从文本生成风格卡按钮 -->
        <div class="generate-row">
          <button
            type="button"
            class="ui-btn-primary generate-btn"
            :disabled="isGenerating"
            @click="handleGenerateFromText"
          >
            {{ isGenerating ? '生成中...' : '从文本生成风格卡' }}
          </button>
        </div>
        <div v-if="styleStore.currentStyle" class="fingerprint-fields">
          <div class="fingerprint-field">
            <label class="fingerprint-label">句式节奏</label>
            <textarea
              v-model="sentenceRhythmModel"
              class="ui-textarea"
              v-auto-resize
              rows="2"
              placeholder="例：短句为主，节奏紧凑..."
            ></textarea>
          </div>
          <div class="fingerprint-field">
            <label class="fingerprint-label">结尾规则</label>
            <textarea
              v-model="endingRuleModel"
              class="ui-textarea"
              v-auto-resize
              rows="2"
              placeholder="例：段落以意象收束，避免总结..."
            ></textarea>
          </div>
          <div class="fingerprint-field">
            <label class="fingerprint-label">对白风格</label>
            <textarea
              v-model="dialogueStyleModel"
              class="ui-textarea"
              v-auto-resize
              rows="2"
              placeholder="例：对白克制，多用潜台词..."
            ></textarea>
          </div>
          <div class="fingerprint-field">
            <label class="fingerprint-label">留白规则</label>
            <textarea
              v-model="blankRuleModel"
              class="ui-textarea"
              v-auto-resize
              rows="2"
              placeholder="例：关键情绪不直接点明..."
            ></textarea>
          </div>
          <div class="fingerprint-field">
            <label class="fingerprint-label">哲学暴露规则</label>
            <textarea
              v-model="philosophyExposureModel"
              class="ui-textarea"
              v-auto-resize
              rows="2"
              placeholder="例：主题通过意象渗透，禁止说教..."
            ></textarea>
          </div>
          <!-- Task 18: 情感共鸣（第 8 个风格指纹字段）编辑器 -->
          <div class="fingerprint-field">
            <label class="fingerprint-label">情感共鸣</label>
            <textarea
              v-model="emotionalResonanceModel"
              class="ui-textarea"
              v-auto-resize
              rows="2"
              placeholder="例：以孤独感贯穿始终，引发读者对失落的共鸣..."
            ></textarea>
          </div>
          <!-- Task 72: 叙事温度（0-10 数值滑块） -->
          <div class="fingerprint-field">
            <label class="fingerprint-label">
              叙事温度
              <span class="fingerprint-value">{{ narrativeTemperatureModel }}</span>
            </label>
            <input
              type="range"
              class="fingerprint-slider"
              role="slider"
              min="0"
              max="10"
              step="1"
              :value="narrativeTemperatureModel"
              :aria-valuenow="narrativeTemperatureModel"
              :aria-valuetext="`叙事温度 ${narrativeTemperatureModel}`"
              aria-label="叙事温度"
              @input="narrativeTemperatureModel = Number(($event.target as HTMLInputElement).value)"
            />
          </div>
          <!-- Task 72: 技术模式（布尔开关） -->
          <div class="fingerprint-field fingerprint-field-row">
            <label class="fingerprint-label">技术模式</label>
            <button
              type="button"
              class="fingerprint-toggle"
              :class="{ on: technicalModeModel }"
              role="switch"
              :aria-checked="technicalModeModel"
              aria-label="技术模式开关"
              @click="technicalModeModel = !technicalModeModel"
            ></button>
          </div>
          <!-- Task 72: 附加约束（字符串数组，每行一条） -->
          <div class="fingerprint-field">
            <label class="fingerprint-label">附加约束（每行一条）</label>
            <textarea
              v-model="additionalConstraintsModel"
              class="ui-textarea"
              v-auto-resize
              rows="2"
              placeholder="例：避免使用第一人称&#10;不出现现代科技词汇"
            ></textarea>
          </div>
        </div>
        <div v-else class="fingerprint-empty">请先选择或创建一张风格卡</div>
      </div>
      <!-- 三层风格指纹升级: 结构性子风格 / 作者思想指纹 折叠编辑区 -->
      <StructuralStyleEditor />
      <AuthorFingerprintEditor />
      <NarrativeConstraintEditor />
      <ControlsWrapper />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, h, onMounted, onUnmounted, ref, watch } from 'vue'
import { useDialog, useMessage, NInput } from 'naive-ui'
import vAutoResize from '@/directives/autoResize'
import StyleListWrapper from './style-lab/StyleListWrapper.vue'
import ControlsWrapper from './style-lab/ControlsWrapper.vue'
import StructuralStyleEditor from './style-lab/StructuralStyleEditor.vue'
import AuthorFingerprintEditor from './style-lab/AuthorFingerprintEditor.vue'
import { useStyleStore } from '@/stores/style'
import { useWritingStore } from '@/stores/writing'

// NaiveUI 离散 API（无需 Provider 包裹即可在任意位置使用 message/dialog）
const message = useMessage()
const dialog = useDialog()

// 风格卡 store（管理风格卡列表、当前选中卡）
const styleStore = useStyleStore()
// 写作 store（调用续写/仿写/分支生成/采用分支）
const writingStore = useWritingStore()

// RACE-0004: isMounted 守卫，避免组件卸载后 await 回调更新 UI 报错
const isMounted = ref(false)

// deep-style-engine Task 7: 风格指纹分析相关状态
// analyzeText — 用户粘贴的待分析文本；isAnalyzing — 分析按钮 loading 状态
const analyzeText = ref('')
const isAnalyzing = ref(false)

// Task 12: 从文本生成风格卡 loading 状态
const isGenerating = ref(false)

/**
 * 确保 currentStyle.styleFingerprint 已初始化为全空字符串对象
 * 避免逐字段 v-model 写入时因 styleFingerprint 为 undefined 而报错
 */
function ensureFingerprint() {
  const style = styleStore.currentStyle
  if (!style) return
  if (!style.styleFingerprint) {
    style.styleFingerprint = {
      sentenceRhythm: '',
      endingRule: '',
      dialogueStyle: '',
      blankRule: '',
      philosophyExposure: '',
      narrativeTemperature: 5,
      technicalMode: false,
      additionalConstraints: [],
      emotionalResonance: '',
    }
  }
}

// 5 个风格指纹字段的双向绑定 computed（get 读取、set 写回 store.currentStyle.styleFingerprint）
const sentenceRhythmModel = computed<string>({
  get: () => styleStore.currentStyle?.styleFingerprint?.sentenceRhythm ?? '',
  set: (v) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.sentenceRhythm = v
    }
  },
})
const endingRuleModel = computed<string>({
  get: () => styleStore.currentStyle?.styleFingerprint?.endingRule ?? '',
  set: (v) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.endingRule = v
    }
  },
})
const dialogueStyleModel = computed<string>({
  get: () => styleStore.currentStyle?.styleFingerprint?.dialogueStyle ?? '',
  set: (v) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.dialogueStyle = v
    }
  },
})
const blankRuleModel = computed<string>({
  get: () => styleStore.currentStyle?.styleFingerprint?.blankRule ?? '',
  set: (v) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.blankRule = v
    }
  },
})
const philosophyExposureModel = computed<string>({
  get: () => styleStore.currentStyle?.styleFingerprint?.philosophyExposure ?? '',
  set: (v) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.philosophyExposure = v
    }
  },
})
// Task 18: 情感共鸣字段双向绑定（第 8 个风格指纹字段）
const emotionalResonanceModel = computed<string>({
  get: () => styleStore.currentStyle?.styleFingerprint?.emotionalResonance ?? '',
  set: (v) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.emotionalResonance = v
    }
  },
})
// Task 72: 叙事温度字段双向绑定（0-10 数值，第 7 个风格指纹字段）
const narrativeTemperatureModel = computed<number>({
  get: () => styleStore.currentStyle?.styleFingerprint?.narrativeTemperature ?? 5,
  set: (v: number) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.narrativeTemperature = v
    }
  },
})
// Task 72: 技术模式字段双向绑定（布尔开关）
const technicalModeModel = computed<boolean>({
  get: () => styleStore.currentStyle?.styleFingerprint?.technicalMode ?? false,
  set: (v: boolean) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.technicalMode = v
    }
  },
})
// Task 72: 附加约束字段双向绑定（字符串数组，每行一条，textarea 以换行符分隔）
const additionalConstraintsModel = computed<string>({
  get: () => (styleStore.currentStyle?.styleFingerprint?.additionalConstraints ?? []).join('\n'),
  set: (v: string) => {
    ensureFingerprint()
    if (styleStore.currentStyle?.styleFingerprint) {
      styleStore.currentStyle.styleFingerprint.additionalConstraints = v.split('\n').map(s => s.trim()).filter(Boolean)
    }
  },
})

/**
 * 分析风格：调用 styleStore.analyzeStyle，将分析结果写入当前风格卡的 styleFingerprint
 * 文本来源优先级：analyzeText 输入框 > 当前风格卡 sampleText
 * 失败时弹出中文错误提示
 */
async function handleAnalyzeStyle() {
  if (isAnalyzing.value) return
  const style = styleStore.currentStyle
  if (!style) {
    message.warning('请先选择一个风格卡')
    return
  }
  const text = analyzeText.value.trim() || style.sampleText.trim()
  if (!text) {
    message.warning('请先粘贴待分析的文本，或在风格卡中填写示例文本')
    return
  }
  isAnalyzing.value = true
  try {
    await styleStore.analyzeStyle(text)
    if (!isMounted.value) return
    message.success('风格分析完成，已填充风格指纹字段')
  } catch (e) {
    if (!isMounted.value) return
    message.error('风格分析失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    if (isMounted.value) {
      isAnalyzing.value = false
    }
  }
}

/**
 * Task 12: 从文本生成风格卡
 * 弹出对话框供用户输入文本和可选名称,确认后调用 store.generateFromText 生成新风格卡
 * 生成成功后 store 会自动刷新列表并选中新生成的风格卡
 */
function handleGenerateFromText() {
  if (isGenerating.value) return
  let textValue = ''
  let nameValue = ''
  dialog.create({
    title: '从文本生成风格卡',
    content: () => h('div', { style: 'display: flex; flex-direction: column; gap: var(--spacer-12);' }, [
      h(NInput, {
        placeholder: '风格卡名称（可选，留空则自动生成）',
        autofocus: true,
        'onUpdate:value': (val: string) => { nameValue = val },
      }),
      h(NInput, {
        type: 'textarea',
        placeholder: '粘贴待分析的文本，将自动生成风格卡...',
        rows: 6,
        'onUpdate:value': (val: string) => { textValue = val },
      }),
    ]),
    positiveText: '生成',
    negativeText: '取消',
    onPositiveClick: () => {
      const text = textValue.trim()
      if (!text) {
        message.warning('请输入待分析的文本')
        return false
      }
      // 关闭对话框后异步生成,避免阻塞 UI
      void generateStyleCardFromText(text, nameValue.trim() || undefined)
    },
  })
}

/**
 * Task 12: 异步调用 store.generateFromText 生成风格卡
 */
async function generateStyleCardFromText(text: string, name?: string) {
  isGenerating.value = true
  try {
    await styleStore.generateFromText(text, name)
    if (!isMounted.value) return
    message.success('风格卡已生成')
  } catch (e) {
    if (!isMounted.value) return
    message.error('生成风格卡失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    if (isMounted.value) {
      isGenerating.value = false
    }
  }
}

// deep-style-engine Task 7: 风格指纹字段防抖持久化
// 监听 9 个字段变化，防抖 800ms 后调用 saveStyleCard 写回 DB（与 ControlsWrapper 滑块保存节奏一致）
// Task 18: 新增 emotionalResonanceModel 加入监听列表
// Task 72: 新增 narrativeTemperatureModel/technicalModeModel/additionalConstraintsModel 加入监听列表
let fingerprintSaveTimer: number | undefined
watch(
  [sentenceRhythmModel, endingRuleModel, dialogueStyleModel, blankRuleModel, philosophyExposureModel, emotionalResonanceModel, narrativeTemperatureModel, technicalModeModel, additionalConstraintsModel],
  () => {
    const style = styleStore.currentStyle
    if (!style || !style.styleFingerprint) return
    window.clearTimeout(fingerprintSaveTimer)
    fingerprintSaveTimer = window.setTimeout(() => {
      void styleStore.saveStyleCard(style).catch((e) => {
        message.error('保存风格指纹失败：' + (e instanceof Error ? e.message : String(e)))
      })
    }, 800)
  },
)

// 当前组件实例（用于在 onMounted 中通过 $el 访问根 DOM 节点，
// 进而 querySelectorAll 定位到子组件内部的按钮并绑定原生点击事件。
// 由于 PanelRightEditor/ControlsWrapper 的模板未转发 @apply/@adopt 等事件，
// 必须通过原生 DOM 监听器实现功能绑定，与 writer/FloatingToolbar.vue 模式一致）
const instance = getCurrentInstance()

// 保留 emit 声明对应的占位（模板中的 @apply 等监听因中间组件不 emit 而无法触发，
// 实际功能由 onMounted 中绑定的原生监听器完成）
defineEmits<{
  'new-style': []
}>()

/**
 * 新建风格卡：创建空卡 → 保存 → 设为当前选中
 */
async function onNewStyle() {
  try {
    const card = await styleStore.createEmptyStyleCard(writingStore.currentProjectId)
    if (!isMounted.value) return
    await styleStore.saveStyleCard(card)
    if (!isMounted.value) return
    // SYNC-0003: 通过 store action 设置 currentStyleId，避免组件直接赋值 store state
    styleStore.setCurrentStyleId(card.id)
    message.success('已创建新风格卡')
  } catch (e) {
    if (!isMounted.value) return
    message.error('创建风格卡失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

/**
 * 处理 ControlsWrapper「生成」按钮派发的 style-generate 事件
 * 调用 writingStore.generateBranches 生成分支
 */
async function handleStyleGenerate() {
  if (writingStore.isGenerating) {
    message.warning('正在生成中，请稍候...')
    return
  }
  const style = styleStore.currentStyle
  const context = style?.sampleText || writingStore.editorContent
  try {
    await writingStore.generateBranches(context)
    if (!isMounted.value) return
    message.success(`已生成 ${writingStore.branches.length} 个分支方向`)
  } catch (e) {
    if (!isMounted.value) return
    message.error('分支生成失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

/**
 * 处理 HistoryItem 点击派发的 history-load 事件
 * 从 localStorage 加载完整历史文本，无缓存时回退到 preview，
 * 并载入编辑器
 */
function handleHistoryLoad(e: Event) {
  const detail = (e as CustomEvent).detail as {
    type: string
    time: string
    label: string
    preview: string
  }
  if (!detail) return
  // 优先从 localStorage 读取完整历史文本
  const storageKey = `silly-history-${detail.label}`
  const fullText = localStorage.getItem(storageKey) || detail.preview
  try {
    writingStore.setEditorContent(fullText)
    message.success(`已加载历史记录：${detail.label}`)
  } catch (err) {
    message.error('加载历史记录失败：' + (err instanceof Error ? err.message : String(err)))
  }
}

/**
 * 处理 StyleCard 删除按钮派发的 style-delete 事件
 * 按风格卡名称查找并调用 styleStore.deleteStyleCard
 */
function handleStyleDelete(e: Event) {
  const detail = (e as CustomEvent).detail as { name: string }
  if (!detail || !detail.name) return
  const card = styleStore.styleCards.find(c => c.name === detail.name)
  if (!card) {
    message.warning('未找到要删除的风格卡')
    return
  }
  dialog.warning({
    title: '确认删除',
    content: `确定要删除风格卡「${card.name}」吗？删除后可在设置页回收站中恢复。`,
    positiveText: '确认删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        await styleStore.deleteStyleCard(card.id)
        message.success(`已删除风格卡「${card.name}」`)
      } catch (err) {
        message.error('删除失败')
      }
    }
  })
}

// 缓存监听器相关 DOM 引用，供 onUnmounted 移除监听器使用，避免内存泄漏
let newBtnRef: HTMLButtonElement | null = null
let rootElRef: HTMLElement | null = null

onMounted(async () => {
  isMounted.value = true
  // 首次进入风格实验室时显示引导提示
  const guideKey = 'silly-guide-style-lab'
  if (!localStorage.getItem(guideKey)) {
    message.info('提示：在此调整风格参数和风格指纹，创作模块将自动应用所选风格卡')
    localStorage.setItem(guideKey, '1')
  }

  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  rootElRef = rootEl

  // 1. 新建风格卡按钮（.btn-new-style，位于 StyleListWrapper 内的 BtnNewStyle）
  const newBtn = rootEl.querySelector<HTMLButtonElement>('.btn-new-style')
  newBtnRef = newBtn
  newBtn?.addEventListener('click', onNewStyle)

  // 2. ControlsWrapper「生成」按钮派发的 style-generate 事件
  rootEl.addEventListener('style-generate', handleStyleGenerate)

  // 3. HistoryItem 点击派发的 history-load 事件
  rootEl.addEventListener('history-load', handleHistoryLoad)

  // 4. StyleCard 删除按钮派发的 style-delete 事件
  rootEl.addEventListener('style-delete', handleStyleDelete as EventListener)
})

// 项目切换时刷新风格卡列表并重置激活状态（与 character/worldbook 视图对称）
watch(() => writingStore.currentProjectId, (newId) => {
  if (newId) {
    styleStore.loadStyleCards(newId)
    styleStore.deactivateCurrentStyle()
  }
}, { immediate: true })

onUnmounted(() => {
  isMounted.value = false
  window.clearTimeout(fingerprintSaveTimer)
  // 移除 onMounted 中绑定的原生事件监听器，避免组件卸载后内存泄漏
  newBtnRef?.removeEventListener('click', onNewStyle)

  if (rootElRef) {
    rootElRef.removeEventListener('style-generate', handleStyleGenerate)
    rootElRef.removeEventListener('history-load', handleHistoryLoad)
    rootElRef.removeEventListener('style-delete', handleStyleDelete as EventListener)
  }
})
</script>

<style scoped>
.main-body {
  display: block;
  height: 100%;
  overflow: hidden;
}

.panel-left {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-default);
  overflow-x: hidden;
  overflow-y: auto;
}

/* deep-style-engine Task 7: 风格指纹编辑区 */
.fingerprint-section {
  flex-shrink: 0;
  border-bottom: 1px solid var(--border-neutral-l1);
  padding: var(--spacer-8);
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  max-height: 50%;
  overflow-y: auto;
}

.fingerprint-header {
  font-family: var(--font-family-default);
  font-size: var(--body-sm-strong-font-size);
  font-weight: 600;
  color: var(--text-default);
  letter-spacing: 0.2px;
}

.analyze-row {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

/* 附加类仅保留共享类未覆盖的特殊样式（align-self 防止在 flex 列中拉伸） */
.analyze-btn {
  align-self: flex-start;
}

/* Task 12: 从文本生成风格卡按钮容器 */
.generate-row {
  display: flex;
  flex-direction: column;
}

.generate-btn {
  align-self: flex-start;
}

.fingerprint-fields {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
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

.fingerprint-empty {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  padding: var(--spacer-4) 0;
}

/* Task 72: 叙事温度滑块样式 */
.fingerprint-slider {
  -webkit-appearance: none;
  appearance: none;
  flex: 1;
  height: 3px;
  background: var(--border-neutral-l2);
  border-radius: var(--radius-full);
  outline: none;
  cursor: pointer;
}

.fingerprint-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  background: var(--bg-brand);
  border: 2px solid var(--bg-base-default);
  box-shadow: 0 0 0 1px var(--bg-brand);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-out);
}

.fingerprint-slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
}

.fingerprint-slider::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  background: var(--bg-brand);
  border: 2px solid var(--bg-base-default);
  box-shadow: 0 0 0 1px var(--bg-brand);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-out);
}

.fingerprint-slider::-moz-range-thumb:hover {
  transform: scale(1.2);
}

.fingerprint-slider::-moz-range-track {
  height: 3px;
  background: var(--border-neutral-l2);
  border-radius: var(--radius-full);
}

/* Task 72: 叙事温度数值显示 */
.fingerprint-value {
  margin-left: var(--spacer-6);
  font-family: var(--font-family-mono);
  font-size: var(--body-xs-font-size);
  color: var(--text-brand);
  font-weight: 500;
}

/* Task 72: 技术模式开关行布局（label 与 toggle 水平排列） */
.fingerprint-field-row {
  flex-direction: row;
  align-items: center;
  gap: var(--spacer-8);
}

/* Task 72: 技术模式开关样式（与 CtrlToggle 视觉一致） */
.fingerprint-toggle {
  width: 28px;
  height: 16px;
  background: var(--border-neutral-l2);
  border-radius: var(--radius-full);
  position: relative;
  cursor: pointer;
  transition: background var(--duration-normal) var(--ease-out);
  border: none;
  flex-shrink: 0;
  padding: 0;
}

.fingerprint-toggle.on {
  background: var(--bg-brand);
}

.fingerprint-toggle::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  background: var(--text-default);
  transition: transform var(--duration-normal) var(--ease-out), background var(--duration-normal) var(--ease-out);
}

.fingerprint-toggle.on::after {
  transform: translateX(12px);
  background: var(--text-onbrand);
}
</style>
