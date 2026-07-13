# 残留 Bug 审核与修复 Spec

## Why
deep-analysis-workflow-hardening 审核刚完成，修复了 4 个核心问题（动态超时、Prompt 强化重试、裁决链 conflictTags、worldbook_relations 导入/导出）。需要在本次修复之后做一次针对性复查，确认：(1) 修复本身未引入新 bug；(2) 修复暴露的关联路径无遗漏；(3) 未被近期审核覆盖的功能区无潜伏 bug。

## What Changes
- 审核 conflictTags 端到端数据流（DB ↔ TypeScript ↔ ContextWeaver ↔ LLM messages）是否有断点
- 审核 worldbook_relations 导入/导出的边界场景（overwrite ID 冲突、孤立关系跳过、JSON 解析容错）
- 审核动态超时函数的边界值（textLength=0、负值、超大值）是否导致异常
- 审核 Prompt 强化重试的段索引对齐（segmentsToProcess[idx] 是否可能 undefined）
- 审核 project:delete 是否级联清理 worldbook_relations（已知预存问题）
- 审核 generateArbitrationHints 双重调用（token 估算 + 实际消息）是否存在不一致风险
- 快速扫描未被近期审核覆盖的功能区（设置持久化、章节管理、分支管理）是否有明显 bug

## Impact
- Affected specs: deep-analysis-workflow-hardening, upgrade-worldbook-three-tier-memory
- Affected code:
  - electron-main/services/ContextWeaver.ts（conflictTags 裁决链）
  - electron-main/main.ts（worldbook_relations 导入/导出、project:delete）
  - electron-main/workers/distill-worker-entry.ts（Prompt 强化重试、动态超时）
  - electron-main/utils/dynamicTimeout.ts（边界值）
  - electron-main/db/migrations/010_add_conflict_tags.sql（迁移安全性）

## ADDED Requirements

### Requirement: conflictTags 端到端数据流完整性
系统 SHALL 确保 conflictTags 字段从数据库到 ContextWeaver 的完整传递，无断点或类型不一致。

#### Scenario: DB 读取 conflictTags 为 JSON 字符串
- **GIVEN** worldbook_entries 表中 conflict_tags 列存储为 `'["收红包"]'` JSON 字符串
- **WHEN** worldbookRowToEntry 读取该行
- **THEN** 返回的 WorldbookEntry.conflictTags 为 `["收红包"]` 数组

#### Scenario: DB conflict_tags 为 NULL
- **GIVEN** worldbook_entries 表中 conflict_tags 列为 NULL
- **WHEN** worldbookRowToEntry 读取该行
- **THEN** 返回的 WorldbookEntry.conflictTags 为 undefined
- **AND** ContextWeaver.hasConflict 对 undefined 返回 false（不注入裁决提示）

#### Scenario: 旧数据无 conflict_tags 列
- **GIVEN** 数据库未执行 010 迁移（无 conflict_tags 列）
- **WHEN** 应用启动
- **THEN** MigrationService 自动执行 010 迁移添加列
- **AND** 应用正常启动不崩溃

### Requirement: worldbook_relations 导入边界场景安全
系统 SHALL 在导入 worldbook_relations 时处理边界场景，不产生数据污染或外键约束失败。

#### Scenario: overwrite 策略下 ID 冲突
- **GIVEN** 导入的 worldbook_relations 中某条关系的 ID 与其他项目的某条关系 ID 相同（理论上 UUID 不应重复，但防御性处理）
- **WHEN** 执行 overwrite 导入
- **THEN** ON CONFLICT 不应将其他项目的关系"劫持"到当前项目
- **OR** 如果无法完全防御，至少在 DELETE 时仅删除当前项目的关系，INSERT 时使用新 UUID 避免冲突

#### Scenario: 导入的 worldbook_relations.json 缺失或为空数组
- **GIVEN** 导入的 .sillynovel 包中无 worldbook_relations.json（旧版导出包）
- **WHEN** 执行导入
- **THEN** 跳过 worldbook_relations 导入，不报错，其他数据正常导入

#### Scenario: 导入的 relation 引用了不存在的角色
- **GIVEN** new 策略下，worldbook_relations 中某条关系的 char_a_id 在 characterIdMap 中无映射
- **WHEN** 执行导入
- **THEN** 跳过该条关系（continue），不导致外键约束失败

### Requirement: 动态超时函数边界值安全
系统 SHALL 在 textLength 为 0、负值或超大值时返回合理超时，不导致无限等待或立即超时。

#### Scenario: textLength 为 0
- **WHEN** computeDynamicTimeout(0, false) 被调用
- **THEN** 返回 30000ms（最小超时，不低于下限）

#### Scenario: textLength 为负值（防御性）
- **WHEN** computeDynamicTimeout(-100, false) 被调用
- **THEN** 返回 30000ms（将负值视为 0，不低于下限）

#### Scenario: textLength 超大值（如 500000 字）
- **WHEN** computeDynamicTimeout(500000, false) 被调用
- **THEN** 返回合理值（如 10030000ms ≈ 167 分钟），不溢出

### Requirement: Prompt 强化重试段索引对齐
系统 SHALL 确保 Prompt 强化重试时 segmentsToProcess[idx] 不会 undefined。

#### Scenario: llmTexts 与 segmentsToProcess 长度一致
- **GIVEN** 蒸馏产生 3 段 LLM 调用结果（llmTexts.length === 3）
- **WHEN** 遍历 llmTexts 并访问 segmentsToProcess[idx]
- **THEN** segmentsToProcess.length === llmTexts.length，idx 不会越界

### Requirement: project:delete 级联清理完整
系统 SHALL 在删除项目时级联清理所有子资源，包括 worldbook_relations。

#### Scenario: 删除项目时清理 worldbook_relations
- **GIVEN** 项目 P1 有 5 条 worldbook_relations 记录
- **WHEN** 执行 project:delete(P1)
- **THEN** worldbook_relations 中 project_id = P1 的记录被删除（硬删除或软删除）

### Requirement: generateArbitrationHints 双重调用一致性
系统 SHALL 确保 generateArbitrationHints 在 token 估算和实际消息生成两次调用中返回相同结果。

#### Scenario: 纯函数一致性
- **GIVEN** 同一组 p0Entries、matchedRelations、authorNoteEntries 输入
- **WHEN** generateArbitrationHints 被调用两次
- **THEN** 两次返回的 hints 数组完全相同（纯函数无副作用）

## MODIFIED Requirements

### Requirement: 未覆盖功能区快速扫描
在近期审核未覆盖的功能区（设置持久化、章节管理、分支管理、剧场模式）中，如果发现明显 bug（如空指针、类型不匹配、IPC 通道缺失），SHALL 记录并修复。
