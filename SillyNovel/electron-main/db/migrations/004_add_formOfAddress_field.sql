-- B2 修复(补充): character_fields.field_key CHECK 约束缺少 'formOfAddress'
-- character:create 在 A11 新增了"称呼"字段(fieldKey='formOfAddress'),但 CHECK 约束未更新
-- 导致 character:create 失败:CHECK constraint failed: field_key IN (...)

-- 0. 先删除依赖 character_fields 表的视图(若有)
-- character_fields 无视图依赖,跳过此步

-- 1. 创建新表(扩展 CHECK 约束,添加 'formOfAddress')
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
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  UNIQUE(character_id, field_key)
);

-- 2. 复制数据
INSERT INTO character_fields_new (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at)
SELECT id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at
FROM character_fields;

-- 3. 删除旧表
DROP TABLE character_fields;

-- 4. 重命名新表
ALTER TABLE character_fields_new RENAME TO character_fields;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_character_fields_character_id ON character_fields(character_id);
