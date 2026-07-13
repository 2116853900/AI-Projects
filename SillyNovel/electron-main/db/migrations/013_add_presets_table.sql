-- 013_add_presets_table.sql
-- 创作预设方案表（存储深度分析提取的预设，与角色卡/世界书/风格卡并列）
CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  control_items_json TEXT NOT NULL,
  source TEXT DEFAULT 'distill',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_presets_project_id ON presets(project_id);
