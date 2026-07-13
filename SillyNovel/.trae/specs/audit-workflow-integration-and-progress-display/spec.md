# 工作链完整性与进度显示审查 Spec

## Why

本审查彻查续写工作链、深度分析工作链的完整性，多智能体编排引擎的实际调用情况，以及进度条显示的准确性。审查发现 **3 类严重问题**：(1) 多智能体编排引擎虽已完整实现并注册，但渲染进程中无任何代码调用，续写仍走串行 `ai:call-stream`，编排引擎处于"死代码"状态；(2) 续写工作链的 `continueWriting` 流式期间不更新任何 UI 状态，用户看不到生成进度；(3) 深度分析 'all' 模式下整体分段进度条因 4 模式分段数不同而永远到不了 100%。

## What Changes

### High 优先级修复（4 项）
- **MODIFIED** `src/stores/writing.ts`：`continueWriting` 的 onChunk 回调增加实时 UI 状态更新（流式字符数、生成进度百分比），与 `creation.ts continueWriting` 实现对齐
- **MODIFIED** `src/stores/writing.ts`：`continueWriting` 注册 `window.silly.ai.onStreamProgress` 监听器消费主进程已发送的 `ai:stream-progress` 事件，更新进度百分比
- **MODIFIED** `src/views/writer/DeepAnalysisPanel.vue`：`allModeSegmentTotal` 计算逻辑改为动态累加各模式的 total（而非 `max(data.total * 4)`），避免 preset 模式段数不同导致进度条永远到不了 100%
- **MODIFIED** `src/views/writer/DeepAnalysisPanel.vue`：修正过时注释"聚合 3 个 Worker"为"聚合 4 个 Worker"

### Medium 优先级修复（2 项）
- **MODIFIED** `src/views/writer/DeepAnalysisPanel.vue`：'all' 模式下 4 个独立进度条的 percent 起点统一为 0-100 独立范围（移除 character=10/worldbuilding=30/style=60/preset=80 的全局偏移），每个模式从 0% 开始独立计算，避免用户产生"preset 快完成"的错觉
- **MODIFIED** `src/views/writer/DeepAnalysisPanel.vue`：单模式下 `stageProgress` 与 `distillProgress` 合并为单一进度条显示，避免两条进度条数值不一致造成用户困惑

### 编排引擎接入决策（需用户确认）
- **现状**：`ai:orchestrate:*` 频道族在主进程和 preload 中完整实现，但 src/ 中无任何调用
- **影响**：续写仍走串行 `ai:call-stream`，推演和风格 Agent 未并行执行，端到端延迟未降低
- **本 spec 不包含接入工作**：接入编排引擎需改写 `continueWriting` 整体流程，属于独立大任务，不在本次审查修复范围内。本 spec 仅修复已暴露的进度显示 bug

## Impact

- Affected specs:
  - `add-multi-agent-orchestration-engine`（编排引擎已实现未接入，本 spec 不处理接入）
  - `audit-concurrency-features-integration`（前一轮审查修复了编排引擎内部 bug，但未发现未接入问题）
  - `optimize-deep-analysis-parallel-execution`（深度分析并行优化的进度显示 bug）
- Affected code:
  - `src/stores/writing.ts`（continueWriting 流式 UI 更新 + onStreamProgress 消费）
  - `src/views/writer/DeepAnalysisPanel.vue`（allModeSegmentTotal 计算 + 注释修正 + percent 起点统一 + 单模式进度条合并）
  - `electron-main/workers/distill-worker-entry.ts`（percent 起点调整，若选择统一为 0-100 独立范围）
- 不涉及数据库 schema 变更
- 不涉及 IPC 频道变更
- 不涉及编排引擎接入（独立任务）

## ADDED Requirements

### Requirement: 续写流式期间实时 UI 进度更新

`writing.ts continueWriting` 的 onChunk 回调 SHALL 更新响应式状态，使 UI 能显示流式生成的字符数和进度百分比，与 `creation.ts continueWriting` 的实现对齐。

#### Scenario: 编辑器内续写显示流式进度
- **WHEN** 用户在编辑器内触发续写（FloatingToolbar 的 handleContinue）
- **AND** LLM 流式返回 chunk
- **THEN** 响应式状态 `generationProgress`（已生成字符数）实时递增
- **AND** 响应式状态 `generationTotal`（maxTokens 目标值）在开始时设定
- **AND** UI 顶部状态栏显示"AI: 生成中（X / Y 字）"
- **AND** 续写完成后 `generationProgress` 和 `generationTotal` 重置为 0

#### Scenario: 续写过程消费 ai:stream-progress 事件
- **WHEN** 主进程发送 `ai:stream-progress` 事件携带 `{ taskId, progress, total }`
- **THEN** `continueWriting` 注册的 `onStreamProgress` 监听器被触发
- **AND** 按 taskId 过滤匹配当前续写任务
- **AND** 更新 `generationProgress` 和 `generationTotal` 状态
- **AND** 续写完成或取消后注销监听器

### Requirement: 深度分析 'all' 模式整体分段进度条准确收敛

`DeepAnalysisPanel.vue` 的 `allModeSegmentTotal` SHALL 动态累加各模式的 total 值，而非假设 4 个模式分段数相同取 `max(data.total * 4)`。

#### Scenario: 4 个模式分段数不同时进度条准确到达 100%
- **WHEN** 'all' 模式下 4 个并行 Worker 分别推送 `deep:distill-progress` 事件
- **AND** character 模式 total=5, worldbuilding total=5, style total=5, preset total=2
- **THEN** `allModeSegmentTotal` 动态累加为 5+5+5+2=17
- **AND** 每收到一个 segment-progress 事件 `allModeSegmentCompleted` 递增 1
- **AND** 进度条最终停在 17/17 = 100%
- **AND** 不会出现进度条卡在 85% 的情况

### Requirement: 'all' 模式 4 个独立进度条 percent 起点统一

`distill-worker-entry.ts` 的 preset 模式 percent 起点 SHALL 与其他模式一致从 0% 开始（或统一从合理起点开始），避免 preset 从 80% 起步造成用户错觉。

#### Scenario: 4 个模式并行时进度条横向可比
- **WHEN** 'all' 模式下 4 个并行 Worker 同时开始
- **THEN** character/worldbuilding/style/preset 4 个进度条均从 0% 或相近低值开始
- **AND** 不会出现 preset 从 80% 起步的情况
- **AND** 用户可横向比较 4 个模式的实际进度

### Requirement: 单模式进度条合并显示

`DeepAnalysisPanel.vue` 单模式（非 'all'）下 SHALL 将 `stageProgress`（阶段百分比）与 `distillProgress`（分段进度）合并为单一进度条，避免两条进度条数值不一致造成困惑。

#### Scenario: 单模式下显示单一进度条
- **WHEN** 用户选择 character/worldbuilding/style/preset 单模式执行
- **THEN** UI 显示一条进度条
- **AND** 进度条标签包含阶段信息（如"正在提取角色..."）和分段信息（如"2 / 5"）
- **AND** 进度条百分比取 stageProgress.percent（阶段硬编码值）与 distillProgress 的分段完成度的较高者
- **AND** 不会出现两条进度条同时显示且数值不一致的情况

## MODIFIED Requirements

### Requirement: DeepAnalysisPanel 注释修正

`DeepAnalysisPanel.vue` 第 686 行注释"聚合 3 个 Worker"SHALL 修正为"聚合 4 个 Worker"，反映 preset 模式加入后的实际情况。

### Requirement: continueWriting 流式 UI 与 ContinuePanel 路径对齐

`writing.ts continueWriting` 的流式 UI 反馈 SHALL 与 `creation.ts continueWriting`（ContinuePanel 路径）保持一致体验，避免编辑器内续写路径体验劣化。

## REMOVED Requirements

### Requirement: 编排引擎接入续写工作链

**Reason**: 编排引擎接入需改写 `continueWriting` 整体流程（从 `ai:call-stream` 切换到 `ai:orchestrate:start`），涉及流式分块处理、辅助 Agent 结果合并、历史结果注入等复杂逻辑，属于独立大任务，不在本次审查修复范围内。

**Migration**: 编排引擎接入将作为独立 spec 处理。本次审查仅修复已暴露的进度显示 bug，并将"编排引擎未接入"作为已知问题记录。
