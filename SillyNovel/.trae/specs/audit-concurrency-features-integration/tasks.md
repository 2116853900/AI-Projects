# Tasks

- [x] Task 1: orchestrator.ts 资源泄漏与超时联动修复
  - [x] SubTask 1.1: 在 orchestrate() 入口 `this.activeTasks.set(requestId, abortController)`，在 finally 块 `this.activeTasks.delete(requestId)`
  - [x] SubTask 1.2: 主 Agent `await continuePromise` 包裹 try-catch，catch 块调用 `this.cancel(requestId)` 取消所有子任务后 rethrow
  - [x] SubTask 1.3: runWithTimeout 超时分支调用 `abortController.abort()`，需将 abortController 作为参数传入 runWithTimeout
  - [x] SubTask 1.4: 2 秒合并窗口用 `const timer = setTimeout(...)` 保存引用，Promise.race 结束的 finally 块 `clearTimeout(timer)`
  - [x] SubTask 1.5: decomposeTasks 的 timeout 从 120000 改为 100000（小于 Worker 内部 120s）
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 2: pool.ts postMessage 防护与 LLM 参数传递
  - [x] SubTask 2.1: handleLlmRequest 的所有 `port.postMessage(...)` 调用用 try-catch 包裹，catch 内仅 logger.warn 不 rethrow（避免 unhandledRejection）
  - [x] SubTask 2.2: handleLlmRequest 从 `msg.payload` 读取 `humanityLevel`（可选），传给 `llmService.callLLM` 第 5 参数；onTruncated 回调通过 `port.postMessage({ type:'llm-done', requestId, fullText, truncated })` 传回 Worker
  - [x] SubTask 2.3: cancel(taskId) 在 abortController.abort() 后，遍历 activeChannels 找到对应 taskId 的 channel，通过 `port1.postMessage({ type:'cancel', taskId })` 通知 Worker（Worker 需监听 commPort 的 cancel 消息主动 reject）
  - [x] SubTask 2.4: getWorkerPath 为 `agentType === 'distill'` 返回 `distill-worker-entry.js`（而非 `distill-worker.js`）
  - [x] SubTask 2.5: port1.on('message') 增加 `else if (msg.type === 'progress')` 分支，调用可选的 `onProgress` 回调（run/runStream 签名增加 onProgress 参数）
  - [x] SubTask 2.6: handleLlmRequest catch 块日志区分 `ERR_CLOSED_MESSAGE_CHANNEL`（port 已关闭，静默）与真实 LLM 错误
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 3: types.ts 与 aggregator.ts 类型一致性
  - [x] SubTask 3.1: types.ts 的 AgentTask 接口增加 `humanityLevel?: number` 字段（可选，默认 0.5）
  - [x] SubTask 3.2: aggregator.ts getPendingResults 返回完整 PendingResults 对象（从 Map 中返回 pending 条目本身，含 requestId/completedAt/createdAt），或修改 preload.ts 类型声明为 `{ reasoning: ReasoningResult | null; style: StyleResult | null }`
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 4: distill-worker-entry.ts preset 进度与路径隔离
  - [x] SubTask 4.1: 修复 parentPort 路径（第 1025-1027 行）和默认导出路径（第 1492-1494 行）的 preset 模式进度消息：增加 `mode === 'preset'` 分支，stageName='preset'，startMessage='正在提取预设...'，midMessage='预设提取完成,正在解析...'，startPercent=80，midPercent=90
  - [x] SubTask 4.2: 在模块级 `parentPort?.on('message', ...)` 监听器入口增加 piscina 环境检测：检查 `workerData` 是否包含 piscina 标志（如 `workerData.__piscina__`），若是则不注册 parentPort 监听器；或检查消息格式是否为 DistillRequest（无 sourceText 字段则忽略）
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 5: DeepAnalysisPanel.vue 响应式与重试修复
  - [x] SubTask 5.1: 将第 1497 行 `completedModes.value.add(m)` 改为 `completedModes.value = new Set([...completedModes.value, m])`
  - [x] SubTask 5.2: retryMode 创建局部 `const retryAbortController = new AbortController()`，不修改模块级 `abortController`；runDistillMode 调用时传局部 controller 的 signal；finally 块不恢复模块级 abortController
  - [x] SubTask 5.3: startDistill 'all' 分支的 `results.forEach` 中，检查 `r.reason instanceof DOMException && r.reason.name === 'AbortError'`，若是则跳过加入 failedModes
  - [x] SubTask 5.4: retryMode 期间设置 `retryingModes` 已有，模板中当 `retryingModes.size > 0` 时显示取消按钮（或复用 running 状态逻辑），点击取消时遍历 retryingModes 对应的 AbortController abort
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 6: main.ts 注释修正
  - [x] SubTask 6.1: 将第 473 行注释"Worker 池内部 destroy() 会同步销毁"修正为"shutdownOrchestration 是异步的，before-quit 不 await，Worker 线程由 Node.js 进程退出时强制 terminate"
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 7: 类型检查与构建验证
  - [x] SubTask 7.1: `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
  - [x] SubTask 7.2: `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
  - [x] SubTask 7.3: `node node_modules/vite/bin/vite.js build` 成功
  - [x] 验证：三项构建验证全部通过

# Task Dependencies

- Task 2.2（传递 humanityLevel）依赖 Task 3.1（AgentTask.humanityLevel 字段）—— 可并行，但需确保类型定义一致
- Task 2.3（cancel 通知 Worker）需要 Worker 文件（continue/reasoning/style）增加 commPort cancel 消息监听，复杂度较高，可作为可选增强
- Task 2.5（progress 转发）需修改 run/runStream 签名，调用方（orchestrator/IPC handler）需同步调整
- Task 1、3、4、5、6 可并行（修改不同文件，无依赖）
- Task 7 依赖 Task 1-6 全部完成

# 可选增强（不阻塞主流程）

- 移除 distill-worker-entry.ts 内部 SimpleSemaphore（无 bug，仅性能开销，风险：需验证移除后并发行为）
- Worker 文件增加 commPort cancel 消息监听（配合 Task 2.3，使取消时 Worker 主动 reject 而非卡 120s）
- pool.ts result as T 添加 type 字段运行时校验（可接受现状）
