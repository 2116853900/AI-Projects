-- Task 5 (deep-asset-extractor spec): 为深度创作资产提取器扩展数据库字段
-- 注:SQLite 不支持 ADD COLUMN IF NOT EXISTS,MigrationService 通过 _migrations 表
-- 按文件名跟踪已执行迁移,同一文件不会被重复执行,因此直接使用 ALTER TABLE 即可。

-- 1. characters 表:深度角色资产相关字段(别名 / 多层人格 / 思想碎片 / 反应模式 / 外观)
ALTER TABLE characters ADD COLUMN alias TEXT;
ALTER TABLE characters ADD COLUMN core_persona TEXT;
ALTER TABLE characters ADD COLUMN hidden_persona TEXT;
ALTER TABLE characters ADD COLUMN real_persona TEXT;
ALTER TABLE characters ADD COLUMN thought_fragment TEXT;
ALTER TABLE characters ADD COLUMN reaction_pattern TEXT;
ALTER TABLE characters ADD COLUMN appearance_json TEXT;

-- 2. worldbook_entries 表:文明逻辑(用于深度世界书资产构建)
ALTER TABLE worldbook_entries ADD COLUMN civilization_logic TEXT;

-- 3. style_roles 表:无需修改,复用 005 迁移已添加的 style_fingerprint_json 列
