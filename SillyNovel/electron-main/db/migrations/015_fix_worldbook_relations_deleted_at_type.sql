-- 015: 修复 worldbook_relations.deleted_at 类型为 TEXT 与其他表 INTEGER 不一致
-- 问题: migration 009 将 worldbook_relations.deleted_at 创建为 TEXT,
--       而 projects/characters/worldbook_entries/style_roles/chapters 等表的 deleted_at 为 INTEGER。
-- 修复: SQLite 不支持 ALTER COLUMN,需通过"新建表→复制数据→DROP→RENAME"流程重建表。
-- 注: deleted_at 为 NULL 时 CAST(NULL AS INTEGER) 仍为 NULL,不影响软删除语义。
-- 注: migration 010 添加的 conflict_tags 列必须保留,避免数据丢失。

-- 1. 创建新表,deleted_at 改为 INTEGER(同时保留 migration 010 添加的 conflict_tags 列)
CREATE TABLE IF NOT EXISTS worldbook_relations_new (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  char_a_id TEXT NOT NULL,
  char_b_id TEXT NOT NULL,
  char_a_name TEXT NOT NULL,
  char_b_name TEXT NOT NULL,
  public_pattern TEXT DEFAULT '',
  private_pattern TEXT DEFAULT '',
  inertia_action TEXT DEFAULT '',
  keywords TEXT DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  conflict_tags TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 2. 复制数据,将 TEXT 类型的 deleted_at 转换为 INTEGER
INSERT INTO worldbook_relations_new (id, project_id, char_a_id, char_b_id, char_a_name, char_b_name, public_pattern, private_pattern, inertia_action, keywords, created_at, updated_at, is_deleted, deleted_at, conflict_tags)
SELECT id, project_id, char_a_id, char_b_id, char_a_name, char_b_name, public_pattern, private_pattern, inertia_action, keywords, created_at, updated_at, is_deleted, CAST(deleted_at AS INTEGER), conflict_tags
FROM worldbook_relations;

-- 3. 删除旧表
DROP TABLE worldbook_relations;

-- 4. 重命名新表为原表名
ALTER TABLE worldbook_relations_new RENAME TO worldbook_relations;

-- 5. 重建索引(migration 009 原有索引随 DROP TABLE 一起销毁)
CREATE INDEX IF NOT EXISTS idx_worldbook_relations_project_id ON worldbook_relations(project_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_relations_char_a ON worldbook_relations(char_a_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_relations_char_b ON worldbook_relations(char_b_id);
