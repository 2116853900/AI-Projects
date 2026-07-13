<template>
  <div class="font-settings-popover">
    <!-- 预设主题：一次性应用所有三项设置 -->
    <div class="fs-section">
      <div class="fs-label">预设主题</div>
      <div class="fs-presets">
        <button
          v-for="preset in presets"
          :key="preset.name"
          type="button"
          class="fs-preset-btn"
          :class="{ active: currentPresetName === preset.name }"
          :title="preset.name"
          @click="applyPreset(preset)"
        >
          {{ preset.name }}
        </button>
      </div>
    </div>

    <!-- 字号滑块 -->
    <div class="fs-section">
      <div class="fs-row">
        <span class="fs-label">字号</span>
        <span class="fs-value">{{ fontFamilyState.fontSize }}px</span>
      </div>
      <div class="fs-slider-row">
        <NSlider
          :value="fontFamilyState.fontSize"
          :min="10"
          :max="48"
          :step="1"
          :tooltip="false"
          :style="{ flex: 1 }"
          @update:value="onFontSizeChange"
        />
        <NInputNumber
          :value="fontFamilyState.fontSize"
          :min="10"
          :max="48"
          :step="1"
          :show-button="false"
          size="small"
          :style="{ width: '80px' }"
          @update:value="onFontSizeChange"
        />
      </div>
    </div>

    <!-- 字体下拉选择 -->
    <div class="fs-section">
      <div class="fs-label">字体</div>
      <NSelect
        :value="fontFamilyState.fontFamily"
        :options="fontOptions"
        size="small"
        @update:value="onFontFamilyChange"
      />
    </div>

    <!-- 行高单选 -->
    <div class="fs-section">
      <div class="fs-label">行高</div>
      <NRadioGroup
        :value="fontFamilyState.lineHeight"
        @update:value="onLineHeightChange"
      >
        <NRadio :value="1.5">1.5</NRadio>
        <NRadio :value="1.8">1.8</NRadio>
        <NRadio :value="2.0">2.0</NRadio>
      </NRadioGroup>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { NSlider, NInputNumber, NSelect, NRadio, NRadioGroup, type SelectOption } from 'naive-ui'

/**
 * 字体设置浮层（被 n-popover 包裹使用，无需自管理 Teleport）
 * 通过设置 document.documentElement.style 上的 CSS 变量实时生效：
 *   --editor-font-family / --editor-font-size / --editor-line-height
 * 持久化键：sillynovel-editor-preset，存储 JSON { fontFamily, fontSize, lineHeight, presetName }
 */

const STORAGE_KEY = 'sillynovel-editor-preset'

// 字体 CSS font-family 字符串与中文标签映射
// 使用 NaiveUI 的 SelectOption 类型以匹配 NSelect options prop 的 SelectMixedOption[] 期望
const fontOptions: SelectOption[] = [
  { label: '宋体', value: 'SimSun, serif' },
  { label: '黑体', value: 'SimHei, sans-serif' },
  { label: '楷体', value: 'KaiTi, serif' },
  { label: '仿宋', value: 'FangSong, serif' },
]

// 预设主题：一次性设置所有三项值
interface Preset {
  name: string
  fontFamily: string
  fontSize: number
  lineHeight: number
}

const presets: Preset[] = [
  { name: '经典写作', fontFamily: 'SimSun, serif', fontSize: 16, lineHeight: 1.8 },
  { name: '护眼模式', fontFamily: 'KaiTi, serif', fontSize: 18, lineHeight: 2.0 },
  { name: '紧凑审阅', fontFamily: 'SimHei, sans-serif', fontSize: 14, lineHeight: 1.5 },
]

const DEFAULT_PRESET = presets[0]

// 当前生效的设置（reactive，模板直接绑定）
const fontFamilyState = reactive({
  fontFamily: DEFAULT_PRESET.fontFamily,
  fontSize: DEFAULT_PRESET.fontSize,
  lineHeight: DEFAULT_PRESET.lineHeight,
})

// 当前预设名（手动调节任何值后置为 'custom'）
const currentPresetName = ref<string>(DEFAULT_PRESET.name)

// 防抖写入计时器引用
let saveTimer: ReturnType<typeof setTimeout> | null = null

/**
 * 应用设置：实时写入 CSS 变量并防抖持久化
 */
function applySettings(fontFamily: string, fontSize: number, lineHeight: number) {
  document.documentElement.style.setProperty('--editor-font-family', fontFamily)
  document.documentElement.style.setProperty('--editor-font-size', fontSize + 'px')
  document.documentElement.style.setProperty('--editor-line-height', String(lineHeight))
  saveToLocalStorage(fontFamily, fontSize, lineHeight)
}

/**
 * 防抖 200ms 写入 localStorage
 */
function saveToLocalStorage(fontFamily: string, fontSize: number, lineHeight: number) {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const payload = {
      fontFamily,
      fontSize,
      lineHeight,
      presetName: currentPresetName.value,
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // localStorage 写入失败（如配额超限）时静默处理
    }
  }, 200)
}

/**
 * 点击预设按钮：一次性应用所有三项值并记录 presetName
 */
function applyPreset(preset: Preset) {
  fontFamilyState.fontFamily = preset.fontFamily
  fontFamilyState.fontSize = preset.fontSize
  fontFamilyState.lineHeight = preset.lineHeight
  currentPresetName.value = preset.name
  applySettings(preset.fontFamily, preset.fontSize, preset.lineHeight)
}

/**
 * 手动调节字号：presetName 标记为 'custom'
 * NSlider 的 update:value emit 类型为 number | number[]（range 模式为数组），
 * 此处 step=1 单滑块场景下值为 number
 * NInputNumber 在输入清空时会回调 null，此时跳过更新
 */
function onFontSizeChange(val: number | number[] | null) {
  if (val === null) return
  // NSlider 配置 step=1 时回调值为 number，但类型签名包含数组形式，统一取首项
  const size = Array.isArray(val) ? val[0] : val
  if (typeof size !== 'number') return
  fontFamilyState.fontSize = size
  currentPresetName.value = 'custom'
  applySettings(fontFamilyState.fontFamily, size, fontFamilyState.lineHeight)
}

/**
 * 手动调节字体：presetName 标记为 'custom'
 * NSelect 单选模式下 update:value emit 类型为 string | number
 */
function onFontFamilyChange(val: string | number) {
  const family = typeof val === 'number' ? String(val) : val
  fontFamilyState.fontFamily = family
  currentPresetName.value = 'custom'
  applySettings(family, fontFamilyState.fontSize, fontFamilyState.lineHeight)
}

/**
 * 手动调节行高：presetName 标记为 'custom'
 * NRadioGroup 的 update:value emit 类型为 string | number
 */
function onLineHeightChange(val: string | number) {
  const lh = typeof val === 'string' ? parseFloat(val) : val
  if (Number.isNaN(lh)) return
  fontFamilyState.lineHeight = lh
  currentPresetName.value = 'custom'
  applySettings(fontFamilyState.fontFamily, fontFamilyState.fontSize, lh)
}

/**
 * 组件挂载时读取 localStorage 恢复设置；不存在时使用经典写作预设
 */
onMounted(() => {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw) {
    try {
      const saved = JSON.parse(raw) as {
        fontFamily?: string
        fontSize?: number
        lineHeight?: number
        presetName?: string
      }
      if (saved.fontFamily && typeof saved.fontSize === 'number' && typeof saved.lineHeight === 'number') {
        fontFamilyState.fontFamily = saved.fontFamily
        fontFamilyState.fontSize = saved.fontSize
        fontFamilyState.lineHeight = saved.lineHeight
        currentPresetName.value = saved.presetName || 'custom'
        // 同步 CSS 变量（EditorSurface 已在自身 onMounted 中读取过，这里覆盖式重设以保证一致性）
        applySettings(saved.fontFamily, saved.fontSize, saved.lineHeight)
        return
      }
    } catch {
      // JSON 解析失败时回退到默认预设
    }
  }
  // 无保存数据：应用经典写作预设并立即生效
  applyPreset(DEFAULT_PRESET)
})

// 组件卸载时清理防抖定时器，避免在已卸载组件上触发 localStorage 写入
onUnmounted(() => {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
})
</script>

<style scoped>
.font-settings-popover {
  width: 240px;
  padding: var(--spacer-12);
  display: flex;
  flex-direction: column;
  gap: var(--spacer-12);
  font-family: var(--font-family-default);
}

.fs-section {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

.fs-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.fs-slider-row {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}

.fs-label {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
  line-height: var(--body-sm-line-height);
}

.fs-value {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  font-variant-numeric: tabular-nums;
}

.fs-presets {
  display: flex;
  gap: var(--spacer-6);
}

.fs-preset-btn {
  flex: 1;
  padding: var(--spacer-6) var(--spacer-8);
  border-radius: var(--radius-6);
  border: 1px solid var(--border-neutral-l2);
  background: var(--bg-base-tertiary);
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  font-family: var(--font-family-default);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out),
              border-color var(--duration-fast) var(--ease-out);
}

.fs-preset-btn:hover {
  background: var(--bg-overlay-l2);
}

.fs-preset-btn.active {
  border-color: var(--border-brand);
  background: var(--bg-brand-popup);
  color: var(--text-brand);
}
</style>
