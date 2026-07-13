# 刚部署功能审核与修复 Spec

## Why
最近连续部署了三大批次功能（编辑器增强与系统优化 5 模块、续写功能改进、风格实验室三层风格指纹升级），需要系统性审核代码 bug、功能调用链路不合理、UI 界面不合理之处，并修复发现的问题，确保交付质量。

## What Changes
- 审核并修复三层风格指纹升级中的 bug（数据序列化、ContextWeaver 注入、风格分析解析、编辑面板交互）
- 审核并修复编辑器增强 5 模块的 bug（智能排版、项目移植包、守护式关闭确认、深度分析动态分段、字体调节）
- 审核并修复续写功能改进的 bug（角色/世界书选择、ContextWeaver 集成、ContinueContextPopover 在风格实验室的适配）
- 审核并修复 UI 界面不合理之处（布局、交互、响应式、设计令牌一致性）

## Impact
- Affected specs: editor-enhancements-and-system-optimizations、upgrade-style-lab-three-layer-fingerprints
- Affected code: 所有最近修改的文件（见审核范围）

## ADDED Requirements

### Requirement: 三层风格指纹数据流完整性
系统 SHALL 在风格卡数据的完整生命周期（DB 存储 → IPC 传输 → ContextWeaver 注入 → 编辑面板双向绑定）中正确处理 `structuralStyle` 和 `authorFingerprint` 字段，无数据丢失或序列化错误。

#### Scenario: 风格卡保存后重新加载
- **WHEN** 用户在编辑面板修改结构性子风格字段并保存，然后重新加载风格卡
- **THEN** 修改的值正确持久化到 DB 并完整回显

#### Scenario: 风格分析后三层字段完整填充
- **WHEN** LLM 返回三层完整 JSON，解析后写入风格卡
- **THEN** 三层字段均正确写入，中文键名无拼写错误，数值字段为 number 类型

### Requirement: ContextWeaver 注入顺序与内容正确
系统 SHALL 在 weaveContext 中按"作者思想指纹 → 结构性子风格 → 技术性风格指纹"顺序注入，且任一层为空时跳过不产生空消息。

#### Scenario: 部分字段为空时的容错
- **WHEN** 作者思想指纹的某些子字段为空（如"角色困境"未填写）
- **THEN** 该句跳过，不产生"是：。"这样的空内容段落

### Requirement: 续写上下文选择器正确集成
系统 SHALL 在写作编辑器和风格实验室两个入口正确显示续写上下文选择器，选择的角色/世界书正确注入到 ContextWeaver。

#### Scenario: 风格实验室 ContinueContextPopover 显示
- **WHEN** 用户进入风格实验室，source 面板渲染 ContinueContextPopover
- **THEN** 组件正确加载当前项目的角色和世界书数据，选择器可交互

### Requirement: UI 界面合理性
所有新增 UI 元素 SHALL 遵循设计令牌、响应式布局合理、交互反馈清晰。

## MODIFIED Requirements
无（本次为审核修复，不修改 spec 级需求）

## REMOVED Requirements
无

## 审核范围

### 三层风格指纹升级
- `electron-main/types/index.ts` — StructuralStyle/AuthorFingerprint 接口
- `src/stores/style.ts` — StyleCard 接口扩展
- `electron-main/db/migrations/008_add_structural_and_author_fingerprints.sql` — 迁移文件
- `electron-main/main.ts` — SQL 语句 + styleCardToRow/styleRowToCard 转换函数
- `electron-main/services/ContextWeaver.ts` — buildAuthorFingerprintSection/buildStructuralStyleSection + 注入顺序
- `electron-main/prompts/deep-style-extract.ts` — Prompt 重写
- `electron-main/services/StyleAnalyzer.ts` — 三层解析
- `electron-main/workers/distill-worker-entry.ts` — parseStyleJson 兼容
- `src/views/style-lab/StructuralStyleEditor.vue` — 新建组件
- `src/views/style-lab/AuthorFingerprintEditor.vue` — 新建组件
- `src/views/StyleLabView.vue` — 挂载新组件

### 编辑器增强 5 模块
- `src/stores/writing.ts` — formatDocument/exportProject/importProject/getPendingChangesInfo 等
- `src/views/writer/FormatPreviewPanel.vue` — 排版预览面板
- `src/views/writer/FloatingToolbar.vue` — 排版按钮 + 续写上下文入口
- `src/views/SettingsView.vue` — 导出/导入按钮
- `src/App.vue` — 关闭确认
- `src/views/writer/DeepAnalysisPanel.vue` — 预估/暂停/成果卡片
- `src/views/writer/EditorSurface.vue` — CSS 变量
- `src/views/writer/FontSettingsPopover.vue` — 字体设置
- `src/views/WriterView.vue` — Aa 快捷控件

### 续写功能改进
- `src/stores/writing.ts` — continueCharacterIds/continueWorldbookMode/continueWorldbookIds + continueWriting 改造
- `src/views/writer/ContinueContextPopover.vue` — 新建组件
- `src/views/style-lab/EditorPane.vue` — source 面板替换为 ContinueContextPopover
- `src/views/StyleLabView.vue` — handleContinue 适配
