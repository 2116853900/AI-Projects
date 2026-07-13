# 编排引擎接入续写工作链 Spec

## Why

多智能体编排引擎（`ai:orchestrate:*`）已完整实现并注册，但渲染进程从未调用，续写仍走串行 `ai:call-stream`。设计文档中"主 Agent + 辅助 Agent 并行"的能力未实际启用，端到端延迟未降低。本 spec 将续写工作链切换到编排引擎，使续写（主 Agent）、推演（辅助 Agent）、风格评估（辅助 Agent）并行执行，预期端到端延迟降低 40-60%。

## What Changes

### 渲染进程修改
- **MODIFIED** `src/types/electron.d.ts`：补全 `SillyAPI.orchestration` 类型声明（8 个方法），消除 TS 编译错误
- **MODIFIED** `src/stores/writing.ts`：`continueWriting` 从 `ai:call-stream` 切换到 `ai:orchestrate:start`，保留 ContextWeaver 构造逻辑（`buildWeaverInput`），将 weaverInput 传入编排引擎
- **MODIFIED** `src/stores/writing.ts`：`cancelGeneration` 从 `ai:cancel` 切换到 `orchestration.cancel`
- **MODIFIED** `src/stores/writing.ts`：`abortInFlightRequests` 增加 `orchestration.cancel` 调用

### 主进程修改
- **MODIFIED** `electron-main/agents/types.ts`：`OrchestrationRequest.params` 增加 `weaverInput?: ContextWeaverInput` 字段
- **MODIFIED** `electron-main/agents/orchestrator.ts`：`orchestrate()` 方法检测 `params.weaverInput`，调用 `weaveContext` 构造 messages 传入 continueTask；调用 `aggregator.getHistoryContext()` 注入风格建议到下一轮
- **MODIFIED** `electron-main/workers/continue-worker.ts`：支持 `task.params.messages`（有则用 ContextWeaver 构造的 messages，无则用简化 prompt）

### 不修改
- `electron-main/ipc/orchestrate.ts`：IPC handler 已完整实现，无需修改
- `electron-main/preload.ts`：orchestration API 已完整暴露，无需修改
- `reasoning-worker.ts` / `style-worker.ts`：辅助 Worker 无需修改
- `electron-main/agents/aggregator.ts`：合并逻辑已完整，`getHistoryContext` 已实现

### 关键设计决策
- **复用 ContextWeaver**：orchestrator 调用 `weaveContext(weaverInput)` 构造 messages，保留世界书触发/L2 扰动/关系网络等全部能力
- **静默合并+历史注入**：辅助 Agent 结果通过 aggregator 自动合并，下一轮编排注入风格建议；前端不主动消费 all-done 结果
- **L3 后处理（AiPolisher）**：暂不接入编排引擎，保持简化。L2 扰动已通过 ContextWeaver 复用
- **截断检测**：继续用字符数估算（`text.length >= maxTokens * 0.95`）

## Impact

- Affected specs:
  - `add-multi-agent-orchestration-engine`（编排引擎接入续写，启用并行能力）
  - `audit-workflow-integration-and-progress-display`（进度事件源从 `ai:stream-progress` 切换到 `ai:orchestrate:stream-chunk`）
- Affected code:
  - `src/types/electron.d.ts`（orchestration 类型声明补全）
  - `src/stores/writing.ts`（continueWriting/cancelGeneration/abortInFlightRequests 切换）
  - `electron-main/agents/types.ts`（OrchestrationRequest.params.weaverInput）
  - `electron-main/agents/orchestrator.ts`（weaveContext 调用 + 历史注入）
  - `electron-main/workers/continue-worker.ts`（双模式 prompt）
- 不涉及数据库 schema 变更
- 不涉及 IPC 频道变更
- **BREAKING**：续写流程从串行切换到并行编排，辅助 Agent 并行执行消耗额外 LLM 调用

## ADDED Requirements

### Requirement: SillyAPI.orchestration 类型声明

`src/types/electron.d.ts` 的 `SillyAPI` 接口 SHALL 声明 `orchestration` 属性，包含 8 个方法的完整类型签名。

#### Scenario: 渲染进程调用 orchestration API 无类型错误
- **WHEN** 渲染进程代码调用 `window.silly.orchestration.start(request)`
- **THEN** TypeScript 编译无 `Property 'orchestration' does not exist` 错误
- **AND** 8 个方法（start/cancel/getAsyncResults/getStats/onStreamChunk/onPrimaryDone/onAllDone/onError）均有类型签名

### Requirement: 编排引擎复用 ContextWeaver

`orchestrator.ts` 的 `orchestrate()` 方法 SHALL 在 `params.weaverInput` 存在时调用 `weaveContext` 构造 messages，传入 continueTask。

#### Scenario: 续写请求携带 weaverInput
- **WHEN** OrchestrationRequest.params.weaverInput 存在
- **THEN** orchestrator 注入 `customPrefixEnabled` 和 `customSystemPrefix` 配置
- **AND** 调用 `weaveContext(weaverInput)` 获取 messages
- **AND** 将 messages 作为 `continueTask.params.messages` 传入
- **AND** continue-worker 使用传入的 messages

#### Scenario: 续写请求未携带 weaverInput（兼容场景）
- **WHEN** params.weaverInput 为 undefined
- **THEN** continue-worker 回退到自建简化 prompt

### Requirement: continue-worker 双模式 prompt

`continue-worker.ts` SHALL 支持 `task.params.messages` 字段：有值时直接使用，无值时回退到自建简化 prompt。

#### Scenario: Worker 收到 ContextWeaver 构造的 messages
- **WHEN** task.params.messages 存在且非空数组
- **THEN** Worker 直接使用该 messages 调用 LLM
- **AND** 跳过 buildContinueSystemPrompt 和 buildContinueUserPrompt

#### Scenario: Worker 未收到 messages（回退模式）
- **WHEN** task.params.messages 为 undefined 或空数组
- **THEN** Worker 使用自建简化 prompt

### Requirement: 辅助 Agent 结果历史注入

`orchestrator.ts` 的 `orchestrate()` 方法 SHALL 在构造 continueTask 前调用 `aggregator.getHistoryContext()`，将上轮风格建议轻量注入续写 instruction。

#### Scenario: 第二轮续写注入上轮风格建议
- **WHEN** 用户连续进行两次续写
- **AND** 第一轮的 style Agent 返回了 suggestions
- **THEN** 第二轮 orchestrate() 调用 getHistoryContext() 获取上轮 suggestions
- **AND** 将 suggestions 追加到 continueTask 的 instruction 末尾
- **AND** 推演结果（characterUpdates）不注入续写 instruction

#### Scenario: 首次续写无历史上下文
- **WHEN** historyResults 为空
- **THEN** 不注入任何历史上下文

### Requirement: continueWriting 切换到编排引擎

`writing.ts` 的 `continueWriting` SHALL 调用 `window.silly.orchestration.start` 启动编排，通过事件监听器消费流式输出和结果。

#### Scenario: 续写启动编排
- **WHEN** 用户点击续写按钮
- **THEN** continueWriting 构造 OrchestrationRequest（action: 'continue'）
- **AND** 保留 buildWeaverInput 调用，将 ContextWeaverInput 作为 params.weaverInput 传入
- **AND** 调用 `window.silly.orchestration.start(request)` 启动编排
- **AND** 立即获得 requestId，设置 currentTaskId = requestId

#### Scenario: 流式输出实时更新 UI
- **WHEN** 主进程推送 `ai:orchestrate:stream-chunk` 事件
- **THEN** onStreamChunk 监听器按 requestId 过滤
- **AND** fullText 累加 chunk
- **AND** generationProgress 更新（+= chunk.length）

#### Scenario: 续写完成后后处理
- **WHEN** 主进程推送 `ai:orchestrate:primary-done` 事件
- **THEN** onPrimaryDone 监听器按 requestId 过滤
- **AND** 对 text 执行 `{{char:XX}}` 占位符移除
- **AND** 追加到编辑器
- **AND** 截断检测触发 truncatedWarning

#### Scenario: 续写错误处理
- **WHEN** 主进程推送 `ai:orchestrate:error` 事件
- **THEN** onError 监听器按 requestId 过滤
- **AND** 调用 reportError 上报错误
- **AND** Promise reject 触发 finally 块清理

### Requirement: cancelGeneration 切换到编排引擎

`writing.ts` 的 `cancelGeneration` SHALL 调用 `window.silly.orchestration.cancel(requestId)` 取消编排任务。

#### Scenario: 用户点击取消按钮
- **WHEN** 用户在续写过程中点击"停止"
- **THEN** cancelGeneration 调用 `window.silly.orchestration.cancel(currentTaskId)`
- **AND** isGenerating 重置为 false
- **AND** currentTaskId 重置为 null

### Requirement: abortInFlightRequests 联动取消编排

`writing.ts` 的 `abortInFlightRequests` SHALL 在项目切换等场景联动取消正在执行的编排任务。

#### Scenario: 项目切换时取消在途编排
- **WHEN** 用户切换项目触发 abortInFlightRequests
- **AND** currentTaskId 存在
- **THEN** 调用 `window.silly.orchestration.cancel(currentTaskId)`
- **AND** continueGuard.acquire() 使在途回调失效

## MODIFIED Requirements

### Requirement: OrchestrationRequest.params 扩展

`types.ts` 的 `OrchestrationRequest.params` 接口增加 `weaverInput?: ContextWeaverInput` 可选字段。

### Requirement: continueWriting 竞态保护保留

`continueGuard` token 保护机制 SHALL 保留，在所有事件监听器回调中执行 `continueGuard.isValid(myToken)` 检查。

### Requirement: guardTimer 120 秒兜底保留

`guardTimer` 120 秒超时兜底 SHALL 保留，作为额外保险防止 UI 卡死。

## REMOVED Requirements

### Requirement: localTaskId 占位机制

**Reason**: `orchestration.start` 立即同步返回 requestId，不需要 `local-` 前缀占位机制。

**Migration**: 移除 `localTaskId` 变量和相关检查逻辑。`cancelGeneration` 移除 `tid.startsWith('local-')` 分支。

### Requirement: onStreamProgress 监听

**Reason**: 编排引擎没有 `progress` 事件，进度仅通过 `stream-chunk` 的 chunk.length 累加。

**Migration**: `generationProgress` 改为仅通过 `onStreamChunk` 回调更新。`generationTotal` 在 continueWriting 入口设为 maxTokens。
