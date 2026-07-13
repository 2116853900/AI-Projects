# 字号/排版/深度分析紧急 Bug 修复 Spec

## Why

用户报告 4 个影响核心写作流程的紧急 Bug：
1. 字号切换功能无法使用自定义值，只能选预设
2. 排版功能将 3.6 万字文章截断为 3000 字，数据丢失
3. 排版预览面板有乱码（文字重叠）
4. 深度分析只能识别风格，识别不出角色和世界书

## What Changes

### 1. 字号切换修复
- 为字号滑块增加数字输入框，允许精确输入字号（10-48px）
- 扩大字号范围（12-24px → 10-48px）
- 修复 NaiveProvider 主题同步竞态问题，确保 NaiveUI 组件（NSlider/NSelect/NRadio）跟随主色调

### 2. 排版功能数据丢失修复
- **BREAKING**：删除排版预览面板（FormatPreviewPanel.vue）及其相关 store 状态
- 排版前校验文本长度，超过阈值（6000 字）时拒绝并提示用户分段排版
- 排版 LLM 调用 max_tokens 提升至 8192
- 排版结果长度校验：若返回文本长度 < 原文长度 × 0.7，弹窗警告截断风险
- 排版后直接应用结果（因预览面板已删除），但保留撤销能力（previousContent + Ctrl+Z 提示）

### 3. 排版预览面板删除
- 删除 `FormatPreviewPanel.vue` 组件
- 删除 `writing.ts` 中的 `formattingResult` 状态和 `clearFormattingResult` 方法
- 排版按钮点击后直接执行排版 → 校验 → 应用，不再弹出预览
- 保留 `previousContent` 用于撤销

### 4. 深度分析识别不全修复
- 前端 `Promise.allSettled` 结果改为显式提示部分失败（不再静默吞错）
- `executeDistill` 中 `maxTokens` 按 mode 动态设置：character/worldbuilding 用 16384，style 保持 8192
- character/worldbuilding 解析增加类似 style 的段间回退机制
- 前端 `runDistillMode` 失败时收集错误信息，最终汇总提示用户哪些模式失败

## Impact

- Affected code:
  - `src/views/writer/FontSettingsPopover.vue` — 字号 UI
  - `src/providers/NaiveProvider.vue` — 主题同步
  - `src/stores/writing.ts` — 排版逻辑、formattingResult 状态
  - `src/views/writer/FloatingToolbar.vue` — 排版按钮、字号入口
  - `src/views/writer/FormatPreviewPanel.vue` — 删除
  - `src/views/writer/DeepAnalysisPanel.vue` — 深度分析前端
  - `electron-main/main.ts` — executeDistill maxTokens
  - `electron-main/workers/distill-worker-entry.ts` — 解析容错
  - `electron-main/services/LLMService.ts` — max_tokens 默认值

## ADDED Requirements

### Requirement: 字号精确输入
系统 SHALL 提供数字输入框，允许用户精确输入字号值（10-48px 范围），并与滑块联动。

#### Scenario: 用户输入自定义字号
- **WHEN** 用户在字号输入框输入 20
- **THEN** 滑块同步移动到 20，编辑器字体立即变为 20px

### Requirement: 排版长度校验
系统 SHALL 在排版前校验文本长度，超过 6000 字时拒绝并提示用户分段排版。

#### Scenario: 排版超长文本
- **WHEN** 用户对 3.6 万字的文本执行排版
- **THEN** 系统弹出警告"文本过长（36000 字），排版功能支持的最大长度为 6000 字，请分段排版"，不执行 LLM 调用

### Requirement: 排版截断检测
系统 SHALL 在排版返回后校验结果长度，若返回文本长度 < 原文 × 0.7，弹窗警告截断风险。

#### Scenario: 排版结果被截断
- **WHEN** LLM 返回的排版结果长度仅为原文的 10%
- **THEN** 系统弹出警告"AI 返回内容可能被截断（原文 36000 字，结果 3000 字），是否仍要应用？"

### Requirement: 深度分析部分失败提示
系统 SHALL 在深度分析部分模式失败时，显式提示用户哪些模式成功、哪些失败。

#### Scenario: 角色和世界书提取失败，风格成功
- **WHEN** 深度分析 'all' 模式下 character 和 worldbuilding 失败、style 成功
- **THEN** UI 显示风格结果，同时弹出警告"角色提取失败：xxx；世界书提取失败：xxx"，不显示"深度分析完成"的成功提示

## MODIFIED Requirements

### Requirement: 排版功能
排版功能 SHALL 直接应用排版结果（不再有预览面板），并在应用前进行长度校验。排版前若文本超过 6000 字则拒绝执行。

### Requirement: 深度分析 maxTokens
`executeDistill` SHALL 按 mode 动态设置 maxTokens：character/worldbuilding 模式使用 16384，style 模式使用 8192。

## REMOVED Requirements

### Requirement: 排版预览面板
**Reason**: 预览面板存在文字重叠乱码问题，且排版后直接应用更符合用户直觉
**Migration**: 排版按钮点击后直接执行排版 → 校验 → 应用，保留 previousContent 供撤销
