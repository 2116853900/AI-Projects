<template>
  <!--
    Task 6: 风格检测面板
    由 WriterView 工具栏"风格检测"入口触发，以右侧浮动覆盖层形式展示。
    列出当前编辑器内容中违反叙事约束指纹的问题，支持跳转定位、修改、忽略。
  -->
  <Teleport to="body">
    <Transition name="sc-panel">
      <div
        v-if="visible"
        class="sc-panel"
        role="dialog"
        aria-modal="false"
        aria-label="风格检测"
      >
        <!-- 顶部标题栏 -->
        <header class="sc-header">
          <h2 class="sc-title">风格检测</h2>
          <button type="button" class="sc-close" title="关闭" @click="emit('close')">×</button>
        </header>

        <!-- 顶部操作栏：一键忽略全部 + 问题统计 -->
        <div class="sc-toolbar" v-if="issues.length > 0">
          <button
            type="button"
            class="sc-btn sc-btn-text"
            title="忽略全部问题"
            @click="emit('ignore-all')"
          >
            一键忽略全部
          </button>
          <span class="sc-stat">共 {{ issues.length }} 个问题</span>
        </div>

        <!-- 问题列表（可滚动） -->
        <div class="sc-body">
          <!-- 空状态：有风格卡但未发现问题 -->
          <div class="sc-empty" v-if="issues.length === 0 && hasConstraint">
            <div class="sc-empty-icon">✓</div>
            <p class="sc-empty-text">未发现问题</p>
            <p class="sc-empty-hint">当前内容符合叙事约束指纹</p>
          </div>

          <!-- 空状态：未选择含叙事约束的风格卡 -->
          <div class="sc-empty" v-else-if="issues.length === 0 && !hasConstraint">
            <div class="sc-empty-icon">!</div>
            <p class="sc-empty-text">请先选择含叙事约束的风格卡</p>
            <p class="sc-empty-hint">叙事约束指纹为空，无法生成检测规则</p>
          </div>

          <!-- 问题项列表 -->
          <ul class="sc-list" v-else>
            <li
              class="sc-item"
              v-for="issue in issues"
              :key="issue.id"
              :class="'sc-item-' + issue.color"
              @click="emit('scroll-to', issue)"
            >
              <!-- 问题类型标签 + 位置 -->
              <div class="sc-item-head">
                <span class="sc-tag" :class="'sc-tag-' + issue.color">{{ issue.type }}</span>
                <span class="sc-pos">第 {{ issue.paragraph }} 段</span>
              </div>

              <!-- 违反的具体规则 -->
              <div class="sc-rule">{{ issue.rule }}</div>

              <!-- 违规文本片段（截断 50 字） -->
              <div class="sc-segment" v-if="issue.segment">
                <span class="sc-segment-label">违规文本：</span>
                <code class="sc-segment-text">{{ truncate(issue.segment, 50) }}</code>
              </div>

              <!-- 修改建议 -->
              <div class="sc-suggestion" v-if="issue.suggestion">
                <span class="sc-suggestion-label">建议：</span>
                <span class="sc-suggestion-text">{{ issue.suggestion }}</span>
              </div>

              <!-- 操作按钮 -->
              <div class="sc-actions">
                <button
                  type="button"
                  class="sc-btn sc-btn-primary"
                  @click.stop="emit('modify', issue)"
                >
                  修改
                </button>
                <button
                  type="button"
                  class="sc-btn sc-btn-ghost"
                  @click.stop="emit('ignore', issue.id)"
                >
                  忽略
                </button>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import type { StyleIssue } from '@/services/styleChecker'

interface Props {
  visible: boolean
  issues: StyleIssue[]
  /** 是否存在叙事约束（用于区分两种空状态文案） */
  hasConstraint?: boolean
}

withDefaults(defineProps<Props>(), {
  hasConstraint: false,
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'ignore', id: string): void
  (e: 'ignore-all'): void
  (e: 'scroll-to', issue: StyleIssue): void
  (e: 'modify', issue: StyleIssue): void
}>()

/**
 * 截断文本到指定长度，超出部分以省略号表示
 * @param text 原始文本
 * @param len 最大长度
 */
function truncate(text: string, len: number): string {
  if (!text) return ''
  return text.length > len ? text.slice(0, len) + '...' : text
}
</script>

<style scoped>
/* ============ 面板容器（右侧浮动覆盖层） ============ */
.sc-panel {
  position: fixed;
  right: 20px;
  top: 80px;
  width: var(--width-style-check-panel);
  max-width: 92vw;
  max-height: calc(100vh - 120px);
  display: flex;
  flex-direction: column;
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-lg);
  box-shadow: 0 12px 40px var(--bg-overlay-l4);
  overflow: hidden;
  z-index: 1000;
}

/* ============ 顶部标题栏 ============ */
.sc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-12) var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}

.sc-title {
  font-size: var(--heading-sm-font-size);
  font-weight: var(--heading-sm-font-weight);
  color: var(--text-default);
}

.sc-close {
  width: var(--size-icon-md);
  height: var(--size-icon-md);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  font-size: var(--heading-sm-font-size);
  line-height: 1;
  transition: background var(--duration-fast) var(--ease-out);
}

.sc-close:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
}

/* ============ 顶部操作栏 ============ */
.sc-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-8) var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}

.sc-stat {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
}

/* ============ 主体（可滚动） ============ */
.sc-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-12);
  scrollbar-width: thin;
}

.sc-body::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.sc-body::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
  border-radius: var(--radius-scrollbar-thumb);
}

/* ============ 空状态 ============ */
.sc-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--spacer-40) var(--spacer-16);
  text-align: center;
  gap: var(--spacer-8);
}

.sc-empty-icon {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-full);
  background: var(--bg-overlay-l2);
  color: var(--text-secondary);
  font-size: var(--heading-md-font-size);
  font-weight: 600;
}

.sc-empty-text {
  font-size: var(--body-base-font-size);
  color: var(--text-default);
}

.sc-empty-hint {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
}

/* ============ 问题列表 ============ */
.sc-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--spacer-10);
  margin: 0;
  padding: 0;
}

/* ============ 问题项 ============ */
.sc-item {
  padding: var(--spacer-12);
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-left: 3px solid var(--border-neutral-l2);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out),
              border-color var(--duration-fast) var(--ease-out);
}

.sc-item:hover {
  background: var(--bg-overlay-l2);
}

/* 4 色左边框标识 */
.sc-item-blue {
  border-left-color: var(--status-primary-default);
}

.sc-item-red {
  border-left-color: var(--status-error-default);
}

.sc-item-yellow {
  border-left-color: var(--status-alert-default);
}

.sc-item-orange {
  border-left-color: var(--status-warning-default);
}

/* 问题项头部：标签 + 位置 */
.sc-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--spacer-8);
}

/* 问题类型标签（4 色高亮） */
.sc-tag {
  padding: var(--spacer-2) var(--spacer-8);
  border-radius: var(--radius-sm);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  line-height: 1.4;
}

.sc-tag-blue {
  background: var(--status-primary-surface-l2);
  color: var(--status-primary-hover);
}

.sc-tag-red {
  background: var(--status-error-surface-l2);
  color: var(--status-error-hover);
}

.sc-tag-yellow {
  background: var(--status-alert-surface-l2);
  color: var(--status-alert-hover);
}

.sc-tag-orange {
  background: var(--status-warning-surface-l2);
  color: var(--status-warning-hover);
}

.sc-pos {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
}

/* 违反的具体规则 */
.sc-rule {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
  margin-bottom: var(--spacer-8);
  line-height: var(--body-sm-line-height);
}

/* 违规文本片段 */
.sc-segment {
  margin-bottom: var(--spacer-8);
}

.sc-segment-label {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
}

.sc-segment-text {
  display: inline;
  padding: var(--spacer-2) var(--spacer-6);
  background: var(--bg-overlay-l2);
  border-radius: var(--radius-sm);
  font-family: var(--font-family-mono);
  font-size: var(--body-xs-font-size);
  color: var(--text-default);
  word-break: break-all;
}

/* 修改建议 */
.sc-suggestion {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  line-height: var(--body-sm-line-height);
  margin-bottom: var(--spacer-10);
}

.sc-suggestion-label {
  color: var(--text-tertiary);
  font-size: var(--body-xs-font-size);
}

.sc-suggestion-text {
  color: var(--text-default);
}

/* 操作按钮 */
.sc-actions {
  display: flex;
  gap: var(--spacer-8);
}

.sc-btn {
  padding: var(--spacer-4) var(--spacer-12);
  border-radius: var(--radius-btn-pill);
  border: 1px solid var(--border-neutral-l2);
  background: var(--bg-overlay-l2);
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  font-family: var(--font-family-default);
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--duration-fast) var(--ease-out);
}

.sc-btn:hover {
  background: var(--bg-overlay-l3);
}

.sc-btn-primary {
  background: var(--bg-brand);
  color: var(--text-onbrand);
  border-color: transparent;
  font-weight: 500;
}

.sc-btn-primary:hover {
  background: var(--bg-brand-hover);
}

.sc-btn-ghost {
  background: transparent;
}

.sc-btn-text {
  padding: var(--spacer-2) var(--spacer-8);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--body-sm-font-size);
}

.sc-btn-text:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
}

/* ============ 面板进入/离开动画 ============ */
.sc-panel-enter-active,
.sc-panel-leave-active {
  transition: opacity var(--duration-normal) var(--ease-out),
              transform var(--duration-normal) var(--ease-out);
}

.sc-panel-enter-from,
.sc-panel-leave-to {
  opacity: 0;
  transform: translateX(20px);
}
</style>
