# 风格实验室 UI 统一与全局动画打磨 Spec

## Why

运行时测试与视觉走查发现三个层面的体验问题：
1. **模型选择收尾**：设置页已提供 deepseek-v4-flash / deepseek-v4-pro 两个云端模型，但需确保所有调用入口不再出现模型选择器，且默认模型回退完整。
2. **风格实验室左侧视觉割裂**："结构性子风格"、"作者思想指纹"两个折叠面板的配色、间距、字号与上方"句式节奏/结尾规则"等指纹编辑区不一致，看起来像临时组件。
3. **文本展示框默认遮挡**：指纹编辑区与深层分析结果中的文本框使用固定 rows=2，长文本必须手动拉伸才能看全，违背"默认展示完整内容"原则。
4. **动画细腻度不足**：面板折叠、按钮悬停、卡片出现、滚动条显隐等过渡略显生硬，需要统一缓动曲线和时长，让软件从"能用"变"好用"。

## What Changes

### 模型选择收尾
- 在设置页 `SettingsView.vue` 中确认云端模型下拉仅含 deepseek-v4-flash / deepseek-v4-pro。
- 删除蒸馏页 `DistillStrip.vue` 的模型选择器遗留代码与 `AbortController`（因已无原生 DOM 事件需要清理）。
- 删除 `character.ts` 中已废弃的 `selectedModel` 透传分支，确保编译无死代码警告。

### 风格实验室左侧视觉统一
- 将 `StructuralStyleEditor.vue` 与 `AuthorFingerprintEditor.vue` 的折叠头部、分组标题、字段标签、输入框样式与 `StyleLabView.vue` 的 `.fingerprint-section` 统一：
  - 背景：沿用 `--bg-base-default`
  - 分组标题：使用 `.fingerprint-label` 的样式语义（字号/颜色/字重）
  - 输入框：统一为 `.fingerprint-textarea` 的圆角/背景/边框/聚焦态
  - 折叠箭头：增加 0.2s ease 旋转动画，展开时旋转 90°
  - 字段行间距：与 `fingerprint-field` 保持一致

### 文本展示框完整显示
- 所有风格实验室内的 `<textarea>`（`analyze-textarea`、`fingerprint-textarea`、子风格输入框）改为 auto-resize：
  - 默认高度自动适应内容，无遮挡
  - 保留用户手动拖拽调整的能力（`resize: vertical`）
  - 最小高度保留原设计 2 行高度，最大高度限制在 40vh 以内，避免过长

### 全局动画细腻度优化
- 统一使用 `--duration-fast`（快速 150ms）、`--duration-normal`（常规 250ms）、`--ease-out` / `--ease-in-out` 变量。
- 重点优化以下动画：
  - `details[open]` 展开/收起：使用 grid-template-rows / max-height 过渡，而非瞬间展开
  - 按钮悬停：background + transform 同步过渡，增加 `translateY(-1px)` 微抬升
  - 输入框聚焦：border-color + box-shadow 双重过渡
  - 卡片/列表项出现：增加 staggered fade + translateY 入场
  - Rail 标签显隐：opacity + transform 平滑过渡
  - 滚动条 thumb：hover 时 0.2s 淡入
- 检查所有组件的 `transition` 属性，确保时长/缓动统一，避免出现 0s、linear、all 0.3s 等粗糙写法。

## Impact

- Affected specs:
  - 设置页模型配置
  - 风格实验室视觉规范
  - 全局动画规范
- Affected code:
  - `src/views/SettingsView.vue`
  - `src/views/characters/DistillStrip.vue`
  - `src/stores/character.ts`
  - `src/views/StyleLabView.vue`
  - `src/views/style-lab/StructuralStyleEditor.vue`
  - `src/views/style-lab/AuthorFingerprintEditor.vue`
  - `src/views/style-lab/ControlsWrapper.vue`
  - `src/components/AppRail.vue`
  - 全局 `tokens.css` 中的 `--duration-*` / `--ease-*` 变量定义（不修改数值，仅用于统一引用）

## ADDED Requirements

### Requirement: 风格实验室子风格视觉统一
The system SHALL render "结构性子风格" and "作者思想指纹" panels using the same visual tokens (background, typography, spacing, border-radius, focus state) as the "风格指纹" panel directly above them.

#### Scenario: User opens Style Lab
- **WHEN** the user navigates to the style lab and expands the structural/author panels
- **THEN** the panels look visually cohesive with the rest of the left sidebar

### Requirement: 文本框默认完整显示
The system SHALL auto-resize textareas in the style lab so that all text is visible by default, while still allowing manual resize.

#### Scenario: Long text in fingerprint textarea
- **WHEN** a fingerprint textarea contains more than 2 lines of text
- **THEN** the textarea height expands to fit the content without requiring user interaction

### Requirement: 全局动画细腻
The system SHALL use consistent duration and easing tokens for all transitions, avoiding instant state changes and linear/rough timing functions.

#### Scenario: User expands a collapsible section
- **WHEN** the user clicks a details/summary element
- **THEN** the body expands smoothly over ~250ms with ease-out easing

## MODIFIED Requirements

### Requirement: 模型全局统一设置
The model selection is now global and only configurable from Settings. Distillation and other feature pages SHALL NOT expose a separate model selector.

**Reason for modification**: Previously the distillation page had its own model dropdown, which conflicted with the global setting and caused confusion.

## REMOVED Requirements

### Requirement: 蒸馏页独立模型选择器
**Reason**: The user requires the model to be configured only in Settings globally.
**Migration**: Users configure the model once in Settings; all features use that model.
