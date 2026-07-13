# 多 Agent 并发编排引擎 Spec

## Why

SillyNovel 当前的创作管线是严格串行的：蒸馏 → 续写 → 推演 → 风格，四步串行等待导致端到端延迟高达 60-95 秒。其中续写完成后才启动的推演（30-60s）和风格评估（5-10s）其实可与续写并行执行。此外续写/推演/风格 Agent 当前在 Electron 主线程执行，阻塞 IPC 事件循环导致 UI 卡顿。

本方案将串行 Agent 管线升级为并行编排引擎，基于 piscina Worker 池 + AgentOrchestrator 编排服务 + 上下文隔离快照 + "最快结果优先 + 延迟合并"聚合策略，预期端到端创作延迟降低 40-60%。

## What Changes

### 新增模块（5 个核心模块，~800 行）
- **AgentWorkerPool**：基于 piscina 封装 4 类 Agent Worker 的生命周期、任务分发和并发控制（minThreads=2, maxThreads=6, idleTimeout=30s, maxQueue='auto', 堆内存限制 512MB）
- **AgentOrchestrator**：接收创作请求 → 分解子任务 → 并行调度 Worker → 聚合结果。续写为主 Agent（流式输出），推演和风格为辅助 Agent（异步合并）
- **ContextSnapshot**：创建角色卡 + 世界书 + 风格指纹的只读深拷贝快照，分发给各 Worker，确保并行无竞态
- **ResultAggregator**：收集辅助 Agent 异步结果，按"主 Agent 优先"策略合并，2 秒快速合并窗口，历史结果注入下一轮
- **IPC 扩展**：新增 `ai:orchestrate:*` 频道族，暴露编排能力到渲染进程

### 新增 Worker 文件（3 个）
- **continue-worker.ts**：续写 Agent Worker，流式 LLM 调用 + MessagePort 分块
- **reasoning-worker.ts**：推演 Agent Worker，角色状态推演
- **style-worker.ts**：风格 Agent Worker，集成 AiPolisher

### 修改文件
- **distill-worker-entry.ts**：迁移到 piscina 池管理（保持现有 parentPort LLM 代理逻辑不变）
- **preload.ts**：暴露 `window.orchestration` API
- **主进程入口**：调用 `initOrchestration()` 和 `shutdownOrchestration()`
- **electron-builder 配置**：配置 `extraResources` 将 Worker 文件放到 asar 外
- **package.json**：添加 `piscina` 依赖

### 关键适配点（与设计文档的差异）
- **BREAKING** 设计文档中 Worker 直接调用 `callLLMStream` 的方案违反项目硬约束（"Worker 文件不得包含 Electron/DB/Logger 导入"、"所有 LLM 请求必须由主进程代理"）。本方案保持现有 DistillWorker 的 parentPort 消息传递模式：Worker 通过 `parentPort.postMessage({ type: 'llm-request' })` 请求主进程调用 LLMService，主进程通过 `llm-response` 消息回传结果。
- 文件路径从设计文档的 `src/main/` 调整为项目实际的 `electron-main/`
- IPC handler 复用现有 `withErrorHandler` + `safeSend` + `taskId` 过滤模式，与 `ai.ts` 约定一致
- LLM 并发控制复用现有 `Semaphore` 服务，避免并行 Agent 触发 API 限流

## Impact

- **Affected specs**: ai:call-stream 流式协议（新增并行编排频道族，与现有 ai:* 频道隔离）；DistillWorker（迁移到 piscina 池管理）；ContextWeaver（编排器复用其 Prompt 构造能力）；Semaphore（复用于 Worker 池 LLM 并发控制）
- **Affected code**:
  - 新增：`electron-main/agents/{types,pool,orchestrator,snapshot,aggregator}.ts`、`electron-main/ipc/orchestrate.ts`、`electron-main/workers/{continue,reasoning,style}-worker.ts`
  - 修改：`electron-main/workers/distill-worker-entry.ts`、`electron-main/preload.ts`、主进程入口、`electron-builder.yml`、`package.json`
- **依赖**：新增 `piscina` npm 依赖（v5.2.0，MIT，TypeScript 原生支持，零依赖）

## ADDED Requirements

### Requirement: AgentWorkerPool Worker 池管理
系统 SHALL 提供 `AgentWorkerPool` 类，基于 piscina 封装 4 类 Agent Worker（distill/continue/reasoning/style）的生命周期管理。

#### Scenario: 池初始化
- **WHEN** 主进程启动时调用 `initOrchestration()`
- **THEN** 创建 piscina 实例，配置 minThreads=2, maxThreads=6, idleTimeout=30000, maxQueue='auto', concurrentTasksPerWorker=1, resourceLimits.maxOldGenerationSizeMb=512
- **AND** 监听 `error` 和 `needsDrain` 事件并记录日志

#### Scenario: Worker 文件路径解析
- **WHEN** 执行 Agent 任务时
- **THEN** 开发环境从 `electron-main/workers/` 加载，生产环境从 `process.resourcesPath/workers/` 加载（asar 外）
- **AND** 根据 `agentType` 映射到对应 Worker 文件（如 `continue` → `continue-worker.js`）

#### Scenario: 非流式任务执行
- **WHEN** 调用 `pool.run<T>(task, snapshot)`
- **THEN** 通过 piscina 分发任务到空闲 Worker 线程
- **AND** piscina 自动结构化克隆 snapshot 传递给 Worker（物理隔离内存）
- **AND** 返回 Promise<T> 在任务完成时 resolve

#### Scenario: 流式任务执行
- **WHEN** 调用 `pool.runStream<T>(task, snapshot, onChunk)`
- **THEN** 创建 MessageChannel，port2 通过 transferList 转移给 Worker
- **AND** Worker 通过 port.postMessage({ type: 'chunk', data }) 实时传回分块
- **AND** 主进程 port1 接收分块并调用 onChunk 回调
- **AND** 任务完成后关闭 port1

#### Scenario: 优雅关闭
- **WHEN** 调用 `pool.shutdown()`
- **THEN** 等待所有活跃任务完成后关闭池（force: false）
- **WHEN** 调用 `pool.destroy()`
- **THEN** 立即销毁所有 Worker 线程（紧急退出场景）

### Requirement: Worker LLM 代理模式
Worker 文件 MUST NOT 直接调用 LLM API 或导入网络/Electron/DB/Logger 模块，MUST 通过 parentPort 消息传递请求主进程代理 LLM 调用（与现有 DistillWorker 约定一致）。

#### Scenario: Worker 请求 LLM 调用
- **WHEN** Worker 需要调用 LLM（如续写 Worker 需要流式生成文本）
- **THEN** Worker 通过 `parentPort.postMessage({ type: 'llm-request', payload: { prompt, model, temperature, maxTokens, stream: true } })` 发送请求
- **AND** 主进程接收消息后调用 LLMService（复用现有 Semaphore 并发控制）
- **AND** 主进程通过 `worker.postMessage({ type: 'llm-chunk', data })` 实时回传流式分块
- **AND** 主进程通过 `worker.postMessage({ type: 'llm-done', fullText })` 回传完整结果
- **AND** Worker 收到 llm-done 后 resolve Promise 返回 ContinueResult

#### Scenario: Worker 严禁导入清单
- **WHEN** 编写 Worker 文件
- **THEN** MUST NOT import: `electron`、`DatabaseService`、`ConfigStore`、`Logger`、`LLMService`、任何 `services/` 目录模块
- **AND** 只允许 import: `worker_threads`、纯计算工具函数、类型定义

### Requirement: AgentOrchestrator 并行编排
系统 SHALL 提供 `AgentOrchestrator` 类，将创作请求分解为子任务并并行调度 Worker 执行。

#### Scenario: 续写编排
- **WHEN** 收到 `action: 'continue'` 的 OrchestrationRequest
- **THEN** 创建上下文快照（ContextSnapshot.create）
- **AND** 分解为 3 个子任务：continue（主，流式）、reasoning（辅助，非流式）、style（辅助，非流式）
- **AND** 并行启动 reasoning 和 style Worker（不阻塞主输出）
- **AND** 启动 continue Worker（流式输出通过 onStreamChunk 回调）
- **AND** 续写完成即返回主结果（status: 'primary_done'），不等辅助 Agent

#### Scenario: 2 秒快速合并窗口
- **WHEN** 主结果返回后
- **THEN** 等待最多 2 秒收集辅助结果（Promise.race: allSettled vs 2s timeout）
- **AND** 若 2 秒内辅助结果都完成，合并到当前响应（status: 'all_done'）
- **AND** 若 2 秒内未完成，辅助结果异步合并到 pending 队列（供下一轮注入）

#### Scenario: 任务取消
- **WHEN** 调用 `orchestrator.cancel(requestId)`
- **THEN** 通过 AbortController.abort() 取消对应任务的所有 Worker
- **AND** 从 activeTasks Map 中移除

#### Scenario: 辅助 Agent 错误降级
- **WHEN** reasoning 或 style Worker 抛出错误
- **THEN** Promise.catch 捕获并返回 null（不阻塞主输出）
- **AND** 记录 warn 级别日志
- **AND** 用户无感知（主输出正常返回）

#### Scenario: 主 Agent 错误上报
- **WHEN** continue Worker 抛出错误或超时
- **THEN** 通过 `ai:orchestrate:error` 事件上报到渲染进程
- **AND** 包含 requestId、error message、agentType: 'continue'
- **AND** 用户看到"续写失败"错误提示

### Requirement: ContextSnapshot 上下文隔离
系统 SHALL 在每次编排开始时创建只读深拷贝快照，分发给各 Worker 确保无竞态条件。

#### Scenario: 快照创建
- **WHEN** 编排开始时调用 `ContextSnapshot.create({ novelId, chapterId })`
- **THEN** 从数据库读取角色卡、世界书、风格指纹
- **AND** 使用 `structuredClone` 深拷贝
- **AND** 使用 `Object.freeze` 冻结对象
- **AND** 返回 Readonly<T> 类型

#### Scenario: 四层隔离保障
- **WHEN** Worker 访问快照数据
- **THEN** 数据层：structuredClone 确保 Worker 间无共享引用
- **AND** 接口层：Object.freeze 冻结，写入被静默忽略
- **AND** 类型层：Readonly<T> 编译时阻止写入
- **AND** 传输层：piscina workerData 自动结构化克隆

### Requirement: ResultAggregator 结果聚合
系统 SHALL 按"主 Agent 优先"策略聚合并行 Agent 的异步结果。

#### Scenario: 异步结果合并
- **WHEN** 辅助 Agent 完成时调用 `aggregator.mergeAsync(requestId, result)`
- **THEN** 存入 pending 队列（requestId → { reasoning, style }）
- **AND** 当 reasoning 和 style 都完成时，移入 historyResults（保留最近 3 轮）

#### Scenario: 历史结果注入下一轮
- **WHEN** 下一轮编排开始时调用 `aggregator.getHistoryContext()`
- **THEN** 返回最近一轮的 characterUpdates（推演结果）和 styleSuggestions（风格建议）
- **AND** 注入为下一轮创作的上下文

#### Scenario: 过期结果清理
- **WHEN** 编排开始时调用 `aggregator.cleanup(maxAgeMs=300000)`
- **THEN** 删除 pending 队列中超过 5 分钟未完成的结果
- **AND** 记录 warn 日志

### Requirement: IPC 编排频道族
系统 SHALL 新增 `ai:orchestrate:*` 前缀的 IPC 频道，与现有 `ai:*` 频道隔离。

#### Scenario: 启动编排
- **WHEN** 渲染进程调用 `window.orchestration.start(request)`
- **THEN** 主进程 `ai:orchestrate:start` handler 启动编排
- **AND** 立即返回 `{ requestId }`（不阻塞）
- **AND** 流式分块通过 `ai:orchestrate:stream-chunk` 事件推送
- **AND** 主结果完成通过 `ai:orchestrate:primary-done` 或 `ai:orchestrate:all-done` 事件推送

#### Scenario: 取消编排
- **WHEN** 渲染进程调用 `window.orchestration.cancel(requestId)`
- **THEN** 主进程 `ai:orchestrate:cancel` handler 取消任务
- **AND** 返回 true

#### Scenario: 查询异步结果
- **WHEN** 渲染进程调用 `window.orchestration.getAsyncResults(requestId)`
- **THEN** 返回 `{ reasoning, style }`（可能为 null）

#### Scenario: 查询池状态
- **WHEN** 渲染进程调用 `window.orchestration.getStats()`
- **THEN** 返回 PoolStats（threads, idleThreads, queueSize, utilization, needsDrain）

#### Scenario: 错误事件
- **WHEN** 任何 Agent 出错
- **THEN** 通过 `ai:orchestrate:error` 事件推送 `{ requestId, error, agentType }`
- **AND** 主 Agent 错误必须上报，辅助 Agent 错误静默降级

### Requirement: 超时与取消机制
系统 SHALL 为每个 Agent 任务设置超时，超时自动取消。

#### Scenario: 主 Agent 超时
- **WHEN** continue Worker 执行超过 120000ms（2 分钟）
- **THEN** AbortController.abort() 取消任务
- **AND** 抛出 AgentTimeoutError
- **AND** 上报 `ai:orchestrate:error` 事件

#### Scenario: 辅助 Agent 超时
- **WHEN** reasoning 或 style Worker 执行超过 120000ms
- **THEN** AbortController.abort() 取消任务
- **AND** Promise.catch 捕获并返回 null
- **AND** 记录 warn 日志，不阻塞主输出

### Requirement: electron-builder 打包配置
系统 SHALL 配置 `extraResources` 将 Worker 文件放到 asar 外，确保生产环境可加载。

#### Scenario: 打包配置
- **WHEN** electron-builder 打包时
- **THEN** 将 `dist/workers/*-worker.js` 复制到 `resources/workers/`
- **AND** 运行时通过 `process.resourcesPath` 定位 Worker 文件

## MODIFIED Requirements

### Requirement: DistillWorker 迁移到 piscina 池管理
现有 DistillWorker（基于裸 worker_threads）MUST 迁移到 AgentWorkerPool 统一管理，保持现有 parentPort LLM 代理逻辑和解析逻辑不变。

#### Scenario: 迁移后行为不变
- **WHEN** 调用 distill Agent
- **THEN** 通过 `pool.run(task, snapshot)` 分发到 Worker
- **AND** Worker 内部的 parentPort LLM 请求/响应逻辑保持不变
- **AND** 解析结果（CharacterCard/WorldbookEntry/StyleFingerprint）格式不变

### Requirement: preload.ts 暴露编排 API
preload.ts MUST 新增 `window.orchestration` 对象，暴露编排能力到渲染进程。

#### Scenario: API 暴露
- **WHEN** 渲染进程访问 `window.orchestration`
- **THEN** 提供 start、cancel、getAsyncResults、getStats 方法
- **AND** 提供 onStreamChunk、onPrimaryDone、onAllDone、onError 事件监听器
- **AND** 每个事件监听器返回取消订阅函数（用于 onUnmounted 清理）

## REMOVED Requirements

### Requirement: Worker 直接调用 LLM API
**Reason**: 设计文档原文中 continue-worker.ts 直接调用 `callLLMStream`，违反项目硬约束"Worker 文件不得包含网络请求模块"和"所有 LLM 请求必须由主进程代理"。
**Migration**: 改用 parentPort 消息传递模式（与现有 DistillWorker 一致）：Worker 发送 `llm-request` 消息，主进程代理 LLMService 调用后通过 `llm-chunk`/`llm-done` 消息回传。
