-- ============================================================
-- SillyNovel 数据库表结构
-- ============================================================

-- 项目表
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  word_count INTEGER DEFAULT 0,
  target_word_count INTEGER DEFAULT 200000,
  current_chapter_id TEXT,
  current_volume_id TEXT,
  settings TEXT,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER
);

-- 卷表
CREATE TABLE IF NOT EXISTS volumes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 章节表
CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  volume_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  word_count INTEGER DEFAULT 0,
  "order" INTEGER NOT NULL,
  tags TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE CASCADE
);

-- 角色表
CREATE TABLE IF NOT EXISTS characters (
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

-- 角色字段组表
CREATE TABLE IF NOT EXISTS character_fields (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  field_key TEXT NOT NULL CHECK(field_key IN ('coreSetting', 'dialogueExample', 'narrativeStyle', 'appearance', 'background', 'secret', 'formOfAddress')),
  label TEXT NOT NULL,
  preview TEXT,
  content TEXT DEFAULT '',
  type TEXT NOT NULL CHECK(type IN ('text', 'dialogue')),
  dialogues TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  UNIQUE(character_id, field_key)
);

-- 角色关系表
CREATE TABLE IF NOT EXISTS character_relations (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_name TEXT NOT NULL,
  label TEXT NOT NULL,
  target_role TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
);

-- 世界书条目表
CREATE TABLE IF NOT EXISTS worldbook_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  priority TEXT NOT NULL CHECK(priority IN ('p0', 'p1', 'p2')),
  inject_pos TEXT NOT NULL CHECK(inject_pos IN ('system', 'author_note')),
  scope TEXT NOT NULL CHECK(scope IN ('global', 'chapters')),
  scope_chapters TEXT,
  keywords TEXT,
  content TEXT DEFAULT '',
  triggered INTEGER DEFAULT 0,
  group_label TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 世界书注入统计表
CREATE TABLE IF NOT EXISTS worldbook_inject_stats (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  chapter_title TEXT NOT NULL,
  count INTEGER DEFAULT 0,
  last_injected_at INTEGER NOT NULL,
  FOREIGN KEY (entry_id) REFERENCES worldbook_entries(id) ON DELETE CASCADE,
  UNIQUE(entry_id, chapter_id)
);

-- 风格角色表
CREATE TABLE IF NOT EXISTS style_roles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  config TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 生成结果表
CREATE TABLE IF NOT EXISTS generation_results (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL,
  input TEXT NOT NULL,
  output TEXT,
  branches TEXT,
  adopted_branch_index INTEGER DEFAULT -1,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (style_id) REFERENCES style_roles(id) ON DELETE CASCADE
);

-- 对话消息表
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('system', 'author', 'character', 'god')),
  speaker TEXT,
  speaker_id TEXT,
  text TEXT NOT NULL,
  timestamp INTEGER NOT NULL,
  insertable INTEGER DEFAULT 0,
  inserted INTEGER DEFAULT 0,
  char_class TEXT,
  tokens INTEGER,
  FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);

-- AI 任务表
CREATE TABLE IF NOT EXISTS ai_tasks (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('continue-write', 'rewrite', 'ask-character', 'chat', 'generate', 'distill')),
  status TEXT NOT NULL CHECK(status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  progress INTEGER DEFAULT 0,
  progress_text TEXT,
  result TEXT,
  error TEXT,
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_volumes_project_id ON volumes(project_id);
CREATE INDEX IF NOT EXISTS idx_chapters_volume_id ON chapters(volume_id);
CREATE INDEX IF NOT EXISTS idx_chapters_updated_at ON chapters(updated_at);
CREATE INDEX IF NOT EXISTS idx_characters_project_id ON characters(project_id);
CREATE INDEX IF NOT EXISTS idx_character_fields_character_id ON character_fields(character_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_entries_project_id ON worldbook_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_entries_priority ON worldbook_entries(priority);
CREATE INDEX IF NOT EXISTS idx_worldbook_inject_stats_entry_id ON worldbook_inject_stats(entry_id);
CREATE INDEX IF NOT EXISTS idx_style_roles_project_id ON style_roles(project_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_chapter_id ON chat_messages(chapter_id);
CREATE INDEX IF NOT EXISTS idx_ai_tasks_status ON ai_tasks(status);

-- 视图：项目概览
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
