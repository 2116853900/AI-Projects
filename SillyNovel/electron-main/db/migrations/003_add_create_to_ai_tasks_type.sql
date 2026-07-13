-- 003: 扩展 ai_tasks.type CHECK 约束包含 'create'
-- creation store 使用 type: 'create' 发起调用, 原 CHECK 约束未包含该值会导致写入失败
-- SQLite 不支持 ALTER TABLE 修改 CHECK 约束, 需重建表
-- 注: MigrationService 已用 transaction() 包裹整个脚本, 此处不再写 BEGIN/COMMIT

-- 1. 创建新表(type CHECK 约束新增 'create', 其余字段/约束/索引与 001_init.sql 保持一致)
CREATE TABLE ai_tasks_new (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('continue-write', 'rewrite', 'ask-character', 'chat', 'generate', 'distill', 'create')),
  status TEXT NOT NULL CHECK(status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  progress INTEGER DEFAULT 0,
  progress_text TEXT,
  result TEXT,
  error TEXT,
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);

-- 2. 复制数据(列结构与原表完全一致, 无需转换)
INSERT INTO ai_tasks_new SELECT * FROM ai_tasks;

-- 3. 删除旧表
DROP TABLE ai_tasks;

-- 4. 重命名新表
ALTER TABLE ai_tasks_new RENAME TO ai_tasks;

-- 5. 重建索引(与 001_init.sql 中定义一致)
CREATE INDEX IF NOT EXISTS idx_ai_tasks_status ON ai_tasks(status);
