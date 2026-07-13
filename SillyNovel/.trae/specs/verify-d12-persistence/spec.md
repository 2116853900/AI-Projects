# D-12 深度角色卡持久化验证 Spec

## Why

之前审查发现 SQL UPSERT 语句缺少迁移 006 新增的 7 个列（`alias`、`core_persona`、`hidden_persona`、`real_persona`、`thought_fragment`、`reaction_pattern`、`appearance_json`），导致深度字段保存后丢失。源代码（`main.ts`）和编译产物（`main.js`）已修复，但尚未独立验证修复是否真正生效。需要一个不依赖 LLM 蒸馏的快速验证，确认保存→读取链路完整。

## What Changes

- 编写独立验证脚本 `scripts/verify_d12_persistence.cjs`
- 手动构造已知深度角色卡 JSON（不依赖 LLM）
- 通过 CDP 调用 IPC `db:character:save` 保存
- 通过 CDP 调用 IPC `character:load` 读取
- 比对 5 个字符串字段 + appearanceJson 对象
- 验证立即读取和重启后读取两种场景
- 清理测试数据

## Impact

- Affected specs: `supplement-llm-verification`（Task 2 SubTask 2.13 D-12 的独立验证）
- Affected code: 无代码修改，仅验证脚本
- 验证目标: `electron-main/main.ts` 中 `saveCharacter()` UPSERT 语句 + `characterRowToCard()` 映射

## ADDED Requirements

### Requirement: D-12 深度字段持久化验证

系统 SHALL 在保存角色后，所有深度字段（`alias`、`corePersona`、`hiddenPersona`、`realPersona`、`thoughtFragment`、`reactionPattern`、`appearanceJson`）正确持久化到数据库，重启后不丢失。

#### Scenario: 保存后立即读取

- **WHEN** 通过 `db:character:save` 保存包含所有深度字段的角色卡
- **THEN** 通过 `character:load` 读取时，5 个字符串字段非空且内容一致，`appearanceJson` 是包含 7 个子字段的对象

#### Scenario: 重启后读取

- **WHEN** 关闭应用并重新启动
- **AND** 通过 `character:load` 读取同一角色
- **THEN** 5 个字符串字段仍非空且内容一致，`appearanceJson` 仍为完整对象

#### Scenario: 清理测试数据

- **WHEN** 验证完成
- **THEN** 通过 `db:character:delete` 删除测试角色，不污染数据库
