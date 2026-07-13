<template>
  <!--
    S-04: AI 写作建议面板
    集成在 WriterView 右侧(ContextPanel 底部),提供"分析当前章节"按钮,
    调用 window.silly.ai.analyzeWriting(projectId, chapterId) 获取剧情矛盾与角色偏离建议。
    分析失败时显示淡色提示,不阻断主流程。
  -->
  <div class="writing-suggestions">
    <div class="ws-header">
      <div class="ws-title">AI 写作建议</div>
      <button
        type="button"
        class="ws-analyze-btn"
        :disabled="loading || !canAnalyze"
        @click="runAnalyze"
      >
        {{ loading ? '分析中...' : '分析当前章节' }}
      </button>
    </div>

    <!-- 空状态:未分析且无结果 -->
    <div class="ws-empty" v-if="!loading && !hasResults && !errorMsg">
      点击上方按钮分析当前章节
    </div>

    <!-- 分析中:loading 提示 -->
    <div class="ws-loading" v-if="loading">
      <span class="ws-spinner"></span>
      <span>正在分析章节内容...</span>
    </div>

    <!-- 失败提示:淡色,不阻断主流程 -->
    <div class="ws-error" v-if="!loading && errorMsg && !hasResults">
      分析暂时不可用
    </div>

    <!-- 结果区:仅在有结果时展示 -->
    <!--
      Task 85: 虚拟滚动说明
      AI 写作建议面板的 conflicts 和 deviations 列表预期条目数 <20（LLM 分析单章节
      产生的矛盾/偏离建议数量有限），无需虚拟滚动。为防止 API 异常返回大量数据
      导致渲染卡顿，对展示条目数做上限截断（最多显示 50 条），超出部分不渲染。
      如未来需支持无限列表，可引入 vue-virtual-scroller 或自实现虚拟滚动。
    -->
    <div class="ws-results" v-if="hasResults">
      <!-- 剧情矛盾组 -->
      <section class="ws-group" v-if="conflicts.length">
        <div class="ws-group-title">剧情矛盾 ({{ conflicts.length }})</div>
        <ul class="ws-list">
          <li class="ws-item" v-for="(c, i) in displayConflicts" :key="'c-' + i">
            <div class="ws-item-desc">{{ c.description || '未提供描述' }}</div>
            <blockquote class="ws-quote" v-if="c.location">{{ c.location }}</blockquote>
          </li>
        </ul>
      </section>

      <!-- 角色偏离组 -->
      <section class="ws-group" v-if="deviations.length">
        <div class="ws-group-title">角色偏离 ({{ deviations.length }})</div>
        <ul class="ws-list">
          <li class="ws-item" v-for="(d, i) in displayDeviations" :key="'d-' + i">
            <div class="ws-item-name">{{ d.characterName || '未命名角色' }}</div>
            <div class="ws-compare">
              <div class="ws-compare-row">
                <span class="ws-compare-label">预期</span>
                <span class="ws-compare-val">{{ d.expected || '—' }}</span>
              </div>
              <div class="ws-compare-row">
                <span class="ws-compare-label">实际</span>
                <span class="ws-compare-val">{{ d.actual || '—' }}</span>
              </div>
            </div>
            <blockquote class="ws-quote" v-if="d.location">{{ d.location }}</blockquote>
          </li>
        </ul>
      </section>

      <!-- 无任何建议项时(成功但结果为空) -->
      <div class="ws-empty" v-if="!conflicts.length && !deviations.length">
        未发现明显的剧情矛盾或角色偏离
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { useWritingStore } from '@/stores/writing'

// NaiveUI 离散消息 API(无需 NaiveProvider 包裹即可显示提示)
const message = useMessage()

// 写作 store(读取 currentProjectId / currentChapterId)
const store = useWritingStore()

// ============ 状态 ============
const loading = ref(false)
const errorMsg = ref('')
const conflicts = ref<Array<{ description: string; location: string }>>([])
const deviations = ref<Array<{ characterName: string; expected: string; actual: string; location: string }>>([])

// ============ 计算属性 ============
// 是否已加载出任何结果(成功时 conflicts/deviations 至少为空数组,与未调用区分)
const hasResults = ref(false)

// 是否可分析:需要有 currentProjectId 和 currentChapterId
const canAnalyze = computed(() => !!store.currentProjectId && !!store.currentChapterId)

// Task 85: 展示条目上限截断（最多 50 条），防止 API 异常返回大量数据导致渲染卡顿
// 预期条目数 <20，无需虚拟滚动，截断仅作为防御性保护
const MAX_DISPLAY_ITEMS = 50
const displayConflicts = computed(() => conflicts.value.slice(0, MAX_DISPLAY_ITEMS))
const displayDeviations = computed(() => deviations.value.slice(0, MAX_DISPLAY_ITEMS))

// ============ 方法 ============
/** 触发 AI 写作建议分析 */
async function runAnalyze() {
  if (loading.value) return
  const projectId = store.currentProjectId
  const chapterId = store.currentChapterId
  if (!projectId || !chapterId) {
    message.warning('请先打开一个章节')
    return
  }

  loading.value = true
  errorMsg.value = ''
  // 重置结果(进入 loading 时清空旧结果,避免视觉混淆)
  conflicts.value = []
  deviations.value = []
  hasResults.value = false

  try {
    const res = await window.silly.ai.analyzeWriting(projectId, chapterId)
    if (res.success) {
      conflicts.value = Array.isArray(res.conflicts) ? res.conflicts : []
      deviations.value = Array.isArray(res.deviations) ? res.deviations : []
      hasResults.value = true
      // 成功但无建议项时,友好提示
      if (!conflicts.value.length && !deviations.value.length) {
        message.info('未发现明显的剧情矛盾或角色偏离')
      } else {
        message.success(`分析完成:发现 ${conflicts.value.length} 项矛盾,${deviations.value.length} 项角色偏离`)
      }
    } else {
      // 失败:仅记录,不弹错误 message(淡色提示由模板处理,避免打断写作)
      errorMsg.value = res.error || '分析失败'
      console.warn('[WritingSuggestionsPanel] 分析失败:', errorMsg.value)
    }
  } catch (e) {
    // 异常:仅记录,不阻断主流程
    errorMsg.value = e instanceof Error ? e.message : String(e)
    console.warn('[WritingSuggestionsPanel] 分析异常:', e)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.writing-suggestions {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
  padding: var(--spacer-10) var(--spacer-12);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-4);
  border: 1px solid var(--border-neutral-l1);
}

.ws-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacer-8);
}

.ws-title {
  font-size: var(--body-sm-strong-font-size);
  font-weight: var(--body-sm-strong-font-weight);
  color: var(--text-default);
}

.ws-analyze-btn {
  padding: var(--spacer-4) var(--spacer-10);
  border-radius: var(--radius-btn-pill);
  border: 1px solid var(--border-neutral-l2);
  background: var(--bg-overlay-l2);
  color: var(--text-default);
  font-size: var(--body-xs-font-size);
  font-family: var(--font-family-default);
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--duration-fast) var(--ease-out);
}

.ws-analyze-btn:hover:not(:disabled) {
  background: var(--bg-overlay-l3);
}

.ws-analyze-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 空状态/失败提示:淡色 */
.ws-empty,
.ws-error {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  padding: var(--spacer-6) var(--spacer-4);
  text-align: center;
}

/* loading 行 */
.ws-loading {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  font-size: var(--body-xs-font-size);
  color: var(--text-secondary);
  padding: var(--spacer-6) var(--spacer-4);
}

.ws-spinner {
  width: var(--size-icon-xs);
  height: var(--size-icon-xs);
  border: 2px solid var(--border-neutral-l2);
  border-top-color: var(--bg-brand);
  border-radius: 50%;
  animation: ws-spin 0.8s linear infinite;
}

@keyframes ws-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 结果分组 */
.ws-results {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-10);
}

.ws-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

.ws-group-title {
  font-size: var(--body-xs-font-size);
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.ws-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  margin: 0;
  padding: 0;
}

.ws-item {
  padding: var(--spacer-6) var(--spacer-8);
  background: var(--bg-base-default);
  border-radius: var(--radius-4);
  border: 1px solid var(--border-neutral-l1);
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

.ws-item-desc {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  line-height: var(--body-sm-line-height);
}

.ws-item-name {
  font-size: var(--body-sm-strong-font-size);
  font-weight: var(--body-sm-strong-font-weight);
  color: var(--text-default);
}

/* 角色偏离:预期 vs 实际对比 */
.ws-compare {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-2);
}

.ws-compare-row {
  display: flex;
  align-items: flex-start;
  gap: var(--spacer-6);
  font-size: var(--body-xs-font-size);
}

.ws-compare-label {
  flex-shrink: 0;
  width: var(--spacer-20);
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.ws-compare-val {
  flex: 1;
  color: var(--text-default);
  word-break: break-word;
  line-height: var(--body-sm-line-height);
}

/* 原文引用块 */
.ws-quote {
  margin: 0;
  padding: var(--spacer-4) var(--spacer-8);
  border-left: 2px solid var(--border-neutral-l2);
  background: var(--bg-overlay-l1);
  color: var(--text-secondary);
  font-size: var(--body-xs-font-size);
  font-style: italic;
  line-height: var(--body-sm-line-height);
  word-break: break-word;
  white-space: pre-wrap;
}
</style>
