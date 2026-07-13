<template>
  <!--
    Task 13: 深度分析面板
    由 WriterView 工具栏"深度分析"入口触发，以浮动覆盖层形式展示。
    提供：范围/模式选择、蒸馏进度条、评估进度条（双维度独立）、结果预览、批量导入、评估触发。
  -->
  <Teleport to="body">
    <div class="da-overlay" v-if="visible">
      <div class="da-panel" ref="panelRef" role="dialog" aria-modal="true" aria-label="深度分析" tabindex="-1">
        <!-- 顶部标题栏 -->
        <header class="da-header">
          <h2 class="da-title">深度分析</h2>
          <button type="button" class="da-close" title="关闭" @click="close">×</button>
        </header>

        <div class="da-body">
          <!-- ============ 成果卡片（深度分析动态分段增强：分析完成摘要） ============ -->
          <section class="da-section da-result-card" v-if="analysisResult && showResultCard">
            <button type="button" class="da-close da-result-card-close" title="关闭" @click="showResultCard = false">×</button>
            <div class="da-result-card-summary">
              本次分析发现
              <strong>{{ analysisResult.characters.length }}</strong> 个角色、
              <strong>{{ analysisResult.worldbookEntries.length }}</strong> 个世界书条目、
              <strong>{{ analysisResult.hasStyle ? 1 : 0 }}</strong> 个风格指纹、
              <strong>{{ analysisResult.presetCount }}</strong> 个预设方案
            </div>
            <!-- 角色标签（点击跳转角色页面） -->
            <div class="da-result-card-chars" v-if="analysisResult.characters.length">
              <button
                type="button"
                class="da-char-tag"
                v-for="(c, i) in analysisResult.characters"
                :key="i"
                :title="c.corePersona || c.name"
                @click="goToCharacters"
              >
                <span class="da-char-tag-name">{{ c.name || '未命名' }}</span>
                <span class="da-char-tag-persona" v-if="c.corePersona"> · {{ summarize(c.corePersona, 20) }}</span>
              </button>
            </div>
            <!-- 世界书条目列表（点击跳转世界书页面） -->
            <ul class="da-wb-list" v-if="analysisResult.worldbookEntries.length">
              <li
                class="da-wb-item"
                v-for="(w, i) in analysisResult.worldbookEntries"
                :key="i"
                @click="goToWorldbook"
              >
                {{ w.title || '未命名' }}
              </li>
            </ul>
          </section>

          <!-- ============ 配置区 ============ -->
          <section class="da-section">
            <div class="da-field">
              <span class="da-label">分析范围</span>
              <div class="da-radio-group">
                <label class="da-radio"><input type="radio" value="full" v-model="range" /> 全文</label>
                <label class="da-radio"><input type="radio" value="selection" v-model="range" /> 当前选中文本</label>
              </div>
            </div>
            <div class="da-field">
              <span class="da-label">提取模式</span>
              <div class="da-radio-group">
                <label class="da-radio"><input type="radio" value="character" v-model="mode" /> 角色</label>
                <label class="da-radio"><input type="radio" value="worldbuilding" v-model="mode" /> 世界书</label>
                <label class="da-radio"><input type="radio" value="style" v-model="mode" /> 风格</label>
                <label class="da-radio"><input type="radio" value="preset" v-model="mode" /> 预设</label>
                <label class="da-radio"><input type="radio" value="all" v-model="mode" /> 全部</label>
              </div>
            </div>
            <div class="da-btn-row">
              <button
                type="button"
                class="da-btn primary"
                :disabled="running"
                @click="showEstimatePanel"
              >
                {{ running ? '分析中...' : '开始深度分析' }}
              </button>
              <button
                type="button"
                class="da-btn"
                v-if="running"
                @click="stopAnalysis"
              >
                停止分析
              </button>
              <button
                type="button"
                class="da-btn"
                v-if="running"
                @click="cancelAnalysis"
              >
                取消
              </button>
            </div>
          </section>

          <!-- ============ 预估面板（深度分析动态分段增强） ============ -->
          <section class="da-section da-estimate" v-if="showEstimate">
            <div class="da-result-header">
              <h3 class="da-result-title">分析预估</h3>
              <span class="da-hint">{{ settingsStore.modelProvider === 'local' ? '本地模型' : '云端模型' }}</span>
            </div>
            <div class="da-style-grid">
              <div class="da-style-field">
                <span class="da-style-key">文本总字数</span>
                <span class="da-style-val">{{ estimateTextLength.toLocaleString() }} 字</span>
              </div>
              <div class="da-style-field">
                <span class="da-style-key">预计分段数</span>
                <span class="da-style-val">{{ estimateSegments }} 段（每段上限 {{ maxSegmentTokens.toLocaleString() }} 字）</span>
              </div>
              <div class="da-style-field">
                <span class="da-style-key">预计耗时</span>
                <span class="da-style-val">{{ estimateTimeText }}</span>
              </div>
              <div class="da-style-field">
                <span class="da-style-key">预计 Token 消耗</span>
                <span class="da-style-val">{{ estimateTokens.toLocaleString() }} tokens</span>
              </div>
            </div>
            <p class="da-hint">中文约 1.5 token/字，每段约耗时 30 秒。角色模式下额外计入对话补全耗时（每角色约 15 秒）。</p>
            <div class="da-btn-row">
              <button type="button" class="da-btn primary" @click="confirmStart">确认开始</button>
              <button type="button" class="da-btn" @click="cancelEstimate">取消</button>
            </div>
          </section>

          <!-- ============ 进度区（蒸馏与评估两个独立维度，不混排） ============ -->
          <section class="da-section" v-if="distillProgress.total > 0 || evalProgress.maxRounds > 0 || stageProgress || isPaused || allModeProgressText || retryingModes.size > 0">
            <!-- 停止提示（用户已中止分析，保留已获取的部分结果） -->
            <div class="da-paused-hint" v-if="isPaused && !running">
              分析已停止，已保留已获取的部分结果
            </div>
            <!-- 重试进行中的取消按钮 -->
            <div class="da-progress" v-if="retryingModes.size > 0">
              <div class="da-progress-label">
                正在重试：{{ Array.from(retryingModes).map(modeLabel).join('、') }}
              </div>
              <button
                type="button"
                class="da-btn small"
                @click="cancelAllRetries"
              >
                取消重试
              </button>
            </div>
            <!-- 'all' 模式并行执行整体进度（4 个模式完成数） -->
            <div class="da-progress" v-if="mode === 'all' && running && allModeProgressText">
              <div class="da-progress-label">{{ allModeProgressText }}</div>
              <div class="da-progress-bar">
                <div class="da-progress-fill" :style="{ width: (completedModes.size / 4 * 100) + '%' }"></div>
              </div>
            </div>
            <!-- 'all' 模式分段级进度条（细粒度，反映 LLM 调用期间的分段推进） -->
            <div class="da-progress" v-if="mode === 'all' && running && allModeSegmentTotal > 0">
              <div class="da-progress-label">分段进度：{{ displaySegmentCompleted }} / {{ allModeSegmentTotal }}</div>
              <div class="da-progress-bar">
                <div class="da-progress-fill" :style="{ width: (displaySegmentCompleted / allModeSegmentTotal * 100) + '%' }"></div>
              </div>
            </div>
            <!-- 'all' 模式 4 个独立进度条（角色/世界书/风格/预设） -->
            <template v-for="m in ALL_MODES" :key="m">
              <div
                class="da-progress da-mode-progress"
                v-if="mode === 'all' && running && (modeProgress[m].total > 0 || modeProgress[m].percent > 0 || failedModes.has(m))"
              >
                <div class="da-progress-label">
                  {{ modeLabel(m) }}
                  <span v-if="failedModes.has(m)" class="da-mode-failed">失败</span>
                  <span v-else-if="modeProgress[m].current >= modeProgress[m].total && modeProgress[m].total > 0" class="da-mode-done">完成</span>
                  <span v-else-if="modeProgress[m].total > 0">{{ modeProgress[m].current }} / {{ modeProgress[m].total }}</span>
                  <span v-else-if="modeProgress[m].message">{{ modeProgress[m].message }}</span>
                </div>
                <div class="da-progress-bar">
                  <div
                    class="da-progress-fill"
                    :class="{ failed: failedModes.has(m) }"
                    :style="{ width: modePercent(m) + '%' }"
                  ></div>
                </div>
              </div>
            </template>
            <!-- 单模式合并进度条（阶段 + 分段） -->
            <div class="da-progress" v-if="mode !== 'all' && (stageProgress || distillProgress.total > 0)">
              <div class="da-progress-label">
                {{ unifiedStageLabel }}
              </div>
              <div class="da-progress-bar">
                <div class="da-progress-fill stage" :style="{ width: unifiedStagePercent + '%' }"></div>
              </div>
            </div>
            <!-- 评估进度条（仅评估模式）：当前轮次/总轮次 + 当前指标 -->
            <div class="da-progress" v-if="evalProgress.maxRounds > 0">
              <div class="da-progress-label">
                评估进度：第 {{ evalProgress.round }} / {{ evalProgress.maxRounds }} 轮
                <span class="da-metric" v-if="metricText">| {{ metricText }}</span>
              </div>
              <div class="da-progress-bar">
                <div class="da-progress-fill eval" :style="{ width: evalPercent + '%' }"></div>
              </div>
            </div>
          </section>

          <!-- ============ 结果预览区 ============ -->
          <section class="da-section" v-if="hasResults">
            <!-- 角色卡列表 -->
            <div class="da-result-block" v-if="characters.length || failedModes.has('character')">
              <div class="da-result-header">
                <h3 class="da-result-title">
                  角色卡
                  <span v-if="failedModes.has('character')" class="da-failed-tag">提取失败</span>
                  <span v-else>（{{ characters.length }}）</span>
                </h3>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="retryingModes.has('character')"
                  @click="retryMode('character')"
                  v-if="failedModes.has('character')"
                >
                  {{ retryingModes.has('character') ? '重试中...' : '重试' }}
                </button>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="importing"
                  @click="importCharacters"
                  v-else
                >
                  批量导入
                </button>
              </div>
              <ul class="da-list" v-if="characters.length">
                <li class="da-item" v-for="(c, i) in characters" :key="c.id || i">
                  <div class="da-item-name">{{ c.name || '未命名' }}</div>
                  <div class="da-item-summary">{{ summarize(c.corePersona) }}</div>
                </li>
              </ul>
            </div>

            <!-- 世界书条目列表 -->
            <div class="da-result-block" v-if="worldbookEntries.length || failedModes.has('worldbuilding')">
              <div class="da-result-header">
                <h3 class="da-result-title">
                  世界书条目
                  <span v-if="failedModes.has('worldbuilding')" class="da-failed-tag">提取失败</span>
                  <span v-else>（{{ worldbookEntries.length }}）</span>
                </h3>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="retryingModes.has('worldbuilding')"
                  @click="retryMode('worldbuilding')"
                  v-if="failedModes.has('worldbuilding')"
                >
                  {{ retryingModes.has('worldbuilding') ? '重试中...' : '重试' }}
                </button>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="importing"
                  @click="importWorldbook"
                  v-else
                >
                  批量导入
                </button>
              </div>
              <ul class="da-list" v-if="worldbookEntries.length">
                <li class="da-item" v-for="(w, i) in worldbookEntries" :key="w.id || i">
                  <div class="da-item-name">{{ w.title || '未命名' }}</div>
                  <div class="da-item-summary">{{ summarize(w.atmosphere) }}</div>
                </li>
              </ul>
            </div>

            <!-- 风格指纹（9 个字段） -->
            <div class="da-result-block" v-if="normalizedStyleFingerprint || failedModes.has('style')">
              <div class="da-result-header">
                <h3 class="da-result-title">
                  风格指纹
                  <span v-if="failedModes.has('style')" class="da-failed-tag">提取失败</span>
                </h3>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="retryingModes.has('style')"
                  @click="retryMode('style')"
                  v-if="failedModes.has('style')"
                >
                  {{ retryingModes.has('style') ? '重试中...' : '重试' }}
                </button>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="importing"
                  @click="importStyle"
                  v-else
                >
                  导入风格卡
                </button>
              </div>
              <div class="da-style-grid" v-if="normalizedStyleFingerprint">
                <div class="da-style-field">
                  <span class="da-style-key">叙事温度</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.narrativeTemperature }}</span>
                </div>
                <div class="da-style-field">
                  <span class="da-style-key">句式节奏</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.sentenceRhythm || '—' }}</span>
                </div>
                <div class="da-style-field">
                  <span class="da-style-key">结尾规则</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.endingRule || '—' }}</span>
                </div>
                <div class="da-style-field">
                  <span class="da-style-key">对话风格</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.dialogueStyle || '—' }}</span>
                </div>
                <div class="da-style-field">
                  <span class="da-style-key">留白规则</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.blankRule || '—' }}</span>
                </div>
                <div class="da-style-field">
                  <span class="da-style-key">哲理暴露</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.philosophyExposure || '—' }}</span>
                </div>
                <div class="da-style-field">
                  <span class="da-style-key">技术模式</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.technicalMode ? '是' : '否' }}</span>
                </div>
                <div class="da-style-field da-style-field-wide">
                  <span class="da-style-key">附加约束</span>
                  <span class="da-style-val">
                    {{ Array.isArray(normalizedStyleFingerprint.additionalConstraints) ? normalizedStyleFingerprint.additionalConstraints.join('；') : (normalizedStyleFingerprint.additionalConstraints || '—') }}
                  </span>
                </div>
                <div class="da-style-field da-style-field-wide">
                  <span class="da-style-key">情感共鸣</span>
                  <span class="da-style-val">{{ normalizedStyleFingerprint.emotionalResonance || '—' }}</span>
                </div>
              </div>
              <!-- 三层风格指纹：结构层与作者层（深度分析保留完整三层） -->
              <div class="da-style-layer" v-if="normalizedStructuralStyle">
                <span class="da-style-key">结构层指纹</span>
                <span class="da-style-val">{{ Object.keys(normalizedStructuralStyle).join('、') }}</span>
              </div>
              <div class="da-style-layer" v-if="normalizedAuthorFingerprint">
                <span class="da-style-key">作者层指纹</span>
                <span class="da-style-val">{{ Object.keys(normalizedAuthorFingerprint).join('、') }}</span>
              </div>
              <!-- 第四层风格指纹：叙事约束指纹（5 字段，空值显示占位符） -->
              <div class="da-style-nc" v-if="normalizedStyleFingerprint">
                <span class="da-style-key">叙事约束指纹</span>
                <div class="da-style-grid">
                  <div class="da-style-field" v-for="(val, key) in normalizedNarrativeConstraint" :key="key">
                    <span class="da-style-key">{{ key }}</span>
                    <span class="da-style-val">{{ val }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 预设方案列表（深度分析提取，与角色卡/世界书/风格并列） -->
            <div class="da-result-block" v-if="presets.length || failedModes.has('preset')">
              <div class="da-result-header">
                <h3 class="da-result-title">
                  预设方案
                  <span v-if="failedModes.has('preset')" class="da-failed-tag">提取失败</span>
                  <span v-else>（{{ presets.length }}）</span>
                </h3>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="retryingModes.has('preset')"
                  @click="retryMode('preset')"
                  v-if="failedModes.has('preset')"
                >
                  {{ retryingModes.has('preset') ? '重试中...' : '重试' }}
                </button>
                <button
                  type="button"
                  class="da-btn small"
                  :disabled="importing"
                  @click="importPresets"
                  v-else
                >
                  批量导入
                </button>
              </div>
              <ul class="da-list" v-if="presets.length">
                <li class="da-item" v-for="(p, i) in presets" :key="p.id || i">
                  <div class="da-item-name">{{ p.name || '未命名预设' }}</div>
                  <div class="da-item-summary">{{ summarize(p.description) }}</div>
                </li>
              </ul>
            </div>
          </section>

          <!-- ============ 评估区 ============ -->
          <section class="da-section">
            <div class="da-result-header">
              <h3 class="da-result-title">自动比对评估</h3>
              <button
                type="button"
                class="da-btn"
                :disabled="evaluating"
                @click="runEvaluate"
              >
                {{ evaluating ? '评估中...' : '运行评估' }}
              </button>
            </div>
            <p class="da-hint">将当前蒸馏结果与黄金标准比对，展示角色字段完整率、深度达标率、世界书 P0/P1/P2 分布与风格指纹完整率。</p>

            <!-- 评估报告 -->
            <div class="da-eval-report" v-if="evalResult">
              <div class="da-eval-summary">
                <span class="da-eval-badge" :class="evalResult.passed ? 'pass' : 'fail'">
                  {{ evalResult.passed ? '已达标' : '未达标' }}
                </span>
                <span class="da-eval-meta">评估轮次：{{ evalResult.rounds }}</span>
              </div>

              <!-- 摘要指标 -->
              <div class="da-eval-metrics-summary" v-if="evalMetrics">
                <div class="da-eval-metric">
                  <span class="da-eval-metric-label">核心完整率</span>
                  <span class="da-eval-metric-val">{{ formatRate(evalMetrics.coreCompleteness) }}</span>
                </div>
                <div class="da-eval-metric">
                  <span class="da-eval-metric-label">核心深度</span>
                  <span class="da-eval-metric-val">{{ formatRate(evalMetrics.coreDepth) }}</span>
                </div>
                <div class="da-eval-metric">
                  <span class="da-eval-metric-label">次要完整率</span>
                  <span class="da-eval-metric-val">{{ formatRate(evalMetrics.minorCompleteness) }}</span>
                </div>
                <div class="da-eval-metric">
                  <span class="da-eval-metric-label">世界书完整率</span>
                  <span class="da-eval-metric-val">{{ formatRate(evalMetrics.wbCompleteness) }}</span>
                </div>
                <div class="da-eval-metric">
                  <span class="da-eval-metric-label">P0/P1/P2</span>
                  <span class="da-eval-metric-val">{{ evalMetrics.p0Count }}/{{ evalMetrics.p1Count }}/{{ evalMetrics.p2Count }}</span>
                </div>
                <div class="da-eval-metric">
                  <span class="da-eval-metric-label">风格完整率</span>
                  <span class="da-eval-metric-val">{{ formatRate(evalMetrics.styleCompleteness) }}</span>
                </div>
              </div>

              <!-- 角色评估明细（区分核心与次要） -->
              <div class="da-eval-chars" v-if="charReports.length">
                <div
                  class="da-eval-char"
                  :class="isCoreChar(c) ? 'core' : 'minor'"
                  v-for="(c, i) in charReports"
                  :key="i"
                >
                  <div class="da-eval-char-name">
                    {{ c.name || '未命名' }}
                    <span class="da-tag">{{ isCoreChar(c) ? '核心' : '次要' }}</span>
                  </div>
                  <div class="da-eval-metrics">
                    字段完整率：{{ formatRate(c.fieldCompleteness ?? c.completeness) }}
                    <span class="da-sep">|</span>
                    深度达标率：{{ formatRate(c.depthAchievement ?? c.depth) }}
                  </div>
                  <div class="da-eval-issues" v-if="collectIssues(c).length">
                    <span class="da-issue" v-for="(iss, j) in collectIssues(c)" :key="j">{{ iss }}</span>
                  </div>
                </div>
              </div>

              <!-- 世界书评估明细 -->
              <div class="da-eval-chars" v-if="wbReports.length">
                <div class="da-eval-char" v-for="(w, i) in wbReports" :key="'wb-'+i">
                  <div class="da-eval-char-name">
                    {{ w.title || '未命名' }}
                    <span class="da-tag" v-if="w.priority">{{ w.priority }}</span>
                  </div>
                  <div class="da-eval-metrics">
                    字段完整率：{{ formatRate(w.fieldCompleteness) }}
                    <span class="da-sep">|</span>
                    {{ w.found ? '已识别' : '未识别' }}
                  </div>
                  <div class="da-eval-issues" v-if="w.missingFields && w.missingFields.length">
                    <span class="da-issue" v-for="(mf, j) in w.missingFields" :key="j">缺:{{ mf }}</span>
                  </div>
                </div>
              </div>

              <!-- 风格评估明细 -->
              <div class="da-eval-chars" v-if="styleReport">
                <div class="da-eval-char">
                  <div class="da-eval-char-name">
                    风格指纹
                    <span class="da-tag">{{ styleReport.hasStructuralStyle ? '三层' : '单层' }}</span>
                  </div>
                  <div class="da-eval-metrics">
                    字段完整率：{{ formatRate(styleReport.fieldCompleteness) }}
                    <span class="da-sep">|</span>
                    结构层：{{ styleReport.hasStructuralStyle ? '有' : '无' }}
                    <span class="da-sep">|</span>
                    作者层：{{ styleReport.hasAuthorFingerprint ? '有' : '无' }}
                  </div>
                  <div class="da-eval-issues" v-if="styleReport.missingFields && styleReport.missingFields.length">
                    <span class="da-issue" v-for="(mf, j) in styleReport.missingFields" :key="j">缺:{{ mf }}</span>
                  </div>
                </div>
              </div>

              <!-- 查看完整差异报告入口 -->
              <button type="button" class="da-btn small" @click="showFullReport = !showFullReport">
                {{ showFullReport ? '收起完整差异报告' : '查看完整差异报告' }}
              </button>
              <pre class="da-full-report" v-if="showFullReport">{{ formatReport(evalResult.report) }}</pre>
            </div>
          </section>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, h, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage, useDialog, NButton } from 'naive-ui'
import { useWritingStore } from '@/stores/writing'
import { useSettingsStore } from '@/stores/settings'
// Task 111: 替换 any 为具体类型，从 electron-main/types 导入业务类型
import type { CharacterCard } from '../../../electron-main/types/character'
import type { WorldbookEntry } from '../../../electron-main/types/worldbook'
import type { StyleFingerprint, StructuralStyle, AuthorFingerprint, NarrativeConstraint, StyleDistillResult } from '../../../electron-main/types/style'
import type { PresetCard, DistillMode, DistillResult } from '../../../electron-main/types/distill'

// NaiveUI 离散消息/对话框 API（无需 NaiveProvider 包裹即可显示提示与弹窗）
const message = useMessage()
const dialog = useDialog()

// 写作 store（读取 editorContent 全文、currentProjectId 用于导入资产归属）
const store = useWritingStore()
// 设置 store（读取 modelProvider 用于动态分段预估）
const settingsStore = useSettingsStore()
// 路由（成果卡片点击跳转角色/世界书页面）
const router = useRouter()

// 编辑器暴露的 API（由 WriterView 通过模板 ref 传入，用于获取选中文本）
interface EditorApi {
  getSelectedText: () => string
}

interface Props {
  visible: boolean
  editorRef?: EditorApi | null
}

const props = withDefaults(defineProps<Props>(), {
  editorRef: null,
})

const emit = defineEmits<{ (e: 'close'): void }>()

// ============ Task 82: 焦点陷阱（Focus Trap） ============
// 模态框可见时锁定焦点在面板内，关闭后恢复焦点到触发元素
const panelRef = ref<HTMLElement | null>(null)
let previouslyFocused: HTMLElement | null = null
let focusTrapHandler: ((e: KeyboardEvent) => void) | null = null

/**
 * 获取面板内所有可聚焦元素
 */
function getFocusableElements(): HTMLElement[] {
  if (!panelRef.value) return []
  const selector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
  return Array.from(panelRef.value.querySelectorAll<HTMLElement>(selector))
    .filter(el => el.offsetParent !== null || el.getClientRects().length > 0)
}

/**
 * Tab/Shift+Tab 焦点循环处理
 */
function handleTabKey(e: KeyboardEvent) {
  if (e.key !== 'Tab') return
  const focusable = getFocusableElements()
  if (focusable.length === 0) {
    e.preventDefault()
    panelRef.value?.focus()
    return
  }
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement as HTMLElement
  if (e.shiftKey) {
    if (active === first || !panelRef.value?.contains(active)) {
      e.preventDefault()
      last.focus()
    }
  } else {
    if (active === last || !panelRef.value?.contains(active)) {
      e.preventDefault()
      first.focus()
    }
  }
}

/**
 * ESC 键关闭面板
 */
function handleEscKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}

// 监听 visible 变化，设置/清理焦点陷阱
watch(() => props.visible, (visible) => {
  if (visible) {
    // 保存当前焦点，面板打开后聚焦到面板
    previouslyFocused = document.activeElement as HTMLElement
    // 等待 DOM 渲染后设置焦点
    nextTick(() => {
      // 优先聚焦关闭按钮，其次面板本身
      const closeBtn = panelRef.value?.querySelector<HTMLElement>('.da-close')
      if (closeBtn) {
        closeBtn.focus()
      } else {
        panelRef.value?.focus()
      }
    })
    // 注册键盘事件监听器
    focusTrapHandler = (e: KeyboardEvent) => {
      handleTabKey(e)
      handleEscKey(e)
    }
    document.addEventListener('keydown', focusTrapHandler)
  } else {
    // 清理键盘事件监听器
    if (focusTrapHandler) {
      document.removeEventListener('keydown', focusTrapHandler)
      focusTrapHandler = null
    }
    // 恢复焦点到触发元素
    if (previouslyFocused) {
      previouslyFocused.focus()
      previouslyFocused = null
    }
  }
})

// ============ 配置状态 ============
// 分析范围：全文 / 当前选中文本
const range = ref<'full' | 'selection'>('full')
// 提取模式：角色 / 世界书 / 风格 / 全部
const mode = ref<'character' | 'worldbuilding' | 'style' | 'preset' | 'all'>('all')

// ============ 进度状态（两个独立维度） ============
// Task 111: 评估指标为动态结构（数值或键值对象），用 EvaluateMetrics 替代 any
type EvaluateMetrics = number | Record<string, unknown> | null
// 蒸馏进度：当前分段 / 总分段
const distillProgress = ref<{ current: number; total: number }>({ current: 0, total: 0 })
// 评估进度：当前轮次 / 总轮次 + 当前指标
const evalProgress = ref<{ round: number; maxRounds: number; metrics: EvaluateMetrics }>({
  round: 0,
  maxRounds: 0,
  metrics: null,
})
// Task 10: 蒸馏阶段进度（角色/世界书/风格）,来自 distill:progress 事件
const stageProgress = ref<{ stage: string; percent: number; message: string } | null>(null)
// 'all' 模式并行执行时，跟踪已完成的模式数量
const completedModes = ref<Set<string>>(new Set())
// 'all' 模式并行执行时，聚合 4 个 Worker 的分段级进度（细分粒度，避免 LLM 调用期间进度条卡住）
const allModeSegmentCompleted = ref(0)
const allModeSegmentTotal = ref(0)
// 'all' 模式下按模式分别记录 total（preset 模式分段数可能与其他模式不同，不能再用 total*4 估算）
const allModeSegmentTotalMap = ref<Record<string, number>>({})
// 'all' 模式并行执行时，4 个模式的独立进度状态
// 每个模式包含分段进度（current/total）和阶段进度（stage/percent/message）
interface ModeProgressState {
  current: number
  total: number
  stage: string
  percent: number
  message: string
}
const ALL_MODES: DistillMode[] = ['character', 'worldbuilding', 'style', 'preset']
function createInitialModeProgress(): ModeProgressState {
  return { current: 0, total: 0, stage: '', percent: 0, message: '' }
}
const modeProgress = ref<Record<DistillMode, ModeProgressState>>({
  character: createInitialModeProgress(),
  worldbuilding: createInitialModeProgress(),
  style: createInitialModeProgress(),
  preset: createInitialModeProgress(),
})
// 'all' 模式下失败的模式集合，用于显示重试按钮
const failedModes = ref<Set<DistillMode>>(new Set())
// 重试中的模式集合（防止重复点击）
const retryingModes = ref<Set<DistillMode>>(new Set())
// 重试模式的独立 AbortController 映射，避免并发重试时互相覆盖模块级 abortController
const retryAbortControllers = ref<Map<DistillMode, AbortController>>(new Map())

// ============ 结果状态 ============
// Task 111: 替换 any 为具体类型
// styleFingerprint 兼容三层结构(StyleDistillResult)与扁平结构(StyleFingerprint,旧格式)
const characters = ref<CharacterCard[]>([])
const worldbookEntries = ref<WorldbookEntry[]>([])
const styleFingerprint = ref<StyleDistillResult | StyleFingerprint | null>(null)
// 预设方案（深度分析提取，与角色卡/世界书/风格并列）
const presets = ref<PresetCard[]>([])

// Task 111: 评估报告类型定义（从主进程 deep.evaluate 返回，结构化字段 + 动态扩展）
interface CharReport {
  name?: string
  role?: string
  isCore?: boolean
  missingFields?: string[]
  weakFields?: string[]
  lowSimilarityFields?: string[]
  completeness?: number
  depth?: number
  [key: string]: unknown
}
interface WbReport {
  title?: string
  priority?: string
  missingFields?: string[]
  completeness?: number
  [key: string]: unknown
}
interface StyleReportData {
  fieldCompleteness?: number
  missingFields?: string[]
  [key: string]: unknown
}
interface CharEvalSummary {
  charReports?: CharReport[]
  avgCoreCompleteness?: number
  avgCoreDepth?: number
  avgMinorCompleteness?: number
  [key: string]: unknown
}
interface WbEvalSummary {
  entryReports?: WbReport[]
  avgCompleteness?: number
  p0Count?: number
  p1Count?: number
  p2Count?: number
  [key: string]: unknown
}
interface EvaluateResult {
  success: boolean
  report?: string | Record<string, unknown>
  rounds: number
  passed: boolean
  error?: string
  characters?: CharEvalSummary
  worldbook?: WbEvalSummary
  style?: StyleReportData
}
const evalResult = ref<EvaluateResult | null>(null)
const showFullReport = ref(false)

// ============ 运行标志 ============
const running = ref(false) // 蒸馏进行中
const evaluating = ref(false) // 评估进行中
const importing = ref(false) // 批量导入进行中

// ============ 深度分析动态分段增强:预估面板 / 暂停 / 成果卡片 ============
// 预估面板可见性（点击"开始深度分析"先展示预估，确认后再实际执行）
const showEstimate = ref(false)
// 暂停状态（distill:run 为一次性 IPC 调用，无法在 IPC 层面真正暂停；
// 此处仅在 UI 层标记状态并提示，点击"继续"恢复显示，实际中止仍用取消）
const isPaused = ref(false)
// 成果卡片：分析完成后在面板顶部展示发现的角色/世界书/风格摘要
const analysisResult = ref<{
  characters: { name: string; corePersona?: string }[]
  worldbookEntries: { title: string }[]
  hasStyle: boolean
  hasPresets: boolean
  presetCount: number
} | null>(null)
// 成果卡片可见性（可被用户关闭）
const showResultCard = ref(false)

// ============ P1-03: 取消控制 ============
// AbortController 用于取消进行中的深度分析，null 表示无活动分析
let abortController: AbortController | null = null

// ============ 计算属性 ============
// 蒸馏进度百分比
const distillPercent = computed(() => {
  const { current, total } = distillProgress.value
  if (!total) return 0
  return Math.min(100, Math.round((current / total) * 100))
})

// 单模式合并进度百分比（取阶段进度与分段进度的最大值，避免两条进度条数值不一致造成困惑）
const unifiedStagePercent = computed(() => {
  if (!stageProgress.value && distillProgress.value.total === 0) return 0
  const stagePct = stageProgress.value?.percent ?? 0
  return Math.max(stagePct, distillPercent.value)
})

// 单模式合并进度标签（阶段消息 + 分段计数）
const unifiedStageLabel = computed(() => {
  const stageMsg = stageProgress.value?.message || '蒸馏中...'
  if (distillProgress.value.total > 0) {
    return `${stageMsg}（${distillProgress.value.current} / ${distillProgress.value.total}）`
  }
  return `${stageMsg}（${unifiedStagePercent.value}%）`
})

// 评估进度百分比
const evalPercent = computed(() => {
  const { round, maxRounds } = evalProgress.value
  if (!maxRounds) return 0
  return Math.min(100, Math.round((round / maxRounds) * 100))
})

// 评估当前指标的可读文本
const metricText = computed(() => formatMetrics(evalProgress.value.metrics))

// 'all' 模式分段进度上限保护:防止 completed 超过 total 导致进度条溢出
// (前端用 Math.ceil 估算段数,与 worker 实际分段数可能不同,且 style 回退会产生额外进度事件)
const displaySegmentCompleted = computed(() =>
  Math.min(allModeSegmentCompleted.value, allModeSegmentTotal.value)
)

// 'all' 模式并行执行时的整体进度文本
const allModeProgressText = computed(() => {
  if (mode.value !== 'all' || !running.value) return ''
  const completed = completedModes.value.size
  const segCompleted = displaySegmentCompleted.value
  const segTotal = allModeSegmentTotal.value
  if (segTotal > 0 && segCompleted < segTotal) {
    return `分析中：分段进度 ${segCompleted}/${segTotal}，模式进度 ${completed}/4`
  }
  return `分析中：模式进度 ${completed}/4`
})

// 是否有任何结果可预览（含失败模式的重试区块）
const hasResults = computed(
  () => characters.value.length > 0 || worldbookEntries.value.length > 0 || !!styleFingerprint.value || presets.value.length > 0 || failedModes.value.size > 0
)

// 从评估结果中提取角色报告列表（优先使用结构化 characters.charReports,兼容旧 report 文本）
const charReports = computed<CharReport[]>(() => {
  const r = evalResult.value
  if (!r) return []
  // 新结构:evalResult.characters.charReports
  if (r.characters?.charReports && Array.isArray(r.characters.charReports)) {
    return r.characters.charReports
  }
  // 兼容旧结构:从 report 文本中提取
  return extractCharReports(r.report)
})

// 世界书评估报告
const wbReports = computed<WbReport[]>(() => {
  const r = evalResult.value
  if (!r) return []
  return r.worldbook?.entryReports || []
})

// 风格评估报告
const styleReport = computed<StyleReportData | null>(() => evalResult.value?.style || null)

// 评估摘要指标
const evalMetrics = computed(() => {
  const r = evalResult.value
  if (!r) return null
  return {
    coreCompleteness: r.characters?.avgCoreCompleteness ?? 0,
    coreDepth: r.characters?.avgCoreDepth ?? 0,
    minorCompleteness: r.characters?.avgMinorCompleteness ?? 0,
    wbCompleteness: r.worldbook?.avgCompleteness ?? 0,
    p0Count: r.worldbook?.p0Count ?? 0,
    p1Count: r.worldbook?.p1Count ?? 0,
    p2Count: r.worldbook?.p2Count ?? 0,
    styleCompleteness: r.style?.fieldCompleteness ?? 0,
  }
})

// 兼容三层风格指纹结果（蒸馏可能返回 { styleFingerprint, structuralStyle, authorFingerprint } 或扁平 StyleFingerprint）
// Task 111: 使用类型守卫区分 StyleDistillResult(三层) 与扁平 StyleFingerprint(旧格式),消除 any
function isStyleDistillResult(s: StyleDistillResult | StyleFingerprint): s is StyleDistillResult {
  return 'styleFingerprint' in s && typeof (s as StyleDistillResult).styleFingerprint === 'object'
}
const normalizedStyleFingerprint = computed<StyleFingerprint | null>(() => {
  const s = styleFingerprint.value
  if (!s) return null
  // 三层结构
  if (isStyleDistillResult(s) && s.styleFingerprint) {
    return s.styleFingerprint
  }
  // 扁平结构（旧格式）
  return s as StyleFingerprint
})
const normalizedStructuralStyle = computed<StructuralStyle | null>(() => {
  const s = styleFingerprint.value
  if (!s) return null
  if (isStyleDistillResult(s) && s.structuralStyle) return s.structuralStyle
  return null
})
const normalizedAuthorFingerprint = computed<AuthorFingerprint | null>(() => {
  const s = styleFingerprint.value
  if (!s) return null
  if (isStyleDistillResult(s) && s.authorFingerprint) return s.authorFingerprint
  return null
})

// 第四层风格指纹:叙事约束指纹(5 字段对象化兜底,空值显示占位符)
const DEFAULT_NARRATIVE_CONSTRAINT: NarrativeConstraint = {
  '描写精度边界': '—',
  '情感呈现禁区': '—',
  '信息释放节制': '—',
  '对话沉默规则': '—',
  '高潮收束克制': '—',
}
const normalizedNarrativeConstraint = computed<NarrativeConstraint>(() => {
  const s = styleFingerprint.value
  // narrativeConstraint 为 undefined/null/非对象时,返回所有字段为 '—' 的默认对象
  if (!s || !isStyleDistillResult(s) || !s.narrativeConstraint || typeof s.narrativeConstraint !== 'object') {
    return { ...DEFAULT_NARRATIVE_CONSTRAINT }
  }
  const nc = s.narrativeConstraint
  // 当某个字段为空字符串/undefined/null/"无"/"没有" 时,显示 '—'
  const normalize = (val: unknown): string => {
    if (val == null || val === '' || val === '无' || val === '没有') return '—'
    return String(val)
  }
  return {
    '描写精度边界': normalize(nc['描写精度边界']),
    '情感呈现禁区': normalize(nc['情感呈现禁区']),
    '信息释放节制': normalize(nc['信息释放节制']),
    '对话沉默规则': normalize(nc['对话沉默规则']),
    '高潮收束克制': normalize(nc['高潮收束克制']),
  }
})

// ============ 深度分析动态分段增强:预估计算 ============
// 待分析文本长度（基于当前分析范围，全文用 editorContent，选区用选中文本）
const estimateTextLength = computed(() => getAnalysisTextSilent().length)
// 单段最大字符数：云端 24000，本地 6000（与 worker 端 maxLen 保持一致）
const maxSegmentTokens = computed(() => (settingsStore.modelProvider === 'local' ? 6000 : 24000))
// 预计分段数（至少 1 段）
const estimateSegments = computed(() =>
  Math.max(1, Math.ceil(estimateTextLength.value / maxSegmentTokens.value))
)
// 'all' 模式依次执行 character/worldbuilding/style 三轮提取，耗时和 token 均为单模式的 3 倍
const modeMultiplier = computed(() => (mode.value === 'all' ? 3 : 1))
// 预计耗时（每段约 30 秒，'all' 模式乘以 3 倍；character 模式计入对话补全耗时，格式化为"约X分Y秒"）
const estimateTimeText = computed(() => {
  const segmentSeconds = estimateSegments.value * 30 * modeMultiplier.value
  // character 模式或 all 模式包含 character，需计入对话补全耗时
  const includesCharacter = mode.value === 'character' || mode.value === 'all'
  // 预估角色数（约每 3000 字 1 个角色），每个角色对话补全约 15 秒
  const estimatedChars = includesCharacter ? Math.max(1, Math.round(estimateTextLength.value / 3000)) : 0
  const dialogueSeconds = estimatedChars * 15
  const totalSeconds = segmentSeconds + dialogueSeconds
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `约${minutes}分${seconds}秒`
})
// 预计 Token 消耗（中文约 1.5 token/字输入，'all' 模式乘以 3 倍；另计入每段 8192 输出 token；character 模式计入对话补全 token）
const estimateTokens = computed(() => {
  const segmentTokens = estimateTextLength.value * 1.5 * modeMultiplier.value + estimateSegments.value * 8192 * modeMultiplier.value
  // 对话补全 token（每角色约 500 tokens 输入 + 500 tokens 输出）
  const includesCharacter = mode.value === 'character' || mode.value === 'all'
  const estimatedChars = includesCharacter ? Math.max(1, Math.round(estimateTextLength.value / 3000)) : 0
  const dialogueTokens = estimatedChars * 1000
  return Math.round(segmentTokens + dialogueTokens)
})

// ============ 事件监听器注销函数（onMounted 注册，onUnmounted 注销） ============
let unsubDistill: (() => void) | null = null
let unsubEval: (() => void) | null = null
// Task 10: 蒸馏阶段进度监听器注销函数
let unsubStageProgress: (() => void) | null = null

onMounted(() => {
  // 监听蒸馏进度事件（与评估共用同一事件通道，两个维度独立展示）
  if (window.silly?.deep?.onDistillProgress) {
    unsubDistill = window.silly.deep.onDistillProgress((data) => {
      // 兼容旧事件（无 mode 字段）：回退到现有 distillProgress 逻辑
      if (!data.mode) {
        // data 为 IPC 序列化后的纯对象，直接赋值即可
        // distillProgress.total 一旦设定不再变更(防止后端 total 跳变)
        distillProgress.value = {
          current: data.current || 0,
          total: distillProgress.value.total || data.total || 0
        }
        // 'all' 模式并行执行时，聚合 4 个 Worker 的分段进度（每个 Worker 每完成一段推送一次）
        if (mode.value === 'all') {
          allModeSegmentCompleted.value++
        }
        return
      }
      // 新事件（有 mode 字段）：路由到对应模式的独立进度
      const m = data.mode as DistillMode
      if (ALL_MODES.includes(m)) {
        const prev = modeProgress.value[m]
        modeProgress.value = {
          ...modeProgress.value,
          [m]: {
            ...prev,
            current: data.current || 0,
            total: prev.total || data.total || 0,
          }
        }
      }
      // 'all' 模式下按 mode 分别记录 total，并动态累加（preset 分段数可能与其他模式不同）
      if (mode.value === 'all' && data.total > 0) {
        const modeKey = data.mode as string
        allModeSegmentTotalMap.value = {
          ...allModeSegmentTotalMap.value,
          [modeKey]: data.total
        }
        allModeSegmentTotal.value = Object.values(allModeSegmentTotalMap.value).reduce((a, b) => a + b, 0)
      }
    })
  }
  // 监听评估进度事件
  if (window.silly?.deep?.onEvaluateProgress) {
    unsubEval = window.silly.deep.onEvaluateProgress((data) => {
      evalProgress.value = {
        round: data.round || 0,
        maxRounds: data.maxRounds || 0,
        metrics: data.metrics,
      }
    })
  }
  // Task 10: 监听蒸馏阶段进度事件（distill:progress）
  if (window.silly?.distill?.onProgress) {
    unsubStageProgress = window.silly.distill.onProgress((data) => {
      // 兼容旧事件（无 mode 字段）：回退到现有 stageProgress 逻辑
      if (!data.mode) {
        stageProgress.value = {
          stage: data.stage || '',
          percent: data.percent || 0,
          message: data.message || '',
        }
        return
      }
      // 新事件（有 mode 字段）：路由到对应模式的阶段进度
      const m = data.mode as DistillMode
      if (ALL_MODES.includes(m)) {
        const prev = modeProgress.value[m]
        modeProgress.value = {
          ...modeProgress.value,
          [m]: {
            ...prev,
            stage: data.stage || '',
            percent: data.percent || 0,
            message: data.message || '',
          }
        }
      }
    })
  }
})

onUnmounted(() => {
  // P1-03: 中止可能进行中的深度分析，避免在已卸载组件上更新状态（内存泄漏防护）
  if (abortController) {
    abortController.abort()
    abortController = null
  }
  // 取消所有进行中的重试
  for (const ac of retryAbortControllers.value.values()) {
    ac.abort()
  }
  retryAbortControllers.value.clear()
  // Task 82: 清理焦点陷阱的键盘事件监听器
  if (focusTrapHandler) {
    document.removeEventListener('keydown', focusTrapHandler)
    focusTrapHandler = null
  }
  // 面板关闭时也通知主进程终止 Worker，避免后台继续消耗 API 额度
  try {
    void window.silly.distill?.cancel?.()
  } catch (e) {
    console.warn('[DeepAnalysisPanel] onUnmounted 取消 distill 失败:', e)
  }
  // 注销所有事件监听器，避免内存泄漏与重复回调
  if (unsubDistill) {
    unsubDistill()
    unsubDistill = null
  }
  if (unsubEval) {
    unsubEval()
    unsubEval = null
  }
  // Task 10: 注销蒸馏阶段进度监听器
  if (unsubStageProgress) {
    unsubStageProgress()
    unsubStageProgress = null
  }
})

// Task 8: 项目切换时中止进行中的深度分析,避免旧项目结果污染新项目
watch(
  () => store.currentProjectId,
  () => {
    if (abortController) {
      abortController.abort()
      abortController = null
      running.value = false
      isPaused.value = false
      // 丢弃已接收的不完整结果
      characters.value = []
      worldbookEntries.value = []
      styleFingerprint.value = null
      distillProgress.value = { current: 0, total: 0 }
      // Task 10: 重置阶段进度
      stageProgress.value = null
      message.info('深度分析已取消（项目已切换）')
    }
    // 无论是否有进行中的分析，项目切换都清空旧成果卡片与预估面板
    showEstimate.value = false
    showResultCard.value = false
    analysisResult.value = null
  }
)

// ============ 工具方法 ============

/** 关闭面板 */
function close() {
  emit('close')
}

/**
 * 深拷贝 Vue reactive proxy 对象，剥离响应式代理后再 IPC 序列化
 * 避免将 Proxy 传入主进程导致结构化克隆失败或字段丢失
 */
function deepCopy<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj))
}

/** 截取摘要（前 len 字符），无内容时返回占位符 */
function summarize(text: unknown, len = 50): string {
  if (!text) return '（无摘要）'
  const str = String(text)
  return str.length > len ? str.slice(0, len) + '...' : str
}

/** 将 0-1 的比率格式化为百分比；已是 0-100 的数值则直接显示 */
function formatRate(val: unknown): string {
  if (val == null || val === '') return '—'
  const n = Number(val)
  if (Number.isNaN(n)) return String(val)
  return n <= 1 ? (n * 100).toFixed(1) + '%' : n.toFixed(1) + '%'
}

/** 格式化评估指标为可读文本（数值/对象均兼容） */
function formatMetrics(metrics: EvaluateMetrics): string {
  if (metrics == null) return ''
  if (typeof metrics === 'number') {
    return '当前指标：' + (metrics <= 1 ? (metrics * 100).toFixed(1) + '%' : String(metrics))
  }
  if (typeof metrics === 'object') {
    const parts: string[] = []
    for (const [k, v] of Object.entries(metrics)) {
      if (typeof v === 'number') {
        parts.push(`${k}: ${v <= 1 ? (v * 100).toFixed(0) + '%' : v}`)
      } else if (typeof v === 'string' || typeof v === 'boolean') {
        parts.push(`${k}: ${v}`)
      }
    }
    return parts.slice(0, 4).join(' | ')
  }
  return '当前指标：' + String(metrics)
}

/** 判断角色是否为核心角色（用于评估报告区分展示） */
function isCoreChar(c: CharReport): boolean {
  if (typeof c?.isCore === 'boolean') return c.isCore
  const role = String(c?.role || '').toLowerCase()
  return role === 'protagonist' || role === 'antagonist'
}

/** 收集角色的差异问题（缺失/空洞/低相似度字段） */
function collectIssues(c: CharReport): string[] {
  const issues: string[] = []
  if (Array.isArray(c?.missingFields) && c.missingFields.length) {
    issues.push('缺失：' + c.missingFields.join('、'))
  }
  if (Array.isArray(c?.weakFields) && c.weakFields.length) {
    issues.push('空洞：' + c.weakFields.join('、'))
  }
  if (Array.isArray(c?.lowSimilarityFields) && c.lowSimilarityFields.length) {
    issues.push('低相似：' + c.lowSimilarityFields.join('、'))
  }
  return issues
}

/** 从评估报告中提取角色报告数组（兼容多种 report 结构） */
function extractCharReports(report: EvaluateResult['report']): CharReport[] {
  if (!report) return []
  if (Array.isArray(report)) return report as CharReport[]
  if (typeof report === 'object') {
    const r = report as Record<string, unknown>
    if (Array.isArray(r.characters)) return r.characters as CharReport[]
    if (Array.isArray(r.report)) return r.report as CharReport[]
    if (Array.isArray(r.details)) return r.details as CharReport[]
  }
  return []
}

/** 格式化完整差异报告为可读文本 */
function formatReport(report: EvaluateResult['report']): string {
  if (typeof report === 'string') return report
  try {
    return JSON.stringify(report, null, 2)
  } catch {
    return String(report)
  }
}

/**
 * 获取待分析的文本
 * - full：使用 store.editorContent 全文
 * - selection：使用编辑器当前选中文本，无选区时回退到全文并提示
 */
function getAnalysisText(): string {
  if (range.value === 'selection') {
    const selected = props.editorRef?.getSelectedText?.() ?? ''
    if (selected.trim()) return selected
    message.warning('未选中文本，已回退到全文分析')
  }
  return store.editorContent || ''
}

/** 静默获取待分析文本（不弹出 warning），供 computed 使用避免重复提示 */
function getAnalysisTextSilent(): string {
  if (range.value === 'selection') {
    const selected = props.editorRef?.getSelectedText?.() ?? ''
    return selected.trim() ? selected : ''
  }
  return store.editorContent || ''
}

/** 模式名称中文标签 */
function modeLabel(m: DistillMode): string {
  const labels: Record<DistillMode, string> = {
    character: '角色',
    worldbuilding: '世界书',
    style: '风格',
    preset: '预设',
  }
  return labels[m] || m
}

/** 计算指定模式的进度百分比 */
function modePercent(m: DistillMode): number {
  const p = modeProgress.value[m]
  if (failedModes.value.has(m)) return 100
  if (p.total > 0) return Math.min(100, Math.round((p.current / p.total) * 100))
  return p.percent || 0
}

// ============ 蒸馏（深度分析） ============

/** 开始深度分析入口：根据模式分派，"全部"模式依次执行三种提取 */
async function startDistill() {
  if (running.value) return
  const text = getAnalysisText()
  if (!text.trim()) {
    message.warning('编辑器内容为空，无法分析')
    return
  }

  // 重置结果与进度
  running.value = true
  isPaused.value = false
  // P1-03: 创建 AbortController 用于取消分析
  abortController = new AbortController()
  characters.value = []
  worldbookEntries.value = []
  styleFingerprint.value = null
  presets.value = []
  distillProgress.value = { current: 0, total: 0 }
  // Task 10: 重置阶段进度
  stageProgress.value = null
  // 重置 'all' 模式并行完成跟踪
  completedModes.value = new Set()
  // 重置 'all' 模式聚合分段进度
  allModeSegmentCompleted.value = 0
  allModeSegmentTotal.value = 0
  allModeSegmentTotalMap.value = {}
  // 重置 'all' 模式 4 个独立进度
  modeProgress.value = {
    character: createInitialModeProgress(),
    worldbuilding: createInitialModeProgress(),
    style: createInitialModeProgress(),
    preset: createInitialModeProgress(),
  }
  // 重置失败模式集合与重试中集合
  failedModes.value = new Set()
  retryingModes.value = new Set()
  // 重置成果卡片（新分析开始时隐藏旧卡片）
  showResultCard.value = false
  analysisResult.value = null

  let wasAborted = false
  try {
    if (mode.value === 'all') {
      // L-05: allModeSegmentTotal 不再预估算，改由 onDistillProgress 从实际分段结果动态更新
      // 并行执行四种提取，缩短总耗时
      const results = await Promise.allSettled([
        runDistillMode(text, 'character'),
        runDistillMode(text, 'worldbuilding'),
        runDistillMode(text, 'style'),
        runDistillMode(text, 'preset'),
      ])
      // 收集失败模式，记录到 failedModes 供重试 UI 使用
      const modeNames = ['角色', '世界书', '风格', '预设'] as const
      const allModes: DistillMode[] = ['character', 'worldbuilding', 'style', 'preset']
      const failures: string[] = []
      const newFailedModes = new Set<DistillMode>()
      results.forEach((r, i) => {
        const m = allModes[i]
        if (r.status === 'rejected') {
          const reason = r.reason
          // 用户主动取消（AbortError）不加入 failedModes
          if (reason instanceof DOMException && reason.name === 'AbortError') {
            return  // 跳过，不加入 failedModes
          }
          const reasonMsg = reason instanceof Error ? reason.message : String(reason)
          failures.push(`${modeNames[i]}提取失败：${reasonMsg}`)
          newFailedModes.add(m)
        }
      })
      // 更新 failedModes（替换而非追加，因为这是新一轮全量执行）
      failedModes.value = newFailedModes
      if (failures.length === results.length) {
        // 全部失败，抛错
        throw new Error(failures.join('；'))
      }
      if (failures.length > 0) {
        // 部分失败，警告提示
        message.warning(failures.join('；') + '（可点击对应区块的"重试"按钮单独重试）')
      } else {
        message.success('深度分析完成')
      }
    } else {
      await runDistillMode(text, mode.value)
      message.success('深度分析完成')
    }
    // 填充成果卡片：从提取结果中汇总角色/世界书/风格/预设摘要
    analysisResult.value = {
      characters: characters.value.map(c => ({ name: c.name, corePersona: c.corePersona })),
      worldbookEntries: worldbookEntries.value.map(w => ({ title: w.title })),
      hasStyle: !!styleFingerprint.value,
      hasPresets: presets.value.length > 0,
      presetCount: presets.value.length,
    }
    showResultCard.value = true
  } catch (e) {
    // P1-03: 用户主动取消（AbortError）时静默处理，cancelAnalysis 已提示
    if (e instanceof DOMException && e.name === 'AbortError') {
      // 取消已由 cancelAnalysis 处理
      wasAborted = true
    } else {
      message.error('深度分析失败：' + (e instanceof Error ? e.message : String(e)))
      console.error('[DeepAnalysisPanel] 深度分析失败:', e)
    }
  } finally {
    running.value = false
    // 仅在非中止情况下重置 isPaused，保留停止提示横幅
    if (!wasAborted) {
      isPaused.value = false
    }
    abortController = null
  }
}

/**
 * P1-03: 取消进行中的深度分析
 * 调用 abortController.abort() 中止前端等待，保留已获取的部分结果
 */
async function cancelAnalysis() {
  if (abortController) {
    abortController.abort()
    abortController = null
    running.value = false
    isPaused.value = false
    // 通知主进程终止 Worker，避免后台继续消耗 API 额度
    try {
      await window.silly.distill?.cancel?.()
    } catch (e) {
      console.warn('[DeepAnalysisPanel] 取消 distill 失败（可能已自行结束）:', e)
    }
    // 取消时保留已获取的部分结果，显示成果卡片
    if (characters.value.length > 0 || worldbookEntries.value.length > 0 || presets.value.length > 0) {
      analysisResult.value = {
        characters: characters.value.map(c => ({ name: c.name, corePersona: c.corePersona })),
        worldbookEntries: worldbookEntries.value.map(w => ({ title: w.title })),
        hasStyle: !!styleFingerprint.value,
        hasPresets: presets.value.length > 0,
        presetCount: presets.value.length,
      }
      showResultCard.value = true
      message.info('分析已取消，已保留已获取的部分结果')
    } else {
      message.info('分析已取消')
    }
    // 重置进度（不重置已获取的数据，让用户能看到部分成果）
    distillProgress.value = { current: 0, total: 0 }
    // Task 10: 重置阶段进度
    stageProgress.value = null
    // 重置 'all' 模式完成跟踪,避免下次分析残留
    completedModes.value = new Set()
    // 重置 'all' 模式聚合分段进度,避免残留
    allModeSegmentCompleted.value = 0
    allModeSegmentTotal.value = 0
    // 重置 'all' 模式 4 个独立进度
    modeProgress.value = {
      character: createInitialModeProgress(),
      worldbuilding: createInitialModeProgress(),
      style: createInitialModeProgress(),
      preset: createInitialModeProgress(),
    }
    // 重置失败模式集合与重试中集合
    failedModes.value = new Set()
    retryingModes.value = new Set()
  }
}

// ============ 深度分析动态分段增强:预估 / 暂停 / 成果卡片交互 ============

/**
 * 展示预估面板：点击"开始深度分析"先校验文本非空，再展示预估信息
 * 用户在预估面板确认后才真正调用 startDistill 执行分析
 */
function showEstimatePanel() {
  const text = getAnalysisText()
  if (!text.trim()) {
    message.warning('编辑器内容为空，无法分析')
    return
  }
  showEstimate.value = true
}

/** 确认开始：关闭预估面板并触发实际分析 */
function confirmStart() {
  showEstimate.value = false
  startDistill()
}

/** 取消预估：关闭预估面板，不执行分析 */
function cancelEstimate() {
  showEstimate.value = false
}

/**
 * 停止分析：中止所有在途请求，保留已获取的部分结果
 * 调用 abortController.abort() 中止 fetch，触发 runDistillMode 的 catch 分支
 * isPaused 标记用于显示"分析已停止"提示横幅
 */
function stopAnalysis() {
  isPaused.value = true
  if (abortController) {
    abortController.abort()
    abortController = null
  }
  void window.silly.distill?.cancel?.()
}

/** 成果卡片：跳转到角色页面 */
function goToCharacters() {
  router.push('/characters')
}

/** 成果卡片：跳转到世界书页面 */
function goToWorldbook() {
  router.push('/worldbook')
}

/**
 * 执行单一模式的蒸馏提取
 * P1-03: 使用 AbortController signal 包装 IPC 调用，支持取消
 * @param text 待分析文本
 * @param m 提取模式 character / worldbuilding / style
 */
async function runDistillMode(text: string, m: 'character' | 'worldbuilding' | 'style' | 'preset') {
  if (!abortController) throw new DOMException('Aborted', 'AbortError')
  const signal = abortController.signal

  // 包装 IPC 调用，监听 abort 事件以支持取消
  const result = await new Promise<{ success: boolean; mode: DistillMode; result?: DistillResult; error?: string }>(
    (resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'))
        return
      }
      const onAbort = () => reject(new DOMException('Aborted', 'AbortError'))
      signal.addEventListener('abort', onAbort, { once: true })

      window.silly.distill
        .run(text, { mode: m })
        .then(res => {
          signal.removeEventListener('abort', onAbort)
          resolve(res)
        })
        .catch(err => {
          signal.removeEventListener('abort', onAbort)
          reject(err)
        })
    }
  )

  if (!result.success) {
    throw new Error(result.error || `模式 ${m} 提取失败`)
  }
  // 按模式归集结果（result.result 已是 IPC 序列化后的纯数据）
  // DistillResult 是联合类型，运行时已通过 m 区分，此处用 as 断言缩窄类型
  if (m === 'character') {
    characters.value = Array.isArray(result.result) ? result.result as CharacterCard[] : []
  } else if (m === 'worldbuilding') {
    worldbookEntries.value = Array.isArray(result.result) ? result.result as WorldbookEntry[] : []
  } else if (m === 'style') {
    styleFingerprint.value = (result.result as StyleFingerprint | StyleDistillResult) || null
  } else if (m === 'preset') {
    presets.value = Array.isArray(result.result) ? result.result as PresetCard[] : []
  }
  // 标记该模式已完成（用于 'all' 模式并行进度展示）
  // 响应式 Set 必须整体替换以触发更新
  completedModes.value = new Set([...completedModes.value, m])
}

/**
 * 重试失败的单个模式
 * 仅用于 'all' 模式下部分模式失败后的单独重试
 * 成功后从 failedModes 移除，失败则保持重试按钮
 */
async function retryMode(m: DistillMode) {
  if (retryingModes.value.has(m)) return
  const text = getAnalysisText()
  if (!text.trim()) {
    message.warning('编辑器内容为空，无法重试')
    return
  }

  // 创建局部 AbortController，不修改模块级 abortController
  // 避免并发重试时互相覆盖
  const retryAbortController = new AbortController()
  // 记录到 retryAbortControllers Map，供取消重试使用
  retryAbortControllers.value = new Map(retryAbortControllers.value).set(m, retryAbortController)

  retryingModes.value = new Set([...retryingModes.value, m])
  // 重置该模式的进度
  modeProgress.value = {
    ...modeProgress.value,
    [m]: createInitialModeProgress(),
  }

  try {
    // 临时替换 abortController 供 runDistillMode 使用
    // 注意：runDistillMode 内部读取模块级 abortController 变量
    const originalAbortController = abortController
    abortController = retryAbortController
    try {
      await runDistillMode(text, m)
    } finally {
      // 恢复原始 abortController
      abortController = originalAbortController
    }
    // 成功：从 failedModes 移除
    failedModes.value = new Set([...failedModes.value].filter(x => x !== m))
    message.success(`${modeLabel(m)}重试成功`)
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e)
    if (e instanceof DOMException && e.name === 'AbortError') {
      message.info(`${modeLabel(m)}重试已取消`)
    } else {
      message.error(`${modeLabel(m)}重试失败：${reason}`)
    }
  } finally {
    retryingModes.value = new Set([...retryingModes.value].filter(x => x !== m))
    const nextMap = new Map(retryAbortControllers.value)
    nextMap.delete(m)
    retryAbortControllers.value = nextMap
  }
}

/** 取消所有进行中的重试 */
function cancelAllRetries() {
  for (const ac of retryAbortControllers.value.values()) {
    ac.abort()
  }
}

// ============ 批量导入 ============

/**
 * P1-06/P1-11: 批量导入角色卡到当前项目
 * - 导入前检测同名冲突，弹 dialog 提供三种处理策略
 * - 逐项独立保存，收集成功/失败结果
 * - 完成后弹 dialog 摘要（成功 X 项，失败 Y 项 + 失败明细）
 */
async function importCharacters() {
  if (!characters.value.length) return
  // 项目 ID 防护：避免产物携带错误的旧 projectId（如 'default-project'）
  if (!store.currentProjectId || store.currentProjectId === 'default-project') {
    message.warning('请先打开一个项目')
    return
  }
  importing.value = true
  try {
    // P1-06: 加载当前项目角色列表，用于同名冲突检测
    const { useCharacterStore } = await import('@/stores/character')
    const characterStore = useCharacterStore()
    await characterStore.loadCharacters(store.currentProjectId)
    const existingNames = new Set(
      characterStore.characters.map(c => c.name).filter(Boolean)
    )

    // 构造待导入列表（深拷贝 + 必填字段校验）
    const toImport = characters.value.map((c, index) => {
      const payload = deepCopy(c)
      payload.projectId = store.currentProjectId
      if (!payload.id) payload.id = `char-${Date.now()}-${index}`
      if (!payload.name) payload.name = '未命名角色'
      if (!payload.role) payload.role = 'supporting'
      if (!payload.avatarText) payload.avatarText = (payload.name || '?').slice(0, 1)
      if (!Array.isArray(payload.keywords)) payload.keywords = []
      if (!Array.isArray(payload.tags)) payload.tags = ['distilled']
      if (!Array.isArray(payload.fieldGroups)) payload.fieldGroups = []
      if (!Array.isArray(payload.relations)) payload.relations = []
      return payload
    })

    // P1-06: 检测同名冲突
    const conflicts = toImport.filter(c => existingNames.has(c.name))
    let finalList = toImport
    if (conflicts.length > 0) {
      const action = await showConflictDialog(conflicts.map(c => c.name))
      if (action === 'cancel') {
        message.info('已取消导入')
        return
      }
      finalList = resolveConflicts(toImport, conflicts, action, characterStore.characters)
    }

    // P1-11: 逐项独立保存，收集结果
    const results: { success: boolean; name: string; error?: string }[] = []
    for (const payload of finalList) {
      try {
        const res = await window.silly.db.character.save(payload)
        if (res.success) {
          results.push({ success: true, name: payload.name })
        } else {
          results.push({ success: false, name: payload.name, error: res.error || '未知错误' })
        }
      } catch (e) {
        results.push({
          success: false,
          name: payload.name,
          error: e instanceof Error ? e.message : String(e),
        })
      }
    }

    // P1-11: 显示导入摘要
    showImportSummary(results)

    // 刷新角色列表
    await characterStore.loadCharacters(store.currentProjectId)
  } catch (e) {
    message.error('角色卡导入失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    importing.value = false
  }
}

/**
 * P1-06: 显示同名冲突对话框，返回用户选择的处理策略
 * @param conflictNames 冲突的角色名称列表
 * @returns 'overwrite' | 'skip' | 'copy' | 'cancel'
 */
function showConflictDialog(
  conflictNames: string[]
): Promise<'overwrite' | 'skip' | 'copy' | 'cancel'> {
  return new Promise(resolve => {
    let resolved = false
    const finish = (action: 'overwrite' | 'skip' | 'copy' | 'cancel') => {
      if (resolved) return
      resolved = true
      d.destroy()
      resolve(action)
    }
    const d = dialog.warning({
      title: '检测到同名角色冲突',
      content: () =>
        h('div', [
          h('p', `以下 ${conflictNames.length} 个角色与现有角色同名：`),
          h(
            'ul',
            { style: 'margin: var(--spacer-8) 0; padding-left: var(--spacer-20);' },
            conflictNames.map(name =>
              h('li', { style: 'color: var(--status-alert-hover);' }, name)
            )
          ),
          h('p', '请选择处理方式：'),
        ]),
      action: () => [
        h(
          NButton,
          { type: 'warning', size: 'small', onClick: () => finish('overwrite') },
          { default: () => '覆盖已有' }
        ),
        h(
          NButton,
          { size: 'small', onClick: () => finish('skip') },
          { default: () => '跳过重复' }
        ),
        h(
          NButton,
          { size: 'small', onClick: () => finish('copy') },
          { default: () => '创建副本（重命名）' }
        ),
      ],
      closable: true,
      onClose: () => finish('cancel'),
      onMaskClick: () => finish('cancel'),
    })
  })
}

/**
 * P1-06: 根据用户选择的策略处理冲突角色
 * - overwrite: 用现有角色 ID 进行 UPSERT（覆盖已有）
 * - skip: 过滤掉同名角色（跳过重复）
 * - copy: name 加后缀 _copy，生成新 ID（创建副本）
 */
function resolveConflicts(
  toImport: CharacterCard[],
  conflicts: CharacterCard[],
  action: 'overwrite' | 'skip' | 'copy',
  existingCharacters: CharacterCard[]
): CharacterCard[] {
  const conflictNames = new Set(conflicts.map(c => c.name))
  if (action === 'overwrite') {
    return toImport.map(payload => {
      if (conflictNames.has(payload.name)) {
        const existing = existingCharacters.find(c => c.name === payload.name)
        if (existing) payload.id = existing.id
      }
      return payload
    })
  }
  if (action === 'skip') {
    return toImport.filter(payload => !conflictNames.has(payload.name))
  }
  if (action === 'copy') {
    // P1-06: 副本重命名需保证唯一性，避免与已有角色或本批次内其他副本重名
    const existingNames = new Set(
      existingCharacters.map(c => c.name).filter(Boolean)
    )
    return toImport.map(payload => {
      if (conflictNames.has(payload.name)) {
        const originalName = payload.name
        let newName = `${originalName}_copy`
        let suffix = 2
        while (existingNames.has(newName)) {
          newName = `${originalName}_copy${suffix}`
          suffix++
        }
        payload.name = newName
        // 登记新名称，防止本批次内多个同名角色产生相同副本名
        existingNames.add(newName)
        payload.id = `char-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      }
      return payload
    })
  }
  return toImport
}

/**
 * P1-11: 显示批量导入结果摘要
 * 全部成功时用 message 提示；有失败时弹 dialog 列出失败项
 */
function showImportSummary(results: { success: boolean; name: string; error?: string }[]) {
  const successCount = results.filter(r => r.success).length
  const failCount = results.length - successCount
  if (failCount === 0) {
    message.success(`成功导入 ${successCount} 项`)
    return
  }
  const failed = results.filter(r => !r.success)
  dialog.warning({
    title: `成功导入 ${successCount} 项，失败 ${failCount} 项`,
    content: () =>
      h('div', [
        h('p', '失败项：'),
        h(
          'ul',
          { style: 'margin: var(--spacer-8) 0; padding-left: var(--spacer-20);' },
          failed.map(r =>
            h(
              'li',
              { style: 'color: var(--status-alert-hover); margin-bottom: var(--spacer-4);' },
              `${r.name}：${r.error || '未知错误'}`
            )
          )
        ),
      ]),
    positiveText: '确定',
  })
}

/** 批量导入世界书条目到当前项目（调用 db.worldbook.save） */
async function importWorldbook() {
  if (!worldbookEntries.value.length) return
  // 项目 ID 防护：避免产物携带错误的旧 projectId（如 'default-project'）
  if (!store.currentProjectId || store.currentProjectId === 'default-project') {
    message.warning('请先打开一个项目')
    return
  }
  importing.value = true
  let ok = 0
  let fail = 0
  try {
    for (let index = 0; index < worldbookEntries.value.length; index++) {
      const w = worldbookEntries.value[index]
      const payload = deepCopy(w)
      // 强制覆盖为当前项目，避免旧值（如 'default'）残留
      payload.projectId = store.currentProjectId
      // 校验必填字段
      if (!payload.id) payload.id = `wb-${Date.now()}-${index}`
      if (!payload.title) payload.title = '未命名条目'
      const res = await window.silly.db.worldbook.save(payload)
      if (res.success) ok++
      else fail++
    }
    message.success(`世界书导入完成：成功 ${ok}${fail ? `，失败 ${fail}` : ''}`)
    // 刷新世界书列表
    const { useWorldbookStore } = await import('@/stores/worldbook')
    await useWorldbookStore().loadEntries(store.currentProjectId)
  } catch (e) {
    message.error('世界书导入失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    importing.value = false
  }
}

/** 批量导入预设方案到当前项目（调用 preset.save） */
async function importPresets() {
  if (!presets.value.length) return
  // 项目 ID 防护：避免产物携带错误的旧 projectId（如 'default-project'）
  if (!store.currentProjectId || store.currentProjectId === 'default-project') {
    message.warning('请先打开一个项目')
    return
  }
  importing.value = true
  let ok = 0
  let fail = 0
  try {
    for (let index = 0; index < presets.value.length; index++) {
      const p = presets.value[index]
      const payload = deepCopy(p)
      // 强制覆盖为当前项目，避免旧值残留
      payload.projectId = store.currentProjectId
      // 校验必填字段
      if (!payload.id) payload.id = `preset-${Date.now()}-${index}`
      if (!payload.name) payload.name = '未命名预设'
      if (!payload.description) payload.description = ''
      if (!payload.controlItems || typeof payload.controlItems !== 'object') payload.controlItems = {}
      payload.source = 'distill'
      const res = await window.silly.preset.save(payload)
      if (res.success) ok++
      else fail++
    }
    message.success(`预设方案导入完成：成功 ${ok}${fail ? `，失败 ${fail}` : ''}`)
  } catch (e) {
    message.error('预设方案导入失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    importing.value = false
  }
}

/** 导入风格指纹为风格卡（调用 style.save） */
async function importStyle() {
  if (!styleFingerprint.value) return
  // 项目 ID 防护：避免产物携带错误的旧 projectId（如 'default-project'）
  if (!store.currentProjectId || store.currentProjectId === 'default-project') {
    message.warning('请先打开一个项目')
    return
  }
  importing.value = true
  try {
    // Task 138: 构造 StyleCard 风格卡对象（使用 parameters 字段，非 StyleRole 的 config 字段），深拷贝指纹避免响应式代理
    const now = Date.now()
    const sf = styleFingerprint.value
    // Task 111: 使用类型守卫区分三层结构(StyleDistillResult)与扁平结构(StyleFingerprint)
    const isThreeLayer = isStyleDistillResult(sf)
    const fingerprintData: StyleFingerprint = isThreeLayer
      ? deepCopy(sf.styleFingerprint)
      : deepCopy(sf as StyleFingerprint)
    const structuralData: StructuralStyle | undefined = isThreeLayer && sf.structuralStyle
      ? deepCopy(sf.structuralStyle)
      : undefined
    const authorData: AuthorFingerprint | undefined = isThreeLayer && sf.authorFingerprint
      ? deepCopy(sf.authorFingerprint)
      : undefined
    const narrativeData: NarrativeConstraint | undefined = isThreeLayer && sf.narrativeConstraint
      ? deepCopy(sf.narrativeConstraint)
      : undefined
    const card = {
      id: `style-${now}`,
      projectId: store.currentProjectId,
      name: '深度分析风格',
      description: '由深度分析自动提取的风格指纹',
      sampleText: '',
      parameters: {
        length: 0,
        creativity: 0,
        temperature: 0.5,
        injectWorldbook: true,
        injectCharacterCard: true,
        coherence: 0.5,
      },
      styleFingerprint: fingerprintData,
      structuralStyle: structuralData,
      authorFingerprint: authorData,
      narrativeConstraint: narrativeData,
      createdAt: now,
      updatedAt: now,
    }
    // 强制覆盖 projectId，校验必填字段
    card.projectId = store.currentProjectId
    if (!card.id) card.id = `style-${Date.now()}-0`
    if (!card.name) card.name = '未命名风格'
    const res = await window.silly.style.save(card)
    if (res.success) {
      message.success('风格卡导入成功')
      // 刷新风格卡列表
      const { useStyleStore } = await import('@/stores/style')
      await useStyleStore().loadStyleCards(store.currentProjectId)
    } else {
      message.error('风格卡导入失败：' + (res.error || '未知错误'))
    }
  } catch (e) {
    message.error('风格卡导入失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    importing.value = false
  }
}

// ============ 评估 ============

/** 触发自动比对评估（调用 deep.evaluate，默认 5 轮） */
async function runEvaluate() {
  if (evaluating.value) return
  // 防御性检查：deep 命名空间是否可用
  if (!window.silly?.deep?.evaluate) {
    message.error('评估接口不可用（deep.evaluate 未就绪）')
    return
  }
  // 检查是否有蒸馏结果
  if (characters.value.length === 0 && worldbookEntries.value.length === 0 && !styleFingerprint.value) {
    message.warning('请先运行深度分析，获取角色卡/世界书/风格指纹后再进行评估')
    return
  }
  evaluating.value = true
  evalResult.value = null
  showFullReport.value = false
  evalProgress.value = { round: 0, maxRounds: 1, metrics: null }
  try {
    // 传入当前蒸馏结果（深拷贝 Vue reactive 对象为纯对象）
    const params = {
      characters: deepCopy(characters.value),
      worldbook: deepCopy(worldbookEntries.value),
      style: normalizedStyleFingerprint.value ? deepCopy(normalizedStyleFingerprint.value) : undefined,
    }
    const res = await window.silly.deep.evaluate(params)
    evalResult.value = res
    if (!res.success) {
      message.error('评估失败：' + (res.error || '未知错误'))
    } else if (res.passed) {
      message.success('评估达标')
    } else {
      message.warning('评估未达标，请查看差异报告')
    }
  } catch (e) {
    message.error('评估失败：' + (e instanceof Error ? e.message : String(e)))
    console.error('[DeepAnalysisPanel] 评估失败:', e)
  } finally {
    evaluating.value = false
  }
}
</script>

<style scoped>
/* ============ 覆盖层与面板容器 ============ */
.da-overlay {
  position: fixed;
  inset: 0;
  background: var(--bg-overlay-l4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.da-panel {
  width: 720px;
  max-width: 92vw;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-lg);
  box-shadow: 0 12px 40px var(--bg-overlay-l4);
  overflow: hidden;
}

/* ============ 顶部标题栏 ============ */
.da-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-12) var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}

.da-title {
  font-size: var(--heading-sm-font-size);
  font-weight: var(--heading-sm-font-weight);
  color: var(--text-default);
}

.da-close {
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

.da-close:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
}

/* ============ 主体（可滚动） ============ */
.da-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-16);
  display: flex;
  flex-direction: column;
  gap: var(--spacer-16);
}

.da-section {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-12);
}

/* ============ 字段与单选组 ============ */
.da-field {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

.da-label {
  font-size: var(--body-sm-strong-font-size);
  font-weight: var(--body-sm-strong-font-weight);
  color: var(--text-secondary);
}

.da-radio-group {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-12);
}

.da-radio {
  display: inline-flex;
  align-items: center;
  gap: var(--spacer-4);
  font-size: var(--body-base-font-size);
  color: var(--text-default);
  cursor: pointer;
  user-select: none;
}

.da-radio input {
  accent-color: var(--bg-brand);
  cursor: pointer;
}

/* ============ 按钮 ============ */
.da-btn {
  padding: var(--spacer-6) var(--spacer-12);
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

.da-btn:hover:not(:disabled) {
  background: var(--bg-overlay-l3);
}

.da-btn.primary {
  background: var(--bg-brand);
  color: var(--text-onbrand);
  border-color: transparent;
  font-weight: 500;
  align-self: flex-start;
}

/* P1-03: 按钮行容器（开始分析 + 取消并排） */
.da-btn-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: var(--spacer-8);
}

.da-btn.primary:hover:not(:disabled) {
  background: var(--bg-brand-hover);
}

.da-btn.small {
  padding: var(--spacer-4) var(--spacer-10);
  font-size: var(--body-xs-font-size);
}

.da-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* ============ 进度条 ============ */
.da-progress {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

.da-progress-label {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
}

.da-metric {
  color: var(--text-default);
  margin-left: var(--spacer-4);
}

.da-progress-bar {
  width: 100%;
  height: 6px;
  background: var(--bg-overlay-l2);
  border-radius: var(--radius-scrollbar-thumb);
  overflow: hidden;
}

.da-progress-fill {
  height: 100%;
  background: var(--bg-brand);
  border-radius: var(--radius-scrollbar-thumb);
  transition: width var(--duration-normal) var(--ease-out);
}

.da-progress-fill.eval {
  background: var(--status-primary-default);
}

/* Task 10: 蒸馏阶段进度条配色（与评估进度条区分） */
.da-progress-fill.stage {
  background: var(--bg-brand);
  background: linear-gradient(90deg, var(--bg-brand), var(--status-primary-default));
}

/* 'all' 模式 4 个独立进度条 */
.da-mode-progress {
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-sm);
}

.da-mode-failed {
  color: var(--status-alert-hover);
  font-size: var(--body-xs-font-size);
  margin-left: var(--spacer-4);
}

.da-mode-done {
  color: var(--status-success-hover);
  font-size: var(--body-xs-font-size);
  margin-left: var(--spacer-4);
}

.da-progress-fill.failed {
  background: var(--status-alert-default);
}

/* 失败区块的标签 */
.da-failed-tag {
  font-size: var(--body-xs-font-size);
  color: var(--status-alert-hover);
  background: var(--status-alert-surface-l1);
  padding: var(--spacer-1) var(--spacer-6);
  border-radius: var(--radius-sm);
  margin-left: var(--spacer-4);
  font-weight: 400;
}

/* ============ 结果区块 ============ */
.da-result-block {
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-md);
  padding: var(--spacer-12);
  background: var(--bg-base-default);
}

.da-result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--spacer-8);
}

.da-result-title {
  font-size: var(--body-base-strong-font-size);
  font-weight: var(--body-base-strong-font-weight);
  color: var(--text-default);
}

.da-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  max-height: 220px;
  overflow-y: auto;
}

.da-item {
  padding: var(--spacer-6) var(--spacer-8);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-sm);
}

.da-item-name {
  font-size: var(--body-sm-strong-font-size);
  font-weight: var(--body-sm-strong-font-weight);
  color: var(--text-default);
  margin-bottom: var(--spacer-2);
}

.da-item-summary {
  font-size: var(--body-xs-font-size);
  color: var(--text-secondary);
  line-height: var(--body-sm-line-height);
}

/* ============ 风格指纹网格 ============ */
.da-style-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacer-8);
}

.da-style-field {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-2);
}

.da-style-field-wide {
  grid-column: 1 / -1;
}

.da-style-key {
  font-size: var(--body-xs-font-size);
  color: var(--text-secondary);
}

.da-style-val {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  word-break: break-word;
}

.da-style-layer {
  display: flex;
  gap: var(--spacer-4);
  margin-top: var(--spacer-4);
  padding-top: var(--spacer-4);
  border-top: 1px solid var(--border-neutral-l1);
}

/* 第四层风格指纹:叙事约束区块(与结构层/作者层对称的分割线 + 标题 + 字段网格) */
.da-style-nc {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  margin-top: var(--spacer-4);
  padding-top: var(--spacer-4);
  border-top: 1px solid var(--border-neutral-l1);
}

/* ============ 评估报告 ============ */
.da-hint {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
}

.da-eval-report {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-12);
  margin-top: var(--spacer-8);
}

.da-eval-summary {
  display: flex;
  align-items: center;
  gap: var(--spacer-12);
}

.da-eval-badge {
  padding: var(--spacer-2) var(--spacer-8);
  border-radius: var(--radius-pill-lg);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
}

.da-eval-badge.pass {
  background: var(--status-success-surface-l2);
  color: var(--status-success-hover);
}

.da-eval-badge.fail {
  background: var(--status-alert-surface-l2);
  color: var(--status-alert-hover);
}

.da-eval-meta {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
}

.da-eval-metrics-summary {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--spacer-6);
  padding: var(--spacer-8) var(--spacer-10);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-sm);
  margin-bottom: var(--spacer-10);
}
.da-eval-metric {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-2);
}
.da-eval-metric-label {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
}
.da-eval-metric-val {
  font-size: var(--body-base-font-size);
  font-weight: 600;
  color: var(--text-default);
}

.da-eval-chars {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
  max-height: 280px;
  overflow-y: auto;
}

.da-eval-char {
  padding: var(--spacer-8) var(--spacer-10);
  border-left: 3px solid var(--border-neutral-l2);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-sm);
}

.da-eval-char.core {
  border-left-color: var(--bg-brand);
}

.da-eval-char.minor {
  border-left-color: var(--accent-slate);
}

.da-eval-char-name {
  font-size: var(--body-sm-strong-font-size);
  font-weight: var(--body-sm-strong-font-weight);
  color: var(--text-default);
  margin-bottom: var(--spacer-4);
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
}

.da-tag {
  padding: var(--spacer-2) var(--spacer-6);
  border-radius: var(--radius-sm);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  background: var(--bg-overlay-l3);
  color: var(--text-secondary);
}

.da-eval-metrics {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
}

.da-sep {
  margin: 0 var(--spacer-4);
  color: var(--text-tertiary);
}

.da-eval-issues {
  margin-top: var(--spacer-4);
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-6);
}

.da-issue {
  font-size: var(--body-xs-font-size);
  color: var(--status-alert-hover);
  background: var(--status-alert-surface-l1);
  padding: var(--spacer-2) var(--spacer-6);
  border-radius: var(--radius-sm);
}

.da-full-report {
  max-height: 320px;
  overflow: auto;
  padding: var(--spacer-12);
  background: var(--bg-base-default);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-sm);
  font-family: var(--font-family-mono);
  font-size: var(--code-terminal-font-size);
  line-height: var(--code-terminal-line-height);
  color: var(--text-default);
  white-space: pre-wrap;
  word-break: break-word;
}

/* ============ 深度分析动态分段增强:预估面板 / 暂停提示 / 成果卡片 ============ */

/* 预估面板：复用 .da-section 的纵向间距，额外无边框轻量化呈现 */
.da-estimate {
  padding: var(--spacer-12);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-md);
}

/* 暂停提示横幅 */
.da-paused-hint {
  padding: var(--spacer-6) var(--spacer-10);
  background: var(--status-alert-surface-l1);
  color: var(--status-alert-hover);
  border-radius: var(--radius-sm);
  font-size: var(--body-sm-font-size);
  border-left: 3px solid var(--status-alert-default);
}

/* 成果卡片：分析完成摘要容器 */
.da-result-card {
  position: relative;
  padding: var(--spacer-12);
  background: var(--bg-base-default);
  border: 1px solid var(--border-neutral-l1);
  border-left: 3px solid var(--bg-brand);
  border-radius: var(--radius-md);
}

.da-result-card-close {
  position: absolute;
  top: var(--spacer-8);
  right: var(--spacer-8);
  width: var(--size-icon-md);
  height: var(--size-icon-md);
}

.da-result-card-summary {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  margin-bottom: var(--spacer-8);
  padding-right: var(--spacer-20);
}

.da-result-card-summary strong {
  color: var(--bg-brand);
  font-weight: 600;
  margin: 0 var(--spacer-2);
}

/* 角色标签组 */
.da-result-card-chars {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-6);
  margin-bottom: var(--spacer-8);
}

.da-char-tag {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-overlay-l2);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-pill-lg);
  color: var(--text-default);
  font-size: var(--body-xs-font-size);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out);
}

.da-char-tag:hover {
  background: var(--bg-overlay-l3);
}

.da-char-tag-name {
  font-weight: 500;
}

.da-char-tag-persona {
  color: var(--text-secondary);
  margin-left: var(--spacer-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 世界书条目列表 */
.da-wb-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
  margin: 0;
  padding: 0;
}

.da-wb-item {
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-sm);
  font-size: var(--body-xs-font-size);
  color: var(--text-default);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out);
}

.da-wb-item:hover {
  background: var(--bg-overlay-l3);
}
</style>
