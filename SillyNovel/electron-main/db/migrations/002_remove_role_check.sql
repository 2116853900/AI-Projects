-- B2 修复: 移除 characters.role 的 CHECK 约束
-- role 字段应为自由文本(如"刑警队长""记者""心理医生"),不限于枚举值
-- SQLite 不支持 ALTER TABLE DROP CONSTRAINT,需重建表

-- 0. 先删除依赖 characters 表的视图(否则 DROP TABLE 会使视图失效,导致事务提交失败)
DROP VIEW IF EXISTS v_project_overview;

-- 1. 创建新表(无 CHECK 约束)
CREATE TABLE IF NOT EXISTS characters_new (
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

-- 2. 复制数据(将非法 role 值规范化为 'supporting')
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

-- 3. 删除旧表
DROP TABLE characters;

-- 4. 重命名新表
ALTER TABLE characters_new RENAME TO characters;

-- 5. 重建索引(若存在)
CREATE INDEX IF NOT EXISTS idx_characters_project_id ON characters(project_id);
CREATE INDEX IF NOT EXISTS idx_characters_is_deleted ON characters(is_deleted);

-- 6. 重建视图(与 001_init.sql 中定义一致)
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