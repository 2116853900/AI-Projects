-- 018: 为 volumes 和 chat_messages 表添加软删除列
--
-- 问题1: volumes 表无 is_deleted 列(审查报告 C0003),
--   project:delete 无法软删除 volumes,project:import-confirm overwrite 硬删除 volumes 破坏回收站恢复。
-- 问题2: project:delete 处理器已尝试 UPDATE chat_messages SET is_deleted=1(第213-216行),
--   但 chat_messages 表无 is_deleted 列,导致运行时崩溃。
--
-- 修复: 为两张表添加 is_deleted + deleted_at 列,统一软删除策略。

-- volumes 表添加软删除列
ALTER TABLE volumes ADD COLUMN is_deleted INTEGER DEFAULT 0;
ALTER TABLE volumes ADD COLUMN deleted_at INTEGER;

-- chat_messages 表添加软删除列
ALTER TABLE chat_messages ADD COLUMN is_deleted INTEGER DEFAULT 0;
ALTER TABLE chat_messages ADD COLUMN deleted_at INTEGER;

-- 添加索引以优化软删除查询
CREATE INDEX IF NOT EXISTS idx_volumes_is_deleted ON volumes(is_deleted);
CREATE INDEX IF NOT EXISTS idx_volumes_project_id ON volumes(project_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_is_deleted ON chat_messages(is_deleted);
