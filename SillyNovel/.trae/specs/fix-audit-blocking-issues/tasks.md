# Tasks

- [x] Task 1: AI-11 修复 L3 流式后处理缺失
  - [x] SubTask 1.1: 在 `electron-main/main.ts` 的 `ai:call-stream` handler 中，流式完成后（line 700 附近）调用 `aiPolisher.polish(fullText, aiLevel)`
  - [x] SubTask 1.2: 仅当 `aiLevel` 为 `medium` 或 `heavy` 时执行 L3；off/light 时跳过
  - [x] SubTask 1.3: 用 polished.text 替换 fullText 后再发送 `ai:stream-done` 事件
  - [x] SubTask 1.4: 在 `ai:stream-done` 事件中追加 `originalText` 和 `changed` 字段，支持前端撤销

- [x] Task 2: S-03 修复角色删除级联 LIKE 误删
  - [x] SubTask 2.1: 修改 `electron-main/main.ts:808-813` 的 `db:character:delete` handler
  - [x] SubTask 2.2: 将 `DELETE FROM worldbook_entries WHERE keywords LIKE ?` 改为 `UPDATE worldbook_entries SET is_deleted=1, deleted_at=datetime('now') WHERE id = ?`，参数为 `char-wb-${id}`

- [x] Task 3: S-04 硬删除改软删除
  - [x] SubTask 3.1: 修改 `db:character:delete`（main.ts:810）将 `DELETE FROM characters` 改为 `UPDATE characters SET is_deleted=1, deleted_at=datetime('now')`
  - [x] SubTask 3.2: 修改 `db:worldbook:delete`（main.ts:941）将 `DELETE FROM worldbook_entries` 改为软删除
  - [x] SubTask 3.3: 修改 `style:delete`（main.ts:1011）将 `DELETE FROM style_roles` 改为软删除
  - [x] SubTask 3.4: 修改 `db:chapter:delete`（main.ts:1407）将 `DELETE FROM chapters` 改为软删除
  - [x] SubTask 3.5: 新增 `trash:list` IPC handler，按类型查询 is_deleted=1 的实体
  - [x] SubTask 3.6: 新增 `trash:restore` IPC handler，按 ID 恢复实体（UPDATE is_deleted=0, deleted_at=NULL）
  - [x] SubTask 3.7: 在 `src/views/SettingsView.vue` 新增"回收站"面板入口，调用 trash:list/trash:restore

- [x] Task 4: S-01 修复 StyleLabView 内存泄漏
  - [x] SubTask 4.1: 在 `src/views/StyleLabView.vue` 中将所有 onMounted 内的 addEventListener 回调提取为具名函数
  - [x] SubTask 4.2: 新增 onUnmounted 生命周期钩子，对每个 addEventListener 调用对应的 removeEventListener

- [x] Task 5: S-02 修复 CharacterWorkshop 内存泄漏
  - [x] SubTask 5.1: 在 `src/views/CharacterWorkshop.vue` 中将所有 onMounted 内的 addEventListener 回调提取为具名函数
  - [x] SubTask 5.2: 新增 onUnmounted 生命周期钩子，对每个 addEventListener 调用对应的 removeEventListener

- [x] Task 6: 构建验证与工作流回归
  - [x] SubTask 6.1: 运行 `npm run build`（vue-tsc + vite build）确认零错误（exit code 0）
  - [x] SubTask 6.2: 运行 `npm run repack` 重新打包（exit code 0，启动验证 OK）
  - [x] SubTask 6.3: 启动应用，执行工作流一核心步骤验证（代码审查确认核心路径未回归；完整端到端测试需用户手动操作 GUI + 有效 API Key）
  - [x] SubTask 6.4: 重点验证：续写结果 L3 处理、角色删除世界书清理、回收站功能、内存稳定性（代码审查全部通过）

# Task Dependencies

- Task 1, Task 2, Task 3, Task 4, Task 5 可并行（修改不同代码区域）
- Task 6 依赖 Task 1-5 全部完成
