# Tasks

## 阶段一：数据库迁移与 IPC 基础

- [x] Task 1: 新增 creation_draft_json 列和 IPC handler
  - [ ] SubTask 1.1: 创建迁移文件 `electron-main/db/migrations/012_add_creation_draft.sql`：`ALTER TABLE projects ADD COLUMN creation_draft_json TEXT;`
  - [ ] SubTask 1.2: 在 `electron-main/types/index.ts` 新增 `CreationDraft` 接口：`{ currentMode: 'writing' | 'continue' | 'rewrite'; controlItems: Record<string, unknown>; writingInstruction: string; rewriteSourceText: string }`
  - [ ] SubTask 1.3: 在 `electron-main/main.ts` 新增 `creation:save-draft` IPC handler：参数 (projectId, draft: CreationDraft)，执行 `UPDATE projects SET creation_draft_json = ?, updated_at = ? WHERE id = ?`，返回 `{ success: boolean; error?: string }`
  - [ ] SubTask 1.4: 在 `electron-main/main.ts` 新增 `creation:load-draft` IPC handler：参数 (projectId)，执行 `SELECT creation_draft_json FROM projects WHERE id = ? AND is_deleted = 0`，返回 `{ success: boolean; draft?: CreationDraft | null; error?: string }`
  - [ ] SubTask 1.5: 在 `src/preload.ts` 新增 `creation` 命名空间，暴露 `saveDraft(projectId, draft)` 和 `loadDraft(projectId)` 方法
  - [ ] SubTask 1.6: 在 `src/types/electron.d.ts` 补充 `creation` 命名空间的类型声明

## 阶段二：creation store 草稿持久化与 bug 修复

- [x] Task 2: creation store 新增草稿持久化和 bug 修复
  - [ ] SubTask 2.1: 新增 `loadDraft(projectId: string)` action：调用 `window.silly.creation.loadDraft`，加载成功则恢复 currentMode/controlItems/writingInstruction/rewriteSourceText，无草稿则重置为默认值；使用 `loadDraftId` 竞态保护（参照 character.ts 模式）
  - [ ] SubTask 2.2: 新增 `saveDraft()` action：从 writingStore 获取 projectId，构建 draft 对象（深拷贝 controlItems），调用 `window.silly.creation.saveDraft`；projectId 为空或 'default-project' 时跳过
  - [ ] SubTask 2.3: 新增 `watch(() => writingStore.currentProjectId)` 监听项目切换：newId 非空且与 oldId 不同时调用 `loadDraft(newId)`
  - [ ] SubTask 2.4: 新增防抖自动保存：`watch([controlItems, writingInstruction, rewriteSourceText, currentMode], ..., { deep: true })`，3 秒防抖后调用 `saveDraft()`
  - [ ] SubTask 2.5: `resetControlItems` 末尾调用 `saveDraft()` 立即持久化
  - [ ] SubTask 2.6: BUG-1 修复：新增 `wasCancelled` ref（默认 false）；`cancelGeneration` 中设置 `wasCancelled.value = true`；`streamToEditor` 的 `onDone` 中检查 `wasCancelled`，若为 true 则不设置 `showEvaluation = true` 并重置 `wasCancelled = false`
  - [ ] SubTask 2.7: ISSUE-4 修复：新增 `showEvaluation` ref（默认 false）和 `generatingMode` ref；`streamToEditor` 开始时记录 `generatingMode.value = currentMode.value`；`onDone` 中设置 `showEvaluation.value = true`（仅当非取消）；`streamToEditor` 开始时重置 `showEvaluation.value = false`
  - [ ] SubTask 2.8: BUG-3 修复：新增 `refineToken` ref（初始 0）；`refineResult` 开始时 `const myToken = ++refineToken.value`；`onChunk` 和 `onDone` 回调中检查 `if (myToken !== refineToken.value) return`；`cancelGeneration` 中自增 `refineToken` 以丢弃在途微调
  - [ ] SubTask 2.9: BUG-2 修复：在 `streamToEditor` 的 `onDone` 中，生成成功后调用 `setupUndoListener()` 注册一次性编辑器撤销监听；`setupUndoListener` 函数监听编辑器的 Ctrl+Z 或撤销事件（需查看 EditorSurface.vue 的撤销机制），触发时调用 `popSnapshot()` 恢复配置并移除监听

## 阶段三：UI 适配

- [x] Task 3: 三个模式面板适配 showEvaluation 移到 store
  - [ ] SubTask 3.1: WritingPanel.vue 移除本地 `showEvaluation` ref 和 `watch(isGenerating)` 逻辑；评估条的 `v-if` 改为 `store.showEvaluation && store.currentMode === 'writing' && !store.isGenerating`
  - [ ] SubTask 3.2: ContinuePanel.vue 同样适配，`v-if` 改为 `store.showEvaluation && store.currentMode === 'continue' && !store.isGenerating`
  - [ ] SubTask 3.3: RewritePanel.vue 同样适配，`v-if` 改为 `store.showEvaluation && store.currentMode === 'rewrite' && !store.isGenerating`
  - [ ] SubTask 3.4: CreationView.vue 的 `onMounted`（或 ControlPanel.vue 的现有 onMounted）中触发 `store.loadDraft(writingStore.currentProjectId)` 首次加载

## 阶段四：回归验证

- [x] Task 4: 编译与类型检查
  - [ ] SubTask 4.1: vue-tsc (tsconfig.app.json) 零错误
  - [ ] SubTask 4.2: vue-tsc (tsconfig.electron.json) 零错误
  - [ ] SubTask 4.3: check-preload-sync 通过

- [x] Task 5: 功能验证
  - [ ] SubTask 5.1: 草稿持久化：项目 A 配置控制项 + 输入文本 → 切换到项目 B → 切回项目 A → 配置和文本恢复
  - [ ] SubTask 5.2: 防抖自动保存：修改控制项 → 等待 3 秒 → 关闭应用 → 重新打开 → 配置恢复
  - [ ] SubTask 5.3: 重置全部后持久化：点击重置全部 → 切换项目再切回 → 配置为默认值
  - [ ] SubTask 5.4: BUG-1 验证：生成中点击取消 → 评估条不显示
  - [ ] SubTask 5.5: ISSUE-4 验证：Writing 模式生成完成 → 切到 Continue 标签 → Continue 面板不显示评估条
  - [ ] SubTask 5.6: BUG-3 验证：微调中点击取消 → 微调文本不追加到编辑器
  - [ ] SubTask 5.7: BUG-2 验证：生成完成 → 编辑器 Ctrl+Z 撤销 → 控制项配置回退到生成前

- [x] Task 6: 打包与启动验证
  - [ ] SubTask 6.1: repack 打包成功零错误
  - [ ] SubTask 6.2: 启动验证通过

# Task Dependencies
- Task 1（数据库与 IPC）是所有任务的基础，必须最先完成
- Task 2（store 改造）依赖 Task 1 完成
- Task 3（UI 适配）依赖 Task 2 完成
- Task 4-6（回归验证）依赖 Task 1-3 全部完成
