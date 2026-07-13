# 7. 数据层完整细节

## 7.1 数据层概览

SillyNovel 数据层基于 **better-sqlite3** 同步 SQLite 驱动，所有持久化数据存储于本地 SQLite 数据库文件。数据层由三个核心组件构成：

- `electron-main/services/DatabaseService.ts` — 数据库连接服务（单例）
- `electron-main/db/MigrationService.ts` — 迁移执行服务
- `electron-main/db/migrations/001_init.sql` ~ `016_add_missing_indexes.sql` — 16 个迁移脚本

数据库共包含 **14 张业务表** + 1 张迁移元数据表（`_migrations`）+ 1 个视图（`v_project_overview`）。

### 7.1.1 表清单与软删除策略

| 序号 | 表名 | 字段数 | 软删除 | 主要用途 |
|------|------|--------|--------|----------|
| 1 | projects | 13 | ✅ | 项目主表，存储项目元数据与活跃风格卡 |
| 2 | volumes | 6 | ❌ | 卷表，硬删除（CASCADE 删除章节） |
| 3 | chapters | 11 | ✅ | 章节表，存储章节内容与字数 |
| 4 | characters | 21 | ✅ | 角色卡表，含深度人设/外貌/秘密字段 |
| 5 | character_fields | 11 | ✅ | 角色字段组表（coreSetting/dialogueExample 等 7 类） |
| 6 | character_relations | 8 | ✅ | 角色关系表，记录角色间标签与目标 |
| 7 | worldbook_entries | 19 | ✅ | 世界书条目表，含 P0/P1/P2 优先级 |
| 8 | worldbook_inject_stats | 6 | ❌ | 世界书注入统计表，硬删除 |
| 9 | style_roles | 12 | ✅ | 风格卡表，存储技术性/结构性/作者思想三层指纹 |
| 10 | generation_results | 7 | ❌ | 生成结果表，硬删除（含分支索引） |
| 11 | chat_messages | 12 | ❌ | 对话消息表（剧场模块），硬删除 |
| 12 | ai_tasks | 10 | ❌ | AI 任务表（进度跟踪），硬删除 |
| 13 | worldbook_relations | 15 | ✅ | P2 关系网络表，存储角色间互动模式 |
| 14 | presets | 9 | ✅ | 创作预设方案表（深度分析提取的预设） |

> 注：任务描述中提及 `worldbook_relations` 为硬删除，但实际 schema（迁移 009/015）中含 `is_deleted INTEGER DEFAULT 0` 与 `deleted_at INTEGER` 字段，已支持软删除。

### 7.1.2 软删除策略总结

**软删除表（含 `is_deleted INTEGER DEFAULT 0` + `deleted_at` 字段）：**

- `projects`、`chapters`、`characters`、`worldbook_entries`、`style_roles`（迁移 001 即含）
- `presets`（迁移 013 新增）
- `character_fields`、`character_relations`（迁移 014 补充）
- `worldbook_relations`（迁移 009 即含，迁移 015 修复 `deleted_at` 类型）

**硬删除表（无软删除字段，依赖 `ON DELETE CASCADE`）：**

- `volumes`、`worldbook_inject_stats`、`generation_results`、`chat_messages`、`ai_tasks`

所有 SELECT 查询均包含 `WHERE is_deleted = 0` 过滤，迁移 016 为缺失索引的 `is_deleted` 列补充索引以避免全表扫描。

## 7.2 完整 DDL（14 张表）

### 7.2.1 projects（项目表）

```sql
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,                                     -- 项目 ID（UUID）
  name TEXT NOT NULL,                                      -- 项目名称
  path TEXT NOT NULL,                                      -- 项目路径
  created_at INTEGER NOT NULL,                             -- 创建时间戳（ms）
  updated_at INTEGER NOT NULL,                             -- 更新时间戳（ms）
  word_count INTEGER DEFAULT 0,                            -- 当前字数
  target_word_count INTEGER DEFAULT 200000,                -- 目标字数（默认 20 万）
  current_chapter_id TEXT,                                 -- 当前章节 ID
  current_volume_id TEXT,                                  -- 当前卷 ID
  settings TEXT,                                           -- 项目设置（JSON）
  is_deleted INTEGER DEFAULT 0,                            -- 软删除标记（0=未删除）
  deleted_at INTEGER,                                      -- 删除时间戳
  active_style_id TEXT,                                    -- 当前激活的风格卡 ID（迁移 007）
  creation_draft_json TEXT                                 -- 创作模块草稿（迁移 012）
);
```

### 7.2.2 volumes（卷表）

```sql
CREATE TABLE IF NOT EXISTS volumes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,                                -- 所属项目 ID
  title TEXT NOT NULL,                                     -- 卷标题
  "order" INTEGER NOT NULL,                                -- 卷排序
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.3 chapters（章节表）

```sql
CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  volume_id TEXT NOT NULL,                                 -- 所属卷 ID
  title TEXT NOT NULL,                                     -- 章节标题
  content TEXT DEFAULT '',                                 -- 章节正文
  word_count INTEGER DEFAULT 0,                            -- 章节字数
  "order" INTEGER NOT NULL,                                -- 章节排序
  tags TEXT,                                               -- 章节标签（JSON 数组）
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,                            -- 软删除标记
  deleted_at INTEGER,
  FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE CASCADE
);
```

### 7.2.4 characters（角色卡表）

```sql
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,                                      -- 角色名
  avatar_text TEXT DEFAULT '',                             -- 头像文本（首字/emoji）
  role TEXT NOT NULL,                                      -- 角色类型（自由文本，迁移 002 移除 CHECK 约束）
  keywords TEXT,                                           -- 关键词（JSON 数组）
  tags TEXT,                                               -- 标签（JSON 数组）
  source_text TEXT,                                        -- 蒸馏源文本
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  secrets_json TEXT,                                       -- 秘密列表 JSON（迁移 005）
  scene_slices_json TEXT,                                  -- 情境切片 JSON（迁移 005）
  ambiguities_json TEXT,                                   -- 不确定性 JSON（迁移 005）
  alias TEXT,                                              -- 别名（迁移 006）
  core_persona TEXT,                                       -- 核心人设（迁移 006）
  hidden_persona TEXT,                                     -- 隐藏人设（迁移 006）
  real_persona TEXT,                                       -- 真实人设（迁移 006）
  thought_fragment TEXT,                                   -- 思想碎片（迁移 006）
  reaction_pattern TEXT,                                   -- 反应模式（迁移 006）
  appearance_json TEXT,                                    -- 结构化外貌 JSON（迁移 006）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.5 character_fields（角色字段组表）

```sql
CREATE TABLE IF NOT EXISTS character_fields (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  field_key TEXT NOT NULL CHECK(field_key IN (
    'coreSetting', 'dialogueExample', 'narrativeStyle',
    'appearance', 'background', 'secret', 'formOfAddress'
  )),                                                     -- 字段键（7 类，迁移 004 添加 formOfAddress）
  label TEXT NOT NULL,                                     -- 字段显示标签
  preview TEXT,                                            -- 预览文本
  content TEXT DEFAULT '',                                 -- 字段内容
  type TEXT NOT NULL CHECK(type IN ('text', 'dialogue')),  -- 字段类型
  dialogues TEXT,                                          -- 对话数组 JSON（type=dialogue 时）
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,                            -- 迁移 014 添加
  deleted_at INTEGER,                                      -- 迁移 014 添加
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  UNIQUE(character_id, field_key)
);
```

### 7.2.6 character_relations（角色关系表）

```sql
CREATE TABLE IF NOT EXISTS character_relations (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,                              -- 主体角色 ID
  target_id TEXT NOT NULL,                                 -- 目标角色 ID
  target_name TEXT NOT NULL,                               -- 目标角色名（冗余）
  label TEXT NOT NULL,                                     -- 关系标签（如"师徒"/"恋人"）
  target_role TEXT NOT NULL,                               -- 目标角色类型
  created_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,                            -- 迁移 014 添加
  deleted_at INTEGER,                                      -- 迁移 014 添加
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
);
```

### 7.2.7 worldbook_entries（世界书条目表）

```sql
CREATE TABLE IF NOT EXISTS worldbook_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,                                     -- 条目标题
  priority TEXT NOT NULL CHECK(priority IN ('p0', 'p1', 'p2')),  -- 三级优先级
  inject_pos TEXT NOT NULL CHECK(inject_pos IN ('system', 'author_note')),  -- 注入位置
  scope TEXT NOT NULL CHECK(scope IN ('global', 'chapters')),  -- 作用范围
  scope_chapters TEXT,                                     -- 作用章节列表 JSON
  keywords TEXT,                                           -- 触发关键词 JSON 数组
  content TEXT DEFAULT '',                                 -- 条目内容
  triggered INTEGER DEFAULT 0,                             -- 是否触发标记
  group_label TEXT,                                        -- 分组标签
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  atmosphere TEXT,                                         -- 氛围（迁移 005）
  function TEXT,                                           -- 叙事功能（迁移 005）
  metaphor TEXT,                                           -- 隐喻（迁移 005）
  scene_tag TEXT,                                          -- 场景标签（迁移 009，P1 触发用）
  trigger_behaviors TEXT,                                  -- 触发行为列表 JSON（迁移 009）
  typical_behavior TEXT,                                   -- 典型行为（迁移 009）
  civilization_logic TEXT,                                 -- 文明逻辑（迁移 006）
  conflict_tags TEXT,                                      -- 冲突标签 JSON（迁移 010，裁决链用）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.8 worldbook_inject_stats（世界书注入统计表）

```sql
CREATE TABLE IF NOT EXISTS worldbook_inject_stats (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  chapter_title TEXT NOT NULL,
  count INTEGER DEFAULT 0,                                 -- 注入次数
  last_injected_at INTEGER NOT NULL,                       -- 最后注入时间戳
  FOREIGN KEY (entry_id) REFERENCES worldbook_entries(id) ON DELETE CASCADE,
  UNIQUE(entry_id, chapter_id)
);
```

### 7.2.9 style_roles（风格卡表）

```sql
CREATE TABLE IF NOT EXISTS style_roles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,                                      -- 风格卡名称
  description TEXT DEFAULT '',                             -- 风格描述（注入 system 第 4 层）
  config TEXT,                                             -- 风格配置 JSON
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  style_fingerprint_json TEXT,                             -- 技术性风格指纹 JSON（迁移 005）
  structural_style_json TEXT,                              -- 结构性子风格 JSON（迁移 008）
  author_fingerprint_json TEXT,                            -- 作者思想指纹 JSON（迁移 008）
  narrative_constraint_json TEXT,                          -- 叙事约束指纹 JSON（迁移 011）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.10 generation_results（生成结果表）

```sql
CREATE TABLE IF NOT EXISTS generation_results (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL,
  input TEXT NOT NULL,                                     -- 输入文本
  output TEXT,                                             -- 主输出
  branches TEXT,                                           -- 分支输出 JSON 数组
  adopted_branch_index INTEGER DEFAULT -1,                 -- 采纳的分支索引（-1=未采纳）
  created_at INTEGER NOT NULL,
  FOREIGN KEY (style_id) REFERENCES style_roles(id) ON DELETE CASCADE
);
```

### 7.2.11 chat_messages（对话消息表）

```sql
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL,                                -- 关联章节（剧场场景）
  type TEXT NOT NULL CHECK(type IN ('system', 'author', 'character', 'god')),  -- 消息类型
  speaker TEXT,                                            -- 发言者名称
  speaker_id TEXT,                                         -- 发言者角色 ID
  text TEXT NOT NULL,                                      -- 消息文本
  timestamp INTEGER NOT NULL,
  insertable INTEGER DEFAULT 0,                            -- 是否可插入正文
  inserted INTEGER DEFAULT 0,                              -- 是否已插入正文
  char_class TEXT,                                         -- 角色分类
  tokens INTEGER,                                          -- token 数估算
  FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);
```

### 7.2.12 ai_tasks（AI 任务表）

```sql
CREATE TABLE IF NOT EXISTS ai_tasks (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN (
    'continue-write', 'rewrite', 'ask-character', 'chat',
    'generate', 'distill', 'create'                        -- 迁移 003 添加 'create'
  )),
  status TEXT NOT NULL CHECK(status IN (
    'pending', 'running', 'completed', 'failed', 'cancelled'
  )),
  progress INTEGER DEFAULT 0,                              -- 进度 0-100
  progress_text TEXT,
  result TEXT,
  error TEXT,
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);
```

### 7.2.13 worldbook_relations（P2 关系网络表）

```sql
CREATE TABLE IF NOT EXISTS worldbook_relations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  char_a_id TEXT NOT NULL,                                 -- 角色 A ID
  char_b_id TEXT NOT NULL,                                 -- 角色 B ID
  char_a_name TEXT NOT NULL,
  char_b_name TEXT NOT NULL,
  public_pattern TEXT DEFAULT '',                          -- 公众场合互动模式
  private_pattern TEXT DEFAULT '',                         -- 私下场合互动模式
  inertia_action TEXT DEFAULT '',                          -- 历史惯性动作
  keywords TEXT DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,                                      -- 迁移 015 由 TEXT 修复为 INTEGER
  conflict_tags TEXT,                                      -- 冲突标签（迁移 010 添加）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.14 presets（创作预设方案表）

```sql
CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  control_items_json TEXT NOT NULL,                        -- 控制项 JSON（19 个高阶控制项）
  source TEXT DEFAULT 'distill',                           -- 来源（distill=蒸馏 / manual=手动）
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.15 视图：v_project_overview

```sql
CREATE VIEW IF NOT EXISTS v_project_overview AS
SELECT
  p.id, p.name, p.path, p.word_count, p.target_word_count,
  p.created_at, p.updated_at,
  (SELECT COUNT(*) FROM characters WHERE project_id = p.id AND is_deleted = 0) AS character_count,
  (SELECT COUNT(*) FROM worldbook_entries WHERE project_id = p.id AND is_deleted = 0) AS worldbook_count,
  (SELECT COUNT(*) FROM style_roles WHERE project_id = p.id AND is_deleted = 0) AS style_count
FROM projects p
WHERE p.is_deleted = 0;
```

## 7.3 16 个迁移脚本变更摘要

| 序号 | 迁移文件 | 变更内容摘要 |
|------|----------|--------------|
| 001 | `001_init.sql` | 初始化 12 张表（projects/volumes/chapters/characters/character_fields/character_relations/worldbook_entries/worldbook_inject_stats/style_roles/generation_results/chat_messages/ai_tasks）+ 11 个索引 + v_project_overview 视图 |
| 002 | `002_remove_role_check.sql` | 移除 `characters.role` 的 CHECK 约束（原限制为 protagonist/supporting/antagonist），改为自由文本。文件曾被截断为 "-- B"，实际未执行 |
| 003a | `003_add_create_to_ai_tasks_type.sql` | 扩展 `ai_tasks.type` CHECK 约束，新增 `'create'` 值（creation store 使用） |
| 003b | `003_remove_role_check_retry.sql` | 002 的重试版本，确保旧数据库的 characters.role CHECK 约束被实际移除 |
| 004 | `004_add_formOfAddress_field.sql` | 扩展 `character_fields.field_key` CHECK 约束，添加 `'formOfAddress'`（称呼字段） |
| 005 | `005_add_deep_style_fields.sql` | 深度风格引擎字段：characters 表加 `secrets_json`/`scene_slices_json`/`ambiguities_json`；worldbook_entries 加 `atmosphere`/`function`/`metaphor`；style_roles 加 `style_fingerprint_json` |
| 006 | `006_add_deep_asset_fields.sql` | 深度资产字段：characters 加 `alias`/`core_persona`/`hidden_persona`/`real_persona`/`thought_fragment`/`reaction_pattern`/`appearance_json`；worldbook_entries 加 `civilization_logic` |
| 007 | `007_add_active_style_id.sql` | projects 表加 `active_style_id` 列，实现风格激活按项目持久化 |
| 008 | `008_add_structural_and_author_fingerprints.sql` | style_roles 加 `structural_style_json`（8 字段结构性子风格）与 `author_fingerprint_json`（4 字段作者思想指纹） |
| 009 | `009_worldbook_three_tier.sql` | 世界书三级记忆架构：worldbook_entries 加 `scene_tag`/`trigger_behaviors`/`typical_behavior`；新建 `worldbook_relations` 表（P2 关系网络）+ 3 个索引 |
| 010 | `010_add_conflict_tags.sql` | worldbook_entries 与 worldbook_relations 加 `conflict_tags` 列，供裁决链冲突检测 |
| 011 | `011_add_narrative_constraint_fingerprint.sql` | style_roles 加 `narrative_constraint_json`（叙事约束指纹 5 字段） |
| 012 | `012_add_creation_draft.sql` | projects 加 `creation_draft_json` 列，持久化创作模块草稿状态 |
| 013 | `013_add_presets_table.sql` | 新建 `presets` 表（创作预设方案）+ idx_presets_project_id 索引 |
| 014 | `014_add_is_deleted_to_character_sub_tables.sql` | character_fields 与 character_relations 补充 `is_deleted`/`deleted_at` 列 + 2 个索引 |
| 015 | `015_fix_worldbook_relations_deleted_at_type.sql` | 修复 worldbook_relations.deleted_at 类型由 TEXT 改为 INTEGER，通过"新建表→复制数据→DROP→RENAME"流程重建 |
| 016 | `016_add_missing_indexes.sql` | 为 5 张表的 `is_deleted` 列补充索引（worldbook_entries/characters/style_roles/projects/chapters） |

## 7.4 索引清单

### 7.4.1 主键索引（隐式）

所有 14 张表均以 `id TEXT PRIMARY KEY` 为主键，自动创建主键索引。

### 7.4.2 显式索引

| 索引名 | 表 | 字段 | 来源迁移 |
|--------|----|------|----------|
| idx_volumes_project_id | volumes | project_id | 001 |
| idx_chapters_volume_id | chapters | volume_id | 001 |
| idx_chapters_updated_at | chapters | updated_at | 001 |
| idx_characters_project_id | characters | project_id | 001 |
| idx_character_fields_character_id | character_fields | character_id | 001 |
| idx_worldbook_entries_project_id | worldbook_entries | project_id | 001 |
| idx_worldbook_entries_priority | worldbook_entries | priority | 001 |
| idx_worldbook_inject_stats_entry_id | worldbook_inject_stats | entry_id | 001 |
| idx_style_roles_project_id | style_roles | project_id | 001 |
| idx_chat_messages_chapter_id | chat_messages | chapter_id | 001 |
| idx_ai_tasks_status | ai_tasks | status | 001 |
| idx_characters_is_deleted | characters | is_deleted | 002/016 |
| idx_worldbook_relations_project_id | worldbook_relations | project_id | 009 |
| idx_worldbook_relations_char_a | worldbook_relations | char_a_id | 009 |
| idx_worldbook_relations_char_b | worldbook_relations | char_b_id | 009 |
| idx_presets_project_id | presets | project_id | 013 |
| idx_character_fields_is_deleted | character_fields | is_deleted | 014 |
| idx_character_relations_is_deleted | character_relations | is_deleted | 014 |
| idx_worldbook_entries_is_deleted | worldbook_entries | is_deleted | 016 |
| idx_style_roles_is_deleted | style_roles | is_deleted | 016 |
| idx_projects_is_deleted | projects | is_deleted | 016 |
| idx_chapters_is_deleted | chapters | is_deleted | 016 |

## 7.5 DB 连接策略

### 7.5.1 单例模式

`DatabaseService` 通过模块级变量 `_databaseService` 实现单例：

```typescript
// electron-main/services/DatabaseService.ts
let _databaseService: DatabaseService | null = null

export function initDatabaseService(dbPath: string): DatabaseService {
  _databaseService = new DatabaseService(dbPath)
  return _databaseService
}

export function getDatabaseService(): DatabaseService {
  if (!_databaseService) {
    throw new Error('数据库服务未初始化，请重启应用')
  }
  return _databaseService
}
```

初始化时机：`main.ts` 的 `app.whenReady()` 中调用 `initDatabaseService(dbPath)`，整个应用生命周期共享一个连接。

### 7.5.2 WAL 模式与关键 pragma

```typescript
constructor(dbPath: string) {
  this.db = new Database(dbPath)
  this.db.pragma('journal_mode = WAL')      // Write-Ahead Logging，提升并发读写性能
  this.db.pragma('busy_timeout = 5000')     // 锁等待 5 秒
  this.db.pragma('foreign_keys = ON')       // 启用外键约束（CASCADE 删除）
}
```

### 7.5.3 关闭流程（WAL 检查点）

`close()` 方法在应用退出时执行 `wal_checkpoint(TRUNCATE)` 将 WAL 日志合并回主数据库文件，防止退出后残留 `.wal`/`.shm` 文件：

```typescript
close(): void {
  if (this.closed) return
  this.closed = true
  try {
    this.db.pragma('wal_checkpoint(TRUNCATE)')
    this.db.close()
  } catch (err) { ... }
}
```

### 7.5.4 SQL 参数校验

`validateSqlParams()` 在每次 query/execute 前校验 `?` 占位符数量与 params 数组长度，不匹配时记录警告日志（不抛异常，保持向后兼容）：

```typescript
function validateSqlParams(sql: string, params?: any[]): void {
  const placeholderCount = (sql.match(/\?/g) || []).length
  if (placeholderCount === 0) return
  const paramCount = Array.isArray(params) ? params.length : 0
  if (!params) {
    logger.warn('db', `SQL 包含 ${placeholderCount} 个占位符但未传入 params: ${sql}`)
  } else if (paramCount !== placeholderCount) {
    logger.warn('db', `SQL 占位符数量(${placeholderCount})与 params 数量(${paramCount})不匹配: ${sql}`)
  }
}
```

### 7.5.5 核心方法

| 方法 | 用途 |
|------|------|
| `query<T>(sql, params?)` | SELECT 多行 |
| `queryOne<T>(sql, params?)` | SELECT 单行 |
| `execute(sql, params?)` | INSERT/UPDATE/DELETE，返回 RunResult |
| `exec(sql)` | 多语句执行（迁移脚本） |
| `transaction(fn)` | better-sqlite3 原生事务包裹（自动 BEGIN/COMMIT/ROLLBACK） |
| `prepare(sql)` | 返回预编译 Statement |
| `backup(dest)` | 备份数据库到目标路径（错误报告导出用） |
| `close()` | 关闭连接（含 WAL 检查点） |

## 7.6 迁移执行机制（MigrationService）

### 7.6.1 _migrations 元数据表

```sql
CREATE TABLE IF NOT EXISTS _migrations (
  id TEXT PRIMARY KEY,           -- 迁移文件名（不含 .sql 后缀）
  executed_at INTEGER NOT NULL   -- 执行时间戳
)
```

### 7.6.2 执行流程

1. 创建 `_migrations` 表（IF NOT EXISTS）
2. 查询已执行迁移 ID 集合
3. 扫描 `migrations/` 目录，过滤 `.sql` 文件并按文件名排序
4. 对每个未执行的迁移文件：
   - 读取文件内容
   - 使用 `transaction()` 包裹 `exec(sql)` + `INSERT INTO _migrations`
   - 失败时抛错并回滚事务

### 7.6.3 迁移目录解析（打包/开发环境兼容）

```typescript
private getMigrationsDir(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  // 1. 打包后:dist-electron/db/migrations
  const bundledDir1 = path.join(currentDir, 'db', 'migrations')
  if (fs.existsSync(bundledDir1)) return bundledDir1
  // 2. 打包后备选:dist-electron/migrations
  const bundledDir2 = path.join(currentDir, 'migrations')
  if (fs.existsSync(bundledDir2)) return bundledDir2
  // 3. 开发环境:electron-main/db/migrations
  const projectRoot = path.resolve(currentDir, '..')
  return path.join(projectRoot, 'electron-main', 'db', 'migrations')
}
```

---

# 8. UI 层完整细节

## 8.1 UI 层技术栈

- **框架**：Vue 3（Composition API + `<script setup>`）
- **状态管理**：Pinia（8 个 store）
- **路由**：Vue Router 4（hash 模式，兼容 Electron `file://` 协议）
- **UI 组件库**：Naive UI（暗色主题，主题色通过 CSS 变量覆盖为 Carmine Red `#B83B3B`）
- **设计系统**：`src/styles/tokens.css`（CSS 变量驱动，含 2K 分辨率适配）
- **构建工具**：Vite + vite-plugin-electron

## 8.2 完整组件树

```
src/App.vue
├── src/providers/NaiveProvider.vue                    # Naive UI 主题 Provider
├── src/components/AppRail.vue                         # 左侧导航栏（7 个路由 + 窗口控制按钮）
├── src/components/AppStatusBar.vue                    # 底部状态栏（保存状态/AI 状态/字数进度）
└── <RouterView>                                       # 路由出口
    ├── src/views/WriterView.vue                       # /writer 写作编辑器
    │   ├── src/views/writer/ChapterTree.vue           # 章节树（左栏）
    │   ├── src/views/writer/EditorTabs.vue            # 编辑器标签页
    │   ├── src/views/writer/EditorSurface.vue         # 编辑器主表面
    │   │   └── src/views/writer/PolishComparePanel.vue     # 智能排版对比面板
    │   ├── src/views/writer/FloatingToolbar.vue       # 浮动工具栏
    │   │   └── src/views/writer/FontSettingsPopover.vue    # 字体设置弹出层
    │   ├── src/views/writer/ContextPanel.vue          # 上下文面板（右栏）
    │   │   ├── src/views/writer/BranchPanel.vue       # 分支生成面板
    │   │   └── src/views/writer/WritingSuggestionsPanel.vue # 写作建议面板
    │   ├── src/views/writer/DeepAnalysisPanel.vue     # 深度分析面板
    │   ├── src/views/writer/StyleCheckPanel.vue       # 风格检查面板
    │   └── src/views/writer/FontSettingsPopover.vue   # 字体设置（独立引用）
    ├── src/views/CreationView.vue                     # /creation 创作模块
    │   ├── src/views/creation/ControlPanel.vue        # 控制面板（19 个控制项）
    │   ├── src/views/creation/WritingPanel.vue        # 写作模式面板
    │   │   └── src/views/creation/OutputArea.vue      # 输出区
    │   ├── src/views/creation/ContinuePanel.vue       # 续写模式面板
    │   └── src/views/creation/RewritePanel.vue        # 仿写模式面板
    │       └── src/views/creation/OutputArea.vue      # 输出区（复用）
    ├── src/views/CharacterWorkshop.vue                # /characters 角色工坊
    │   ├── src/views/characters/CharacterToolbar.vue  # 角色工具栏
    │   ├── src/views/characters/CharacterGrid.vue     # 角色网格
    │   │   └── src/views/characters/CharacterCard.vue # 角色卡片
    │   └── src/views/characters/DetailPanel.vue       # 角色详情面板
    │       ├── src/views/characters/FieldGroup.vue    # 字段组（7 类字段）
    │       └── src/views/characters/DetailFooter.vue  # 详情底部操作栏
    ├── src/views/WorldbookView.vue                    # /worldbook 世界书房
    │   ├── src/views/worldbook/LeftHeader.vue         # 左栏头部（搜索 + 新建）
    │   ├── src/views/worldbook/TreeDivider.vue        # 分隔线
    │   ├── src/views/worldbook/TreeEntry.vue          # 条目树节点
    │   ├── src/views/worldbook/RightTitleInput.vue    # 右栏标题输入
    │   ├── src/views/worldbook/RightTriggeredBadge.vue # 触发标记徽章
    │   ├── src/views/worldbook/MetaSelect.vue         # 元信息选择（priority/inject_pos/scope）
    │   ├── src/views/worldbook/KeywordChips.vue       # 关键词芯片
    │   ├── src/views/worldbook/ContentTextarea.vue    # 内容文本域
    │   ├── src/views/worldbook/InjectChart.vue        # 注入统计图表
    │   └── src/views/worldbook/RightFooter.vue        # 右栏底部操作栏
    ├── src/views/StyleLabView.vue                     # /style-lab 风格实验室
    │   ├── src/views/style-lab/StyleListWrapper.vue   # 风格卡列表容器
    │   │   ├── src/views/style-lab/PanelSectionHeader.vue  # 面板节标题
    │   │   ├── src/views/style-lab/BtnNewStyle.vue    # 新建风格卡按钮
    │   │   └── src/views/style-lab/StyleCard.vue      # 风格卡片
    │   ├── src/views/style-lab/ControlsWrapper.vue    # 控制项容器
    │   │   ├── src/views/style-lab/PanelSectionHeader.vue  # 面板节标题
    │   │   ├── src/views/style-lab/CtrlDropdown.vue   # 下拉控制项
    │   │   ├── src/views/style-lab/CtrlRowCompact.vue # 紧凑行控制项
    │   │   │   └── src/views/style-lab/CtrlValue.vue  # 控制值显示
    │   │   ├── src/views/style-lab/CtrlSlider.vue     # 滑块控制项
    │   │   ├── src/views/style-lab/CtrlToggle.vue     # 开关控制项
    │   │   ├── src/views/style-lab/BranchCard.vue     # 分支卡片
    │   │   └── src/views/style-lab/HistoryItem.vue    # 历史记录项
    │   ├── src/views/style-lab/StructuralStyleEditor.vue  # 结构性子风格编辑器（8 维度）
    │   └── src/views/style-lab/AuthorFingerprintEditor.vue # 作者思想指纹编辑器（4 维度）
    ├── src/views/TheaterView.vue                      # /theater 交互剧场
    │   ├── src/views/theater/DrawerHeader.vue         # 抽屉头部
    │   ├── src/views/theater/DrawerToggle.vue         # 抽屉切换
    │   ├── src/views/theater/DrawerIcons.vue          # 抽屉图标组
    │   ├── src/views/theater/DrawerIconBtn.vue        # 抽屉图标按钮
    │   ├── src/views/theater/DrawerContent.vue        # 抽屉内容
    │   ├── src/views/theater/DrawerFooter.vue         # 抽屉底部
    │   ├── src/views/theater/FormSection.vue          # 表单分组
    │   ├── src/views/theater/FormLabel.vue            # 表单标签
    │   ├── src/views/theater/FormInput.vue            # 表单输入
    │   ├── src/views/theater/FormSelect.vue           # 表单选择
    │   ├── src/views/theater/ModeToggle.vue           # 模式切换
    │   ├── src/views/theater/ModeOption.vue           # 模式选项
    │   ├── src/views/theater/ChatHeader.vue           # 聊天头部
    │   ├── src/views/theater/ChatMessages.vue         # 消息列表
    │   ├── src/views/theater/MsgSystem.vue            # 系统消息
    │   ├── src/views/theater/MsgRow.vue               # 消息行
    │   ├── src/views/theater/MsgAvatar.vue            # 消息头像
    │   ├── src/views/theater/MsgContent.vue           # 消息内容
    │   ├── src/views/theater/MsgName.vue              # 消息名称
    │   ├── src/views/theater/MsgBubble.vue            # 消息气泡
    │   ├── src/views/theater/MsgAction.vue            # 消息操作
    │   ├── src/views/theater/BtnGhostBrand.vue        # 幽灵按钮
    │   ├── src/views/theater/GodDivider.vue           # 上帝指令分隔线
    │   ├── src/views/theater/GodPill.vue              # 上帝指令胶囊
    │   ├── src/views/theater/MsgGod.vue               # 上帝消息
    │   ├── src/views/theater/GodIconCircle.vue        # 上帝图标圆圈
    │   ├── src/views/theater/ReactionTimeline.vue     # 反应时间线
    │   ├── src/views/theater/TimelineItem.vue         # 时间线项
    │   ├── src/views/theater/TimelineDot.vue          # 时间线点
    │   ├── src/views/theater/TimelineContent.vue      # 时间线内容
    │   ├── src/views/theater/TimelineHeader.vue       # 时间线头部
    │   ├── src/views/theater/TimelineName.vue         # 时间线名称
    │   ├── src/views/theater/InsertAllRow.vue         # 全部插入行
    │   ├── src/views/theater/BtnFilledBrand.vue       # 实心按钮
    │   ├── src/views/theater/ChatInputArea.vue        # 聊天输入区
    │   ├── src/views/theater/ChatInputBox.vue         # 聊天输入框
    │   ├── src/views/theater/ChatTextarea.vue         # 聊天文本域
    │   ├── src/views/theater/ChatToolbar.vue          # 聊天工具栏
    │   ├── src/views/theater/ChatTools.vue            # 聊天工具组
    │   ├── src/views/theater/ToolBtn.vue              # 工具按钮
    │   ├── src/views/theater/SendArea.vue             # 发送区
    │   ├── src/views/theater/SendHint.vue             # 发送提示
    │   ├── src/views/theater/SendBtn.vue              # 发送按钮
    │   ├── src/views/theater/CharList.vue             # 角色列表
    │   ├── src/views/theater/CharCard.vue             # 角色卡片
    │   ├── src/views/theater/CharCardAvatar.vue       # 角色卡片头像
    │   ├── src/views/theater/CharCardInfo.vue         # 角色卡片信息
    │   ├── src/views/theater/CharCardName.vue         # 角色卡片名称
    │   ├── src/views/theater/RoleTag.vue              # 角色标签
    │   ├── src/views/theater/SecretIndicator.vue      # 秘密指示器
    │   ├── src/views/theater/CharCardDesc.vue         # 角色卡片描述
    │   ├── src/views/theater/StatsSection.vue         # 统计区段
    │   ├── src/views/theater/StatsGrid.vue            # 统计网格
    │   ├── src/views/theater/StatCard.vue             # 统计卡片
    │   ├── src/views/theater/StatValue.vue            # 统计值
    │   ├── src/views/theater/StatLabel.vue            # 统计标签
    │   ├── src/views/theater/TensionSection.vue       # 张力区段
    │   └── src/views/theater/TensionChart.vue         # 张力图表
    └── src/views/SettingsView.vue                     # /settings 设置（无子组件，直接使用 Naive UI）
```

> 注：`src/views/style-lab/` 下另有 `AiActions.vue`/`AiCursor.vue`/`AiOutputArea.vue`/`EditorLabel.vue`/`FloatingToolbar.vue`/`FtBtn.vue`/`GenBadge.vue`/`NarrativeConstraintEditor.vue`/`PaneDivider.vue` 等组件文件，未被 StyleLabView 直接 import，作为可选/历史组件保留。

## 8.3 七大视图清单

| 视图名 | 文件路径 | 路由 | 职责 | 主要子组件 |
|--------|----------|------|------|------------|
| WriterView | `src/views/WriterView.vue` | `/writer` | 章节写作编辑器，含章节树、编辑器、上下文面板、深度分析、风格检查 | ChapterTree、EditorTabs、EditorSurface、FloatingToolbar、ContextPanel、DeepAnalysisPanel、StyleCheckPanel、FontSettingsPopover |
| CreationView | `src/views/CreationView.vue` | `/creation` | 创作模块，三模式切换（写作/续写/仿写），19 个高阶控制项 + 6 个滑块 | ControlPanel、WritingPanel、ContinuePanel、RewritePanel |
| CharacterWorkshop | `src/views/CharacterWorkshop.vue` | `/characters` | 角色工坊，角色网格 + 详情编辑（7 类字段组）+ 蒸馏入口 | CharacterToolbar、CharacterGrid、DetailPanel |
| WorldbookView | `src/views/WorldbookView.vue` | `/worldbook` | 世界书房，三级优先级条目管理（P0/P1/P2）+ 注入统计 | LeftHeader、TreeEntry、RightTitleInput、MetaSelect、KeywordChips、ContentTextarea、InjectChart、RightFooter |
| StyleLabView | `src/views/StyleLabView.vue` | `/style-lab` | 风格实验室，三层风格指纹编辑（技术性/结构性/作者思想）+ 控制项 + 分支生成 | StyleListWrapper、ControlsWrapper、StructuralStyleEditor、AuthorFingerprintEditor |
| TheaterView | `src/views/TheaterView.vue` | `/theater` | 交互剧场，多角色对话推演，含上帝指令模式 + 反应时间线 + 张力图表 | Drawer 系列（Header/Toggle/Icons/Content/Footer）、Chat 系列（Header/Messages/InputArea）、Char 系列（List/Card）、Stats 系列、Tension 系列 |
| SettingsView | `src/views/SettingsView.vue` | `/settings` | 全局设置：API 端点/密钥/模型选择/人性化强度/自定义系统前缀/资源库路径 | 无子组件（直接使用 Naive UI 的 n-input/n-select/n-radio-group 等） |

## 8.4 八个 Pinia Stores 清单

> 注：任务描述提及 `ui` store，但实际项目中只有 8 个 store（无独立 ui.ts），UI 状态分散在各业务 store 与组件 ref 中。

| Store 名 | 文件路径 | 主要 state | 主要 actions |
|----------|----------|------------|--------------|
| useProjectContextStore | `src/stores/projectContext.ts` | `currentProjectId`（默认 `'default-project'`）、`currentChapterId` | `setCurrentProject(id)`、`setCurrentChapter(id)` |
| useWritingStore | `src/stores/writing.ts` | `editorContent`、`activeChapter`、`isDirty`、`isGenerating`、`wordCount`、`importBanner`、章节/卷列表 | `loadProject`、`autoSave`、`continueWrite`、`rewrite`、`polish`、`format`、`generateBranches`、`restoreFromSnapshot`、`getCrashRecoverySnapshot`、`clearCrashRecoverySnapshot` |
| useCharacterStore | `src/stores/character.ts` | `characters`（CharacterCard[]）、`currentCharacterId`、`distillState`（isDistilling/progress/previewCharacters） | `loadCharacters(projectId?)`、`saveCharacter`、`deleteCharacter`、`runDistill(text)`、`saveDistillResults(ids)` |
| useWorldbookStore | `src/stores/worldbook.ts` | `entries`、`relations`（P2 关系网络）、`currentEntryId`、`searchQuery`、`triggeredIds`、`lastInjectionStatus` | `loadEntries(projectId?)`、`saveEntry`、`deleteEntry`、`loadRelations`、`saveRelation`、`deleteRelation` |
| useStyleStore | `src/stores/style.ts` | `styleCards`、`currentStyleId`、`worldBook`、`characterCard`、`coherence`、`searchQuery` | `loadStyleCards(projectId?)`、`saveStyleCard`、`deleteStyleCard`、`setActiveForProject`、`analyzeStyle`、`generateBranches` |
| useCreationStore | `src/stores/creation.ts` | `currentMode`（writing/continue/rewrite）、`controlItems`（19 个高阶控制项）、`isGenerating`、`writingInstruction`、`rewriteSourceText`、`configSnapshots`、`generatedWordCount`、`currentTaskId`、`evaluationResult` | `generate`、`refine`、`cancelGeneration`、`saveDraft`、`loadDraft`、`applyPreset`、`undoConfig` |
| useTheaterStore | `src/stores/theater.ts` | `messages`（TheaterMessage[]）、`activeCharacters`、`isGenerating`、`currentScene`、`controls`（TheaterControls） | `loadScene`、`sendMessage`、`cancelGeneration`、`insertMessageToEditor`、`parseTheaterResponse` |
| useSettingsStore | `src/stores/settings.ts` | `apiEndpoint`、`apiKey`、`modelName`、`humanityLevel`（off/light/medium/heavy）、`autoSaveInterval`、`libraryPath`、`logPath`、`provider`、`modelProvider`、`localEndpoint`、`localModelName`、`customPrefixEnabled`、`customSystemPrefix` | `loadFromIPC`、`loadPathSettings`、`saveToIPC`、`savePrefixSettings` |

### 8.4.1 Store 间依赖关系

```
projectContext (无依赖，被其他 store 静态 import)
    ↑
character / worldbook / style (静态 import projectContext 获取 currentProjectId)
    ↑
writing (静态 import projectContext + creation + settings)
    ↑
creation (静态 import writing + character + worldbook + style + settings)
theater (静态 import writing + settings + projectContext)
```

`projectContext` 是依赖链的根，避免循环依赖；`writing` 与 `creation` 间存在循环依赖但通过 ES 模块 live binding 机制在函数体内调用安全。

## 8.5 路由配置表

| 路径 | 名称 | 组件 | meta | 说明 |
|------|------|------|------|------|
| `/` | — | （redirect → `/writer`） | — | 根路径重定向到写作编辑器 |
| `/writer` | `writer` | `() => import('@/views/WriterView.vue')` | 脏检查路由 | 写作编辑器（默认入口） |
| `/creation` | `creation` | `() => import('@/views/CreationView.vue')` | 脏检查路由 | 创作模块 |
| `/characters` | `characters` | `() => import('@/views/CharacterWorkshop.vue')` | — | 角色工坊 |
| `/worldbook` | `worldbook` | `() => import('@/views/WorldbookView.vue')` | — | 世界书房 |
| `/style-lab` | `style-lab` | `() => import('@/views/StyleLabView.vue')` | — | 风格实验室 |
| `/theater` | `theater` | `() => import('@/views/TheaterView.vue')` | — | 交互剧场 |
| `/settings` | `settings` | `() => import('@/views/SettingsView.vue')` | — | 设置 |

### 8.5.1 路由守卫

- **history 模式**：`createWebHashHistory()`（hash 模式，兼容 Electron `file://` 协议）
- **脏检查守卫**：`DIRTY_CHECK_ROUTES = ['/writer', '/creation']`，离开这两条路由时检查 `writingStore.isDirty`，弹 `window.confirm('有未保存的更改，是否离开？')`
- **懒加载**：所有视图组件使用动态 `import()` 实现路由级代码分割

## 8.6 设计系统 tokens.css 概览

设计系统位于 `src/styles/tokens.css`，采用 CSS 变量驱动，全局 `:root` 定义基础 token，2K 分辨率通过 `@media` 覆盖。

### 8.6.1 颜色 Token

**Surface（背景）**

| Token | 值 | 用途 |
|-------|----|----|
| `--bg-base-default` | `#1A1B1D` | 主背景 |
| `--bg-base-secondary` | `#222427` | 次背景 |
| `--bg-base-tertiary` | `#2A2D31` | 三级背景 |
| `--bg-overlay-l1` ~ `l4` | `rgba(224,226,242,0.04~0.12)` | 浮层叠加 |
| `--bg-menu` | `#202123` | 菜单背景 |
| `--bg-tooltip` | `#1A1B1D` | tooltip 背景 |

**Brand Accent（Carmine Red 胭脂红）**

| Token | 值 | 用途 |
|-------|----|----|
| `--bg-brand` | `#B83B3B` | 品牌主色 |
| `--bg-brand-hover` | `#C94A4A` | 悬停态 |
| `--bg-brand-disabled` | `rgba(184,59,59,0.2)` | 禁用态 |
| `--bg-brand-popup` | `rgba(184,59,59,0.12)` | 弹出层背景 |

**Text / Icon / Border**：含 default/secondary/tertiary/disabled/onaccent/onbrand/brand 多级灰阶

**Status（状态色）**：primary(蓝)/success(绿)/alert(黄)/warning(橙)/error(红)，每色含 default/hover/active/surface-l1~l3 共 5 档

**Accent Warm Palette（暖色调色板，用于分类芯片）**：coral/amber/lime/teal/cyan/blue/slate/violet/magenta 共 9 色

### 8.6.2 间距 Token（Spacers）

| Token | 默认值 | 2K 适配值 |
|-------|--------|-----------|
| `--spacer-0` | 0px | 0px |
| `--spacer-2` | 2px | 3px |
| `--spacer-4` | 4px | 6px |
| `--spacer-6` | 6px | 8px |
| `--spacer-8` | 8px | 10px |
| `--spacer-10` | 10px | 12px |
| `--spacer-12` | 12px | 16px |
| `--spacer-16` | 16px | 20px |
| `--spacer-20` | 20px | 24px |
| `--spacer-24` | 24px | 32px |
| `--spacer-32` | 32px | 40px |
| `--spacer-40` | 40px | 48px |
| `--spacer-48` | 48px | 60px |
| `--spacer-80` | 80px | 100px |

### 8.6.3 圆角 Token（Radius）

| Token | 值 |
|-------|----|
| `--radius-2` / `--radius-xs` | 2px |
| `--radius-4` / `--radius-sm` | 4px |
| `--radius-6` / `--radius-md` | 6px |
| `--radius-8` / `--radius-lg` | 8px |
| `--radius-10` / `--radius-xl` | 10px |
| `--radius-full` | 9999px |
| `--radius-pill-lg` | 20px（浮动工具栏胶囊） |
| `--radius-btn-pill` | 16px（工具栏按钮） |

### 8.6.4 字体 Token（Typography）

**字族**

| Token | 值 |
|-------|----|
| `--font-family-default` | `"SF Pro Text", system-ui, -apple-system, sans-serif` |
| `--font-family-heading` | `"SF Pro", system-ui, -apple-system, sans-serif` |
| `--font-family-mono` | `"JetBrains Mono", "Fira Code", system-ui, monospace` |
| `--font-family-serif` | `"Georgia", "Noto Serif SC", serif` |

**Body 字号**（含 xs/sm/sm-strong/md/md-strong/base/base-strong 6 档，2K 下各放大 1px）

**Heading 字号**（含 3xs/2xs/xs/sm/md/lg/xl/2xl/3xl 9 档，2K 下各放大 2-4px）

**Code 字号**：editor(13px) / terminal(12px)

### 8.6.5 2K 分辨率适配

```css
@media (min-width: 1920px) and (min-resolution: 1.5dppx) {
  :root {
    /* Body 字号放大一级 */
    --body-xs-font-size: 11px;       /* 原 10px */
    --body-sm-font-size: 12px;       /* 原 11px */
    /* ... 其余 body 字号同步放大 */

    /* Heading 字号放大一级 */
    --heading-sm-font-size: 18px;    /* 原 16px */
    --heading-md-font-size: 22px;    /* 原 20px */
    /* ... 其余 heading 字号同步放大 */

    /* 间距放大（约 1.25x，取整数/偶数） */
    --spacer-2: 3px;                 /* 原 2px */
    --spacer-4: 6px;                 /* 原 4px */
    /* ... 其余 spacer 同步放大 */

    /* 图标尺寸放大（约 1.25x） */
    --size-icon-xs: 14px;            /* 原 12px */
    --size-icon-sm: 16px;            /* 原 14px */
    --size-icon-md: 20px;            /* 原 16px */
    --size-icon-lg: 28px;            /* 原 24px */
    --size-icon-xl: 32px;            /* 原 28px */

    /* App 布局尺寸放大（约 1.2x） */
    --width-rail: 72px;              /* 原 60px */
    --height-statusbar: 28px;        /* 原 24px */

    /* 控件尺寸放大 */
    --size-avatar-md: 38px;          /* 原 32px */
    --height-input: 38px;            /* 原 32px */
    --width-style-check-panel: 400px;/* 原 360px */
    --width-character-grid-panel: 400px; /* 原 340px */
  }
}
```

适配策略：仅在 `min-width: 1920px` 且 `min-resolution: 1.5dppx`（2K/1440p 高分辨率）时触发，覆盖字号、间距、图标、布局尺寸、控件尺寸、面板宽度六类 token，整体放大约 1.2x-1.25x。

---

# 9. L1/L2/L3 三层提示词系统

## 9.1 系统总览

SillyNovel 的提示词系统由 **ContextWeaver（上下文织造器）** + **LLMService（LLM 调用代理）** + **AiPolisher（后处理器）** 三者协同实现，对应三层去 AI 化策略：

| 层级 | 名称 | 实现位置 | 作用阶段 | 控制参数 |
|------|------|----------|----------|----------|
| L1 | 去 AI 指令 | `context-weaver/utils.ts` 中的 `L1_DIRECTIVES` | system 消息组装 | `aiLevel: off/light/medium/heavy` |
| L2 | 人性化扰动 | `LLMService.ts` 中的 `applyL2Perturbation` | LLM 请求参数 | `humanityLevel: 0-1 数值` |
| L3 | 后处理 | `AiPolisher.ts` 中的 `polish` | LLM 输出后 | `intensity: off/light/medium/heavy` |

L1 与 L3 共用同一个 `aiLevel` 字符串档位（前端传递），L2 由后端将该字符串映射为 `humanityLevel` 数值（0/0.2/0.5/0.8）。

## 9.2 ContextWeaver.build() 的 12 层 system 消息组装顺序

`ContextWeaver.ts` 中的 `buildSystemMessages()` 函数按以下顺序组装 system 消息，最终用 `\n\n` 拼接：

| 层级 | 来源 | 内容 | 触发条件 |
|------|------|------|----------|
| 1 | `GLOBAL_DIRECTIVE` 常量 | 全局指令：`你是一位专业的小说创作助手,请根据用户指令和上下文进行创作。保持叙事连贯性,尊重角色设定,输出高质量的小说内容。` | 始终注入 |
| 2 | `ConfigStore.customSystemPrefix` | 自定义系统前缀（用户在设置页开启的全局系统指令，属于第1级·安全与边界规则） | `customPrefixEnabled && prefixText.trim()` 非空 |
| 3 | `L1_DIRECTIVES[safeAiLevel]` | L1 去 AI 指令（4 档，off 时为空字符串） | `aiLevel !== 'off'` |
| 4 | `input.styleRole.description` | 风格角色描述 | 风格卡描述非空 |
| 5 | `ARBITRATION_FRAMEWORK_PREAMBLE` | 仲裁框架前导（说明裁决规则、第1级·安全与边界规则） | `shouldInjectArbitrationFramework` 为 true |
| 6 | `buildL1Block(styleRole, forbiddenElements)` | L1 指令块：叙事约束指纹五字段（描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制）+ 禁止元素临时补充约束 | 同上 |
| 7 | `ARBITRATION_FRAMEWORK_L2_HEADER` | L2 说明（第2级·角色与世界规则） | 同上 |
| 8 | `buildL2Block(activeCharacters, systemEntries, scene, tempInstructions, theaterInstructions)` | L2 指令块：角色卡信息（人设/外貌/思想碎片/反应模式/对话样例/叙事风格/秘密/情境切片/不确定性）+ system 位置世界书条目 + 临时创作指令 + 剧场推演指令 | 同上 |
| 9 | `ARBITRATION_FRAMEWORK_L3_HEADER` | L3 说明（第3级·风格与技法规则） | 同上 |
| 10 | `buildL3Block(styleRole)` | L3 指令块：技术性风格指纹（9 字段）+ 结构性子风格（8 维度）+ 作者思想指纹（4 维度） | 同上 |
| 11 | `ARBITRATION_FRAMEWORK_L4_EPILOGUE` | L4 收尾（第4级·默认生成规则 + 最高原则） | 同上 |
| 12 | `buildGuidanceLayer(styleRole)` + `buildSliderInstruction(tempCreationInstructions)` | 理念传递指导层（功能一）+ 滑块档位化指令（6 个滑块 × 5 档位，剧场模式跳过） | 理念层：作者思想指纹非空；滑块：非剧场模式且 tempCreationInstructions 存在 |

### 9.2.1 仲裁框架触发条件

`shouldInjectArbitrationFramework()` 在以下任一条件满足时返回 true（注入层级 5-11）：

1. 叙事约束指纹存在（至少一字段非"不适用"/空）
2. 技术性/结构性/作者思想指纹存在（至少一字段非空）
3. 存在激活角色卡（`activeCharacters.length > 0`）
4. 命中世界书条目（`triggeredCount > 0`）
5. `customSystemPrefix` 存在且启用

不注入仲裁框架时，仍按 L1→L2→L3 顺序尝试注入各层级指令块（无层级标题包裹），但实际各层级均为空。

## 9.3 L1 系统（去 AI 指令）

### 9.3.1 四档指令内容

L1 通过 `aiLevel` 参数控制，定义于 `context-weaver/utils.ts` 的 `L1_DIRECTIVES` 常量：

```typescript
export const L1_DIRECTIVES: Record<'off' | 'light' | 'medium' | 'heavy', string> = {
  off: '',
  light: '请以自然的人类写作风格输出,避免过度工整的句式和堆砌的形容词。',
  medium: '请以自然的人类写作风格输出。要求:1) 避免使用\'然而\'、\'总之\'、\'不仅如此\'等连接词开头;2) 句式长短交替;3) 不使用万能开头如\'在这个寂静的夜晚\'。',
  heavy: '请以高度个性化的人类写作风格输出。要求:1) 禁止使用任何模板化连接词;2) 句式必须打散重组;3) 删除所有万能开头和结尾;4) 加入口语化表达和不规则停顿。',
}
```

### 9.3.2 档位行为

| 档位 | 行为 |
|------|------|
| `off` | 空字符串，跳过 L1 注入（C19 新增，关闭去 AI） |
| `light` | 自然风格提示，避免工整句式与堆砌形容词 |
| `medium` | 显式禁止连接词开头（然而/总之/不仅如此）、要求句式长短交替、禁止万能开头 |
| `heavy` | 禁止所有模板化连接词、句式打散重组、删除万能开头结尾、加入口语化表达与不规则停顿 |

### 9.3.3 注入位置

L1 指令作为 system 消息的第 3 层注入（在全局指令与自定义前缀之后、风格角色描述之前）。

## 9.4 L2 系统（人性化扰动）

### 9.4.1 控制参数

L2 由 `humanityLevel` 数值（0-1）控制，前端传递 `aiLevel` 字符串，后端 `LLMService.callLLM()` 接收 `humanityLevel` 数值参数（默认 0.5）。

### 9.4.2 applyL2Perturbation 函数

定义于 `LLMService.ts`，对每次请求的采样参数做随机扰动：

```typescript
private applyL2Perturbation(config: ApiConfig, humanityLevel: number = 0.5): L2PerturbedConfig {
  // 非 finite 时回退默认值
  if (!Number.isFinite(humanityLevel)) humanityLevel = 0.5
  // 限制范围在 [0, 1]
  const level = Math.max(0, Math.min(1, humanityLevel))

  // humanityLevel === 0（off 档位）时跳过 L2 扰动
  if (level === 0) {
    return { temperature: baseTemperature, frequency_penalty: 0, presence_penalty: 0, top_p: 1.0 }
  }

  // temperature: 基准 = 用户设置值,抖动 ±0.05（受 level 控制幅度）
  const jitteredTemperature = clamp(baseTemperature + (Math.random() - 0.5) * 0.1 * level, 0, 1)

  // frequency_penalty / presence_penalty: 基准随 humanityLevel 映射
  const penaltyBase = level < 0.4 ? 0.1 : level < 0.7 ? 0.3 : 0.5
  const jitteredFrequency = clamp(penaltyBase + (Math.random() - 0.5) * 0.1, 0, 2)
  const jitteredPresence = clamp(penaltyBase + (Math.random() - 0.5) * 0.1, 0, 2)

  // top_p: 基准 1.0,随机范围 0.9~1.0
  const jitteredTopP = clamp(0.9 + Math.random() * 0.1, 0, 1)

  return { temperature: jitteredTemperature, frequency_penalty: jitteredFrequency,
           presence_penalty: jitteredPresence, top_p: jitteredTopP }
}
```

### 9.4.3 参数表（研发纲要 §9.2 严格实现）

| 参数 | 基准值 | 随机范围 | 随机公式 | Clamp 范围 |
|------|--------|----------|----------|------------|
| temperature | 用户设置值（0-1，默认 0.5） | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1 * level` | [0, 1] |
| frequency_penalty | humanityLevel 映射 | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1` | [0, 2] |
| presence_penalty | humanityLevel 映射 | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1` | [0, 2] |
| top_p | 1.0 | 0.9 ~ 1.0 | `0.9 + Math.random() * 0.1` | [0, 1] |

### 9.4.4 penalty 基准映射

| humanityLevel 区间 | 档位 | penalty 基准值 |
|--------------------|------|----------------|
| `level < 0.4` | light | 0.1 |
| `0.4 <= level < 0.7` | medium | 0.3 |
| `level >= 0.7` | heavy | 0.5 |

### 9.4.5 off 档位特殊处理

当 `humanityLevel === 0`（对应 `aiLevel === 'off'`）时，跳过所有 L2 扰动，直接返回基准值（temperature=用户设置值，frequency_penalty=0，presence_penalty=0，top_p=1.0）。

### 9.4.6 Anthropic 适配

Anthropic Messages API 不支持 `frequency_penalty` / `presence_penalty`，L2 扰动仅应用 `temperature` 与 `top_p`。

## 9.5 L3 系统（AiPolisher 后处理）

### 9.5.1 主入口

定义于 `AiPolisher.ts`，对 LLM 输出文本进行纯本地规则处理：

```typescript
polish(text: string, intensity: 'off' | 'light' | 'medium' | 'heavy'): {
  text: string          // 处理后文本
  originalText: string  // 原始文本（用于 UI undo）
  changed: boolean      // 是否有变化
}
```

### 9.5.2 档位触发条件

| intensity | 行为 |
|-----------|------|
| `off` | 跳过所有 L3 后处理，直接返回 LLM 原始输出（`changed: false`） |
| `light` | 不进行 L3 处理，直接返回原文本（`changed: false`） |
| `medium` | 执行三个策略：稀释连接词 → 拆分长句 → 移除模板开头 |
| `heavy` | 同 medium 三个策略，额外标记对话变更需要用户确认（实际 UI 确认由 Phase 4 处理） |

> 仅在 `aiLevel` 为 `medium` / `heavy` 时触发 L3 处理；`off` / `light` 直接返回原文。

### 9.5.3 三个策略

#### 策略 1：稀释连接词（diluteConnectives）

对每个连接词：50% 概率删除（及尾部空格），50% 概率替换为逗号"，"。

连接词列表（按长度降序排列，避免"与此同时"被"同时"部分匹配）：

```typescript
const CONNECTIVES: string[] = [
  '不仅如此', '与此同时', '然而', '总之', '此外', '另外',
  '同时', '因此', '所以', '不过', '但是', '可是'
]
```

#### 策略 2：拆分长句子（breakLongSentences）

对超过 60 字符的句子，按逗号/分号拆分，重组为独立短句（用句号连接，末尾保留原终止标点）。

```typescript
const LONG_SENTENCE_THRESHOLD = 60
// 按 [。！？] 拆分保留标点,对超长 content 按 [，；] 拆分重组
```

#### 策略 3：移除模板开头（removeTemplateOpenings）

若首句以"万能开头"起始，移除整个首句（直到第一个句号/感叹号/问号）。

模板开头列表：

```typescript
const TEMPLATE_OPENINGS: string[] = [
  '在这个寂静的夜晚', '夜深人静时', '月光洒下时', '夕阳西下',
  '春暖花开', '岁月如梭', '时光飞逝', '转眼间',
  '不知不觉中', '话说'
]
```

### 9.5.4 关键设计

- **不调用 LLM**：L3 为纯本地规则处理，无网络请求
- **保留 originalText**：用于 UI undo，用户可一键恢复 LLM 原始输出
- **changed 标记**：UI 据此决定是否显示"已优化"提示与 undo 按钮
- **异常容错**：任何策略抛错时 catch 并返回 `{ text: originalText, originalText, changed: false }`

## 9.6 用户消息组装顺序

`ContextWeaver.ts` 中的 `weaveContext()` 通过 `buildUserNonHistoryParts()`（定义于 `context-weaver/user-message.ts`）按以下顺序组装 user 消息的非 history 部分：

| 顺序 | 内容 | 来源 | 说明 |
|------|------|------|------|
| 1 | 场景状态 | `buildSceneState(scene)` | 章节/地点/在场角色/模式，god 模式额外注入推演指令 |
| 2 | author_note 世界书条目（多个） | `triggeredEntries.filter(e => e.injectPos === 'author_note')` | 按 priority 降序 + title 字母序排序；P0 加 `【P0 宪法·标题】` 前缀 + 典型行为；P1 加 `【P1 场景·标签】`/`【P1 通用·标题】` 前缀 + 触发行为；P2 加 `【作者提醒：标题】` 前缀 |
| 3 | P2 关系网络（多个） | `matchedRelations` | `【P2 关系·A↔B】` 前缀 + 公众场合/私下场合/历史惯性 |
| 4 | 仲裁 hints（多个） | `generateArbitrationHints(p0Entries, matchedRelations, authorNoteEntries)` | 仅当 conflictTags 存在交集时注入：`【P2 裁决】`/`【P0 裁决】` 提示 |
| 5 | 用户输入 | `userInputProcessed`（经占位符替换 + rewrite 改写） | rewrite 模式前追加 `【仿写任务】` 系统风格转换指令 |

### 9.6.1 历史消息处理

历史消息作为**独立 messages 元素**追加在用户消息之前，不参与 user 消息拼接（保持字节稳定以命中前缀缓存）：

```typescript
function assembleMessages(systemMessage, sampleText, history, userMessage): ChatMessage[] {
  const messages: ChatMessage[] = []
  if (systemMessage) messages.push({ role: 'system', content: systemMessage })
  // D11: sampleText few-shot 示例（system 之后、history 之前）
  if (sampleText) {
    const sampleMessages = sampleTextToMessages(sampleText)
    for (const msg of sampleMessages) messages.push(msg)
  }
  // 历史消息原样追加（不重新拼接）
  for (const msg of history) {
    messages.push({ role: msg.role || 'user', content: msg.content || '' })
  }
  // 当前 user 消息（含场景 + author_note + P2 + 裁决 + 用户输入）
  messages.push({ role: 'user', content: userMessage })
  return messages
}
```

### 9.6.2 三区架构（缓存命中率优化）

| 区 | 内容 | 稳定性 |
|----|------|--------|
| 第一区 | system 消息（12 层组装） | 不可变前缀 |
| 第二区 | sampleText few-shot 示例 | 半稳定区 |
| 第三区 | 历史消息 + 当前 user 消息 | 只追加日志 |

### 9.6.3 Token 截断策略

`truncateHistory()` 在 token 超限时从最早条目移除，保留最新 10 轮（20 条消息）：

- `MAX_TOKENS = 32000`（deepseek-v4-flash 默认）
- history 可用预算 = `MAX_TOKENS - systemTokens - userNonHistoryTokens`
- 超预算时从最早 history 移除，保留 `min(20, history.length)` 条
- Token 估算优先使用 `gpt-tokenizer` 的 `encode()`，失败时回退 `Math.ceil(text.length / 4)`

### 9.6.4 占位符替换（replacePlaceholders）

user 输入文本中的占位符按以下顺序替换：

| 顺序 | 占位符 | 替换为 |
|------|--------|--------|
| 1 | `{{char:xxx}}` | 指定角色（按 ID 或名称查找）的 coreSetting + narrativeStyle 内容 |
| 2 | `{{char}}` | 第一个激活角色的 coreSetting + narrativeStyle 内容 |
| 3 | `{{scene}}` | 场景状态文本（buildSceneState 返回值） |
| 4 | `{{style}}` | 风格角色描述（styleRole.description） |
| 5 | `{{自定义键}}` | input.placeholders 中对应的值 |

## 9.7 整体数据流

```
前端 store (creation/theater/writing)
   ↓ 传递 aiLevel 字符串 + ContextWeaverInput
ContextWeaver.weaveContext(input)
   ├── buildSystemMessages()        → 12 层 system 消息（含 L1 指令）
   ├── buildUserNonHistoryParts()   → 场景 + author_note + P2 + 裁决 + 用户输入
   ├── truncateHistory()            → 历史消息截断
   └── assembleMessages()           → ChatMessage[] 数组
   ↓ messages + config + humanityLevel
LLMService.callLLM(messages, config, streamCallback, abortSignal, humanityLevel)
   ├── applyL2Perturbation(config, humanityLevel)  → L2 扰动参数
   ├── callAPISync / callAPIStream / callAnthropicAPI / callLocalAPI
   └── 返回 LLM 响应文本
   ↓ LLM 输出文本 + aiLevel
AiPolisher.polish(text, aiLevel)
   ├── off/light → 直接返回原文
   └── medium/heavy → diluteConnectives → breakLongSentences → removeTemplateOpenings
   ↓ { text, originalText, changed }
前端 UI 渲染（changed=true 时显示 undo 按钮）
```
