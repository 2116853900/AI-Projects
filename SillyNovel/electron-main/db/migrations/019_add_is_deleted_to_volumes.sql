-- 019: 为 volumes 表添加软删除列
--
-- 问题: volumes 表无 is_deleted 列,
--   project:delete 无法软删除 volumes,
--   project:import-confirm overwrite 硬删除 volumes 破坏回收站恢复。
--
-- 修复: 为 volumes 表添加 is_deleted + deleted_at 列,支持软删除。
-- 注意: chat_messages 表的 is_deleted 已在 018_add_is_deleted_to_chat_messages 中添加。
-- 历史: 曾存在合并版 018_add_is_deleted_to_volumes_and_chat_messages,
--   会与 018_add_is_deleted_to_chat_messages 冲突导致 duplicate column 启动失败,
--   已拆分为 018(chat_messages) + 019(volumes)。

ALTER TABLE volumes ADD COLUMN is_deleted INTEGER DEFAULT 0;
ALTER TABLE volumes ADD COLUMN deleted_at INTEGER;

-- 添加索引以优化软删除查询
CREATE INDEX IF NOT EXISTS idx_volumes_is_deleted ON volumes(is_deleted);
CREATE INDEX IF NOT EXISTS idx_volumes_project_id ON volumes(project_id);
