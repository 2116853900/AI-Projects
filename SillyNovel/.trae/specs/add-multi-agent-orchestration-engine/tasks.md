# Tasks

## Phase 1: Worker 池 + 类型定义

- [x] Task 1: 安装 piscina 依赖并定义类型
  - [x] SubTask 1.1: 安装 piscina v5.2.0（npm install piscina@5.2.0）
  - [x] SubTask 1.2: 创建 `electron-main/agents/types.ts`，定义 AgentType（'distill'|'continue'|'reasoning'|'style'）、AgentTask、AgentResult、ContinueResult、ReasoningResult、StyleResult、OrchestrationRequest、OrchestrationResult、PoolStats、StreamMessage 类型
  - [x] 验证：`node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 2: 实现 AgentWorkerPool
  - [x] SubTask 2.1: 创建 `electron-main/agents/pool.ts`，封装 piscina 实例
  - [x] SubTask 2.2: 实现 piscina 配置（minThreads=2, maxThreads=6, idleTimeout=30000, maxQueue='auto', concurrentTasksPerWorker=1, resourceLimits.maxOldGenerationSizeMb=512）
  - [x] SubTask 2.3: 实现 `getWorkerPath(agentType)` 方法（开发环境从 electron-main/workers/ 加载，生产环境从 process.resourcesPath/workers/ 加载）
  - [x] SubTask 2.4: 实现 `run<T>(task, snapshot)` 非流式任务执行方法
  - [x] SubTask 2.5: 实现 `runStream<T>(task, snapshot, onChunk)` 流式任务执行方法（使用 MessageChannel + transferList）
  - [x] SubTask 2.6: 实现 `shutdown()`、`destroy()`、`getStats()` 方法
  - [x] SubTask 2.7: 监听 pool 的 `error` 和 `needsDrain` 事件并记录日志
  - [x] 验证：tsc 类型检查通过；单元测试 pool 初始化和 getStats 返回正确结构

- [x] Task 3: 创建 3 个新 Worker 文件（continue/reasoning/style）
  - [x] SubTask 3.1: 创建 `electron-main/workers/continue-worker.ts`，导出异步处理函数，通过 parentPort 请求主进程代理 LLM 流式调用，通过 MessagePort port2 回传分块
  - [x] SubTask 3.2: 创建 `electron-main/workers/reasoning-worker.ts`，导出异步处理函数，通过 parentPort 请求主进程代理 LLM 调用（非流式），解析角色状态更新
  - [x] SubTask 3.3: 创建 `electron-main/workers/style-worker.ts`，导出异步处理函数，通过 parentPort 请求主进程代理 LLM 调用（非流式），集成 AiPolisher 风格评估逻辑
  - [x] SubTask 3.4: 确保所有 Worker 文件不导入 electron/DatabaseService/ConfigStore/Logger/LLMService（仅允许 worker_threads、纯计算工具、类型定义）
  - [x] 验证：tsc 类型检查通过；手动检查 Worker 文件无禁用导入

- [x] Task 4: 配置 electron-builder 打包
  - [x] SubTask 4.1: 修改 electron-builder 配置，新增 extraResources 将 dist/workers/*-worker.js 复制到 resources/workers/
  - [x] SubTask 4.2: 确认 vite/tsc 构建配置将 Worker 文件编译输出到 dist/workers/
  - [x] 验证：构建后 dist/workers/ 目录存在 4 个 Worker JS 文件

- [x] Task 5: 迁移 DistillWorker 到 piscina 池管理
  - [x] SubTask 5.1: 修改 `electron-main/workers/distill-worker-entry.ts`，导出 piscina 兼容的异步处理函数（保持现有 parentPort LLM 代理逻辑不变）
  - [x] SubTask 5.2: 确保迁移后 distill 调用通过 `pool.run(task, snapshot)` 分发
  - [x] 验证：distill 功能行为不变（角色/世界书/风格解析结果格式一致）

## Phase 2: 编排器 + 聚合器

- [x] Task 6: 实现 ContextSnapshot 上下文隔离
  - [x] SubTask 6.1: 创建 `electron-main/agents/snapshot.ts`，定义 ContextSnapshot 类
  - [x] SubTask 6.2: 实现 `static async create({ novelId, chapterId })` 方法，从数据库读取角色卡/世界书/风格指纹
  - [x] SubTask 6.3: 使用 `structuredClone` 深拷贝 + `Object.freeze` 冻结 + `Readonly<T>` 类型约束
  - [x] SubTask 6.4: 实现 `readonly()` 方法返回只读视图
  - [x] 验证：单元测试快照创建后修改尝试被静默忽略；tsc 类型检查通过

- [x] Task 7: 实现 ResultAggregator 结果聚合
  - [x] SubTask 7.1: 创建 `electron-main/agents/aggregator.ts`，定义 ResultAggregator 类
  - [x] SubTask 7.2: 实现 `mergeAsync(requestId, result)` 方法，存入 pending 队列
  - [x] SubTask 7.3: 实现 `getPendingResults(requestId)` 方法
  - [x] SubTask 7.4: 实现 `getHistoryContext()` 方法，返回最近一轮的 characterUpdates 和 styleSuggestions（保留最近 3 轮）
  - [x] SubTask 7.5: 实现 `cleanup(maxAgeMs=300000)` 方法，清理过期 pending 结果
  - [x] 验证：单元测试 mergeAsync 两个辅助结果后移入 history；getHistoryContext 返回正确数据；cleanup 清理过期项

- [x] Task 8: 实现 AgentOrchestrator 编排服务
  - [x] SubTask 8.1: 创建 `electron-main/agents/orchestrator.ts`，定义 AgentOrchestrator 类
  - [x] SubTask 8.2: 实现 `async orchestrate(request, onStreamChunk)` 方法：创建快照 → 分解子任务 → 并行启动辅助 Agent → 启动主 Agent 流式输出 → 等待主结果 → 2 秒快速合并窗口
  - [x] SubTask 8.3: 实现 `decomposeTasks(request, snapshot)` 方法，分解为 continue/reasoning/style 三个子任务
  - [x] SubTask 8.4: 实现 `cancel(requestId)` 方法，通过 AbortController 取消
  - [x] SubTask 8.5: 实现 `getAsyncResults(requestId)` 方法
  - [x] SubTask 8.6: 实现辅助 Agent 错误降级（Promise.catch 返回 null）
  - [x] SubTask 8.7: 实现主 Agent 错误上报（抛出并触发 IPC error 事件）
  - [x] SubTask 8.8: 实现 `runWithTimeout` 超时封装（120000ms 超时）
  - [x] SubTask 8.9: 实现 `shutdown()` 方法，取消所有活跃任务并关闭池
  - [x] 验证：单元测试三 Agent 并行执行；主输出延迟 < 30s；辅助 Agent 错误不影响主输出

## Phase 3: IPC + preload + 主进程集成

- [x] Task 9: 实现 IPC 编排频道族
  - [x] SubTask 9.1: 创建 `electron-main/ipc/orchestrate.ts`，实现 `initOrchestration()` 和 `shutdownOrchestration()`
  - [x] SubTask 9.2: 注册 `ai:orchestrate:start` handler，启动编排并通过事件推送 stream-chunk/primary-done/all-done
  - [x] SubTask 9.3: 注册 `ai:orchestrate:cancel` handler
  - [x] SubTask 9.4: 注册 `ai:orchestrate:getAsyncResults` handler
  - [x] SubTask 9.5: 注册 `ai:orchestrate:stats` handler
  - [x] SubTask 9.6: 复用 withErrorHandler 和 safeSend，与 ai.ts 约定一致
  - [x] SubTask 9.7: 主 Agent 错误通过 `ai:orchestrate:error` 事件上报
  - [x] 验证：IPC handler 注册成功；手动调用 start 返回 requestId

- [x] Task 10: preload.ts 暴露编排 API
  - [x] SubTask 10.1: 在 `electron-main/preload.ts` 新增 `window.orchestration` 对象
  - [x] SubTask 10.2: 暴露 start、cancel、getAsyncResults、getStats 方法
  - [x] SubTask 10.3: 暴露 onStreamChunk、onPrimaryDone、onAllDone、onError 事件监听器，每个返回取消订阅函数
  - [x] SubTask 10.4: 添加 TypeScript 类型声明（window.orchestration 类型）
  - [x] 验证：vue-tsc 类型检查通过；渲染进程可调用 window.orchestration.start

- [x] Task 11: 主进程入口集成
  - [x] SubTask 11.1: 在主进程入口（app.whenReady）调用 `initOrchestration()`
  - [x] SubTask 11.2: 在 app.on('before-quit') 调用 `shutdownOrchestration()`
  - [x] 验证：应用启动无错误；退出时 Worker 池优雅关闭

- [x] Task 12: Worker LLM 代理桥接
  - [x] SubTask 12.1: 在 AgentWorkerPool 或单独的桥接模块中实现 Worker parentPort 的 llm-request 消息监听
  - [x] SubTask 12.2: 收到 llm-request 后调用 LLMService（复用 Semaphore 并发控制）
  - [x] SubTask 12.3: 流式调用时通过 worker.postMessage({ type: 'llm-chunk', data }) 实时回传分块
  - [x] SubTask 12.4: 调用完成后通过 worker.postMessage({ type: 'llm-done', fullText }) 回传完整结果
  - [x] 验证：continue-worker 通过桥接成功获得 LLM 流式输出

## Phase 4: 回归验证

- [x] Task 13: 类型检查与构建验证
  - [x] SubTask 13.1: 运行 `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
  - [x] SubTask 13.2: 运行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit` 无错误
  - [x] SubTask 13.3: 运行 `node node_modules/vite/bin/vite.js build` 成功
  - [x] 验证：三项构建验证全部通过

# Task Dependencies

- Task 2 (AgentWorkerPool) 依赖 Task 1（types.ts 类型定义）
- Task 3 (Worker 文件) 依赖 Task 1（类型定义）和 Task 2（pool 接口）
- Task 5 (DistillWorker 迁移) 依赖 Task 2（pool 可用）
- Task 8 (Orchestrator) 依赖 Task 2（pool）、Task 6（snapshot）、Task 7（aggregator）
- Task 9 (IPC) 依赖 Task 8（orchestrator）
- Task 10 (preload) 依赖 Task 9（IPC 频道定义）
- Task 11 (主进程入口) 依赖 Task 9（initOrchestration）和 Task 12（LLM 桥接）
- Task 12 (LLM 桥接) 依赖 Task 2（pool 管理 Worker 生命周期）
- Task 13 (回归验证) 依赖所有前序任务完成

# 可并行任务

- Task 6 (ContextSnapshot) 和 Task 7 (ResultAggregator) 可并行实现
- Task 4 (electron-builder 配置) 可与 Task 3（Worker 文件）并行
