-- 012: 新增创作草稿持久化列
-- 为 projects 表增加 creation_draft_json 列,持久化创作模块的草稿状态(模式/控制项/指令/改写源文本)。
-- 注:SQLite 不支持 ADD COLUMN IF NOT EXISTS,MigrationService 通过 _migrations 表
-- 按文件名跟踪已执行迁移,同一文件不会被重复执行,因此直接使用 ALTER TABLE 即可。

ALTER TABLE projects ADD COLUMN creation_draft_json TEXT;
