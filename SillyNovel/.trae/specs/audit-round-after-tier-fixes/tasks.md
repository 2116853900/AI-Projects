# Tasks

## 创作模块协同修复

- [ ] Task 1: buildWeaverInput 增加 currentMode 守卫
  - 修改 `src/stores/creation.ts` 的 `buildWeaverInput` 函数
  - cohesionDensity/timelineControl/sceneSwitch：仅当 `currentMode === 'continue' || currentMode === 'rewrite'` 时注入
  - emotionalIntensity：仅当 `emotionalTone !== '自动'` 时注入
  - characterPerspective：仅当 `perspectiveType !== '自动'` 时注入
  - 同时给 `buildWeaverInput` 增加可选参数 `overrideMode?: CreationMode`，内部优先使用 overrideMode（为 Task 3 铺垫）
  - 验证：在 continue 模式修改 cohesionDensity=7.5 后切到 writing 模式，buildWeaverInput 输出的 tempCreationInstructions 不含 cohesionDensity

- [ ] Task 2: refineResult 在 rewrite 模式下避免双重指令冲突
  - 修改 `src/stores/creation.ts` 的 `refineResult` 函数
  - 调用 buildWeaverInput 时传入 `overrideMode: 'writing'`（利用 Task 1 新增的参数）
  - 确保后端 ContextWeaver 不会注入【仿写任务】前缀，userInput 的"请基于以下内容进行微调"指令不被覆盖
  - 验证：在 RewritePanel 中生成后点击微调，LLM 收到的 user 消息不含【仿写任务】前缀

- [ ] Task 3: polishText/generateBranches 不修改全局 currentMode
  - 修改 `src/stores/writing.ts` 的 `polishText`：移除 `creationStore.setMode('rewrite')` 和 finally 恢复，改为 `creationStore.buildWeaverInput(selectedText, 'rewrite')`
  - 修改 `src/stores/writing.ts` 的 `generateBranches`：移除 `creationStore.setMode('writing')` 和 finally 恢复，改为 `creationStore.buildWeaverInput(..., 'writing')`
  - 验证：polishText/generateBranches 执行期间，ControlPanel 的续写控制区不闪烁

## 剧场模式隔离

- [x] Task 4: theater:send 硬隔离创作风格指令
  - 修改 `electron-main/ipc/theater.ts` 的 theater:send handler
  - 在调用 weaveContext 前，显式置空 `weaverInput.tempCreationInstructions = undefined`
  - 验证：剧场模式调用时，LLM 请求不含【创作风格指令】块

## IPC 完整性与类型安全

- [ ] Task 5: 实现 character:distill 兼容转发
  - 在 `electron-main/ipc/character.ts` 注册 `character:distill` handler
  - 转发到 distill:run，mode='character'，传递 text/selectedModel/projectId
  - 在 `electron-main/preload.ts` 的 character 命名空间暴露 `distill` 方法
  - 验证：window.silly.character.distill 不再返回 undefined

- [ ] Task 6: ai:call-stream 返回结构一致
  - 修改 `electron-main/ipc/ai.ts` 的 ai:call-stream handler
  - 成功路径返回 `{ success: true, taskId }` 而非 `{ taskId }`
  - 更新 `src/types/electron.d.ts` 的 callStream 返回类型
  - 验证：前端可通过 result.success 判断调用是否成功启动

- [x] Task 7: theater.send payload 类型对齐
  - 更新 `electron-main/preload.ts` 的 theater.send payload 类型，补齐 8 个高级字段（worldbookRelations/theaterControls/tempCreationInstructions/freeCreationInstruction/forbiddenElements/forcedWorldbookEntryIds/rewriteSourceText/contextText）
  - 更新 `src/types/electron.d.ts` 的 theater.send 类型定义
  - tempCreationInstructions 类型从 any 改为 `TempCreationInstructions`
  - 验证：vue-tsc 零错误

- [ ] Task 8: ai.call 的 type 参数类型统一
  - 更新 `electron-main/preload.ts` 的 ai.call type 参数从 `string` 改为 `AiTaskType`
  - 更新 `src/types/electron.d.ts` 的 ai.call type 参数从 `string` 改为 `AiTaskType`
  - 验证：vue-tsc 零错误

## 动态超时覆盖

- [ ] Task 9: 4 个 LLM 调用点使用 computeDynamicTimeout
  - `electron-main/ipc/ai.ts` ai:analyze-writing：用 computeDynamicTimeout(text) 替换默认 timeout
  - `electron-main/services/StyleAnalyzer.ts` analyzeStyle：用 computeDynamicTimeout(text) 替换默认 timeout
  - `electron-main/ipc/style.ts` style:generate-from-text 的两处 LLM 调用：用 computeDynamicTimeout
  - `electron-main/ipc/worldbook.ts` worldbook:extract-from-text：用 computeDynamicTimeout
  - 验证：长文本（10000 字）场景下 timeout 不再是 30s 默认值

## DB 与软删除

- [ ] Task 10: 角色关联世界书精确删除
  - 修改 `electron-main/ipc/db.ts` 第 194 行：`LIKE 'char-wb-${character.id}%'` → `id = ? OR id LIKE 'char-wb-?-_%'`（参数化查询，连字符分隔）
  - 修改 `electron-main/ipc/db.ts` 第 345 行同理
  - 修改 `electron-main/ipc/log-trash.ts` 第 351-354 行同理
  - 验证：角色 ID "abc" 不会误删角色 "abcd" 的世界书条目

- [x] Task 11: worldbook_relations 软删除
  - 修改 `electron-main/ipc/project.ts` 第 179-182 行：`DELETE FROM worldbook_relations` → `UPDATE worldbook_relations SET is_deleted=1, deleted_at=datetime('now')`
  - 修改 `electron-main/ipc/project.ts` 第 615-618 行同理
  - 确认相关 SELECT 查询已包含 `WHERE is_deleted=0`（如未包含则补充）
  - 验证：项目删除后，worldbook_relations 在回收站中可恢复

- [ ] Task 12: 消除重复辅助函数定义
  - 修改 `electron-main/ipc/style.ts`：删除第 24-76 行的重复定义，改为从 `helpers.ts` 导入
  - 修改 `electron-main/ipc/db.ts`：删除第 25-78 行的重复定义，改为从 `helpers.ts` 导入
  - 验证：vue-tsc 零错误，功能不受影响

## 提示词与 ContextWeaver

- [ ] Task 13: 提示词文件注释更新
  - `electron-main/prompts/deep-character-extract.ts` 第 5 行：14→15 字段
  - `electron-main/prompts/deep-worldbuilding-extract.ts` 第 4 行：7→11 字段
  - `electron-main/services/ContextWeaver.ts` 第 76 行：12 层→13 层
  - 验证：注释与实际字段数/层数一致

- [ ] Task 14: DistillWorker humanityLevel 默认值统一
  - 修改 `electron-main/workers/DistillWorker.ts` 第 281 行：`humanityLevel ?? 0.3` → `humanityLevel ?? 0`
  - 验证：蒸馏时不应用 L2 扰动

- [x] Task 15: truncateHistory 超窗口防御
  - 修改 `electron-main/services/ContextWeaver.ts` 的 truncateHistory
  - 当 availableTokensForHistory <= 0 时，记录 logger.warn 并仍返回 minKeep 条最近历史
  - 验证：超长 system+user 场景下不崩溃，有日志可查

## UI 修复

- [ ] Task 16: StyleLabView 风格卡删除确认对话框
  - 修改 `src/views/StyleLabView.vue` 的 handleStyleDelete 函数
  - 使用 `dialog.warning` 显示确认对话框，文案含"删除后可在设置页回收站中恢复"
  - 仅在用户确认后调用 deleteStyleCard
  - 验证：点击删除时弹出确认框

- [ ] Task 17: AppRail 标题栏背景统一
  - 修改 `src/components/AppRail.vue`
  - 核实是否仍有 `isDefaultBg` / `bg-secondary` 分支（上一轮可能已部分清理）
  - 如仍存在：移除条件分支，始终使用 `--bg-base-default`，删除 `.bg-secondary` CSS（如有）
  - 验证：所有路由下标题栏背景一致

- [ ] Task 18: THEATER_SLIDER_HINTS 改用 SLIDER_TIERS
  - 修改 `src/stores/theater.ts` 第 155-189 行的 THEATER_SLIDER_HINTS
  - 改为从 `@/data/sliderTiers` 导入 SLIDER_TIERS，使用 `SLIDER_TIERS[key][getTierIndex(v)-1]?.label`
  - 验证：剧场模式滑块标签与 ControlPanel 一致

- [x] Task 19: DeepAnalysisPanel 注释更新 + ControlPanel 死代码核实
  - `src/views/writer/DeepAnalysisPanel.vue` 第 216 行：注释 8 个字段→9 个字段
  - 核实 `src/views/creation/ControlPanel.vue` 是否仍有 `.slider-hint` CSS 规则，如有则删除
  - 验证：注释与实际一致

## 评估逻辑

- [ ] Task 20: evaluateResult 阈值统一与维度补充
  - 修改 `src/stores/creation.ts` 的 evaluateResult
  - 第 552 行 `narrativePace >= 8` → `>= 7.5`
  - 第 554 行 `plotTwistIntensity >= 8` → `>= 7.5`
  - 补充两条评估建议：dialogueRatio=10+plotDirection='场景描写' → 建议降低对话比例或切换剧情走向；infoDensity=0+plotDirection='情节推进' → 建议提高信息释放密度
  - 验证：档位值 7.5 能触发对应评估建议

## 验证

- [x] Task 21: vue-tsc 类型检查 + repack 打包验证
  - 运行 `npx vue-tsc --noEmit` 确保零类型错误
  - 运行 `npm run repack` 确保打包成功
  - 启动应用验证核心功能（创作续写/剧场模式/风格卡删除/角色蒸馏）

# Task Dependencies

- Task 2 依赖 Task 1（需要 overrideMode 参数）
- Task 3 依赖 Task 1（需要 overrideMode 参数）
- Task 7 与 Task 8 可并行
- Task 9 与 Task 10/11/12 可并行
- Task 13/14/15 可并行
- Task 16/17/18/19 可并行
- Task 20 独立
- Task 21 依赖所有前序 Task 完成
