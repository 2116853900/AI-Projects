# UI 2K 适配与世界书提取风格统一 Spec

## Why

在高分辨率（2K/1440p）显示器上，当前基于 10–13px 的字体字号显得过小，影响长时间创作阅读；部分页面顶部标题栏使用了与整体暗色主题不一致的浅色背景，造成视觉割裂；世界书“从文本提取”功能目前使用内联样式的 Naive UI 对话框，风格与主界面设计令牌体系不符。本 Spec 针对这三类问题统一修复，确保视觉一致性与可用性。

## 约束

- 所有新增或修改样式必须使用 `tokens.css` 中的设计令牌变量，禁止硬编码颜色值。
- 禁止改动排版布局、各框大小、范围边界（仅调整字号与颜色）。
- 2K 分辨率下的字号调整以“整体放大一级”为原则，不破坏现有组件比例。
- 世界书提取对话框必须复用项目既有组件风格（暗色面板、品牌色主按钮、细边框、统一圆角）。

## What Changes

### UI 修复 1: 2K 分辨率字号适配
- 在 `tokens.css` 中为高分辨率屏幕新增一套放大的字号变量，通过 `@media (min-width: 1920px) and (min-resolution: 1.5dppx)` 覆盖原变量。
- 调整覆盖范围：
  - `--body-xs-font-size`: 10px → 11px
  - `--body-sm-font-size`: 11px → 12px
  - `--body-md-font-size`: 12px → 13px
  - `--body-base-font-size`: 13px → 14px
  - `--heading-3xs-font-size`: 11px → 12px
  - `--heading-2xs-font-size`: 12px → 13px
  - `--heading-xs-font-size`: 13px → 14px
  - `--heading-sm-font-size`: 16px → 18px
  - `--heading-md-font-size`: 20px → 22px
  - `--heading-lg-font-size`: 22px → 24px
  - `--heading-xl-font-size`: 24px → 26px
  - `--heading-2xl-font-size`: 28px → 30px
  - `--heading-3xl-font-size`: 32px → 34px
- 保持行高与字重不变，仅调整字号。

### UI 修复 2: 去除顶部不一致的浅色标题栏
- `AppTitlebar.vue` 中 `.app-titlebar.variant-style-lab` 的 `background: var(--bg-base-secondary)` 改为 `background: var(--bg-base-default)`，与其他页面统一。
- 检查 `AppTitlebar.vue` 所有 variant，确保没有其他偏离 `--bg-base-default` 的标题栏背景。

### UI 修复 3: 世界书提取对话框风格统一
- 将 `WorldbookView.vue` 中 `onExtractFromText` 和 `showExtractPreviewDialog` 的内联 `dialog.create` 样式替换为使用设计令牌变量的 class 样式。
- 提取输入对话框：
  - 文本域使用项目统一的 `.deep-wb-textarea` 风格变量。
  - 标题、提示文字颜色使用 `var(--text-default)` / `var(--text-secondary)`。
  - 主按钮使用品牌色变量。
- 提取结果预览对话框：
  - 将 `h(...)` 内联 style 字符串替换为具名 CSS class。
  - 复用已有卡片样式语义：边框 `var(--border-neutral-l1)`、悬停 `var(--bg-overlay-l2)`、标题 `var(--text-default)`、次级信息 `var(--text-secondary)` / `var(--text-tertiary)`。
  - 复选框样式保持原生，但容器 padding/gap 使用 spacer 令牌。
  - 对话框最大高度、滚动条使用项目统一的 `.scrollable` 变量。
- 删除所有在 `WorldbookView.vue` 中内联硬编码的 `font-size`、`color`、`border`、`background` 字符串。

## Impact

- Affected code:
  - `src/styles/tokens.css` — 新增 2K 媒体查询字号覆盖。
  - `src/components/AppTitlebar.vue` — 统一标题栏背景色。
  - `src/views/WorldbookView.vue` — 提取输入与预览对话框样式改用设计令牌。
- Affected specs: 无既有 spec 冲突。

## ADDED Requirements

### Requirement: 2K 分辨率字号适配
The system SHALL increase base font sizes by one step when running on 2K/1440p or higher resolution displays, without changing line heights or font weights.

#### Scenario: 2K 屏幕下打开应用
- **WHEN** 应用在 2K 分辨率显示器上运行
- **THEN** 所有使用 `--body-*` 和 `--heading-*` 令号的文字比 1080p 下大一号，且布局不错乱

### Requirement: 标题栏背景统一
The system SHALL use `--bg-base-default` for all `AppTitlebar` variants.

#### Scenario: 切换到风格实验室
- **WHEN** 用户切换到风格实验室页面
- **THEN** 顶部标题栏背景与写作编辑器、角色工坊等页面一致，无浅色块

### Requirement: 世界书提取对话框风格统一
The system SHALL render the worldbook extraction input and preview dialogs using only design-token-based CSS classes.

#### Scenario: 打开“从文本提取”对话框
- **WHEN** 用户点击“从文本提取”按钮
- **THEN** 弹出的对话框颜色、边框、圆角、字体与主界面风格一致，无内联硬编码样式

#### Scenario: 预览提取结果
- **WHEN** 提取完成后弹出结果预览
- **THEN** 条目卡片使用统一边框与悬停色，文字层级使用 `--text-default` / `--text-secondary` / `--text-tertiary`
