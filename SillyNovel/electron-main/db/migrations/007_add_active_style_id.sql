-- P1-04: 风格激活按项目持久化
-- 为 projects 表增加 active_style_id 列,记录每个项目当前激活的风格卡 ID。
-- 注:SQLite 不支持 ADD COLUMN IF NOT EXISTS,MigrationService 通过 _migrations 表
-- 按文件名跟踪已执行迁移,同一文件不会被重复执行,因此直接使用 ALTER TABLE 即可。

ALTER TABLE projects ADD COLUMN active_style_id TEXT;
