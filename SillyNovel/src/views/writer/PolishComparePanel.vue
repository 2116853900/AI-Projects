<template>
  <!--
    C12: 仿写对比面板
    由于本组件通过 createApp 独立挂载到 document.body（不在主应用 NaiveProvider 内），
    需自行包裹 NConfigProvider 并使用 darkTheme，以确保 Naive UI 组件主题与全局暗色 UI 一致。
  -->
  <NConfigProvider :theme="darkTheme" :theme-overrides="themeOverrides">
    <NMessageProvider>
    <NModal
      :show="store.polishCompareVisible"
      preset="card"
      title="仿写对比"
      style="width: 900px; max-width: 90vw;"
      :bordered="false"
      @update:show="handleUpdateShow"
    >
      <!-- 左右并排对比区域 -->
      <div class="polish-compare-body">
        <!-- 左侧：原文（只读，Task 84: 差异高亮） -->
        <div class="compare-column">
          <div class="compare-label">原文</div>
          <div class="compare-content">
            <span
              v-for="(seg, i) in originalDiff"
              :key="'o-' + i"
              :class="'diff-segment diff-' + seg.type"
            >{{ seg.text }}</span>
          </div>
        </div>
        <!-- 右侧：仿写结果（只读，Task 84: 差异高亮） -->
        <div class="compare-column">
          <div class="compare-label">仿写结果</div>
          <div class="compare-content">
            <span
              v-for="(seg, i) in modifiedDiff"
              :key="'m-' + i"
              :class="'diff-segment diff-' + seg.type"
            >{{ seg.text }}</span>
          </div>
        </div>
      </div>
      <!-- 底部按钮：替换原文 / 追加到末尾 / 取消 -->
      <template #footer>
        <div class="polish-compare-footer">
          <NButton type="primary" @click="handleReplace">替换原文</NButton>
          <NButton @click="handleAppend">追加到末尾</NButton>
          <NButton @click="handleCancel">取消</NButton>
        </div>
      </template>
    </NModal>
    </NMessageProvider>
  </NConfigProvider>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  NConfigProvider,
  NModal,
  NButton,
  NMessageProvider,
  useMessage,
  darkTheme,
  type GlobalThemeOverrides,
} from 'naive-ui'
import { useWritingStore } from '@/stores/writing'

// NaiveUI 离散消息 API（用于显示"未选中文本,无法替换"等提示）
const message = useMessage()

// 写作 store（读取仿写对比状态，调用替换/追加/关闭方法）
const store = useWritingStore()

// ============ Task 84: 差异高亮（Diff Highlighting） ============
interface DiffSegment {
  type: 'unchanged' | 'added' | 'removed'
  text: string
}

/**
 * 合并连续的同类型 diff 片段，减少 DOM 节点数量
 */
function mergeSegments(segments: DiffSegment[]): DiffSegment[] {
  if (segments.length === 0) return []
  const result: DiffSegment[] = [{ type: segments[0].type, text: segments[0].text }]
  for (let i = 1; i < segments.length; i++) {
    const last = result[result.length - 1]
    if (last.type === segments[i].type) {
      last.text += segments[i].text
    } else {
      result.push({ type: segments[i].type, text: segments[i].text })
    }
  }
  return result
}

/**
 * 基于 LCS（最长公共子序列）的字符级 diff 算法
 * 对原文和仿写结果进行逐字符比较，生成差异片段
 * 性能保护：文本超过 10000 字符时回退为整体显示
 */
function computeDiff(original: string, modified: string): { original: DiffSegment[]; modified: DiffSegment[] } {
  // 空文本处理
  if (!original && !modified) return { original: [], modified: [] }
  if (!original) return { original: [], modified: [{ type: 'added', text: modified }] }
  if (!modified) return { original: [{ type: 'removed', text: original }], modified: [] }

  // 性能保护：超长文本回退为整体显示（避免 O(m*n) 内存爆炸）
  if (original.length > 10000 || modified.length > 10000) {
    return {
      original: [{ type: 'unchanged', text: original }],
      modified: [{ type: 'unchanged', text: modified }],
    }
  }

  // 使用 Array.from 正确处理 Unicode 字符（如 emoji、组合字符）
  const a = Array.from(original)
  const b = Array.from(modified)
  const m = a.length
  const n = b.length

  // 构建 LCS 动态规划表
  const dp: number[][] = Array(m + 1)
  for (let i = 0; i <= m; i++) {
    dp[i] = new Array(n + 1).fill(0)
  }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1])
      }
    }
  }

  // 回溯构建 diff 片段
  const origSegments: DiffSegment[] = []
  const modSegments: DiffSegment[] = []
  let i = m
  let j = n

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      // 未改变字符
      origSegments.unshift({ type: 'unchanged', text: a[i - 1] })
      modSegments.unshift({ type: 'unchanged', text: b[j - 1] })
      i--
      j--
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      // 仿写结果中新增的字符
      modSegments.unshift({ type: 'added', text: b[j - 1] })
      j--
    } else {
      // 原文中被删除的字符
      origSegments.unshift({ type: 'removed', text: a[i - 1] })
      i--
    }
  }

  return {
    original: mergeSegments(origSegments),
    modified: mergeSegments(modSegments),
  }
}

/** 原文差异片段（removed 标记被删除部分） */
const originalDiff = computed<DiffSegment[]>(() => {
  return computeDiff(store.polishOriginal, store.polishResult).original
})

/** 仿写结果差异片段（added 标记新增部分） */
const modifiedDiff = computed<DiffSegment[]>(() => {
  return computeDiff(store.polishOriginal, store.polishResult).modified
})

/**
 * 从 :root 读取 CSS 自定义属性值
 * 确保 Naive UI 主题与 design tokens 保持同步，避免在 JS 中硬编码颜色值
 */
function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/**
 * Naive UI 主题覆盖（与 NaiveProvider.vue 保持一致）
 * 配合 darkTheme 使用，确保 NModal/NCard/NButton 在暗色背景下正确渲染
 */
const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: cssVar('--bg-brand'),
    primaryColorHover: cssVar('--bg-brand-hover'),
    primaryColorPressed: cssVar('--bg-brand'),
    primaryColorSuppl: cssVar('--bg-brand'),
    textColorBase: cssVar('--text-default'),
    textColor1: cssVar('--text-default'),
    textColor2: cssVar('--text-default'),
    textColor3: cssVar('--text-secondary'),
    textColorDisabled: cssVar('--text-disabled'),
    placeholderColor: cssVar('--text-tertiary'),
    placeholderColorDisabled: cssVar('--text-disabled'),
    iconColor: cssVar('--icon-default'),
    iconColorHover: cssVar('--icon-default-hover'),
    iconColorPressed: cssVar('--icon-default-active'),
    iconColorDisabled: cssVar('--icon-disabled'),
    borderColor: cssVar('--border-neutral-l2'),
    borderRadius: cssVar('--radius-sm'),
    borderRadiusSmall: cssVar('--radius-xs'),
    fontFamily: cssVar('--font-family-default'),
    fontFamilyMono: cssVar('--font-family-mono'),
  },
}

/**
 * C13: 替换原文按钮处理
 * 若 polishRange 为 null（无选中文本），提示"未选中文本,无法替换"
 * 否则调用 store.replacePolishOriginal() 替换 editorContent 中对应范围
 */
function handleReplace() {
  if (!store.polishRange) {
    message.warning('未选中文本，无法替换')
    return
  }
  const success = store.replacePolishOriginal()
  if (success) {
    message.success('已替换原文')
  } else {
    message.error('替换失败，原文范围已失效')
  }
}

/**
 * 追加到末尾按钮处理
 * 调用 store.appendPolishResult() 将仿写结果追加到编辑器末尾（保持原有行为）
 */
function handleAppend() {
  store.appendPolishResult()
  message.success('已追加到末尾')
}

/**
 * 取消按钮处理
 * 关闭面板，不修改编辑器内容
 */
function handleCancel() {
  store.closePolishCompare()
}

/**
 * NModal 显示状态更新处理
 * 点击遮罩或按 ESC 关闭时触发，同步关闭 store 中的面板状态
 */
function handleUpdateShow(show: boolean) {
  if (!show) {
    store.closePolishCompare()
  }
}
</script>

<style scoped>
/* 仿写对比面板 — 左右并排布局 */
.polish-compare-body {
  display: flex;
  gap: var(--spacer-16);
  min-height: 300px;
  max-height: 50vh;
}

/* 单列（原文 / 仿写结果） */
.compare-column {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
  min-width: 0;
}

/* 列标题 */
.compare-label {
  font-size: var(--body-sm-strong-font-size);
  font-weight: var(--body-sm-strong-font-weight);
  color: var(--text-secondary);
}

/* 列内容（只读，可滚动） */
.compare-content {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-12);
  background: var(--bg-base-default);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-6);
  color: var(--text-default);
  font-family: var(--font-family-serif);
  font-size: var(--font-size-novel-body);
  line-height: var(--line-height-novel-body);
  white-space: pre-wrap;
  word-break: break-word;
}

/* Task 84: 差异高亮样式 — 使用 design tokens，无硬编码颜色 */
.diff-segment {
  border-radius: var(--radius-2);
}

/* 新增内容：绿色背景（仿写结果侧） */
.diff-added {
  background: var(--status-success-surface-l1);
  color: var(--status-success-default);
}

/* 删除内容：红色背景 + 删除线（原文侧） */
.diff-removed {
  background: var(--status-error-surface-l1);
  color: var(--status-error-default);
  text-decoration: line-through;
}

/* 未改变内容：默认样式 */
.diff-unchanged {
  /* 无额外样式，继承父元素 */
}

/* 底部按钮区域 */
.polish-compare-footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--spacer-8);
}
</style>
