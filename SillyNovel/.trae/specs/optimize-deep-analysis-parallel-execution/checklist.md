# 深度分析并行优化实施检查清单

## 主进程修改

- [x] `electron-main/ipc/distill-deep.ts` 的 `MAX_CONCURRENT_DISTILL` 已从 3 改为 4
- [x] `onProgress` 回调在 `sender.send('distill:progress', data)` 时附加 `mode` 字段
- [x] `onSegmentProgress` 回调在 `sender.send('deep:distill-progress', data)` 时附加 `mode` 字段
- [x] 非 'all' 模式（单模式）的进度回调也携带 `mode` 字段（向后兼容）

## 前端多进度条

- [x] `DeepAnalysisPanel.vue` 新增 `modeProgress` 响应式对象，包含 4 个模式的独立进度状态
- [x] `onDistillProgress` 监听器根据 `data.mode` 路由到对应模式的进度（无 `mode` 字段时回退旧逻辑）
- [x] `onProgress` 监听器根据 `data.mode` 路由到对应模式的阶段进度（无 `mode` 字段时回退旧逻辑）
- [x] 'all' 模式下模板渲染 4 个独立进度条（角色/世界书/风格/预设）
- [x] 非 'all' 模式保持现有单一进度条逻辑不变
- [x] 进度条标签清晰标注模式名称（角色/世界书/风格/预设）

## 前端失败重试 UI

- [x] 新增 `failedModes` 响应式 Set，记录 'all' 模式下失败的模式
- [x] `startDistill` 的 'all' 分支中，`Promise.allSettled` rejected 的模式加入 `failedModes`
- [x] `Promise.allSettled` fulfilled 的模式从 `failedModes` 移除（支持重试后清除）
- [x] 结果预览区每个区块：若模式在 `failedModes` 中，显示"重试"按钮
- [x] 结果预览区每个区块：若模式成功，显示原有"批量导入"按钮
- [x] `retryMode(mode)` 函数调用 `runDistillMode(text, mode)` 重新执行单模式
- [x] 重试成功后从 `failedModes` 移除，更新结果，"重试"按钮变为"批量导入"
- [x] 重试失败则保持"重试"按钮，显示错误提示
- [x] 重试期间该模式进度条重新激活

## 向后兼容

- [x] 非 'all' 模式（单模式提取）功能不受影响
- [x] 进度事件 payload 增加 `mode` 字段后，旧字段（stage/percent/message/current/total）保留不变
- [x] `distill:cancel` 取消机制保持不变（单一 abortController）
- [x] Worker 文件（DistillWorker.ts / distill-worker-entry.ts）未修改

## 构建验证

- [x] `node node_modules/typescript/bin/tsc -p tsconfig.electron.json --noEmit` 无错误
- [x] `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit -p tsconfig.app.json` 无错误
- [x] `node node_modules/vite/bin/vite.js build` 成功
