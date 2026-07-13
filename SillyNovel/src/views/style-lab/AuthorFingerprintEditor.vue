<template>
  <!-- 三层风格指纹升级: 作者思想指纹折叠编辑区 -->
  <div v-if="styleStore.currentStyle" class="substyle-section">
    <details class="substyle-details">
      <summary class="substyle-summary">
        <span class="substyle-title">作者思想指纹</span>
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
        <div v-for="group in authorFields" :key="group.key" class="substyle-group">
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
              :value="getVal(group.key, child.key, child.transform)"
              class="fingerprint-textarea"
              rows="2"
              :placeholder="child.placeholder"
              v-auto-resize
              @input="setVal(group.key, child.key, ($event.target as HTMLTextAreaElement).value, child.transform)"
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
import type { AuthorFingerprint } from '@/stores/style'

const styleStore = useStyleStore()

interface ChildField {
  key: string
  type?: 'text' | 'number'
  transform?: 'array'
  min?: number
  max?: number
  placeholder?: string
}
interface FieldGroup {
  key: string
  children: ChildField[]
}

// 字段配置: 与 AuthorFingerprint 类型定义的中文键一一对应
const authorFields: FieldGroup[] = [
  {
    key: '核心母题',
    children: [
      { key: '主题词', transform: 'array', placeholder: '用逗号分隔，如：孤独, 流浪, 归属' },
      { key: '角色困境' },
      { key: '核心冲突' },
      { key: '结局模式' },
    ],
  },
  {
    key: '叙事站立位置',
    children: [
      { key: '距离' },
      { key: '情感态度' },
      { key: '叙述声音' },
    ],
  },
  {
    key: '留白位置与类型',
    children: [
      { key: '留白位置' },
      { key: '留白深度', type: 'number', min: 1, max: 5, placeholder: '1-5' },
      { key: '留白技巧' },
    ],
  },
  {
    key: '对真相的态度',
    children: [
      { key: '是否相信绝对真相' },
      { key: '真相本质' },
      { key: '角色认知模式' },
    ],
  },
]

// 将中文键嵌套可选对象统一视为可索引字典,简化动态读写
type StyleMap = Record<string, Record<string, string | number | string[] | undefined>>
function asMap(style: AuthorFingerprint | undefined): StyleMap {
  return (style ?? {}) as unknown as StyleMap
}

function getVal(parent: string, child: string, transform?: 'array'): string {
  const v = asMap(styleStore.currentStyle?.authorFingerprint)[parent]?.[child]
  if (transform === 'array') {
    return Array.isArray(v) ? v.join(',') : ''
  }
  return v == null ? '' : String(v)
}

function setVal(parent: string, child: string, value: string, transform?: 'array'): void {
  const style = styleStore.currentStyle
  if (!style) return
  if (!style.authorFingerprint) style.authorFingerprint = {}
  const map = asMap(style.authorFingerprint)
  if (!map[parent]) map[parent] = {}
  map[parent][child] = transform === 'array'
    ? value.split(/[,，]/).map(s => s.trim()).filter(Boolean)
    : value
  scheduleSave()
}

function getNum(parent: string, child: string): number | null {
  const v = asMap(styleStore.currentStyle?.authorFingerprint)[parent]?.[child]
  return typeof v === 'number' ? v : null
}

function setNum(parent: string, child: string, value: number | null): void {
  const style = styleStore.currentStyle
  if (!style) return
  if (!style.authorFingerprint) style.authorFingerprint = {}
  const map = asMap(style.authorFingerprint)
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
  min-width: var(--min-width-label);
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
