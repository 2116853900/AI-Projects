-- 为 character_fields 和 character_relations 表添加软删除列
ALTER TABLE character_fields ADD COLUMN is_deleted INTEGER DEFAULT 0;
ALTER TABLE character_fields ADD COLUMN deleted_at INTEGER;
ALTER TABLE character_relations ADD COLUMN is_deleted INTEGER DEFAULT 0;
ALTER TABLE character_relations ADD COLUMN deleted_at INTEGER;

-- 添加索引以优化软删除查询
CREATE INDEX IF NOT EXISTS idx_character_fields_is_deleted ON character_fields(is_deleted);
CREATE INDEX IF NOT EXISTS idx_character_relations_is_deleted ON character_relations(is_deleted);
