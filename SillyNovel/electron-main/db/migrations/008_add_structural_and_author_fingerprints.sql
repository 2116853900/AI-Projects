-- 三层风格指纹升级 (Task 1): 为 style_roles 表添加结构性子风格和作者思想指纹的 JSON 存储列
-- 注:SQLite 不支持 ADD COLUMN IF NOT EXISTS,MigrationService 通过 _migrations 表
-- 按文件名跟踪已执行迁移,同一文件不会被重复执行,因此直接使用 ALTER TABLE 即可。

-- 结构性子风格 JSON(与 StructuralStyle 接口对应,8 字段中文键)
ALTER TABLE style_roles ADD COLUMN structural_style_json TEXT;

-- 作者思想指纹 JSON(与 AuthorFingerprint 接口对应,4 字段中文键)
ALTER TABLE style_roles ADD COLUMN author_fingerprint_json TEXT;
