# 编排引擎接入续写工作链检查清单

## SillyAPI.orchestration 类型声明

- [x] electron.d.ts 顶部导入 OrchestrationRequest/OrchestrationResult/PendingResults/PoolStats 类型
- [x] SillyAPI 接口声明 orchestration 属性
- [x] 8 个方法签名完整（start/cancel/getAsyncResults/getStats/onStreamChunk/onPrimaryDone/onAllDone/onError）
- [x] 类型签名与 agents/types.ts 定义一致
- [x] vue-tsc 无 orchestration 相关类型错误

## OrchestrationRequest.params 扩展

- [x] types.ts 导入 ContextWeaverInput 类型
- [x] OrchestrationRequest.params 增加 weaverInput?: ContextWeaverInput 可选字段
- [x] tsc 无错误

## orchestrator.ts 复用 ContextWeaver

- [x] 导入 weaveContext 和 getConfigStore
- [x] orchestrate() 检测 params.weaverInput
- [x] weaverInput 存在时注入 customPrefixEnabled/customSystemPrefix
- [x] 调用 weaveContext 获取 messages
- [x] messages 传入 continueTask.params.messages
- [x] weaverInput 不存在时 continueTask.params.messages 为 undefined

## orchestrator.ts 历史注入

- [x] 构造 continueTask 前调用 aggregator.getHistoryContext()
- [x] styleSuggestions 非空时追加到 instruction 末尾
- [x] characterUpdates 不注入 instruction
- [x] 首次续写（historyResults 空）不注入

## continue-worker.ts 双模式 prompt

- [x] 检测 task.params.messages
- [x] messages 存在且非空时直接使用
- [x] messages 不存在时回退到 buildContinueSystemPrompt + buildContinueUserPrompt
- [x] messages 类型与 requestLlmStream 兼容

## continueWriting 切换到编排引擎

- [x] 构造 OrchestrationRequest（action: 'continue'）
- [x] 保留 buildWeaverInput 调用和深拷贝
- [x] weaverInput 作为 params.weaverInput 传入
- [x] requestId 格式 orch-${timestamp}-${random}
- [x] 注册 onStreamChunk 监听器（requestId 过滤 + continueGuard 检查）
- [x] onStreamChunk 回调：fullText += chunk, generationProgress += chunk.length
- [x] 注册 onPrimaryDone 监听器（requestId 过滤 + continueGuard 检查）
- [x] onPrimaryDone 回调：{{char:XX}} 移除 + setEditorContent 追加 + 截断检测
- [x] 注册 onError 监听器（requestId 过滤 + continueGuard 检查）
- [x] onError 回调：reportError + reject Promise
- [x] Promise 桥接（onPrimaryDone resolve, onError reject）
- [x] 调用 orchestration.start，失败 throw
- [x] await promise 等待完成
- [x] currentTaskId = requestId（无 local- 占位）
- [x] 移除 onStreamProgress 监听器
- [x] generationTotal 入口设为 maxTokens
- [x] finally 块清理 3 个监听器 + guardTimer + 状态重置
- [x] 保留 continueGuard token 保护
- [x] 保留 guardTimer 120 秒兜底

## cancelGeneration 切换

- [x] 移除 tid.startsWith('local-') 分支
- [x] ai.cancel 替换为 orchestration.cancel
- [x] 保留 isGenerating 重置和 currentTaskId 清空

## abortInFlightRequests 联动取消

- [x] currentTaskId 存在时调用 orchestration.cancel
- [x] 保留 continueGuard.acquire()
- [x] 保留 isGenerating 重置

## 跨工作链完整性验证

- [x] 续写工作链（FloatingToolbar → writing.ts → orchestration.start → orchestrator → continue-worker）完整无断裂
- [x] 流式事件 ai:orchestrate:stream-chunk 发送方与接收方配对
- [x] 完成事件 ai:orchestrate:primary-done 发送方与接收方配对
- [x] 错误事件 ai:orchestrate:error 发送方与接收方配对
- [x] 取消 IPC ai:orchestrate:cancel 发送方与接收方配对
- [x] ContextWeaver 能力保留（世界书触发/L2 扰动/关系网络）
- [x] {{char:XX}} 占位符移除在 onPrimaryDone 中执行
- [x] 截断检测在 onPrimaryDone 中执行
- [x] 深度分析工作链（distill:run）不受影响
- [x] 仿写/分支生成（ai.call/ai.callStream 非续写路径）不受影响

## 构建验证

- [x] `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
- [x] `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
- [x] `node node_modules/vite/bin/vite.js build` 成功
