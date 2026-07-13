# 多 Agent 并发编排引擎 实施检查清单

## Phase 1: Worker 池 + 类型定义

- [x] piscina v5.2.0 已添加到 package.json dependencies
- [x] `electron-main/agents/types.ts` 定义了 AgentType、AgentTask、AgentResult、ContinueResult、ReasoningResult、StyleResult、OrchestrationRequest、OrchestrationResult、PoolStats、StreamMessage 类型
- [x] `electron-main/agents/pool.ts` 的 AgentWorkerPool 类配置了 minThreads=2, maxThreads=6, idleTimeout=30000, maxQueue='auto', concurrentTasksPerWorker=1, resourceLimits.maxOldGenerationSizeMb=512
- [x] AgentWorkerPool.getWorkerPath 在开发环境从 electron-main/workers/ 加载，生产环境从 process.resourcesPath/workers/ 加载
- [x] AgentWorkerPool.run 实现非流式任务执行（piscina 自动克隆 snapshot）
- [x] AgentWorkerPool.runStream 实现流式任务执行（MessageChannel + transferList 转移 port2）
- [x] AgentWorkerPool.shutdown/destroy/getStats 方法实现
- [x] pool 监听 error 和 needsDrain 事件并记录日志
- [x] `electron-main/workers/continue-worker.ts` 通过 parentPort 请求主进程代理 LLM 流式调用，通过 MessagePort 回传分块
- [x] `electron-main/workers/reasoning-worker.ts` 通过 parentPort 请求主进程代理 LLM 调用（非流式）
- [x] `electron-main/workers/style-worker.ts` 通过 parentPort 请求主进程代理 LLM 调用（非流式），集成 AiPolisher
- [x] 所有 Worker 文件不导入 electron/DatabaseService/ConfigStore/Logger/LLMService（仅允许 worker_threads、纯计算工具、类型定义）
- [x] electron-builder 配置了 extraResources 将 dist/workers/*-worker.js 复制到 resources/workers/
- [x] distill-worker-entry.ts 迁移到 piscina 池管理，parentPort LLM 代理逻辑不变

## Phase 2: 编排器 + 聚合器

- [x] `electron-main/agents/snapshot.ts` 的 ContextSnapshot.create 从数据库读取角色卡/世界书/风格指纹
- [x] ContextSnapshot 使用 structuredClone 深拷贝 + Object.freeze 冻结 + Readonly<T> 类型约束
- [x] ContextSnapshot.readonly() 返回只读视图
- [x] `electron-main/agents/aggregator.ts` 的 ResultAggregator.mergeAsync 存入 pending 队列
- [x] ResultAggregator 在 reasoning 和 style 都完成时移入 historyResults（保留最近 3 轮）
- [x] ResultAggregator.getHistoryContext 返回最近一轮的 characterUpdates 和 styleSuggestions
- [x] ResultAggregator.cleanup 清理超过 5 分钟未完成的 pending 结果
- [x] `electron-main/agents/orchestrator.ts` 的 AgentOrchestrator.orchestrate 实现并行编排
- [x] 编排流程：创建快照 → 分解子任务 → 并行启动辅助 Agent → 启动主 Agent 流式输出 → 等待主结果 → 2 秒快速合并窗口
- [x] decomposeTasks 分解为 continue（主，流式）、reasoning（辅助，温度 0.3）、style（辅助，温度 0.2）三个子任务
- [x] cancel 方法通过 AbortController.abort() 取消任务
- [x] 辅助 Agent 错误通过 Promise.catch 降级返回 null，不阻塞主输出
- [x] 主 Agent 错误抛出并触发 IPC error 事件
- [x] runWithTimeout 实现 120000ms 超时取消
- [x] shutdown 取消所有活跃任务并关闭池

## Phase 3: IPC + preload + 主进程集成

- [x] `electron-main/ipc/orchestrate.ts` 实现 initOrchestration 和 shutdownOrchestration
- [x] 注册 ai:orchestrate:start handler，立即返回 requestId，通过事件推送 stream-chunk/primary-done/all-done
- [x] 注册 ai:orchestrate:cancel handler
- [x] 注册 ai:orchestrate:getAsyncResults handler
- [x] 注册 ai:orchestrate:stats handler
- [x] IPC handler 复用 withErrorHandler 和 safeSend
- [x] 主 Agent 错误通过 ai:orchestrate:error 事件上报
- [x] preload.ts 新增 window.orchestration 对象
- [x] window.orchestration 暴露 start、cancel、getAsyncResults、getStats 方法
- [x] window.orchestration 暴露 onStreamChunk、onPrimaryDone、onAllDone、onError 事件监听器，每个返回取消订阅函数
- [x] window.orchestration 有 TypeScript 类型声明
- [x] 主进程入口在 app.whenReady 调用 initOrchestration()
- [x] 主进程入口在 app.on('before-quit') 调用 shutdownOrchestration()
- [x] Worker parentPort 的 llm-request 消息被桥接模块监听
- [x] 桥接模块收到 llm-request 后调用 LLMService（复用 Semaphore 并发控制）
- [x] 流式调用时通过 worker.postMessage({ type: 'llm-chunk', data }) 实时回传分块
- [x] 调用完成后通过 worker.postMessage({ type: 'llm-done', fullText }) 回传完整结果

## Phase 4: 回归验证

- [x] `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
- [x] `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit` 无错误
- [x] `node node_modules/vite/bin/vite.js build` 成功
- [x] 现有 ai:call / ai:call-stream / distill 功能未受影响（无回归）
- [x] 现有 DistillWorker 迁移后行为不变（角色/世界书/风格解析结果格式一致）
