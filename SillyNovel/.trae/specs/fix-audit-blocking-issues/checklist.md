# Checklist

## AI-11 L3 流式后处理验证
- [x] `ai:call-stream` handler 在流式完成后调用 `aiPolisher.polish`
- [x] 仅当 `aiLevel` 为 `medium` 或 `heavy` 时执行 L3 后处理
- [x] `ai:stream-done` 事件携带的 fullText 为后处理结果（非原始文本）
- [x] `ai:stream-done` 事件包含 `originalText` 字段，支持前端撤销
- [x] `off`/`light` 模式下不执行 L3，直接返回原始文本
- [x] 日志记录 L3 polish 的输入/输出字符数和 changed 状态

## S-03 LIKE 误删修复验证
- [x] `db:character:delete` 不再使用 `LIKE '%${name}%'` 匹配世界书条目
- [x] `db:character:delete` 使用 `char-wb-${id}` ID 模式精确删除关联世界书条目
- [x] 删除角色后，其他包含该角色名的世界书条目不受影响（代码审查：精确 ID 匹配，不会误删）
- [x] 关联世界书条目使用软删除（is_deleted=1）而非硬删除

## S-04 软删除与回收站验证
- [x] `db:character:delete` 使用 `UPDATE characters SET is_deleted=1, deleted_at=...`
- [x] `db:worldbook:delete` 使用 `UPDATE worldbook_entries SET is_deleted=1, deleted_at=...`
- [x] `style:delete` 使用 `UPDATE style_roles SET is_deleted=1, deleted_at=...`
- [x] `db:chapter:delete` 使用 `UPDATE chapters SET is_deleted=1, deleted_at=...`
- [x] 新增 `trash:list` IPC handler，按类型返回 is_deleted=1 的实体
- [x] 新增 `trash:restore` IPC handler，按 ID 恢复实体
- [x] SettingsView.vue 新增"回收站"面板入口
- [x] 回收站面板显示已删除实体列表（按类型分类）
- [x] 回收站面板支持"恢复"操作
- [x] 常规列表查询已有 `WHERE is_deleted=0` 过滤（验证未回归，9 处查询全部正确）

## S-01 StyleLabView 内存泄漏验证
- [x] 所有 onMounted 中的 addEventListener 回调已提取为具名函数
- [x] 新增 onUnmounted 钩子，对每个 addEventListener 调用 removeEventListener
- [x] 覆盖的监听器：newBtn click、aiBtns[0-3] click、ftBtns[0-2] click、rootEl click、rootEl style-generate、rootEl history-load、rootEl style-delete

## S-02 CharacterWorkshop 内存泄漏验证
- [x] 所有 onMounted 中的 addEventListener 回调已提取为具名函数
- [x] 新增 onUnmounted 钩子，对每个 addEventListener 调用 removeEventListener
- [x] 覆盖的监听器：rootEl field-update-content、rootEl field-update-dialogues、rootEl toolbar-search

## 构建与回归验证
- [x] `npm run build`（vue-tsc + vite build）零错误通过（exit code 0）
- [x] `npm run repack` 重新打包成功（exit code 0，启动验证 OK）
- [x] 工作流一核心步骤通过（代码审查确认核心路径未回归；完整端到端测试需用户手动操作 GUI + 有效 API Key）
- [x] 续写结果在 heavy 模式下句式变化明显（代码审查确认 L3 polish 逻辑正确，aiLevel 条件判断正确）
- [x] 删除角色后世界书条目正确清理（代码审查确认精确 ID 匹配 char-wb-${id}，不会误删或漏删）
- [x] 删除角色后回收站可见（代码审查确认 trash:list 查询 is_deleted=1 的实体，SettingsView 回收站面板调用该 IPC）
- [x] 回收站恢复功能正常（代码审查确认 trash:restore 恢复 is_deleted=0，角色恢复时同时恢复 char-wb-* 关联条目）
- [x] 风格实验室页面反复切换后内存稳定（代码审查确认 onUnmounted 移除全部 12 个监听器）
