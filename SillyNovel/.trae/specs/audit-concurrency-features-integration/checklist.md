# 并发功能系统审查与修复检查清单

## orchestrator.ts 修复

- [x] orchestrate() 入口将 requestId 和 abortController 注册到 activeTasks Map
- [x] orchestrate() finally 块从 activeTasks 移除 requestId
- [x] 主 Agent `await continuePromise` 包裹 try-catch，catch 调用 cancel(requestId) 后 rethrow
- [x] runWithTimeout 超时分支调用 abortController.abort()
- [x] 2 秒合并窗口 setTimeout 保存引用并在 finally 清理
- [x] decomposeTasks timeout 从 120000 改为 100000

## pool.ts 修复

- [x] handleLlmRequest 所有 port.postMessage 用 try-catch 包裹
- [x] catch 块内 postMessage 错误不 rethrow（避免 unhandledRejection）
- [x] handleLlmRequest 从 msg.payload 读取 humanityLevel 传给 LLMService.callLLM
- [x] onTruncated 回调通过 llm-done 消息携带 truncated 标志传回 Worker
- [x] cancel(taskId) 通过 port1.postMessage({ type:'cancel', taskId }) 通知 Worker
- [x] getWorkerPath 为 distill 类型返回 distill-worker-entry.js
- [x] port1.on('message') 增加 progress 消息处理分支
- [x] run/runStream 签名增加可选 onProgress 回调参数
- [x] handleLlmRequest catch 日志区分 ERR_CLOSED_MESSAGE_CHANNEL 与 LLM 错误

## types.ts 与 aggregator.ts 修复

- [x] AgentTask 接口增加 humanityLevel?: number 字段
- [x] getPendingResults 返回完整 PendingResults 对象 或 preload.ts 类型声明修正

## distill-worker-entry.ts 修复

- [x] parentPort 路径 preset 模式进度消息正确（stageName='preset'，"正在提取预设..."）
- [x] 默认导出路径 preset 模式进度消息正确
- [x] 模块级 parentPort 监听器增加 piscina 环境检测，避免误触发 process.exit

## DeepAnalysisPanel.vue 修复

- [x] completedModes 用 new Set([...completedModes.value, m]) 重新赋值触发响应式
- [x] retryMode 创建局部 AbortController，不修改模块级 abortController
- [x] retryMode finally 块不恢复模块级 abortController
- [x] startDistill 'all' 分支识别 AbortError，主动取消不加入 failedModes
- [x] retryMode 期间显示取消按钮（或复用 running 状态）
- [x] 取消重试时 abort 对应模式的局部 AbortController

## main.ts 修复

- [x] shutdownOrchestration 注释修正为异步说明

## 跨功能互通验证

- [x] orchestration 引擎 ai:orchestrate:* 频道与 ai:call/ai:call-stream 频道隔离无干扰
- [x] orchestration 与 distill 共享 LLMService Semaphore 公平排队
- [x] distill-worker-entry.ts parentPort 路径与 piscina 默认导出不冲突
- [x] ContextSnapshot 空数据（角色卡/世界书为 null）正确处理
- [x] 非并发模式（单模式 distill、单次 ai:call）不受影响

## 构建验证

- [x] `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
- [x] `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
- [x] `node node_modules/vite/bin/vite.js build` 成功
