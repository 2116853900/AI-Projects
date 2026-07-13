# 创作模块草稿持久化与 Bug 修复 Spec

## Why
创作模块（写作/续写/仿写）的配置和输入内容当前为纯内存状态，切换项目时既不保存也不清除，导致跨项目数据混用——用户在项目 A 配置的控制项和输入文本，切到项目 B 后仍然存在，切回项目 A 时丢失了 A 的专属配置。同时，`optimize-creation-module-ux` spec 实现中存在 3 个高优先级 bug（取消生成后误弹评估条、popSnapshot 未接通、refineResult 缺竞态保护）和 1 个中优先级问题（跨模式评估条串扰），需要一并修复。

## What Changes
- **草稿持久化**：新增 `creation_draft_json` 列到 `projects` 表（迁移 012）；新增 `creation:save-draft` / `creation:load-draft` IPC；creation store 新增 `loadDraft` / `saveDraft` actions；监听项目切换自动加载草稿；监听状态变化 3 秒防抖自动保存
- **BUG-1 修复**：取消生成后不显示评估条——在 `cancelGeneration` 中设置 `wasCancelled` 标志，`watch(isGenerating)` 检查此标志
- **BUG-2 修复**：接通 `popSnapshot`——在 `streamToEditor` 的 `onDone` 中注册编辑器撤销事件监听，撤销时调用 `popSnapshot` 恢复配置
- **BUG-3 修复**：`refineResult` 新增 `refineToken` 竞态保护，防止取消或切换项目后微调结果误追加
- **ISSUE-4 修复**：评估条串扰——将 `showEvaluation` 移到 store 作为单一状态，仅生成时的 `currentMode` 匹配的面板显示

## Impact
- Affected specs: optimize-creation-module-ux（草稿功能为其 P2 补齐；bug 修复为其遗留问题）
- Affected code:
  - `electron-main/db/migrations/012_add_creation_draft.sql` — 新增 creation_draft_json 列（新建文件）
  - `electron-main/main.ts` — 新增 creation:save-draft / creation:load-draft IPC handler
  - `src/preload.ts` — 新增 creation 命名空间（saveDraft/loadDraft）
  - `src/types/electron.d.ts` — 补充 creation 命名空间类型声明
  - `electron-main/types/index.ts` — 新增 CreationDraft 接口
  - `src/stores/creation.ts` — 新增 loadDraft/saveDraft actions + watch(currentProjectId) + 防抖自动保存 + wasCancelled 标志 + refineToken 竞态保护 + showEvaluation 移入 store + popSnapshot 接通
  - `src/views/creation/WritingPanel.vue` / `ContinuePanel.vue` / `RewritePanel.vue` — 移除本地 showEvaluation，改用 store.showEvaluation；基于 currentMode 匹配显示评估条
  - `src/views/CreationView.vue` — onMounted 触发首次 loadDraft

## ADDED Requirements

### Requirement: 创作草稿持久化
系统 SHALL 将创作模块的配置和输入内容（currentMode、controlItems 全部 19 字段、writingInstruction、rewriteSourceText）按项目持久化到数据库，使切换项目时自动保存当前项目草稿并加载目标项目草稿。

系统 SHALL 在用户修改任何草稿状态后 3 秒防抖自动保存到数据库。

系统 SHALL 在应用启动或切换项目时自动加载目标项目的草稿；若目标项目无草稿则重置为默认值。

#### Scenario: 切换项目时保存和加载草稿
- **WHEN** 用户在项目 A 中配置了 controlItems（叙事节奏=8）并输入 writingInstruction，然后切换到项目 B
- **THEN** 项目 A 的草稿自动保存到数据库；项目 B 的草稿从数据库加载（若有）或重置为默认值

#### Scenario: 防抖自动保存
- **WHEN** 用户修改 controlItems 中的某个字段
- **THEN** 3 秒内若无新修改，系统自动将草稿保存到数据库

#### Scenario: 重置全部后持久化
- **WHEN** 用户点击"重置全部"按钮
- **THEN** 控制项重置为默认值后立即保存草稿到数据库（不等防抖延迟）

### Requirement: 取消生成后不显示评估条
系统 SHALL 在用户取消生成时不显示评估条。取消生成后 `showEvaluation` 必须保持 false，因为没有生成结果可评估。

#### Scenario: 取消生成
- **WHEN** 用户在生成过程中点击"取消"按钮
- **THEN** 生成被终止，编辑器恢复到生成前状态，评估条不显示

### Requirement: 微调竞态保护
系统 SHALL 在 `refineResult` 中使用独立的 `refineToken` 进行竞态保护，防止取消或切换项目后微调结果误追加到编辑器。

#### Scenario: 微调期间取消
- **WHEN** 用户在微调进行中点击取消或切换项目
- **THEN** 微调的 onDone 回调因 token 不匹配被丢弃，不会追加文本到编辑器

### Requirement: 配置快照撤销接通
系统 SHALL 在生成完成后，当用户在编辑器中撤销生成内容时，自动调用 `popSnapshot` 恢复控制项配置到生成前的状态。

#### Scenario: 撤销生成内容时恢复配置
- **WHEN** 生成完成后，用户在编辑器中按 Ctrl+Z 撤销生成的内容
- **THEN** 控制项配置回退到生成前的快照状态

## MODIFIED Requirements

### Requirement: 评估条显示逻辑
评估条显示状态从各面板本地 ref 移到 creation store 作为单一 `showEvaluation` 状态。系统 SHALL 仅在生成成功完成（非取消）且当前面板的 `currentMode` 与生成时的模式匹配时显示评估条。

三个模式面板 SHALL 移除本地 `showEvaluation` ref 和对应的 `watch(isGenerating)` 逻辑，改用 `store.showEvaluation` 和 `store.currentMode` 判断是否显示评估条。

### Requirement: creation store 状态扩展
creation store 新增以下状态和 actions：
- `showEvaluation` ref（boolean，默认 false）— 评估条显示状态
- `wasCancelled` ref（boolean，默认 false）— 取消标志
- `refineToken` ref（number）— 微调竞态 token
- `generatingMode` ref（CreationMode | null）— 生成时的模式记录
- `loadDraft(projectId: string)` action — 加载项目草稿
- `saveDraft()` action — 保存当前草稿到数据库（内部获取 projectId）

## REMOVED Requirements
（无）
