-- 叙事约束指纹 (Task 1): 为 style_roles 表添加叙事约束指纹的 JSON 存储列
-- 注:SQLite 不支持 ADD COLUMN IF NOT EXISTS,MigrationService 通过 _migrations 表
-- 按文件名跟踪已执行迁移,同一文件不会被重复执行,因此直接使用 ALTER TABLE 即可。

-- 叙事约束指纹 JSON(与 NarrativeConstraint 接口对应,5 字段中文键)
ALTER TABLE style_roles ADD COLUMN narrative_constraint_json TEXT;
