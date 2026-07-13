-- 009: 世界书三级记忆架构升级
-- 1. worldbook_entries 新增 P0/P1 增强字段
ALTER TABLE worldbook_entries ADD COLUMN scene_tag TEXT;
ALTER TABLE worldbook_entries ADD COLUMN trigger_behaviors TEXT;
ALTER TABLE worldbook_entries ADD COLUMN typical_behavior TEXT;

-- 2. P2 关系网络表
CREATE TABLE IF NOT EXISTS worldbook_relations (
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
  deleted_at TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_worldbook_relations_project_id ON worldbook_relations(project_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_relations_char_a ON worldbook_relations(char_a_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_relations_char_b ON worldbook_relations(char_b_id);
