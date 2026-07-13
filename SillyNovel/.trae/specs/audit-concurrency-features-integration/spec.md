# 并发功能系统审查与修复 Spec

## Why

近期实施了两个并发功能：(1) 多 Agent 并发编排引擎（piscina Worker 池 + AgentOrchestrator）；(2) 深度分析并行优化（MAX_CONCURRENT_DISTILL=4 + 多进度条 + 失败重试）。经两轮代码审查，共发现 21 个问题，其中 10 个 High（资源泄漏、错误弹窗、响应式失效、UI 状态混乱）、9 个 Medium（超时竞态、类型不一致、功能缺失）、2 个 Low。本 spec 定义修复计划，确保并发功能稳定可用、跨功能互通无碍。

## What Changes

### High 优先级修复（10 项）
- **MODIFIED** `electron-main/agents/orchestrator.ts`：填充 activeTasks Map 使 shutdown 能取消活跃任务；主 Agent 错误时取消辅助 Agent；runWithTimeout 超时触发 abortController.abort()；2 秒合并窗口 setTimeout 清理
- **MODIFIED** `electron-main/agents/pool.ts`：handleLlmRequest postMessage 前防护 port 关闭；catch 块内 postMessage 用 try-catch 包裹避免 unhandledRejection；传递 humanityLevel/onTruncated 给 LLMService
- **MODIFIED** `electron-main/workers/distill-worker-entry.ts`：preset 模式进度消息正确显示"预设"而非"风格"
- **MODIFIED** `src/views/writer/DeepAnalysisPanel.vue`：completedModes 用 new Set 重新赋值触发响应式；retryMode 用独立 AbortController 避免并发覆盖；用户主动取消时不填充 failedModes
- **MODIFIED** `electron-main/workers/distill-worker-entry.ts`：隔离 parentPort 路径与 piscina 默认导出，避免 process.exit 误触发

### Medium 优先级修复（9 项）
- **MODIFIED** `electron-main/agents/orchestrator.ts`：120s 超时改为 100s 避免与 Worker 内部 120s 竞态
- **MODIFIED** `electron-main/agents/pool.ts`：cancel 后通过 commPort 发送 cancel 消息通知 Worker 主动终止（避免卡 120s）
- **MODIFIED** `electron-main/agents/aggregator.ts`：getPendingResults 返回完整 PendingResults 或修正 preload.ts 类型声明
- **MODIFIED** `electron-main/agents/pool.ts`：getWorkerPath 为 distill 类型返回 distill-worker-entry.js
- **MODIFIED** `electron-main/agents/pool.ts`：port1.on('message') 增加 progress 消息处理分支
- **MODIFIED** `src/views/writer/DeepAnalysisPanel.vue`：retryMode 期间显示取消按钮
- **MODIFIED** `electron-main/ipc/distill-deep.ts`：评估移除 Worker 内部 SimpleSemaphore（或调为 1）减少无意义排队
- **MODIFIED** `electron-main/main.ts`：修正 shutdownOrchestration 注释（异步非同步）
- **MODIFIED** `electron-main/agents/types.ts`：AgentTask 增加 humanityLevel 字段

### Low 优先级（2 项，可选）
- pool.ts 错误日志区分 port 关闭与 LLM 失败
- pool.ts result as T 添加 type 字段校验（可接受现状）

## Impact

- Affected code:
  - `electron-main/agents/orchestrator.ts`（activeTasks 填充 + 错误取消 + 超时 abort + 定时器清理 + 超时调整）
  - `electron-main/agents/pool.ts`（postMessage 防护 + unhandledRejection 修复 + humanityLevel 传递 + cancel 通知 + getWorkerPath 修正 + progress 转发）
  - `electron-main/agents/aggregator.ts`（getPendingResults 返回类型）
  - `electron-main/agents/types.ts`（AgentTask.humanityLevel）
  - `electron-main/workers/distill-worker-entry.ts`（preset 进度消息 + parentPort 隔离）
  - `electron-main/ipc/distill-deep.ts`（SimpleSemaphore 评估）
  - `electron-main/main.ts`（注释修正）
  - `src/views/writer/DeepAnalysisPanel.vue`（completedModes 响应式 + retryMode 独立 AC + 取消不填充 failedModes + 重试取消按钮）
- 不涉及数据库 schema 变更
- 不涉及 Worker R-08 约束变更（Worker 仍不导入 Electron/DB/Logger）

## ADDED Requirements

### Requirement: 编排器活跃任务追踪与 shutdown 联动

AgentOrchestrator SHALL 在 orchestrate() 入口将 requestId 和 abortController 注册到 activeTasks Map，在 finally 块中移除，使 shutdown() 能遍历 activeTasks 取消所有活跃任务。

#### Scenario: 应用退出时取消活跃编排
- **WHEN** 应用 before-quit 触发 shutdownOrchestration()
- **THEN** 所有正在执行的编排任务的 AbortController 被 abort()
- **AND** Worker 线程及时释放（不等待 120s 超时）

### Requirement: 主 Agent 错误时取消辅助 Agent

主 Agent（continue）错误时，AgentOrchestrator SHALL 取消 reasoning 和 style 辅助 Agent，避免资源继续占用。

#### Scenario: 主 Agent 失败后辅助 Agent 被取消
- **WHEN** continuePromise reject（主 Agent 错误）
- **THEN** orchestrator 调用 cancel(requestId) 取消所有 3 个子任务
- **AND** 辅助 Agent 的 Worker 线程及时释放
- **AND** 错误通过 IPC error 事件上报前端

### Requirement: 超时联动 AbortController

runWithTimeout 超时后 SHALL 调用 abortController.abort() 终止 piscina 任务，而非仅 reject Promise.race。

#### Scenario: 编排任务超时
- **WHEN** 任务执行超过 100s（orchestrator 超时，小于 Worker 内部 120s）
- **THEN** abortController.abort() 被调用
- **AND** piscina pool.run 的 Promise 以 AbortError reject
- **AND** Worker 线程及时释放

### Requirement: LLM 代理 postMessage 安全防护

pool.ts handleLlmRequest 在 postMessage 前 SHALL 防护 port 已关闭的情况，避免 ERR_CLOSED_MESSAGE_CHANNEL 抛错变为 unhandledRejection。

#### Scenario: Worker 完成后 port1 已关闭时 LLM 响应到达
- **WHEN** Worker 已 return 但 LLM 流式调用仍在进行
- **AND** port1 在 finally 块已关闭
- **THEN** handleLlmRequest 的 postMessage 被 try-catch 包裹
- **AND** 错误被静默记录而非抛出 unhandledRejection

### Requirement: 编排 LLM 调用传递 humanityLevel 和截断回调

pool.ts handleLlmRequest SHALL 从 Worker 请求中读取 humanityLevel 和 onTruncated 回调，传递给 LLMService.callLLM，使 L2 扰动可配置、截断可通知。

#### Scenario: 编排请求指定 humanityLevel
- **WHEN** Worker 发送 llm-request 且 payload 包含 humanityLevel
- **THEN** LLMService.callLLM 接收该 humanityLevel 参数
- **AND** L2 扰动按指定强度生效

#### Scenario: LLM 因 max_tokens 截断时通知 Worker
- **WHEN** LLMService 检测到 finish_reason==='length'
- **THEN** onTruncated 回调被触发
- **AND** pool 通过 port.postMessage 通知 Worker（llm-done 消息携带 truncated 标志）
- **AND** Worker 可在返回结果中标记截断

### Requirement: cancel 通知 Worker 主动终止

pool.ts cancel(taskId) 在 abortController.abort() 后 SHALL 通过额外机制通知 Worker 主动终止 LLM 请求，避免 Worker 卡 120s 超时。

#### Scenario: 用户取消编排任务
- **WHEN** cancel(taskId) 被调用
- **THEN** abortController.abort() 触发 piscina Promise reject
- **AND** Worker 收到取消通知（通过 parentPort 或 commPort 消息）
- **AND** Worker 内部 requestLlm/requestLlmStream 主动 reject
- **AND** Worker 线程及时释放

### Requirement: preset 模式进度消息正确显示

distill-worker-entry.ts 的 preset 模式进度消息 SHALL 显示"预设"相关文本，而非错误继承 style 模式的"风格"文本。

#### Scenario: 'all' 模式下 preset 进度条显示
- **WHEN** preset 模式 Worker 推送进度
- **THEN** stageName 为 'preset'
- **AND** startMessage 为"正在提取预设..."
- **AND** midMessage 为"预设提取完成,正在解析..."
- **AND** 前端预设进度条 message 字段显示"正在提取预设..."

### Requirement: completedModes 响应式更新

DeepAnalysisPanel.vue 的 completedModes Set 修改时 SHALL 用 new Set(...) 重新赋值触发 Vue 3 响应式更新。

#### Scenario: 'all' 模式下某模式完成
- **WHEN** runDistillMode 的某模式成功完成
- **THEN** completedModes 用 `new Set([...completedModes.value, m])` 重新赋值
- **AND** 模板中整体进度条（completedModes.size / 4 * 100）更新
- **AND** allModeProgressText 计算属性更新

### Requirement: retryMode 独立 AbortController

DeepAnalysisPanel.vue 的 retryMode SHALL 为每次调用创建独立的 AbortController，不修改模块级共享的 abortController，避免并发重试时互相覆盖。

#### Scenario: 用户连续点击多个失败模式重试
- **WHEN** 用户先点击 character 重试，再点击 worldbuilding 重试
- **THEN** 两个 retryMode 调用使用独立的 AbortController
- **AND** 一个重试完成后的 finally 块不影响另一个重试的 abortController
- **AND** 组件卸载时所有重试都能被正确取消

### Requirement: 用户主动取消不填充 failedModes

DeepAnalysisPanel.vue 的 startDistill 'all' 分支 SHALL 区分用户主动取消（AbortError）和真实失败，主动取消时不将模式加入 failedModes。

#### Scenario: 用户点击停止按钮取消 'all' 模式
- **WHEN** 用户在 'all' 模式执行中点击"停止分析"
- **THEN** Promise.allSettled 的 rejected 结果中 AbortError 被识别
- **AND** 对应模式不加入 failedModes
- **AND** UI 不显示"重试"按钮
- **AND** cancelAnalysis 的 failedModes 重置不被 startDistill 覆盖

### Requirement: parentPort 与 piscina 路径隔离

distill-worker-entry.ts SHALL 隔离 parentPort 监听器与 piscina 默认导出，避免 piscina 路径下 parentPort 监听器误触发 process.exit。

#### Scenario: piscina 加载 distill-worker-entry.ts
- **WHEN** piscina 将此文件作为 Worker 入口加载
- **THEN** 模块级 parentPort 监听器不注册或不处理 piscina 任务消息
- **AND** 默认导出函数被正确调用
- **AND** process.exit 不被触发

## MODIFIED Requirements

### Requirement: 编排超时配置

orchestrator.ts 的 runWithTimeout 超时从 120000ms 调整为 100000ms，小于 Worker 内部 120000ms 超时，避免竞态。

### Requirement: 2 秒合并窗口定时器清理

orchestrator.ts 的 2 秒合并窗口 Promise.race 结束后 SHALL 清理 setTimeout，避免定时器悬挂。

### Requirement: getPendingResults 返回类型一致性

aggregator.ts 的 getPendingResults 返回类型 SHALL 与 preload.ts 暴露的 PendingResults 类型一致，避免前端访问 undefined 字段。

### Requirement: pool getWorkerPath 文件名映射

pool.ts 的 getWorkerPath SHALL 为 distill 类型返回正确的文件名 distill-worker-entry.js。

### Requirement: pool progress 消息转发

pool.ts 的 port1.on('message') SHALL 处理 type:'progress' 消息，通过回调转发到调用方（IPC handler），使 piscina 路径的 distill 进度能到达前端。

### Requirement: retryMode 期间显示取消按钮

DeepAnalysisPanel.vue 的 retryMode 执行期间 SHALL 显示取消按钮，允许用户取消正在进行的重试。

## REMOVED Requirements

### Requirement: 移除 Worker 内部 SimpleSemaphore

**Reason**: distill-worker-entry.ts 内部的 SimpleSemaphore（cloud=3, local=6）与 LLMService 的全局 Semaphore（cloud=3, local=6）重复。4 个 Worker × 3 并发 = 12 个请求在 LLMService 排队，SimpleSemaphore 的限制无意义且增加排队开销。移除后由 LLMService Semaphore 统一控制并发。

**Migration**: 移除 SimpleSemaphore 实例化和 acquire/release 调用，直接调用 LLM（parentPort/commPort 请求）。

### Requirement: pool.ts result as T 运行时类型检查

**Reason**: piscina 标准模式依赖类型断言，添加运行时类型检查会增加开销且非惯例。Worker 返回值已携带 type 字段，调用方在 orchestrate 中可自行校验。保持现状。

**Migration**: 无需迁移。
