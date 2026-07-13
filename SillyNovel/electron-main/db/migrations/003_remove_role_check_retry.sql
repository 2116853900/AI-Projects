-- B2 修复(重试): 移除 characters.role 的 CHECK 约束
-- 002 迁移文件此前被截断为 "-- B",虽标记为"已执行"但实际未执行表重建
-- 本迁移确保旧数据库的 CHECK 约束被移除,对新数据库无害(表已无 CHECK 则重建后仍无 CHECK)

-- 0. 先删除依赖 characters 表的视图
DROP VIEW IF EXISTS v_project_overview;

-- 1. 清理可能残留的 characters_new 表(来自此前失败的 002 尝试)
DROP TABLE IF EXISTS characters_new;

-- 2. 创建新表(无 CHECK 约束)
CREATE TABLE characters_new (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar_text TEXT DEFAULT '',
  role TEXT NOT NULL,
  keywords TEXT,
  tags TEXT,
  source_text TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 3. 复制数据(将非枚举 role 值规范化为 'supporting',避免数据不一致)
INSERT INTO characters_new (id, project_id, name, avatar_text, role, keywords, tags, source_text, created_at, updated_at, is_deleted, deleted_at)
SELECT
  id,
  project_id,
  name,
  avatar_text,
  CASE WHEN role IN ('protagonist', 'supporting', 'antagonist') THEN role ELSE 'supporting' END AS role,
  keywords,
  tags,
  source_text,
  created_at,
  updated_at,
  is_deleted,
  deleted_at
FROM characters;

-- 4. 删除旧表(带有 CHECK 约束)
DROP TABLE characters;

-- 5. 重命名新表
ALTER TABLE characters_new RENAME TO characters;

-- 6. 重建索引
CREATE INDEX IF NOT EXISTS idx_characters_project_id ON characters(project_id);
CREATE INDEX IF NOT EXISTS idx_characters_is_deleted ON characters(is_deleted);

-- 7. 重建视图
CREATE VIEW IF NOT EXISTS v_project_overview AS
SELECT
  p.id,
  p.name,
  p.path,
  p.word_count,
  p.target_word_count,
  p.created_at,
  p.updated_at,
  (SELECT COUNT(*) FROM characters WHERE project_id = p.id AND is_deleted = 0) AS character_count,
  (SELECT COUNT(*) FROM worldbook_entries WHERE project_id = p.id AND is_deleted = 0) AS worldbook_count,
  (SELECT COUNT(*) FROM style_roles WHERE project_id = p.id AND is_deleted = 0) AS style_count
FROM projects p
WHERE p.is_deleted = 0;
