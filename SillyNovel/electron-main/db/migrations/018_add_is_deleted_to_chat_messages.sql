-- 018: 为 chat_messages 表添加软删除列
--
-- 问题: chat_messages 表无 is_deleted 列,project:delete 时硬删除,
--   导致 trash:restore 无法恢复剧场历史,违反"软删除可恢复"核心承诺。
--   审查报告 C-01 (Critical)
--
-- 修复: 添加 is_deleted 和 deleted_at 列,支持软删除与回收站恢复。

ALTER TABLE chat_messages ADD COLUMN is_deleted INTEGER DEFAULT 0;
ALTER TABLE chat_messages ADD COLUMN deleted_at INTEGER;

-- 添加索引以优化软删除查询
CREATE INDEX IF NOT EXISTS idx_chat_messages_is_deleted ON chat_messages(is_deleted);
