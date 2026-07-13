-- Task 1 (deep-style-engine spec): 为深度风格引擎扩展数据库字段
-- 注:SQLite 不支持 ADD COLUMN IF NOT EXISTS,MigrationService 通过 _migrations 表
-- 按文件名跟踪已执行迁移,同一文件不会被重复执行,因此直接使用 ALTER TABLE 即可。

-- 1. characters 表:深度角色塑造相关字段(secrets / sceneSlices / ambiguities)
ALTER TABLE characters ADD COLUMN secrets_json TEXT;
ALTER TABLE characters ADD COLUMN scene_slices_json TEXT;
ALTER TABLE characters ADD COLUMN ambiguities_json TEXT;

-- 2. worldbook_entries 表:氛围/功能/隐喻(用于深度世界书构建)
ALTER TABLE worldbook_entries ADD COLUMN atmosphere TEXT;
ALTER TABLE worldbook_entries ADD COLUMN function TEXT;
ALTER TABLE worldbook_entries ADD COLUMN metaphor TEXT;

-- 3. style_roles 表:风格指纹(用于 SubTask 4 风格指纹提取与复用)
ALTER TABLE style_roles ADD COLUMN style_fingerprint_json TEXT;
