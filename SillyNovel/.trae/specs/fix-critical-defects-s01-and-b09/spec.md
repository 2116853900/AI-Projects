# 严重缺陷 S-01 与 B-09 修复 Spec

## Why

最终审核报告发现两项阻断性缺陷：
- **S-01**：`StyleListWrapper` 等组件调用 `useMessage()` 时，因 `NaiveProvider.vue` 未提供 `<n-message-provider>` 上下文而崩溃，导致风格实验室白屏，连锁影响 S-04/S-05/S-08 不可用。同时 `WorldbookView` 使用 `dialog.create` 也缺少 `<n-dialog-provider>`。
- **B-09**：世界书 store 中 `saveEntry` / `deleteEntry` / `createEntry` / `extractFromText` 调用 `loadEntries()` 时未传入当前项目 ID，导致加载所有项目的条目，造成跨项目数据污染。

## What Changes

### S-01: 补全 Naive UI 全局 Provider
- 在 `src/providers/NaiveProvider.vue` 模板中，于 `<NConfigProvider>` 内层依次用 `<NMessageProvider>` 和 `<NDialogProvider>` 包裹 `<slot />`。
- 保留现有 `themeOverrides` 与 `cssVar` 逻辑不变。

### B-09: 世界书 loadEntries 默认绑定当前项目
- 修改 `src/stores/worldbook.ts` 中 `loadEntries(projectId?: string)`：
  - 当 `projectId` 未传或为空字符串时，惰性解析 `useWritingStore().currentProjectId` 作为默认值。
  - 若最终 projectId 仍为空，记录错误日志并返回空数组（绝不加载全量）。
- 保持 `createEntry` / `saveEntry` / `deleteEntry` / `extractFromText` 调用 `loadEntries()` 时不显式传参也能自动绑定当前项目的语义。
- 同时校验 IPC `db:worldbook:list` handler 确实按 `projectId` 过滤（若未过滤则补上 `WHERE project_id = ?`）。

## Impact

- Affected code:
  - `src/providers/NaiveProvider.vue` — 新增两个 Provider 包裹层。
  - `src/stores/worldbook.ts` — `loadEntries` 默认值逻辑。
  - `electron-main/main.ts`（如需）— `db:worldbook:list` handler 按项目过滤（仅当当前未过滤时）。
- Affected specs: 无冲突；`fix-audit-blocking-issues` 已完成且为不同问题集。

## ADDED Requirements

### Requirement: Naive UI 全局上下文可用
The system SHALL wrap the application root with `<n-message-provider>` and `<n-dialog-provider>` so that `useMessage()` and `useDialog()` work in any descendant component.

#### Scenario: 进入风格实验室
- **WHEN** 用户切换到风格实验室页面
- **THEN** `StyleListWrapper` 调用 `useMessage()` 不抛出 `No outer <n-message-provider>` 错误
- **AND** 风格卡列表正常渲染，无白屏

#### Scenario: 世界书提取对话框
- **WHEN** 在世界书房点击"从文本提取"
- **THEN** `dialog.create` 正常弹出，无 `No outer <n-dialog-provider>` 错误

### Requirement: 世界书条目按项目隔离
The system SHALL scope worldbook entry loading to the currently active project, never returning entries from other projects.

#### Scenario: 切换项目后查看世界书
- **WHEN** 用户从项目 A 切换到项目 B 并进入世界书房
- **THEN** 列表只显示项目 B 的条目，不出现项目 A 的条目

#### Scenario: 增删改后刷新列表
- **WHEN** 在项目 B 中创建/编辑/删除条目后触发 `loadEntries()`
- **THEN** 刷新后的列表仍只包含项目 B 的条目

#### Scenario: 无活跃项目时防护
- **WHEN** `currentProjectId` 为空时调用 `loadEntries()`
- **THEN** 记录错误日志并返回空数组，绝不加载全量条目
