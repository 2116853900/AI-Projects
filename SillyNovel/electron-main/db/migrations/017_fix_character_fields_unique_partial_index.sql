-- 017: 修复 character_fields 表 UNIQUE(character_id, field_key) 与 is_deleted 软删除的架构性冲突
--
-- 问题: 表级 UNIQUE(character_id, field_key) 不考虑 is_deleted,
--   软删除记录(is_deleted=1)仍占据唯一键,导致同业务键的新记录插入失败。
--   导入/保存被迫硬删除规避,违反软删除铁律。
--
-- 修复: 重建表去除表级 UNIQUE,改用部分唯一索引 WHERE is_deleted = 0,
--   使软删除记录不参与唯一性校验,从根本解决冲突。
--
-- 参考: 审查报告 C0004 / DATA-C0001

-- 1. 创建新表(去除表级 UNIQUE,保留 CHECK/FK/列定义)
CREATE TABLE character_fields_new (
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
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
  -- 注意: 不再有 UNIQUE(character_id, field_key) 表级约束
);

-- 2. 复制全部数据(含 is_deleted/deleted_at)
INSERT INTO character_fields_new (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at, is_deleted, deleted_at)
SELECT id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at, is_deleted, deleted_at
FROM character_fields;

-- 3. 删除旧表(连带删除旧索引和旧 UNIQUE 约束)
DROP TABLE character_fields;

-- 4. 重命名新表
ALTER TABLE character_fields_new RENAME TO character_fields;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_character_fields_character_id ON character_fields(character_id);
CREATE INDEX IF NOT EXISTS idx_character_fields_is_deleted ON character_fields(is_deleted);

-- 6. 创建部分唯一索引: 仅对未软删除记录强制 (character_id, field_key) 唯一性
--    软删除记录(is_deleted=1)不参与唯一性校验,可安全插入同业务键新记录
CREATE UNIQUE INDEX IF NOT EXISTS idx_character_fields_unique_live
  ON character_fields(character_id, field_key)
  WHERE is_deleted = 0;
