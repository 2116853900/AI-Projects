# Tasks

- [x] Task 1: 修改并发上限与进度回调携带 mode 字段
  - [x] SubTask 1.1: 修改 `electron-main/ipc/distill-deep.ts` 的 `MAX_CONCURRENT_DISTILL` 从 3 改为 4
  - [x] SubTask 1.2: 修改 `onProgress` 回调，在 `sender.send('distill:progress', data)` 时附加 `mode` 字段（`data.mode = mode`）
  - [x] SubTask 1.3: 修改 `onSegmentProgress` 回调，在 `sender.send('deep:distill-progress', data)` 时附加 `mode` 字段
  - [x] 验证：`tsc -p tsconfig.electron.json --noEmit` 无错误

- [x] Task 2: 前端新增多进度条状态与渲染
  - [x] SubTask 2.1: 在 `DeepAnalysisPanel.vue` 新增 `modeProgress` 响应式对象，结构为 `{ character: {current, total, percent, stage, message}, worldbuilding: {...}, style: {...}, preset: {...} }`，初始值均为 0/空
  - [x] SubTask 2.2: 修改 `onDistillProgress` 监听器（`deep:distill-progress` 事件），根据 `data.mode` 更新对应模式的 `current`/`total`；若无 `mode` 字段（兼容旧事件），回退到现有 `distillProgress` 逻辑
  - [x] SubTask 2.3: 修改 `onProgress` 监听器（`distill:progress` 事件），根据 `data.mode` 更新对应模式的 `stage`/`percent`/`message`；若无 `mode` 字段，回退到现有 `stageProgress` 逻辑
  - [x] SubTask 2.4: 在模板的进度区，'all' 模式下渲染 4 个独立进度条（角色/世界书/风格/预设），每个显示 `modeProgress[mode].current / total` 和阶段消息
  - [x] SubTask 2.5: 非 'all' 模式保持现有单一进度条逻辑不变
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 3: 前端新增失败模式追踪与重试 UI
  - [x] SubTask 3.1: 新增 `failedModes` 响应式 `Set<DistillMode>`，记录 'all' 模式下失败的模式
  - [x] SubTask 3.2: 修改 `startDistill` 的 'all' 分支，`Promise.allSettled` 结果中 `rejected` 的模式加入 `failedModes`，`fulfilled` 的模式从 `failedModes` 移除
  - [x] SubTask 3.3: 在结果预览区的每个区块（角色/世界书/风格/预设），若该模式在 `failedModes` 中，显示"重试"按钮代替"批量导入"按钮
  - [x] SubTask 3.4: 实现 `retryMode(mode)` 函数，调用 `runDistillMode(text, mode)` 重新执行单模式；成功后从 `failedModes` 移除并更新结果；失败则保持"重试"按钮
  - [x] SubTask 3.5: 重试期间该模式进度条重新激活（重置 `modeProgress[mode]` 并显示"重试中..."）
  - [x] 验证：`vue-tsc --noEmit -p tsconfig.app.json` 无错误

- [x] Task 4: 类型检查与构建验证
  - [x] SubTask 4.1: 运行 `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
  - [x] SubTask 4.2: 运行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
  - [x] SubTask 4.3: 运行 `node node_modules/vite/bin/vite.js build` 成功
  - [x] 验证：三项构建验证全部通过

# Task Dependencies

- Task 2 和 Task 3 可并行（都修改 DeepAnalysisPanel.vue，但修改不同部分：Task 2 改进度区，Task 3 改结果区）
- Task 4 依赖 Task 1、2、3 全部完成
