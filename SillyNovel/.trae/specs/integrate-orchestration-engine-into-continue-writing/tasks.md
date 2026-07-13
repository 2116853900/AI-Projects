# Tasks

- [x] Task 1: 补全 SillyAPI.orchestration 类型声明
  - [x] SubTask 1.1: 在 `src/types/electron.d.ts` 顶部增加从 `electron-main/agents/types` 导入 `OrchestrationRequest`/`OrchestrationResult`/`PendingResults`/`PoolStats` 类型（若已有 electron-main/types 导入则追加）
  - [x] SubTask 1.2: 在 `SillyAPI` 接口中增加 `orchestration` 属性声明，包含 8 个方法签名：
    - `start(request: OrchestrationRequest) => Promise<{ success: boolean; requestId: string; error?: string }>`
    - `cancel(requestId: string) => Promise<{ success: boolean; error?: string }>`
    - `getAsyncResults(requestId: string) => Promise<{ success: boolean; results?: PendingResults | null; error?: string }>`
    - `getStats() => Promise<{ success: boolean; stats?: PoolStats; error?: string }>`
    - `onStreamChunk(callback: (data: { requestId: string; chunk: string }) => void) => () => void`
    - `onPrimaryDone(callback: (data: { requestId: string; text: string }) => void) => () => void`
    - `onAllDone(callback: (data: { requestId: string; result: OrchestrationResult }) => void) => () => void`
    - `onError(callback: (data: { requestId: string; error: string }) => void) => () => void`
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无 orchestration 相关类型错误

- [x] Task 2: OrchestrationRequest.params 扩展 weaverInput 字段
  - [x] SubTask 2.1: 在 `electron-main/agents/types.ts` 顶部导入 `ContextWeaverInput` 类型（从 `../services/ContextWeaver` 或 `../types`，确认实际路径）
  - [x] SubTask 2.2: 在 `OrchestrationRequest.params` 接口中增加 `weaverInput?: ContextWeaverInput` 可选字段
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 3: orchestrator.ts 复用 ContextWeaver 与历史注入
  - [x] SubTask 3.1: 在 `electron-main/agents/orchestrator.ts` 顶部导入 `weaveContext`（从 `../services/ContextWeaver`）和 `getConfigStore`（从 `../services/ConfigStore`）和 `ChatMessage` 类型
  - [x] SubTask 3.2: 在 `orchestrate()` 方法中，构造 continueTask 之前，检测 `params.weaverInput`：若存在，注入 `customPrefixEnabled`/`customSystemPrefix` 配置后调用 `weaveContext(params.weaverInput)` 获取 `weaverOutput.messages`
  - [x] SubTask 3.3: 将 weaved messages 存入 `continueTask.params.messages`（新增字段）
  - [x] SubTask 3.4: 在构造 continueTask 之前调用 `this.aggregator.getHistoryContext()` 获取上轮风格建议，若 `styleSuggestions` 非空且非 null，追加到 `instruction` 末尾（格式：`\n\n【上轮风格建议】\n${suggestions.join('\n')}`）。推演结果（characterUpdates）不注入
  - [x] SubTask 3.5: 确认 `decomposeTasks` 方法签名能接收 weaved messages 和增强后的 instruction，传入 continueTask.params
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 4: continue-worker.ts 双模式 prompt
  - [x] SubTask 4.1: 在 `electron-main/workers/continue-worker.ts` 的默认导出函数中，检测 `task.params.messages`：若存在且为非空数组，直接使用该 messages
  - [x] SubTask 4.2: 若 `task.params.messages` 不存在或为空，回退到现有的 `buildContinueSystemPrompt` + `buildContinueUserPrompt` 构造简化 prompt
  - [x] SubTask 4.3: 确认 messages 类型与 `requestLlmStream` 函数的参数类型兼容（`Array<{ role: string; content: string }>`）
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 5: continueWriting 切换到编排引擎
  - [x] SubTask 5.1: 读取 `src/stores/writing.ts` 中 `continueWriting` 函数完整实现，理解现有流程（前置检查、buildWeaverInput、callStream、onChunk/onDone/onError、finally 清理、guardTimer、continueGuard）
  - [x] SubTask 5.2: 将 `continueWriting` 中的 `window.silly.ai.callStream(...)` 调用替换为编排引擎流程：
    - 构造 OrchestrationRequest：`{ requestId, action: 'continue', params: { novelId, chapterId, context, weaverInput: plainInput }, model: '', temperature: 0.7, maxTokens }`
    - requestId 格式：`orch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    - 保留 `buildWeaverInput` 调用和 `JSON.parse(JSON.stringify())` 深拷贝
  - [x] SubTask 5.3: 在调用 `orchestration.start` 之前注册 3 个事件监听器（onStreamChunk/onPrimaryDone/onError），每个监听器内按 requestId 过滤并执行 continueGuard.isValid(myToken) 检查
  - [x] SubTask 5.4: onStreamChunk 回调：`fullText += data.chunk; generationProgress.value += data.chunk.length`
  - [x] SubTask 5.5: onPrimaryDone 回调：执行 `{{char:XX}}` 移除（正则 `/\{\{char:[^}]+\}\}/g`）、setEditorContent 追加、截断检测（`text.length >= maxTokens * 0.95` 触发 truncatedWarning + 10 秒清空）；回调内 resolve Promise
  - [x] SubTask 5.6: onError 回调：`reportError('WritingStore', '续写', data.error)`；回调内 reject Promise
  - [x] SubTask 5.7: 使用 `new Promise<void>((resolve, reject) => { ... })` 桥接事件监听与 async/await，在 onPrimaryDone 中 resolve、onError 中 reject
  - [x] SubTask 5.8: 调用 `const startResult = await window.silly.orchestration.start(request)`，失败则 throw
  - [x] SubTask 5.9: `await promise` 等待 primary-done 或 error
  - [x] SubTask 5.10: 设置 `currentTaskId.value = requestId`（移除 localTaskId 占位机制）
  - [x] SubTask 5.11: 移除 `onStreamProgress` 监听器注册和清理逻辑（编排引擎无 progress 事件）
  - [x] SubTask 5.12: generationTotal 在入口设为 maxTokens（8192），generationProgress 在入口设为 0
  - [x] SubTask 5.13: finally 块清理 3 个事件监听器（onStreamChunk/onPrimaryDone/onError 的取消订阅函数）、guardTimer、isGenerating/generationProgress/generationTotal 重置
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 6: cancelGeneration 切换到编排引擎
  - [x] SubTask 6.1: 读取 `src/stores/writing.ts` 中 `cancelGeneration` 函数
  - [x] SubTask 6.2: 移除 `tid.startsWith('local-')` 分支（编排引擎立即返回 requestId，无 local- 占位）
  - [x] SubTask 6.3: 将 `window.silly.ai.cancel(tid)` 替换为 `window.silly.orchestration.cancel(tid)`
  - [x] SubTask 6.4: 保留 isGenerating 重置和 currentTaskId 清空逻辑
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 7: abortInFlightRequests 联动取消编排
  - [x] SubTask 7.1: 读取 `src/stores/writing.ts` 中 `abortInFlightRequests` 函数
  - [x] SubTask 7.2: 在现有取消逻辑基础上，如果 currentTaskId 存在且不以 'local-' 开头，调用 `window.silly.orchestration.cancel(currentTaskId)`（与现有 ai.cancel 并行调用，确保兼容）
  - [x] SubTask 7.3: 保留 continueGuard.acquire() 使在途回调失效
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 8: 类型检查与构建验证
  - [x] SubTask 8.1: `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
  - [x] SubTask 8.2: `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
  - [x] SubTask 8.3: `node node_modules/vite/bin/vite.js build` 成功

# Task Dependencies

- Task 1（类型声明）独立，可并行
- Task 2（OrchestrationRequest 扩展）独立，可并行
- Task 3（orchestrator 复用 ContextWeaver）依赖 Task 2（weaverInput 字段定义）
- Task 4（continue-worker 双模式）依赖 Task 3（messages 字段由 orchestrator 注入）
- Task 5（continueWriting 切换）依赖 Task 1（类型声明）和 Task 3（orchestrator 支持 weaverInput）
- Task 6（cancelGeneration 切换）依赖 Task 5（currentTaskId 语义变更）
- Task 7（abortInFlightRequests 联动）依赖 Task 6
- Task 8（构建验证）依赖 Task 1-7 全部完成

# 并行执行建议

- 第一批并行：Task 1 + Task 2
- 第二批（Task 2 完成后）：Task 3
- 第三批（Task 3 完成后）：Task 4
- 第四批（Task 1 + Task 3 完成后）：Task 5
- 第五批（Task 5 完成后）：Task 6 + Task 7 并行
- 最后：Task 8
