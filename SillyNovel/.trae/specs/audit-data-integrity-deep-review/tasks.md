# Tasks

## 阶段一：静态约束地图提取

- [x] Task 1: 提取 UNIQUE 约束清单
  - 读取所有 `electron-main/db/migrations/*.sql` 文件（共 17 个）
  - 用正则搜索 `UNIQUE` 关键字，输出表格：`表名 | 约束列 | 是否同时存在 is_deleted 列`
  - 重点标注 `character_fields` 的 `UNIQUE(character_id, field_key)`（001_init.sql:78、004_add_formOfAddress_field.sql:21）和 `worldbook_inject_stats` 的 `UNIQUE(entry_id, chapter_id)`（001_init.sql:123）
- [x] Task 2: 提取 FOREIGN KEY 约束及 ON DELETE 策略
  - 搜索所有 `FOREIGN KEY` 定义（共 17 处）
  - 输出表格：`子表 | 外键列 | 父表 | ON DELETE 策略`
  - 检查是否存在无 ON DELETE 策略的外键（可能导致孤儿记录）
  - 已知所有 FK 均为 `ON DELETE CASCADE`，需确认是否引发意外级联硬删除
- [x] Task 3: 标记软删除表清单与硬删除违规点
  - 搜索 `is_deleted` 列定义（共 12 处），列出所有软删除表
  - 对比 `DELETE FROM` 语句（共 10 处），标记"应软删除但硬删除"的违规点
  - 重点检查：`volumes` 表 line 790 `DELETE FROM volumes` 是否违反软删除铁律
  - 重点检查：`character_fields`/`character_relations` 在 db.ts:177 的硬删除是否合理
- [x] Task 4: 提取多表写入代码位置与事务包裹状态
  - 搜索 `db.transaction` 调用（共 11 处）和连续 `db.execute` 调用
  - 列出所有多表写入函数：`project:create`、`project:delete`、`project:import-confirm`、`character:create`、`project:export`、`theater:*`、`worldbook:*`、`log-trash:*`
  - 检查每个函数是否使用了事务包裹
  - 标记未使用事务包裹的多表写入

## 阶段二：软删除与约束冲突专项模拟

- [x] Task 5: character_fields UNIQUE 冲突场景 A/B/C 模拟
  - 场景 A：角色A存在 `field_key='coreSetting'` 且 `is_deleted=0`，尝试插入同业务键记录，检查错误处理
  - 场景 B：角色A的 `coreSetting` 软删除（`is_deleted=1`），再次插入同业务键，检查是否使用 `ON CONFLICT` 或先硬删除
  - 场景 C：项目导入 overwrite 模式，目标项目存在软删除的 `character_fields`，验证 `project:import-confirm`（project.ts:734）是否硬删除旧数据或使用 `ON CONFLICT` 子句
  - **重点回归验证已修复的 bug：character_fields/character_relations 已改为硬删除 + ON CONFLICT**
- [x] Task 6: 其他 UNIQUE+软删除表的冲突扫描
  - `worldbook_inject_stats` 的 `UNIQUE(entry_id, chapter_id)`：该表无 is_deleted 列，检查正常删除 → 插入流程
  - `character_relations` 的 PRIMARY KEY 冲突（含 is_deleted 列）：检查导入 overwrite 是否正确处理
  - 对所有 UNIQUE+软删除表执行：正常删除 → 插入同业务键新记录 → 更新软删除为0 的全流程模拟
- [x] Task 7: 重复导入与重复恢复幂等性测试
  - 模拟连续两次 overwrite 导入同一文件，检查第二次是否报错或产生重复数据
  - 模拟项目删除 → 回收站恢复 → 再次删除 → 再次恢复，检查数据完整性
  - 模拟角色删除 → 恢复 → 再次创建同名角色（同 project 内），是否触发 UNIQUE 约束

## 阶段三：事务边界与操作完整性模拟

- [x] Task 8: project:create 事务完整性验证
  - 检查 `project:create`（project.ts:87）代码：`INSERT INTO projects`、`INSERT INTO volumes`、`INSERT INTO chapters` 是否在同一 `db.transaction()` 中
  - 模拟 volumes 插入失败（如约束违反），验证 projects 是否被回滚
- [x] Task 9: project:delete 级联软删除完整性验证
  - 检查 `project:delete`（project.ts:177）代码：所有关联子表是否都执行 `UPDATE SET is_deleted=1`
  - 检查范围：characters、character_fields、character_relations、worldbook_entries、worldbook_relations、style_roles、chapters
  - 重点：`character_fields` 和 `character_relations` 是否被正确处理（当前为软删除 UPDATE，需确认）
  - 检查 `volumes` 表是否被正确处理（volumes 表无 is_deleted 列）
  - 检查 `chat_messages` 硬删除是否合法（无 is_deleted 列）
- [x] Task 10: project:restore 级联恢复验证
  - 检查是否存在 `project:restore` IPC handler（已知搜索结果：无匹配）
  - 若不存在，标记为 Critical 级问题：回收站恢复功能缺失
  - 检查 `log-trash.ts` 中的 `trash:restore` handler 是否能正确恢复项目及关联子表
  - 模拟从回收站恢复项目，检查 volumes、chapters、characters 等是否全部恢复
  - 验证恢复后数据与删除前一致
- [x] Task 11: character:create 事务与默认字段组验证
  - 检查 `character:create`（character.ts:75）代码：`characters` 行和 7 条 `character_fields` 默认字段组是否在同一事务中
  - 模拟 `character_fields` 插入失败，验证 `characters` 是否回滚
- [x] Task 12: 错误路径数据安全性验证
  - 检查保存角色卡时的错误处理：磁盘满情况下角色数据是否保持不变
  - 检查导入过程中途抛出异常时事务是否正确回滚
  - 检查所有 IPC handler 的 try-catch 是否完整覆盖事务

## 阶段四：导入导出数据保真度与边界条件

- [x] Task 13: 导出表覆盖完整性验证
  - 列出 `project:export`（project.ts:376）中实际 SELECT 的表（已知 14 张：projects、characters、character_fields、character_relations、worldbook_entries、worldbook_relations、style_roles、volumes、chapters、chat_messages、presets、worldbook_inject_stats、generation_results、ai_tasks）
  - 与数据库全部业务表对比，找出遗漏
  - 检查 `creation_draft_json` 等特殊字段是否被导出
  - 已知历史遗漏：`worldbook_inject_stats`、`generation_results`、`ai_tasks`（需回归验证已修复）
- [x] Task 14: 导入 overwrite 数据覆盖正确性验证
  - 模拟：导出项目A，在项目B中 overwrite 导入
  - 验证项目B原有 `character_fields` 和 `character_relations` 是否被正确清理（硬删除或覆盖）
  - 验证新数据所有字段（含 `is_deleted`、`created_at`、`updated_at`）是否正确写入
  - 验证无软删除残留导致的约束冲突
- [x] Task 15: 导入文件健壮性验证
  - 检查 `project:import`（project.ts:500+）的错误处理：格式错误的 JSON 是否给出友好错误
  - 检查 `is_deleted` 字段缺失的旧版本备份的兼容性处理
  - 检查路径遍历防护（`..` 校验）
- [x] Task 16: WAL 模式与并发写入验证
  - 检查 `DatabaseService.ts` 的 `busy_timeout`（当前 5000ms）和 WAL 设置
  - 检查自动保存（30s）与用户手动保存（Ctrl+S）并发的处理
  - 检查流式生成的同时自动保存触发的并发处理
  - 确认无未处理的 `SQLITE_BUSY` 错误

## 报告产出

- [x] Task 17: 生成 DATA-INTEGRITY-AUDIT-REPORT.md
  - 章节 1：执行摘要（审查范围、发现问题总数按严重度、最严重的 3 个数据完整性风险）
  - 章节 2：阶段一产出（约束地图、多表写入事务包裹状态一览表）
  - 章节 3：阶段二产出（UNIQUE+软删除表的冲突模拟结果，重点报告 character_fields/character_relations 的 overwrite 导入问题修复状态）
  - 章节 4：阶段三产出（事务缺口清单、级联删除/恢复的遗漏表清单）
  - 章节 5：阶段四产出（导出覆盖表与全量表对比、导入健壮性测试结果）
  - 章节 6：问题清单（按 Critical/High/Medium/Low 分级，每条含文件、行号、问题描述、触发场景、修复建议）
  - 章节 7：结论与建议（数据完整性整体评估、必须立即修复的 Critical 项）

# Task Dependencies

- Task 5/6/7 依赖 Task 1/2/3/4（需约束地图作为输入）
- Task 8/9/10/11/12 可与 Task 5/6/7 部分并行（不同代码区域）
- Task 13/14/15/16 依赖 Task 4（需事务包裹状态）
- Task 17 依赖 Task 1-16 全部完成
