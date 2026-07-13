# SillyNovel UI 设计合理性与视觉一致性审核 Spec

## Why
前期 UI 开发累积了严重的视觉一致性问题：5 个不存在的 token 引用导致样式失效、5 套按钮/4 套表单/3 套弹窗实现互不一致、SettingsView 通过 document.createElement 绕开 scoped CSS 与 token 系统、166 处硬编码间距与 92 处硬编码字号大面积违反 token 约束、2 个死代码组件残留。这些问题导致 UI 视觉割裂、2K 适配失效、维护成本高企。

## What Changes
- **修复不存在 token 引用**（7 处）：`--bg-error` / `--text-on-brand` / `--text-danger` / `--bg-brand-secondary` / `--text-primary` 替换为正确的 token
- **删除死代码组件**：`TitlebarNav.vue` 和 `TitlebarWinControls.vue`（0 处引用）
- **统一按钮实现**：收敛 5 套按钮为统一的 CSS 类方案（btn-primary / btn-ghost / btn-danger），所有视图复用
- **统一表单元素**：收敛 4 套 input/textarea 实现为统一的 CSS 类方案
- **统一弹窗实现**：dialog.create 中的内联样式字符串提取为 CSS 类，消除重复
- **SettingsView 回收站面板声明式重构**：从 document.createElement 改为 Vue 声明式渲染
- **硬编码值批量清理**：高优先级清理 WorldbookView / TheaterView / SettingsView 三个重灾区的硬编码间距/字号/圆角/过渡动画
- **hover/focus/active 状态统一**：应用已定义但未使用的 `--input-focus-shadow` / `--button-hover-lift` / `--card-hover-lift` token
- **2K 适配完善**：补充间距/图标/圆角的 2K 缩放
- **滚动条宽度统一**：消除 4px/6px 混用
- **空状态/加载状态统一**：提取为共享 CSS 类

## Impact
- Affected specs: `consolidate-and-polish-ui`（前置 UI 整合，本次在其基础上继续深入）、`polish-2k-ui-and-worldbook-extraction`（2K 适配完善）、`polish-stylelab-ui-and-animations`（风格实验室 UI）
- Affected code:
  - `src/styles/tokens.css`（补充缺失 token 别名、2K 间距缩放）
  - `src/views/SettingsView.vue`（回收站声明式重构、token 修复、硬编码清理）
  - `src/views/WorldbookView.vue`（硬编码清理、滚动条统一、信息密度优化）
  - `src/views/TheaterView.vue`（dialog.create 内联样式提取、硬编码清理）
  - `src/views/CharacterWorkshop.vue`（token 修复、布局硬编码清理）
  - `src/views/WriterView.vue`（过渡动画 token 化）
  - `src/views/StyleLabView.vue`（textarea 类合并）
  - `src/components/AppRail.vue`（token 修复、字号 token 化）
  - `src/components/AppStatusBar.vue`（加载状态统一）
  - `src/views/worldbook/TitlebarNav.vue`（**删除**）
  - `src/views/worldbook/TitlebarWinControls.vue`（**删除**）
  - 新增：`src/styles/ui-components.css`（共享按钮/表单/空状态/加载状态 CSS 类）

## ADDED Requirements

### Requirement: 不存在 token 引用修复
系统 SHALL 将所有引用不存在 token 的 CSS 声明替换为正确的 token 引用，确保样式实际生效。

#### Scenario: AppRail error 背景修复
- **WHEN** AppRail.vue 第 266 行使用 `var(--bg-error)`
- **THEN** 替换为 `var(--status-error-default)`

#### Scenario: SettingsView 多处无效 token 修复
- **WHEN** SettingsView.vue 使用 `var(--text-on-brand)` / `var(--text-danger)` / `var(--bg-brand-secondary)`
- **THEN** 分别替换为 `var(--text-onbrand)` / `var(--status-error-default)` / `var(--bg-brand-hover)`

#### Scenario: CharacterWorkshop 无效 token 修复
- **WHEN** CharacterWorkshop.vue 第 360 行使用 `var(--text-primary)`
- **THEN** 替换为 `var(--text-default)`

### Requirement: 死代码组件清理
系统 SHALL 删除从未被引用的孤立组件文件，减少代码维护负担。

#### Scenario: TitlebarNav 删除
- **WHEN** 确认 TitlebarNav.vue 在全项目 0 处引用
- **THEN** 删除该文件

#### Scenario: TitlebarWinControls 删除
- **WHEN** 确认 TitlebarWinControls.vue 在全项目 0 处引用
- **THEN** 删除该文件

### Requirement: 共享 UI 组件 CSS 类库
系统 SHALL 在 `src/styles/ui-components.css` 中定义统一的按钮/表单/空状态/加载状态 CSS 类，所有视图复用，消除多套实现。

#### Scenario: 统一按钮类
- **WHEN** 任何视图需要主按钮/幽灵按钮/危险按钮
- **THEN** 使用 `.ui-btn-primary` / `.ui-btn-ghost` / `.ui-btn-danger` 类
- **AND** 这些类使用设计 token（`--bg-brand` / `--text-onbrand` / `--radius-*` / `--spacer-*`）
- **AND** 应用 `--button-hover-lift` hover 效果

#### Scenario: 统一表单元素类
- **WHEN** 任何视图需要文本输入框/文本域/下拉选择
- **THEN** 使用 `.ui-input` / `.ui-textarea` / `.ui-select` 类
- **AND** focus 状态应用 `--input-focus-shadow`

#### Scenario: 统一空状态类
- **WHEN** 任何视图需要显示空状态提示
- **THEN** 使用 `.ui-empty-state` 类
- **AND** 使用 `--text-tertiary` 颜色和 `--body-sm-font-size` 字号

### Requirement: SettingsView 回收站声明式重构
系统 SHALL 将 SettingsView.vue 中通过 document.createElement 动态构建的回收站面板改为 Vue 声明式渲染（v-if + template），消除 DOM 注入。

#### Scenario: 回收站面板声明式渲染
- **WHEN** 用户访问设置页回收站
- **THEN** 回收站面板通过 `<template v-if="showTrash">` 渲染
- **AND** 不再使用 document.createElement
- **AND** 所有样式通过 scoped CSS + token 实现

### Requirement: 弹窗内联样式提取
系统 SHALL 将 TheaterView/CharacterWorkshop/WorldbookView 中 dialog.create 的内联样式字符串提取为 scoped CSS 类，消除重复。

#### Scenario: dialog.create 样式类化
- **WHEN** dialog.create 的 h() 渲染使用内联 style 字符串
- **THEN** 提取为 CSS 类（如 `.dialog-item` / `.dialog-item-label`）
- **AND** 同一对话框内的重复样式字符串消除

### Requirement: hover/focus/active 状态统一
系统 SHALL 将已定义但未使用的 `--input-focus-shadow` / `--button-hover-lift` / `--card-hover-lift` token 应用到对应元素，统一交互状态视觉语言。

#### Scenario: 输入框 focus 状态
- **WHEN** 任何 .ui-input / .ui-textarea / .ui-select 获得焦点
- **THEN** 应用 `box-shadow: var(--input-focus-shadow)`

#### Scenario: 按钮 hover lift
- **WHEN** 任何 .ui-btn-primary / .ui-btn-ghost 悬停
- **THEN** 应用 `transform: translateY(var(--button-hover-lift))`

### Requirement: 2K 适配完善
系统 SHALL 在 tokens.css 的 2K 媒体查询中补充间距/图标/圆角的缩放规则，确保 2K 屏幕下视觉比例协调。

#### Scenario: 2K 间距缩放
- **WHEN** 屏幕满足 min-width: 1920px and min-resolution: 1.5dppx
- **THEN** `--spacer-*` 值按比例放大（2→3, 4→6, 6→8, 8→10, 10→12, 12→16, 16→20, 20→24, 24→32）
- **AND** 图标尺寸 `--size-icon-*` 按比例放大

### Requirement: 滚动条宽度统一
系统 SHALL 消除 WorldbookView 中 4px/6px 滚动条宽度混用，统一使用 `--width-scrollbar` token。

#### Scenario: WorldbookView 滚动条统一
- **WHEN** WorldbookView 的 .left-tree / .scrollable / .right-body 滚动条
- **THEN** 宽度统一为 `var(--width-scrollbar)`（6px）

## MODIFIED Requirements

### Requirement: 硬编码值批量清理
系统 SHALL 清理 WorldbookView / TheaterView / SettingsView / CharacterWorkshop / WriterView 五个视图中的硬编码间距/字号/圆角/过渡动画，替换为对应的设计 token。

#### Scenario: 硬编码间距 token 化
- **WHEN** CSS 声明使用 `padding: 8px` / `margin: 16px` / `gap: 12px` 等硬编码值
- **THEN** 替换为 `var(--spacer-8)` / `var(--spacer-16)` / `var(--spacer-12)` 等对应 token

#### Scenario: 硬编码字号 token 化
- **WHEN** CSS 声明使用 `font-size: 12px` / `font-size: 14px` 等硬编码值
- **THEN** 替换为 `var(--body-md-font-size)` / `var(--body-base-font-size)` 等对应 token

#### Scenario: 硬编码圆角 token 化
- **WHEN** CSS 声明使用 `border-radius: 4px` 等硬编码值
- **THEN** 替换为 `var(--radius-4)` token

#### Scenario: 硬编码过渡动画 token 化
- **WHEN** CSS 声明使用 `transition: ... 0.25s ease` 等硬编码值
- **THEN** 替换为 `transition: ... var(--duration-normal) var(--ease-out)`

## REMOVED Requirements
无
