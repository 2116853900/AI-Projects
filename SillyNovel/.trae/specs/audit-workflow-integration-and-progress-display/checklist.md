# 工作链完整性与进度显示审查检查清单

## 续写工作链流式 UI 进度更新

- [x] writing.ts 新增 generationProgress 和 generationTotal 响应式状态
- [x] continueWriting 调用 callStream 前设置 generationTotal = maxTokens, generationProgress = 0
- [x] continueWriting 的 onChunk 回调实时更新 generationProgress += chunk.length
- [x] continueWriting 注册 onStreamProgress 监听器按 taskId 过滤更新进度
- [x] continueWriting finally 块注销 onStreamProgress 监听器
- [x] continueWriting finally 块重置 generationProgress = 0, generationTotal = 0
- [x] App.vue 顶部状态栏显示"AI: 生成中（X / Y 字）"

## 深度分析 'all' 模式整体分段进度条收敛

- [x] 新增 allModeSegmentTotalMap（Record<DistillMode, number>）记录各模式 total
- [x] deep:distill-progress 监听器按 data.mode 更新 allModeSegmentTotalMap
- [x] allModeSegmentTotal 动态累加各模式 total（而非 max(data.total * 4)）
- [x] 移除原 Math.max(allModeSegmentTotal, data.total * 4) 逻辑
- [x] 'all' 模式 startDistill 入口重置 allModeSegmentTotalMap = {}
- [x] 4 模式分段数不同时进度条能到达 100%

## 'all' 模式 4 个独立进度条 percent 起点统一

- [x] preset 模式 startPercent 从 80 改为低值（0 或 10）
- [x] preset 模式 midPercent 从 90 改为合理值（如 50）
- [x] character/worldbuilding/style 模式 startPercent 确认为低值
- [x] percent 单调递增特性保持（startPercent < midPercent < 100）
- [x] 4 个模式并行时进度条横向可比

## 单模式进度条合并显示

- [x] 新增 unifiedStagePercent 计算属性（取 stageProgress 与 distillProgress 较高者）
- [x] 新增 unifiedStageLabel 计算属性（合并阶段信息与分段信息）
- [x] 模板合并原 stageProgress 和 distillProgress 两条进度条为一条
- [x] 单模式下不再出现两条进度条同时显示

## 注释修正

- [x] DeepAnalysisPanel.vue 第 686 行注释"3 个 Worker"改为"4 个 Worker"

## 跨工作链完整性验证

- [x] 续写工作链（FloatingToolbar → writing.ts → ai:call-stream → ai.ts）完整无断裂
- [x] 深度分析工作链（DeepAnalysisPanel → distill:run → distill-deep.ts → DistillWorker）完整无断裂
- [x] 续写进度事件 ai:stream-progress 发送方（ai.ts:441）与接收方（writing.ts onStreamProgress）配对
- [x] 深度分析进度事件 distill:progress 发送方与接收方配对
- [x] 深度分析进度事件 deep:distill-progress 发送方与接收方配对
- [x] 深度分析评估事件 deep:evaluate-progress 发送方与接收方配对

## 多智能体调用边界验证

- [x] 编排引擎 ai:orchestrate:* 频道仅被注册未被调用（已知问题，本 spec 不处理）
- [x] 续写工作链未错误调用 orchestration.start
- [x] 深度分析工作链未错误调用 orchestration.start
- [x] 续写工作链未错误调用 distill:run
- [x] 深度分析工作链未错误调用 ai:call-stream
- [x] 编排引擎 4 个事件（stream-chunk/primary-done/all-done/error）无渲染进程消费者（已知问题）

## 构建验证

- [x] `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
- [x] `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
- [x] `node node_modules/vite/bin/vite.js build` 成功
