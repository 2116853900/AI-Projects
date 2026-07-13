# SillyNovel 数据完整性深度审查报告

**任务代号**: `DATA-INTEGRITY-AUDIT`
**审查日期**: 2026-07-13
**审查性质**: 只读审查（未修改任何代码）
**审查范围**: `electron-main/db/migrations/`（17 个 .sql）+ `electron-main/ipc/`（16 个 .ts）+ `src/stores/`（前端写入 action）

---

## 一、执行摘要

### 审查范围
本次审查覆盖数据持久化层的深层隐患：软删除策略与数据库约束（UNIQUE/PK/FK）的兼容性、事务原子性、导入导出保真度、并发写入安全。共审查 17 个迁移文件、16 个 IPC handler 文件、2 个前端 store 文件。

### 发现问题总数
| 严重度 | 数量 |
|--------|------|
| Critical | 1 |
| High | 5 |
| Medium | 6 |
| Low | 11 |
| **合计** | **23** |

### 最严重的 3 个数据完整性风险

1. **[Critical] chat_messages 在 project:delete 时硬删除，trash:restore 无法恢复剧场历史**
   - 文件：`electron-main/ipc/project.ts:213-217` + `electron-main/ipc/log-trash.ts:350-392`
   - 影响：用户从回收站恢复项目后，所有剧场对话历史永久丢失，违反"软删除可恢复"核心承诺

2. **[High] character_fields UNIQUE 约束不含 is_deleted 列，软删除后无法重建同 field_key 记录**
   - 文件：`electron-main/db/migrations/001_init.sql:78` + `electron-main/ipc/character.ts:131-141`
   - 影响：`character:update-field` 和 `character:save-dialogue-example` 在字段被软删除时 INSERT 无 ON CONFLICT 兜底，触发 UNIQUE 冲突

3. **[High] 3 个写入 IPC handler 完全无 try-catch 也无 diskFullError 检测**
   - 文件：`electron-main/ipc/db.ts:649-654`（db:chapter:delete）、`db.ts:705-741`（db:project:save）、`db.ts:882-895`（db:chat-history:clear）
   - 影响：磁盘满或数据库错误时返回通用错误码，用户无法识别磁盘满问题

---

## 二、阶段一产出：静态约束地图

### 2.1 UNIQUE 约束清单

| # | 表名 | 约束列 | 是否同时存在 is_deleted 列 | 文件:行号 |
|---|------|--------|--------------------------|-----------|
| 1 | character_fields | (character_id, field_key) | 否（014 迁移补加 is_deleted） | 001_init.sql:78 |
| 2 | character_fields_new (临时) | (character_id, field_key) | 否 | 004_add_formOfAddress_field.sql:21 |
| 3 | worldbook_inject_stats | (entry_id, chapter_id) | 否（该表无 is_deleted 列） | 001_init.sql:123 |

**关键发现**：character_fields 的 UNIQUE(character_id, field_key) 约束**不含 is_deleted 列**，导致软删除记录仍占据 UNIQUE 槽位，是阶段二 Task 5 场景 B 问题的根因。

### 2.2 FOREIGN KEY 约束及 ON DELETE 策略

| # | 子表 | 外键列 | 父表 | ON DELETE 策略 | 文件:行号 |
|---|------|--------|------|---------------|-----------|
| 1 | volumes | project_id | projects | CASCADE | 001_init.sql:29 |
| 2 | chapters | volume_id | volumes | CASCADE | 001_init.sql:45 |
| 3 | characters | project_id | projects | CASCADE | 001_init.sql:62 |
| 4 | character_fields | character_id | characters | CASCADE | 001_init.sql:77 |
| 5 | character_relations | character_id | characters | CASCADE | 001_init.sql:90 |
| 6 | character_relations | target_id | characters | CASCADE | 001_init.sql:91 |
| 7 | worldbook_entries | project_id | projects | CASCADE | 001_init.sql:111 |
| 8 | worldbook_inject_stats | entry_id | worldbook_entries | CASCADE | 001_init.sql:122 |
| 9 | style_roles | project_id | projects | CASCADE | 001_init.sql:137 |
| 10 | generation_results | style_id | style_roles | CASCADE | 001_init.sql:149 |
| 11 | chat_messages | chapter_id | chapters | CASCADE | 001_init.sql:165 |
| 12 | worldbook_relations | project_id | projects | CASCADE | 009_worldbook_three_tier.sql:23 |
| 13 | presets | project_id | projects | CASCADE | 013_add_presets_table.sql:14 |

**关键发现**：
- 所有 13 个最终生效的 FK 均为 `ON DELETE CASCADE`，无遗漏策略的 FK
- ⚠️ CASCADE 仅在硬删除时触发，软删除（UPDATE is_deleted）不触发级联
- ⚠️ volumes 表 DELETE 会通过 CASCADE 级联硬删除 chapters（软删除表），与软删除策略间接冲突

### 2.3 软删除表清单与硬删除违规点

**软删除表（9 张）**：projects、chapters、characters、character_fields、character_relations、worldbook_entries、worldbook_relations、style_roles、presets

**非软删除表（5 张）**：volumes、worldbook_inject_stats、generation_results、chat_messages、ai_tasks

**硬删除违规点**：

| # | 文件:行号 | DELETE 目标表 | 该表是否有 is_deleted | 是否违规 | 备注 |
|---|-----------|--------------|----------------------|----------|------|
| 1 | db.ts:177 | character_relations | 是（014 补加） | ⚠️ 需关注 | saveCharacter 整组重建，注释过时 |
| 2 | db.ts:886 | chat_messages | 否 | 合法 | 无 is_deleted 列 |
| 3 | project.ts:215 | chat_messages | 否 | 合法 | 同上 |
| 4 | project.ts:747 | character_fields | 是（014 补加） | ⚠️ 需关注 | import-confirm overwrite，因 UNIQUE 约束被迫硬删除（已修复 bug） |
| 5 | project.ts:751 | character_relations | 是（014 补加） | ⚠️ 需关注 | 同上配套硬删除 |
| 6 | project.ts:769 | worldbook_inject_stats | 否 | 合法 | 无 is_deleted 列 |
| 7 | project.ts:774 | generation_results | 否 | 合法 | 无 is_deleted 列 |
| 8 | project.ts:785 | chat_messages | 否 | 合法 | 同上 |
| 9 | project.ts:790 | volumes | 否 | ⚠️ 需关注 | 硬删除本身合法，但触发 CASCADE 硬删除 chapters（软删除表） |
| 10 | theater.ts:294 | chat_messages | 否 | 合法 | 同上 |

### 2.4 多表写入事务包裹状态一览表

| # | 函数名 | 文件:行号 | 涉及表 | 是否事务包裹 |
|---|--------|-----------|--------|-------------|
| 1 | project:create | project.ts:87 | projects/volumes/chapters | ✅ 是 |
| 2 | project:delete | project.ts:177 | 9 张表级联软删除 | ✅ 是 |
| 3 | project:export | project.ts:376 | 14 张表（只读） | ✅ 是 |
| 4 | project:import-confirm | project.ts:734 | 14 张表写入 | ✅ 是 |
| 5 | saveCharacter | db.ts:120 | characters/character_fields/character_relations/worldbook_entries | ✅ 是 |
| 6 | db:character:delete | db.ts:380 | characters/worldbook_entries | ✅ 是 |
| 7 | character:create | character.ts:75 | characters/character_fields（7 条） | ✅ 是 |
| 8 | theater:send | theater.ts:156 | chat_messages（2 条） | ✅ 是 |
| 9 | worldbook:extract-from-text | worldbook.ts:250 | worldbook_entries（批量） | ✅ 是 |
| 10 | trash:restore | log-trash.ts:350 | 按 type 分支（project 类型 7 张表） | ✅ 是 |
| A | db:chapter:save（新建路径） | db.ts:611+621 | volumes+chapters | ❌ **否** |
| B | theater:insert-all | theater.ts:381+386 | chapters+chat_messages | ❌ **否** |

---

## 三、阶段二产出：软删除与约束冲突专项模拟

### 3.1 character_fields UNIQUE 冲突模拟结果

| 场景 | 描述 | 结果 | 严重度 |
|------|------|------|--------|
| A | 活跃记录存在时插入同业务键 | 通过（各入口先查后更新） | - |
| B | 软删除记录存在时插入同业务键 | **失败**（INSERT 无 ON CONFLICT 兜底） | **High** |
| C | 导入 overwrite 残留 | 通过（硬删除 + ON CONFLICT 已修复） | - |

**场景 B 详情**：
- `character:update-field`（character.ts:131-141）：查询条件含 `AND is_deleted = 0`，软删除记录查不到，走 INSERT 路径，无 ON CONFLICT 子句 → UNIQUE 冲突
- `character:save-dialogue-example`（character.ts:202-206）：同样问题
- `saveCharacter`（db.ts:156-170）：ON CONFLICT(id) 仅处理 PK 冲突，若 fieldGroups ID 与软删除记录不一致则 UNIQUE 冲突

### 3.2 其他 UNIQUE+软删除表的冲突扫描

| 表 | 场景 | 结果 |
|----|------|------|
| worldbook_inject_stats | AI 注入 ON CONFLICT(entry_id, chapter_id) | ✅ 通过 |
| worldbook_inject_stats | 导入 overwrite 硬删除后插入 | ✅ 通过 |
| character_relations | saveCharacter 硬删除后插入 | ✅ 通过 |
| character_relations | 导入 overwrite 硬删除 + ON CONFLICT(id) | ✅ 通过 |

### 3.3 重复导入与重复恢复幂等性

| 场景 | 结果 |
|------|------|
| 连续两次 overwrite 导入同一文件 | ✅ 通过（幂等） |
| 项目删除→恢复→再删除→再恢复 | ⚠️ 通过（is_deleted 切换幂等，但 chat_messages 永久丢失） |
| 角色删除→恢复→创建同名角色 | ✅ 通过（无 UNIQUE on name） |

### 3.4 character_fields/character_relations 的 overwrite 导入问题修复状态

**已修复** ✅
- character_fields：project.ts:746-753 硬删除 + project.ts:972-975 ON CONFLICT(id)
- character_relations：project.ts:750-753 硬删除 + project.ts:991-994 ON CONFLICT(id)
- 修复覆盖两张子表，完整

---

## 四、阶段三产出：事务边界与操作完整性

### 4.1 事务缺口清单

| # | 函数 | 文件:行号 | 问题 | 严重度 |
|---|------|-----------|------|--------|
| 1 | db:chapter:save（新建路径） | db.ts:611+621 | volumes INSERT + chapters INSERT 未事务包裹，存在孤儿 volume 风险 | High |
| 2 | theater:insert-all | theater.ts:381+386 | chapters UPDATE + chat_messages UPDATE 未事务包裹，存在不一致风险 | High |

### 4.2 级联删除/恢复的遗漏表清单

**project:delete 遗漏表**：

| 表 | project:delete 处理 | import-confirm 处理 | trash:restore 处理 | 严重度 |
|----|---------------------|---------------------|---------------------|--------|
| presets | ❌ 未软删除 | ❌ 未处理 | ❌ 未恢复 | Medium |
| worldbook_inject_stats | ❌ 未处理 | ✅ 硬删除 | N/A（无 is_deleted） | Medium |
| generation_results | ❌ 未处理 | ✅ 硬删除 | N/A（无 is_deleted） | Medium |
| chat_messages | ✅ 硬删除 | ✅ 硬删除 | ❌ 无法恢复 | **Critical** |

**trash:restore 遗漏表**：

| 表 | 恢复情况 | 严重度 |
|----|----------|--------|
| chat_messages | ❌ 无法恢复（硬删除已丢失） | **Critical** |
| presets | ❌ 未恢复 | Medium |

### 4.3 各任务结论

| 任务 | 结论 |
|------|------|
| Task 8: project:create 事务完整性 | ✅ 通过（4 条写入原子事务） |
| Task 9: project:delete 级联软删除 | ⚠️ 需关注（核心 9 表正确，presets/inject_stats/generation_results 遗漏） |
| Task 10: project:restore 级联恢复 | ❌ **失败（Critical）**（chat_messages 不可恢复） |
| Task 11: character:create 事务 | ✅ 通过（8 条写入原子事务，7 个默认字段组齐全） |
| Task 12: 错误路径数据安全性 | ⚠️ 需关注（核心路径安全，3 个 handler 无 try-catch） |

---

## 五、阶段四产出：导入导出数据保真度与边界条件

### 5.1 导出覆盖表与全量表对比

| 检查项 | 结果 |
|--------|------|
| 导出 SELECT 表数 | 14 张 |
| 数据库业务表总数 | 14 张 |
| 遗漏表 | 无 |
| creation_draft_json 导出 | ✅ 包含（SELECT *） |
| worldbook_inject_stats 历史遗漏 | ✅ 已修复 |
| generation_results 历史遗漏 | ✅ 已修复 |
| ai_tasks 历史遗漏 | ✅ 已修复 |

### 5.2 导入健壮性测试结果

| 检查项 | 结果 |
|--------|------|
| 格式错误 JSON 处理 | ✅ 友好中文提示 |
| 旧版本备份兼容性 | ✅ 缺失字段默认值处理 |
| 路径遍历防护 | ✅ resolve 前校验 .. |
| ZIP 必需文件校验 | ✅ 6 个必需文件 + 6 个可选文件 |
| 文件大小限制 | ✅ 50MB 上限 |
| overwrite 数据覆盖正确性 | ✅ character_fields/character_relations 硬删除 + ON CONFLICT |
| 无软删除残留约束冲突 | ✅ 确认 |

### 5.3 WAL 模式与并发写入

| 检查项 | 结果 |
|--------|------|
| WAL 模式 | ✅ 启用 |
| busy_timeout | ✅ 5000ms |
| foreign_keys | ✅ 启用 |
| autoSave savePromise 串行化 | ✅ 有效 |
| Ctrl+S 与 autoSave 并发 | ✅ 共享 savePromise 锁 |
| 流式生成与 autoSave 并发 | ✅ better-sqlite3 同步驱动天然串行化 |
| SQLITE_BUSY 错误映射 | ✅ 友好中文提示 |

### 5.4 各任务结论

| 任务 | 结论 |
|------|------|
| Task 13: 导出表覆盖完整性 | ✅ 通过 |
| Task 14: 导入 overwrite 数据覆盖正确性 | ✅ 通过 |
| Task 15: 导入文件健壮性 | ✅ 通过 |
| Task 16: WAL 模式与并发写入 | ✅ 通过 |

---

## 六、问题清单（按严重度分级）

### Critical（1 个）

| ID | 问题 | 文件:行号 | 触发场景 | 修复建议 |
|----|------|-----------|----------|----------|
| C-01 | chat_messages 在 project:delete 时硬删除，trash:restore 无法恢复剧场历史，违反"软删除可恢复"语义 | project.ts:213-217 + log-trash.ts:350-392 | 用户删除项目后从回收站恢复，剧场对话历史永久丢失 | 方案一：为 chat_messages 表添加 is_deleted 列（migration），project:delete 改为软删除，trash:restore 恢复；方案二：在 project:delete 时将 chat_messages 导出为 JSON 存储到 projects 表的元数据字段，恢复时还原 |

### High（5 个）

| ID | 问题 | 文件:行号 | 触发场景 | 修复建议 |
|----|------|-----------|----------|----------|
| H-01 | character:update-field 在字段被软删除时 INSERT 无 ON CONFLICT 兜底，触发 UNIQUE(character_id, field_key) 冲突 | character.ts:131-141 | 角色字段被软删除后，用户通过 UI 重新添加同 field_key 字段 | INSERT 语句添加 `ON CONFLICT(character_id, field_key) DO UPDATE SET is_deleted = 0, content = excluded.content, ...`；或 INSERT 前先硬删除同 (character_id, field_key) 的软删除记录 |
| H-02 | character:save-dialogue-example 同样问题，软删除后 INSERT 无 ON CONFLICT | character.ts:202-206 | dialogueExample 字段被软删除后重新保存 | 同 H-01 |
| H-03 | saveCharacter 在 fieldGroups ID 与软删除记录不一致时触发 UNIQUE 冲突 | db.ts:156-170 | 前端重新生成 fieldGroups ID 或自定义 field_key | INSERT 添加 `ON CONFLICT(character_id, field_key) DO UPDATE` 兜底 |
| H-04 | db:chapter:save 新建路径 volumes INSERT + chapters INSERT 未事务包裹，存在孤儿 volume 风险 | db.ts:611+621 | 新建章节时 volumes INSERT 成功但 chapters INSERT 失败 | 用 db.transaction() 包裹 volumes INSERT 和 chapters INSERT |
| H-05 | 3 个写入 IPC handler 完全无 try-catch 也无 diskFullError 检测 | db.ts:649-654, 705-741, 882-895 | 磁盘满或数据库错误时返回通用错误码 | 为 db:chapter:delete、db:project:save、db:chat-history:clear 添加 try-catch 和 diskFullError 检测 |

### Medium（6 个）

| ID | 问题 | 文件:行号 | 触发场景 | 修复建议 |
|----|------|-----------|----------|----------|
| M-01 | project:delete 与 import-confirm 对 worldbook_inject_stats/generation_results 处理策略不一致 | project.ts:177-219 | 项目软删除后，这两张表残留孤儿记录 | project:delete 中添加对 worldbook_inject_stats 和 generation_results 的硬删除（与 import-confirm 一致） |
| M-02 | presets 表在 project:delete 中未软删除 | project.ts:177-219 | 项目软删除后 presets 残留，trash:list 无法过滤 | project:delete 中添加 `UPDATE presets SET is_deleted = 1 WHERE project_id = ?` |
| M-03 | presets 在 trash:restore 项目时未恢复 | log-trash.ts:350-392 | 项目恢复后 presets 关联性丢失 | trash:restore 的 project 分支添加 `UPDATE presets SET is_deleted = 0 WHERE project_id = ?` |
| M-04 | theater:insert-all 的 chapters UPDATE + chat_messages UPDATE 未事务包裹 | theater.ts:381+386 | chat_messages UPDATE 失败时章节内容已追加但消息未标记 inserted | 用 db.transaction() 包裹两条 UPDATE |
| M-05 | db.ts:177 硬删除 character_relations 的注释过时（称无 is_deleted 列，实际 014 迁移已添加） | db.ts:175-176 | 代码维护性 | 更新注释，或统一策略（此处也改为软删除） |
| M-06 | 多个写入 handler 缺少 diskFullError 检测（character:create、character:update-field、trash:restore、worldbook:extract-from-text、theater:insert-all 等） | 多处 | 磁盘满时错误提示不够友好 | 为这些 handler 的 catch 块添加 diskFullError 检测 |

### Low（11 个）

| ID | 问题 | 文件:行号 | 修复建议 |
|----|------|-----------|----------|
| L-01 | character_fields 的 UNIQUE(character_id, field_key) 约束未包含 is_deleted 列，设计层面导致软删除冲突 | 001_init.sql:78 | 考虑迁移修改 UNIQUE 约束为 `UNIQUE(character_id, field_key, is_deleted)`（需评估兼容性） |
| L-02 | volumes 表 DELETE 触发 CASCADE 级联硬删除 chapters（软删除表），与软删除策略间接冲突 | project.ts:790 | 在事务中先显式硬删除 chapters，再 DELETE volumes，保持语义一致 |
| L-03 | ai_tasks 全局导出导致跨项目数据泄漏 | project.ts:417 | 为 ai_tasks 表添加 project_id 列，导出时按项目过滤 |
| L-04 | overwrite 模式下 chapters 软删除操作冗余（随后被 volumes CASCADE 硬删除） | project.ts:780-782 | 可移除冗余的 chapters 软删除 UPDATE（但需确认无其他依赖） |
| L-05 | ZIP 必需文件校验仅覆盖 6/12 文件（设计权衡，向后兼容） | project.ts:562 | 可接受，若需严格可添加版本号区分 |
| L-06 | 缺少 JSON 内容结构校验（仅校验语法） | project.ts:692-702 | 添加 Array.isArray 等结构校验并返回明确错误 |
| L-07 | worldbook_inject_stats 软删除 entry/chapter 后产生孤儿数据 | db.ts:514-525 | db:worldbook:delete 和 db:chapter:delete 时清理 inject_stats |
| L-08 | 无应用层 SQLITE_BUSY 重试逻辑 | errorMapping.ts:89-92 | 单连接 + WAL 下风险极低，可接受 |
| L-09 | 流式生成 DB 写入未与 autoSave 隔离 | ai.ts:381-389 | 同步驱动下无影响，可接受 |
| L-10 | character:create catch 块未使用 diskFullError | character.ts:92-96 | 添加 diskFullError 检测 |
| L-11 | diskFullError 未检测 SQLite SQLITE_FULL 错误码 | helpers.ts:35-41 | 添加 SQLITE_FULL 检测 |

---

## 七、结论与建议

### 数据完整性整体评估

SillyNovel 的数据完整性整体**基本健全**，核心写入路径（project:create、project:delete、project:import-confirm、character:create、saveCharacter、trash:restore）事务包裹完整，导入导出覆盖全部 14 张业务表，WAL + busy_timeout + savePromise 串行化机制有效保障并发安全。

但存在 **1 个 Critical 级数据丢失风险**（chat_messages 不可恢复）和 **5 个 High 级问题**（character_fields UNIQUE 冲突、事务缺口、错误处理缺失），需立即修复。

### 必须立即修复的 Critical 项

**C-01: chat_messages 不可恢复问题**

这是本次审查发现的最严重问题。用户删除项目后从回收站恢复，所有剧场对话历史永久丢失，违反"软删除可恢复"的核心承诺。

推荐修复方案（按优先级）：
1. **方案一（推荐）**：新增 migration 为 chat_messages 表添加 is_deleted 列，project:delete 改为软删除 chat_messages，trash:restore 恢复 chat_messages
2. **方案二**：在 project:delete 时将 chat_messages 导出为 JSON 存储到 projects 表的元数据字段，恢复时还原

### 建议修复的 High 项

1. **H-01/H-02/H-03**：为 character:update-field、character:save-dialogue-example、saveCharacter 的 INSERT 语句添加 `ON CONFLICT(character_id, field_key) DO UPDATE` 兜底
2. **H-04**：用 db.transaction() 包裹 db:chapter:save 新建路径的 volumes + chapters INSERT
3. **H-05**：为 db:chapter:delete、db:project:save、db:chat-history:clear 添加 try-catch 和 diskFullError 检测

### 历史已知 Bug 回归验证结果

| Bug ID | 描述 | 回归结果 |
|--------|------|----------|
| OMNI-C0001 | worldbook_relations 硬删除 | ✅ 已修复（project:delete 软删除，import-confirm 软删除） |
| OMNI-C0006 | character_fields/character_relations 导入冲突 | ✅ 已修复（硬删除 + ON CONFLICT） |
| - | volumes 表历史硬删除问题 | ⚠️ volumes 表无 is_deleted 列，硬删除本身合法，但 CASCADE 间接冲突（L-02） |

### 审查纪律确认

- ✅ 审查过程中未修改任何代码（只读审查）
- ✅ 所有发现均有文件路径和行号支撑
- ✅ 每个问题条目包含完整上下文，可直接指导修复
