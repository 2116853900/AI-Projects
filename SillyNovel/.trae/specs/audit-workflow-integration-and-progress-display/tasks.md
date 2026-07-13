# Tasks

- [x] Task 1: 续写工作链流式 UI 进度更新
  - [x] SubTask 1.1: 在 `src/stores/writing.ts` 新增 `generationProgress`（ref\<number\>）和 `generationTotal`（ref\<number\>）响应式状态，初始值 0
  - [x] SubTask 1.2: `continueWriting` 在调用 `callStream` 前设置 `generationTotal.value = maxTokens`（8192），`generationProgress.value = 0`
  - [x] SubTask 1.3: `continueWriting` 的 onChunk 回调增加 `generationProgress.value += chunk.length` 实时更新字符数
  - [x] SubTask 1.4: `continueWriting` 在调用 callStream 前注册 `window.silly.ai.onStreamProgress` 监听器，按 taskId 过滤更新 `generationProgress` 和 `generationTotal`；finally 块注销监听器
  - [x] SubTask 1.5: `continueWriting` 的 finally 块重置 `generationProgress.value = 0` 和 `generationTotal.value = 0`
  - [x] SubTask 1.6: 在 `src/App.vue` 顶部状态栏的 'AI: 生成中' 文字后追加 `(X / Y 字)` 显示，X 为 generationProgress，Y 为 generationTotal（仅当 generationTotal > 0 时显示）
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 2: 深度分析 'all' 模式整体分段进度条收敛修复
  - [x] SubTask 2.1: 在 `src/views/writer/DeepAnalysisPanel.vue` 新增 `allModeSegmentTotalMap`（ref\<Record\<DistillMode, number\>\>）记录每个模式的 total
  - [x] SubTask 2.2: 修改 `deep:distill-progress` 监听器（约第 981-998 行）：'all' 模式下按 `data.mode` 更新 `allModeSegmentTotalMap.value[m] = data.total`，并计算 `allModeSegmentTotal.value = Object.values(allModeSegmentTotalMap.value).reduce((a,b)=>a+b, 0)`
  - [x] SubTask 2.3: 移除原 `allModeSegmentTotal.value = Math.max(allModeSegmentTotal.value, data.total * 4)` 逻辑
  - [x] SubTask 2.4: 'all' 模式 startDistill 入口重置 `allModeSegmentTotalMap.value = {}` 确保新一轮分析从空开始
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 3: 'all' 模式 4 个独立进度条 percent 起点统一
  - [x] SubTask 3.1: 在 `electron-main/workers/distill-worker-entry.ts` 修改 preset 模式的 startPercent 从 80 改为 0（或与 character/worldbuilding/style 一致的低值），midPercent 从 90 改为合理值（如 50）
  - [x] SubTask 3.2: 确认 character/worldbuilding/style 模式的 startPercent 已为低值（10/30/60），若 style=60 也偏高则调整为更低值（如统一为 10 起步，midPercent 统一为 50）
  - [x] SubTask 3.3: 验证 percent 单调递增特性不被破坏（startPercent < midPercent < 100）
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 4: 单模式进度条合并显示
  - [x] SubTask 4.1: 在 `src/views/writer/DeepAnalysisPanel.vue` 新增计算属性 `unifiedStagePercent`（单模式下使用），取 `Math.max(stageProgress.percent, distillProgress.total > 0 ? (distillProgress.current / distillProgress.total * 100) : 0)`
  - [x] SubTask 4.2: 新增计算属性 `unifiedStageLabel`，格式为 `${stageProgress.message || '蒸馏中...'}（${distillProgress.current} / ${distillProgress.total}）`，若 distillProgress.total 为 0 则仅显示 stageProgress.message
  - [x] SubTask 4.3: 修改模板第 188-204 行：将原 stageProgress 和 distillProgress 两条进度条合并为一条，v-if 条件为 `mode !== 'all' && (stageProgress || distillProgress.total > 0)`，使用 `unifiedStagePercent` 和 `unifiedStageLabel`
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 5: 注释修正
  - [x] SubTask 5.1: 在 `src/views/writer/DeepAnalysisPanel.vue` 第 686 行将注释"聚合 3 个 Worker"修正为"聚合 4 个 Worker"
  - [x] 验证：无

- [x] Task 6: 类型检查与构建验证
  - [x] SubTask 6.1: `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
  - [x] SubTask 6.2: `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
  - [x] SubTask 6.3: `node node_modules/vite/bin/vite.js build` 成功

# Task Dependencies

- Task 1（续写流式 UI）独立，可并行
- Task 2（allModeSegmentTotal 收敛）独立，可并行
- Task 3（percent 起点统一）独立，可并行
- Task 4（单模式进度条合并）依赖 Task 3 完成（避免 percent 语义变更后合并逻辑出错），也可先做合并再做起点统一
- Task 5（注释修正）独立，可并行
- Task 6（构建验证）依赖 Task 1-5 全部完成

# 已知问题（不在本 spec 范围）

- **编排引擎未接入**：`ai:orchestrate:*` 频道族已实现但渲染进程无调用，续写仍走串行 `ai:call-stream`。接入需独立 spec 处理，涉及 continueWriting 整体流程改写。
