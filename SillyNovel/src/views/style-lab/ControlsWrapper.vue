<template>
  <div class="controls-wrapper">
    <PanelSectionHeader title="生成控制">
      <template #icon>
        <svg class="section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
        </svg>
      </template>
    </PanelSectionHeader>

    <div class="ctrl-row">
      <CtrlDropdown v-model="selectedStyle" :options="styleOptions" />
    </div>

    <CtrlRowCompact label="长度" :value="lengthDisplay">
      <CtrlSlider :model-value="lengthModel" :min="100" :max="2000" aria-label="生成长度" :aria-value-text="`${lengthModel}字`" @update:model-value="onLengthUpdate" />
    </CtrlRowCompact>
    <CtrlRowCompact label="创造性" :value="creativityDisplay">
      <CtrlSlider :model-value="creativityModel" :min="0" :max="100" aria-label="创造性" :aria-value-text="creativityDisplay" @update:model-value="onCreativityUpdate" />
    </CtrlRowCompact>
    <CtrlRowCompact label="温度" :value="temperatureDisplay">
      <CtrlSlider :model-value="temperatureModel" :min="0" :max="100" aria-label="温度" :aria-value-text="temperatureDisplay" @update:model-value="onTemperatureUpdate" />
    </CtrlRowCompact>
    <!-- Task 73: coherence 改为数值滑块（0-1，显示为 0.00-1.00），与 StyleConfig.coherence: number 类型一致 -->
    <CtrlRowCompact label="连贯" :value="coherenceDisplay">
      <CtrlSlider :model-value="coherenceModel" :min="0" :max="100" aria-label="上下文连贯强度" :aria-value-text="coherenceDisplay" @update:model-value="onCoherenceUpdate" />
    </CtrlRowCompact>

    <div class="ctrl-toggles">
      <CtrlToggle v-model="worldBook" aria-label="Toggle world book" />
      <span class="ctrl-toggle-label">世界书</span>
      <CtrlToggle v-model="characterCard" aria-label="Toggle character card" />
      <span class="ctrl-toggle-label">角色卡</span>
    </div>

    <PanelSectionHeader title="分支探索" branch>
      <template #icon>
        <svg class="section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
          <circle cx="5" cy="12" r="1" />
        </svg>
      </template>
    </PanelSectionHeader>
    <div class="branch-list">
      <BranchCard
        v-for="b in branches"
        :key="b.id"
        :id="b.id"
        :preview="b.preview"
        :match="b.match"
      />
    </div>

    <PanelSectionHeader title="历史记录" history>
      <template #icon>
        <svg class="section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      </template>
    </PanelSectionHeader>
    <div class="history-list">
      <HistoryItem
        v-for="(h, i) in history"
        :key="'history-' + i + '-' + h.label"
        :type="h.type"
        :time="h.time"
        :label="h.label"
        :preview="h.preview"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, getCurrentInstance } from 'vue'
import PanelSectionHeader from './PanelSectionHeader.vue'
import CtrlDropdown from './CtrlDropdown.vue'
import CtrlRowCompact from './CtrlRowCompact.vue'
import CtrlSlider from './CtrlSlider.vue'
import CtrlToggle from './CtrlToggle.vue'
import BranchCard from './BranchCard.vue'
import HistoryItem from './HistoryItem.vue'
import { useStyleStore } from '@/stores/style'
import { useWritingStore } from '@/stores/writing'
import { useSettingsStore } from '@/stores/settings'

// 风格卡 store（提供下拉选项、当前选中风格名称）
const styleStore = useStyleStore()
// 写作 store（提供动态生成的分支列表）
const writingStore = useWritingStore()
// 设置 store（humanityLevel 的真实数据源，writingStore.humanityLevel 为只读 computed）
const settingsStore = useSettingsStore()

/**
 * 风格下拉选项：从 styleStore.styleCards 生成 "名称 — 描述" 格式的字符串数组
 * 模板 CtrlDropdown 的 options 期望 string[]
 */
const styleOptions = computed(() =>
  styleStore.styleCards.map(c => `${c.name} — ${c.description || '风格卡'}`)
)

/**
 * selectedStyle: 双向绑定当前选中风格卡的显示字符串
 * - get: 当前风格卡的 "名称 — 描述" 字符串
 * - set: 用户切换下拉时，从字符串中提取名称并查找对应的风格卡，更新 currentStyleId
 */
const selectedStyle = computed<string>({
  get: () => {
    const s = styleStore.currentStyle
    return s ? `${s.name} — ${s.description || '风格卡'}` : ''
  },
  set: (val: string) => {
    const name = val.split(' — ')[0]
    const card = styleStore.styleCards.find(c => c.name === name)
    if (card) {
      // SYNC-0003: 通过 store action 设置 currentStyleId，避免组件直接赋值 store state
      styleStore.setCurrentStyleId(card.id)
    }
  },
})

const worldBook = ref(styleStore.worldBook)
const characterCard = ref(styleStore.characterCard)

interface BranchEntry {
  id: string
  preview: string
  match: string
}

/**
 * branches: 从 writingStore.branches 映射为 BranchCard 所需的 { id, preview, match } 结构
 * - preview: 取分支内容前 40 字
 * - match: 暂显示"新分支"占位（实际匹配度需后端返回）
 *
 * 分支卡片由 writingStore.branches 动态驱动，采用按钮通过
 * StyleLabView 的事件委托处理（因模板未转发 @adopt 事件）
 */
const branches = computed<BranchEntry[]>(() =>
  writingStore.branches.map((b, i) => ({
    id: String.fromCharCode(65 + i),  // A, B, C...
    preview: b.content.slice(0, 40) + (b.content.length > 40 ? '...' : ''),
    match: '新分支',
  }))
)

interface HistoryEntry {
  type: 'continue' | 'rewrite' | 'transfer'
  time: string
  label: string
  preview: string
}

// 历史记录暂保留静态数据（未来可从持久化历史记录中加载）
const history: HistoryEntry[] = [
  { type: 'continue', time: '14:32', label: '续写 — 第八章 林远调查', preview: '每一个细节都指向同一个方向...' },
  { type: 'rewrite', time: '13:18', label: '仿写 — 转场段落', preview: '夜幕低垂，城市的霓虹灯在雨幕中...' },
  { type: 'transfer', time: '昨天', label: '风格迁移 — 古风雅韵', preview: '夜雨灯残，独倚高楼...' },
  { type: 'continue', time: '昨天', label: '续写 — 第七章 开头', preview: '月光如水，洒在空旷的街道上...' },
  { type: 'rewrite', time: '前天', label: '仿写 — 对话优化', preview: '"你知道这意味着什么吗？"她...' },
]

// 当前组件实例（用于在 onMounted 中通过 $el 访问根 DOM 节点）
const instance = getCurrentInstance()

// 防抖保存风格卡参数的定时器句柄
let paramSaveTimer: number | undefined

/**
 * 更新当前风格卡的某个参数并防抖持久化
 * @param key parameters 中的字段名（length/creativity/temperature）
 * @param value 新值
 */
function updateStyleParam(key: 'length' | 'creativity' | 'temperature', value: number) {
  const style = styleStore.currentStyle
  if (!style) return
  style.parameters[key] = value
  // 防抖保存，避免拖动滑块时频繁写盘
  window.clearTimeout(paramSaveTimer)
  paramSaveTimer = window.setTimeout(() => {
    void styleStore.saveStyleCard(style)
  }, 800)
}

/**
 * Task 14: 三个滑块的 computed 双向绑定
 * - get: 从 store.currentStyle.parameters 读取（creativity/temperature 需 *100 转换为 0-100 整数）
 * - set: 调用 updateStyleParam 更新 store 并防抖保存（creativity/temperature 需 /100 转换回 0-1 浮点）
 * 若 currentStyle 为 null，回退到默认值避免渲染报错
 */
const lengthModel = computed<number>({
  get: () => styleStore.currentStyle?.parameters?.length ?? 500,
  set: (v: number) => updateStyleParam('length', v),
})
const creativityModel = computed<number>({
  get: () => Math.round((styleStore.currentStyle?.parameters?.creativity ?? 0.7) * 100),
  set: (v: number) => updateStyleParam('creativity', v / 100),
})
const temperatureModel = computed<number>({
  get: () => Math.round((styleStore.currentStyle?.parameters?.temperature ?? 0.5) * 100),
  set: (v: number) => updateStyleParam('temperature', v / 100),
})

/**
 * Task 73: coherence 滑块双向绑定（0-100 整数显示，0-1 数值存储）
 * - get: 从 styleStore.coherence 读取（0-1 浮点）*100 转为 0-100 整数
 * - set: 用户拖动滑块时，/100 转换回 0-1 浮点写回 styleStore.coherence
 */
const coherenceModel = computed<number>({
  get: () => Math.round(styleStore.coherence * 100),
  set: (v: number) => { styleStore.coherence = v / 100 },
})

/** Task 14: CtrlRowCompact 的 value 显示文本 computed（响应式跟随 store 变化） */
const lengthDisplay = computed(() => `${lengthModel.value}字`)
const creativityDisplay = computed(() => (creativityModel.value / 100).toFixed(2))
const temperatureDisplay = computed(() => (temperatureModel.value / 100).toFixed(2))
/** Task 73: coherence 显示文本（0.00-1.00） */
const coherenceDisplay = computed(() => (coherenceModel.value / 100).toFixed(2))

/** Task 14: 滑块 @update:model-value 处理函数 — 通过 computed setter 更新 store 并防抖保存 */
function onLengthUpdate(v: number) {
  lengthModel.value = v
}
function onCreativityUpdate(v: number) {
  creativityModel.value = v
}
function onTemperatureUpdate(v: number) {
  temperatureModel.value = v
}
/** Task 73: coherence 滑块更新处理函数 */
function onCoherenceUpdate(v: number) {
  coherenceModel.value = v
}

/**
 * 去AI味强度档位文本映射
 * C19: 新增 'off' 档位映射为"关"
 */
function humanityLabel(level: 'off' | 'light' | 'medium' | 'heavy'): string {
  return level === 'off' ? '关' : level === 'light' ? '轻' : level === 'medium' ? '中' : '重'
}

// 使用 AbortController 统一管理原生 DOM 监听器
const abortController = new AbortController()

onMounted(() => {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return

  // ===== 1. 创建"生成"按钮，绑定到 generateBranches =====
  // 由于模板不可修改，通过原生 DOM 创建按钮并派发 style-generate 事件，
  // 由父级 StyleLabView 监听后调用 writingStore.generateBranches
  const genBtn = document.createElement('button')
  genBtn.type = 'button'
  genBtn.className = 'ctrl-generate-btn'
  genBtn.textContent = '生成'
  genBtn.title = '以当前风格卡为上下文生成分支'
  // 使用 design tokens 设置内联样式（无法写入 <style scoped>）
  genBtn.style.cssText = [
    'display: flex',
    'align-items: center',
    'justify-content: center',
    'font-family: var(--font-family-default)',
    'font-size: var(--body-sm-font-size)',
    'font-weight: 500',
    'line-height: var(--body-sm-line-height)',
    'color: var(--text-onbrand)',
    'background: var(--bg-brand)',
    'padding: var(--spacer-6) var(--spacer-12)',
    'border: none',
    'border-radius: var(--radius-4)',
    'cursor: pointer',
    'margin: var(--spacer-6) 0 var(--spacer-4)',
    'flex-shrink: 0',
    'transition: background var(--duration-fast) var(--ease-out)',
  ].join(';')
  genBtn.addEventListener('mouseenter', () => {
    genBtn.style.background = 'var(--bg-brand-hover)'
  }, { signal: abortController.signal })
  genBtn.addEventListener('mouseleave', () => {
    genBtn.style.background = 'var(--bg-brand)'
  }, { signal: abortController.signal })
  genBtn.addEventListener('click', () => {
    // 派发冒泡事件，由 StyleLabView 接收并调用 generateBranches
    rootEl.dispatchEvent(new CustomEvent('style-generate', { bubbles: true }))
  }, { signal: abortController.signal })
  // 插入到 .ctrl-toggles 之后（分支探索标题之前）
  const togglesEl = rootEl.querySelector<HTMLElement>('.ctrl-toggles')
  if (togglesEl && togglesEl.parentElement) {
    togglesEl.parentElement.insertBefore(genBtn, togglesEl.nextSibling)
  }

  // ===== 2. CtrlSlider 双向绑定 store =====
  // Task 14: 滑块的 :model-value 已绑定到 store computed, @update:model-value 通过 computed setter 更新 store
  // CtrlRowCompact 的 value 也已绑定到 computed, 会响应式更新显示文本
  // 此处不再需要原生 DOM 监听器（原先因模板硬编码 :model-value=500 而需要手动同步 store）

  // ===== 3. CtrlToggle 同步 store =====
  // 通过 watch 将两个本地 ref 的变化同步到 styleStore
  // Task 73: coherence 已改为 CtrlSlider 双向绑定 computed，不再需要本地 ref + watch
  watch(worldBook, (v) => { styleStore.worldBook = v })
  watch(characterCard, (v) => { styleStore.characterCard = v })
  // 初始同步一次
  styleStore.worldBook = worldBook.value
  styleStore.characterCard = characterCard.value

  // ===== 4. 去AI味强度开关（模板中无此控件，通过原生 DOM 创建） =====
  // humanityLevel 为三态（light/medium/heavy），使用循环切换按钮实现
  if (togglesEl) {
    const humanityWrap = document.createElement('div')
    humanityWrap.style.cssText = 'display: flex; align-items: center; gap: var(--spacer-4);'

    const humanityLab = document.createElement('span')
    humanityLab.className = 'ctrl-toggle-label'
    humanityLab.textContent = '去AI味'
    humanityLab.style.cssText = [
      'font-family: var(--font-family-default)',
      'font-size: var(--body-xs-font-size)',
      'font-weight: 400',
      'line-height: var(--body-xs-line-height)',
      'color: var(--text-secondary)',
      'margin-right: var(--spacer-8)',
    ].join(';')

    const humanityBtn = document.createElement('button')
    humanityBtn.type = 'button'
    humanityBtn.className = 'ctrl-humanity-btn'
    humanityBtn.title = '点击切换去AI味强度'
    humanityBtn.textContent = humanityLabel(writingStore.humanityLevel)
    humanityBtn.style.cssText = [
      'font-family: var(--font-family-default)',
      'font-size: var(--body-xs-font-size)',
      'font-weight: 500',
      'line-height: var(--body-xs-line-height)',
      'color: var(--text-brand)',
      'background: transparent',
      'padding: var(--spacer-2) var(--spacer-8)',
      'border: 1px solid var(--border-brand)',
      'border-radius: var(--radius-full)',
      'cursor: pointer',
      'flex-shrink: 0',
      'transition: background var(--duration-fast) var(--ease-out)',
    ].join(';')
    humanityBtn.addEventListener('mouseenter', () => {
      humanityBtn.style.background = 'var(--bg-brand-popup)'
    }, { signal: abortController.signal })
    humanityBtn.addEventListener('mouseleave', () => {
      humanityBtn.style.background = 'transparent'
    }, { signal: abortController.signal })
    humanityBtn.addEventListener('click', () => {
      // C19: 循环包含 'off' 档位:off → light → medium → heavy → off
      // humanityLevel 的真实数据源在 settings store，writingStore.humanityLevel 为只读 computed
      const levels: Array<'off' | 'light' | 'medium' | 'heavy'> = ['off', 'light', 'medium', 'heavy']
      const idx = levels.indexOf(settingsStore.humanityLevel)
      settingsStore.humanityLevel = levels[(idx + 1) % levels.length]
      void settingsStore.saveToIPC()
      humanityBtn.textContent = humanityLabel(settingsStore.humanityLevel)
    }, { signal: abortController.signal })

    humanityWrap.appendChild(humanityLab)
    humanityWrap.appendChild(humanityBtn)
    togglesEl.appendChild(humanityWrap)
  }

  // ===== 5. HistoryItem 点击加载 =====
  // 为每个历史项绑定 click，派发冒泡的 history-load 事件，
  // 由 StyleLabView 监听后加载对应历史记录内容
  const historyItems = rootEl.querySelectorAll<HTMLElement>('.history-item')
  historyItems.forEach((item, idx) => {
    item.style.cursor = 'pointer'
    item.addEventListener('click', () => {
      const h = history[idx]
      if (!h) return
      item.dispatchEvent(new CustomEvent('history-load', {
        detail: { type: h.type, time: h.time, label: h.label, preview: h.preview },
        bubbles: true,
      }))
    }, { signal: abortController.signal })
  })
})

onUnmounted(() => {
  window.clearTimeout(paramSaveTimer)
  abortController.abort()
})
</script>

<style scoped>
.controls-wrapper {
  flex: 1;
  overflow-y: auto;
  padding: 0 var(--spacer-8) var(--spacer-8);
  display: flex;
  flex-direction: column;
}

.ctrl-row {
  margin-bottom: var(--spacer-4);
}

.ctrl-toggles {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-6) 0;
  flex-wrap: wrap;
}

.ctrl-toggle-label {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  line-height: var(--body-xs-line-height);
  color: var(--text-secondary);
  margin-right: var(--spacer-8);
}

.branch-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.controls-wrapper::-webkit-scrollbar {
  width: 5px;
}

.controls-wrapper::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: var(--radius-full);
}

.controls-wrapper:hover::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
}
</style>
