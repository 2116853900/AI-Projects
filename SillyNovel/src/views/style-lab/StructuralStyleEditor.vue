<template>
  <!-- 三层风格指纹升级: 结构性子风格折叠编辑区 -->
  <div v-if="styleStore.currentStyle" class="substyle-section">
    <details class="substyle-details">
      <summary class="substyle-summary">
        <span class="substyle-title">结构性子风格</span>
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
        <div v-for="group in structuralFields" :key="group.key" class="substyle-group">
          <div class="substyle-group-title">{{ group.key }}</div>
          <div
            v-for="child in group.children"
            :key="child.key"
            class="substyle-field"
          >
            <label class="substyle-label">{{ child.key }}</label>
            <n-input-number
              v-if="child.type === 'number'"
              :value="getNum(group.key, child.key)"
              :min="child.min"
              :max="child.max"
              size="small"
              :placeholder="child.placeholder"
              :style="{ flex: '1 1 auto', minWidth: '0' }"
              @update:value="setNum(group.key, child.key, $event)"
            />
            <textarea
              v-else
              :value="getVal(group.key, child.key)"
              class="fingerprint-textarea"
              rows="2"
              :placeholder="child.placeholder"
              v-auto-resize
              @input="setVal(group.key, child.key, ($event.target as HTMLTextAreaElement).value)"
            ></textarea>
          </div>
        </div>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted } from 'vue'
import { NInputNumber } from 'naive-ui'
import vAutoResize from '@/directives/autoResize'
import { useStyleStore } from '@/stores/style'
import type { StructuralStyle } from '@/stores/style'

const styleStore = useStyleStore()

interface ChildField {
  key: string
  type?: 'text' | 'number'
  min?: number
  max?: number
  placeholder?: string
}
interface FieldGroup {
  key: string
  children: ChildField[]
}

// 字段配置: 与 StructuralStyle 类型定义的中文键一一对应
const structuralFields: FieldGroup[] = [
  {
    key: '段落模式',
    children: [
      { key: '平均长度' },
      { key: '长短分布' },
      { key: '过渡方式' },
      { key: '视觉节奏' },
    ],
  },
  {
    key: '视角切换频率',
    children: [
      { key: '切换频率' },
      { key: '切换粒度' },
      { key: '切换方式' },
      { key: '主要视角类型' },
    ],
  },
  {
    key: '信息释放密度',
    children: [
      { key: '密度级别' },
      { key: '信息类型分布' },
      { key: '释放模式' },
      { key: '重复容忍度' },
    ],
  },
  {
    key: '悬念钩子位置',
    children: [
      { key: '安放位置' },
      { key: '钩子类型' },
      { key: '回收时机' },
      { key: '钩子强度', type: 'number', min: 1, max: 5, placeholder: '数值' },
    ],
  },
  {
    key: '对话叙述比例',
    children: [
      { key: '对白占比' },
      { key: '叙述作用' },
      { key: '独白使用' },
    ],
  },
  {
    key: '修辞手法偏好',
    children: [
      { key: '主要修辞' },
      { key: '避免修辞' },
      { key: '比喻领域' },
    ],
  },
  {
    key: '时间处理方式',
    children: [
      { key: '主要时序' },
      { key: '倒叙技巧' },
      { key: '时间标记' },
      { key: '时长处理' },
    ],
  },
  {
    key: '环境描写功能',
    children: [
      { key: '主要功能' },
      { key: '细节密度' },
      { key: '感官侧重' },
    ],
  },
]

// 将中文键嵌套可选对象统一视为可索引字典,简化动态读写
type StyleMap = Record<string, Record<string, string | number | undefined>>
function asMap(style: StructuralStyle | undefined): StyleMap {
  return (style ?? {}) as unknown as StyleMap
}

function getVal(parent: string, child: string): string {
  const v = asMap(styleStore.currentStyle?.structuralStyle)[parent]?.[child]
  return v == null ? '' : String(v)
}

function setVal(parent: string, child: string, value: string): void {
  const style = styleStore.currentStyle
  if (!style) return
  if (!style.structuralStyle) style.structuralStyle = {}
  const map = asMap(style.structuralStyle)
  if (!map[parent]) map[parent] = {}
  map[parent][child] = value
  scheduleSave()
}

function getNum(parent: string, child: string): number | null {
  const v = asMap(styleStore.currentStyle?.structuralStyle)[parent]?.[child]
  return typeof v === 'number' ? v : null
}

function setNum(parent: string, child: string, value: number | null): void {
  const style = styleStore.currentStyle
  if (!style) return
  if (!style.structuralStyle) style.structuralStyle = {}
  const map = asMap(style.structuralStyle)
  if (!map[parent]) map[parent] = {}
  map[parent][child] = value ?? undefined
  scheduleSave()
}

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
  transition: transform 0.2s ease;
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

.substyle-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

.substyle-group-title {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 600;
  color: var(--text-secondary);
}

.substyle-field {
  display: flex;
  align-items: flex-start;
  gap: var(--spacer-6);
}

.substyle-label {
  flex-shrink: 0;
  min-width: 88px;
  padding-top: var(--spacer-4);
  white-space: nowrap;
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  color: var(--text-secondary);
}

.fingerprint-textarea {
  flex: 1 1 auto;
  min-width: 0;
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
