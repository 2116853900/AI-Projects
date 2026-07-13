-- 016: 为 is_deleted 列补充索引
-- 问题: migration 009 为 worldbook_entries/characters/style_roles 等表添加了 is_deleted 列,
--       001_init.sql 中 projects/chapters 表也有 is_deleted 列,但均未创建 is_deleted 索引。
--       所有 SELECT 查询包含 WHERE is_deleted=0 过滤,缺少索引会导致全表扫描。
-- 修复: 为所有有 is_deleted 列但缺少索引的表创建索引。
-- 注: migration 014 已为 character_fields/character_relations 创建 is_deleted 索引,此处不重复。

CREATE INDEX IF NOT EXISTS idx_worldbook_entries_is_deleted ON worldbook_entries(is_deleted);
CREATE INDEX IF NOT EXISTS idx_characters_is_deleted ON characters(is_deleted);
CREATE INDEX IF NOT EXISTS idx_style_roles_is_deleted ON style_roles(is_deleted);
CREATE INDEX IF NOT EXISTS idx_projects_is_deleted ON projects(is_deleted);
CREATE INDEX IF NOT EXISTS idx_chapters_is_deleted ON chapters(is_deleted);
