# 数据完整性深度审查 Spec

## Why

前置审查 OMNIBUS-FINAL-V4 发现 146 个战术问题，本次审查聚焦数据持久化层的深层隐患：软删除策略与数据库约束（UNIQUE/PK/FK）的兼容性、事务原子性、导入导出保真度、并发写入安全。此前已发现 `project:import-confirm` overwrite 模式下 `character_fields`/`character_relations` 因软删除残留导致 UNIQUE/PK 冲突的 bug（已修复），需系统性回归验证所有类似场景，避免同类问题遗漏。

## What Changes

- 执行四阶段专项审查（只读不写代码），生成 `DATA-INTEGRITY-AUDIT-REPORT.md` 问题报告
- 阶段一：提取静态约束地图（UNIQUE/FK/软删除表清单/多表写入事务包裹状态）
- 阶段二：模拟软删除与 UNIQUE 约束冲突场景（重点 `character_fields`、`character_relations`、`worldbook_inject_stats`）
- 阶段三：验证事务边界与级联删除/恢复完整性（含 `project:restore` 是否缺失）
- 阶段四：校验导入导出表覆盖完整性、字段保真度、并发写入（WAL + busy_timeout=5000ms）安全性
- 历史已知 bug（OMNI-C0001 等）回归验证

## Impact

- Affected specs: 无（纯审查任务，产出报告）
- Affected code:
  - `electron-main/db/migrations/001~016.sql`（约束定义源头）
  - `electron-main/ipc/project.ts`（导入导出、删除、切换；line 734 import-confirm 事务）
  - `electron-main/ipc/character.ts`（line 75 角色创建事务）
  - `electron-main/ipc/db.ts`（line 120/380 通用 UPSERT、line 177 character_relations 硬删除）
  - `electron-main/ipc/worldbook.ts`（line 250 事务）
  - `electron-main/ipc/theater.ts`（line 156/294 事务与硬删除）
  - `electron-main/ipc/log-trash.ts`（line 350 回收站事务）
  - `electron-main/services/DatabaseService.ts`（line 43-44 WAL + busy_timeout）
  - `src/stores/character.ts`, `src/stores/writing.ts`（前端写入 action）

## ADDED Requirements

### Requirement: 静态约束地图提取
系统审查 SHALL 完整提取数据库约束关系图，作为后续动态模拟的准确输入。

#### Scenario: UNIQUE 约束清单完整
- **WHEN** 审查者读取所有 `migrations/*.sql` 文件
- **THEN** 输出表格 `表名 | 约束列 | 是否同时存在 is_deleted 列`
- **AND** 重点标注 `character_fields` 的 `UNIQUE(character_id, field_key)` 和 `worldbook_inject_stats` 的 `UNIQUE(entry_id, chapter_id)`

#### Scenario: FOREIGN KEY 策略清单完整
- **WHEN** 审查者搜索所有 `FOREIGN KEY` 定义
- **THEN** 输出表格 `子表 | 外键列 | 父表 | ON DELETE 策略`
- **AND** 标记无 ON DELETE 策略的外键（可能导致孤儿记录）

#### Scenario: 软删除表清单与硬删除违规点
- **WHEN** 审查者搜索 `is_deleted` 列定义
- **THEN** 列出所有具有软删除机制的表
- **AND** 对比 `DELETE FROM` 语句，标记"应软删除但硬删除"的违规点

#### Scenario: 多表写入事务包裹状态
- **WHEN** 审查者在 `electron-main/ipc/` 下搜索 `db.transaction` 与连续 `db.execute` 调用
- **THEN** 列出所有多表写入函数及其事务包裹状态
- **AND** 标记未使用事务包裹的多表写入

### Requirement: 软删除与约束冲突专项模拟
系统审查 SHALL 找出所有因软删除旧数据占据 UNIQUE 字段导致新数据无法写入的隐患。

#### Scenario: character_fields UNIQUE 冲突场景 A（正常态插入冲突）
- **WHEN** 角色A存在 `field_key='coreSetting'` 且 `is_deleted=0` 的记录
- **AND** 尝试插入另一条 `character_id=A, field_key='coreSetting'` 记录
- **THEN** 数据库应拒绝，且代码应处理此错误并给出用户提示

#### Scenario: character_fields UNIQUE 冲突场景 B（软删除后插入）
- **WHEN** 角色A的 `coreSetting` 记录已被软删除（`is_deleted=1`）
- **AND** 再次插入 `character_id=A, field_key='coreSetting'`
- **THEN** 应能成功插入（使用 `ON CONFLICT` 或先硬删除软删除记录）
- **AND** 若代码未处理此场景，标记为 High 级问题

#### Scenario: character_fields UNIQUE 冲突场景 C（导入 overwrite 残留）
- **WHEN** 项目导入 overwrite 模式下目标项目存在软删除的 `character_fields` 记录
- **THEN** 验证 `project:import-confirm` 是否硬删除旧数据或使用 `ON CONFLICT` 子句
- **AND** 这是已发现并修复的 bug 场景，必须重点回归验证修复状态

#### Scenario: 其他 UNIQUE+软删除表的冲突扫描
- **WHEN** 对 `worldbook_inject_stats` 的 `UNIQUE(entry_id, chapter_id)` 执行类似模拟
- **THEN** 检查正常删除 → 插入同业务键新记录 → 更新软删除为0的全流程
- **AND** 检查 `character_relations` 的 PRIMARY KEY 冲突（含 is_deleted 列）

#### Scenario: 重复导入与重复恢复幂等性
- **WHEN** 模拟连续两次 overwrite 导入同一文件
- **THEN** 第二次导入不应报错或产生重复数据
- **WHEN** 模拟项目删除 → 回收站恢复 → 再次删除 → 再次恢复
- **THEN** 数据完整性应保持

### Requirement: 事务边界与操作完整性模拟
系统审查 SHALL 确保多表写入的原子性，消除孤儿记录。

#### Scenario: project:create 事务完整性
- **WHEN** 检查 `project:create` 代码
- **THEN** `INSERT INTO projects`、`INSERT INTO volumes`、`INSERT INTO chapters` 必须在同一 `db.transaction()` 中
- **AND** 模拟 volumes 插入失败，验证 projects 被回滚

#### Scenario: project:delete 级联软删除完整
- **WHEN** 模拟删除包含大量数据的项目
- **THEN** 所有关联子表（characters、character_fields、character_relations、worldbook_entries、worldbook_relations、style_roles、chapters）都执行 `UPDATE SET is_deleted=1`
- **AND** 重点检查 `character_fields` 和 `character_relations` 是否被正确处理

#### Scenario: project:restore 级联恢复
- **WHEN** 模拟从回收站恢复项目
- **THEN** volumes、chapters、characters 等全部恢复
- **AND** 验证恢复后数据与删除前一致
- **AND** 若 `project:restore` IPC handler 不存在，标记为 Critical 级问题（回收站恢复功能缺失）

#### Scenario: character:create 事务与默认字段组
- **WHEN** 创建角色时
- **THEN** 必须在同一事务中插入 `characters` 行和 7 条 `character_fields` 默认字段组
- **AND** 模拟 `character_fields` 插入失败，验证 `characters` 回滚

#### Scenario: 错误路径数据安全性
- **WHEN** 模拟保存角色卡时数据库写入失败（磁盘满）
- **THEN** 角色数据应保持不变，无部分更新
- **WHEN** 模拟导入过程中途抛出异常
- **THEN** 事务应正确回滚

### Requirement: 导入导出数据保真度与边界条件
系统审查 SHALL 确保导入/导出操作完整无误，数据在项目间迁移后完全一致。

#### Scenario: 导出表覆盖完整性
- **WHEN** 列出 `project:export` 中实际 SELECT 的表
- **THEN** 与数据库全部业务表对比，标注遗漏
- **AND** 已知历史遗漏：`worldbook_inject_stats`、`generation_results`、`ai_tasks`（需回归验证已修复）
- **AND** 检查 `creation_draft_json` 等特殊字段是否被导出

#### Scenario: 导入 overwrite 数据覆盖正确性
- **WHEN** 导出项目A，在项目B中 overwrite 导入
- **THEN** 项目B原有 `character_fields` 和 `character_relations` 被正确清理（硬删除或覆盖）
- **AND** 新数据所有字段（含 `is_deleted`、`created_at`、`updated_at`）正确写入
- **AND** 无软删除残留导致的约束冲突

#### Scenario: 导入文件健壮性
- **WHEN** 尝试导入格式错误的 JSON（缺少必要字段）
- **THEN** 应给出友好错误而非崩溃
- **WHEN** 尝试导入 `is_deleted` 字段缺失的旧版本备份
- **THEN** 应兼容处理

#### Scenario: WAL 模式与并发写入
- **WHEN** 检查 `DatabaseService.ts` 的 `busy_timeout`（当前 5000ms）
- **THEN** 模拟自动保存（30s）与用户手动保存（Ctrl+S）并发
- **AND** 确认无未处理的 `SQLITE_BUSY` 错误

### Requirement: 审查报告产出
审查完成 SHALL 生成 `DATA-INTEGRITY-AUDIT-REPORT.md`，包含指定章节。

#### Scenario: 报告章节完整
- **WHEN** 审查完成
- **THEN** 报告包含 7 个章节：执行摘要、阶段一产出、阶段二产出、阶段三产出、阶段四产出、问题清单、结论与建议
- **AND** 问题清单按 `Critical/High/Medium/Low` 分级
- **AND** 每条问题包含文件、行号、问题描述、触发场景、修复建议

## MODIFIED Requirements

无（本审查为只读任务，不修改任何现有 Requirement）

## REMOVED Requirements

无（本审查不移除任何 Requirement）

## 审查范围与核心数据表

| 表名 | 关键约束 | 软删除 | 风险等级 |
|------|---------|--------|----------|
| `projects` | PRIMARY KEY(id) | ✅ | 恢复时 volumes/chapters 是否正确恢复 |
| `volumes` | PRIMARY KEY(id), FOREIGN KEY(project_id) | ✅ | 历史曾硬删除，需验证已改软删除 |
| `chapters` | PRIMARY KEY(id), FOREIGN KEY(volume_id) | ✅ | 恢复时依赖 volumes 先恢复 |
| `characters` | PRIMARY KEY(id), FOREIGN KEY(project_id) | ✅ | 删除时 character_fields 必须同步软删除 |
| `character_fields` | PRIMARY KEY(id), **UNIQUE(character_id, field_key)**, FOREIGN KEY(character_id) | ✅ | **极高风险：软删除 + UNIQUE 冲突** |
| `character_relations` | PRIMARY KEY(id), FOREIGN KEY(character_id) | ✅ | **极高风险：导入 overwrite 需硬删除旧数据** |
| `worldbook_entries` | PRIMARY KEY(id), FOREIGN KEY(project_id) | ✅ | P0/P1/P2 分级，恢复需保留 priority |
| `worldbook_relations` | PRIMARY KEY(id), FOREIGN KEY(project_id) | ✅ | OMNI-C0001 发现硬删除，需回归验证 |
| `worldbook_inject_stats` | PRIMARY KEY(id), **UNIQUE(entry_id, chapter_id)**, FOREIGN KEY(entry_id) | ❌ | **高风险：UNIQUE 约束 + 无软删除** |
| `style_roles` | PRIMARY KEY(id), FOREIGN KEY(project_id) | ✅ | 导入导出需保留四层指纹 |
| `presets` | PRIMARY KEY(id), FOREIGN KEY(project_id) | ✅ | 历史曾遗漏导出，需回归 |
| `chat_messages` | PRIMARY KEY(id), FOREIGN KEY(chapter_id) | ❌ | 硬删除合法，需确认外键 CASCADE 行为 |
