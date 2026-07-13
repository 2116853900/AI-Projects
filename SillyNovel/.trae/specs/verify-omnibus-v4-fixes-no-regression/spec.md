# 验证 OMNIBUS-FINAL-V4 修复完整性与回归审计 Spec

## Why

`fix-omnibus-v4-all-findings` 规格声称已修复全部 146 项问题（8 Critical / 28 High / 65 Medium / 45 Low），`vue-tsc -b --force`、`vite build`、`repack` 三道构建关卡均已通过。但 checklist.md 的验证项全部未勾选，且修复过程中已发现 3 个回归问题（IpcHandler unknown[] 类型不兼容、ProjectRow null/undefined 推断、DistillResult 联合类型缺导入）。需要系统性验证：① 146 项修复是否真正落地到代码 ② 修复是否引入新 bug ③ 修复是否破坏多功能联动。

## What Changes

### 阶段1：逐项验证 146 项修复落地（代码级审查）
- 验证 8 个 Critical 问题修复代码是否存在于指定文件和行号
- 验证 28 个 High 问题修复代码是否存在于指定文件和行号
- 验证 65 个 Medium 问题修复代码是否存在于指定文件和行号
- 验证 45 个 Low 问题修复代码是否存在于指定文件和行号

### 阶段2：回归检测（修复引入的新 bug）
- 检查 P0-P1 修复涉及的文件是否有类型不兼容、导入缺失、逻辑矛盾
- 检查 P2-P3 的 any→具体类型替换是否引入类型断言滥用或联合类型缩窄错误
- 检查软删除迁移（014/015）是否与现有查询的 `is_deleted=0` 过滤一致
- 检查 IPC 返回值格式变更是否与前端 store 的解构方式匹配
- 检查 preload.ts 类型替换是否与 electron.d.ts 声明一致

### 阶段3：多功能联动验证（7 条链路交叉验证）
- 创作续写链路：emotionalIntensity 修复后 6 滑块全旅程 + truncatedWarning + cancelGeneration + maxTokens 三端一致
- 角色生命周期链路：软删除迁移后 删除/恢复/导出/导入 全链路一致
- 世界书注入链路：inject_stats 写入 + injectPos 默认值 + 软删除 + 蒸馏保存
- 风格控制链路：styleAdapter 读取 parameters + 四层指纹完整传递
- 交互剧场链路：滑块移除后 UI/IPC/ContextWeaver 三层一致 + TensionChart watch + 事务 + ASC 排序
- 项目导入导出链路：3 张补充表 + 路径防护 + 软删除一致性
- 应用生命周期链路：快照 projectId + CSP 收紧 + 错误提示

## Impact

- **Affected specs**: fix-omnibus-v4-all-findings（被验证对象）、omnibus-final-v4-audit（审计依据）
- **Affected code**:
  - electron-main/ipc/*.ts（project/db/character/worldbook/style/creation/theater/settings/ai/shortcut/log-trash）
  - electron-main/services/*.ts（ContextWeaver/Logger/Semaphore）
  - electron-main/workers/distill-worker-entry.ts
  - electron-main/types/*.ts（guards/common/distill/style/character/worldbook）
  - electron-main/preload.ts、electron-main/main.ts
  - electron-main/db/migrations/（014/015 迁移文件）
  - src/stores/*.ts（writing/character/worldbook/style/creation/theater/settings）
  - src/views/*.vue（CharacterWorkshop/TheaterView/StyleLabView/CreationView/WriterView/SettingsView/App.vue 等）
  - src/utils/styleAdapter.ts
  - src/types/electron.d.ts

## ADDED Requirements

### Requirement: 修复完整性验证
系统 SHALL 通过代码级审查验证 OMNIBUS-AUDIT-REPORT-v4.md 中全部 146 项问题的修复代码确实存在于指定文件和行号位置，且修复逻辑与审计报告的 fix_suggested 一致。

#### Scenario: Critical 问题修复验证
- **WHEN** 审查 OMNI-C0001~C0008 的修复代码
- **THEN** 每项修复的文件路径、行号范围、代码逻辑均与 fix_suggested 描述匹配

#### Scenario: High 问题修复验证
- **WHEN** 审查 OMNI-H0001~H0028 的修复代码
- **THEN** 每项修复的文件路径、行号范围、代码逻辑均与 fix_suggested 描述匹配

### Requirement: 回归检测
系统 SHALL 检查修复过程中是否引入新的类型错误、逻辑矛盾、导入缺失或运行时错误。

#### Scenario: 类型替换回归
- **WHEN** 审查 any→具体类型的替换
- **THEN** 替换后的类型在三端（preload/electron.d.ts/main handler）一致，无联合类型缩窄错误

#### Scenario: 软删除迁移回归
- **WHEN** 审查 migration 014/015 与现有查询
- **THEN** 所有查询 character_fields/character_relations 的 SQL 均包含 `WHERE is_deleted = 0` 过滤

#### Scenario: IPC 返回值回归
- **WHEN** 审查列表 IPC 错误返回值变更
- **THEN** 前端 store 的解构方式与新的返回值格式兼容（或确认折中方案保持 [] 返回）

### Requirement: 多功能联动验证
系统 SHALL 验证 7 条核心链路在修复后仍能正确联动，无跨模块破坏。

#### Scenario: 创作续写链路联动
- **WHEN** 用户在创作模式调整 emotionalIntensity 滑块并续写
- **THEN** buildWeaverInput 输出包含 emotionalIntensity，LLM 收到对应档位提示词，cancelGeneration 可中途取消，截断时显示 truncatedWarning

#### Scenario: 角色生命周期联动
- **WHEN** 用户删除项目后从回收站恢复
- **THEN** 角色、字段组、关系网络、世界书关系全部完整恢复（软删除一致性）

#### Scenario: 交互剧场联动
- **WHEN** 用户在剧场模式发送消息
- **THEN** TheaterView 无创作控制滑块，ContextWeaver 不注入创作指令，TensionChart 刷新，历史 ASC 排序，消息成对写入事务

## MODIFIED Requirements

### Requirement: checklist.md 验证项勾选
基于代码级审查结果，将 fix-omnibus-v4-all-findings/checklist.md 中已验证通过的项勾选为 `[x]`，未通过项保留 `[ ]` 并创建修复任务。
