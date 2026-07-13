# 编辑器增强与系统优化 Spec

## Why
用户需要在 SillyNovel 中获得从"能用"到"爱用"的体验升级：智能排版、项目移植、安全关闭、可控深度分析、个性化字体调节。当前项目部分后端能力已就绪但前端入口缺失（如项目导出/导入），部分功能需从零实现。

## What Changes

### 一、智能排版助手（从零实现）
- FloatingToolbar 新增"排版"按钮（图标 ¶）
- writingStore 新增 `formatDocument` action（调用 `window.silly.ai.call` 非流式，含预检查）
- writingStore 新增 `previousContent` 状态（撤销支持）
- 新建 `src/views/writer/FormatPreviewPanel.vue`：左右分栏对比、差异高亮、三个操作按钮

### 二、项目移植包（后端已就绪，补前端入口）
- writingStore 新增 `exportProject` / `importProject` / `importProjectConfirm` 函数
- SettingsView 新增"导出项目"按钮 + 导出预览清单 modal
- SettingsView 新增"导入项目"按钮 + 导入预览摘要 modal + 冲突对比对话框
- 导入成功后切换到新项目并显示横幅提示
- **复用已实现的 IPC**：`project:export`、`project:import`、`project:import-confirm`

### 三、守护式关闭确认（增强已有实现）
- writingStore 新增 `getPendingChangesInfo` getter（计算修改字符数）
- 智能感知：修改量 ≤50 字符时自动保存并放行（不弹窗）
- 大量修改时弹出 NaiveUI dialog（保存并关闭 / 放弃修改 / 继续写作）
- 键盘支持：Enter 触发"保存并关闭"，Esc 触发"继续写作"
- 路由守卫保持 `window.confirm`（守卫在组件外执行，无法用 NaiveUI dialog）

### 四、可预期的深度分析动态分段（增强已有实现）
- DeepAnalysisPanel 新增"分析前预估面板"：文本字数、预计分段数、预计耗时、预计 Token
- DeepAnalysisPanel 新增"暂停/继续"按钮（`isPaused` ref，循环中检查）
- DeepAnalysisPanel 新增"分析完成成果卡片"：角色/世界书/风格指纹数量 + 可跳转标签
- segmentText 支持传入 `maxSegmentTokens`，云端默认 24000，本地默认 6000

### 五、沉浸式编辑器字体调节（从零实现）
- EditorSurface .novel-body 使用 CSS 变量 `--editor-font-family` / `--editor-font-size` / `--editor-line-height`
- 新建 `src/views/writer/FontSettingsPopover.vue`：字号滑块 + 三个预设主题
- FloatingToolbar 新增"显示设置"齿轮按钮，弹出完整设置面板
- localStorage 持久化（键 `sillynovel-editor-preset`，防抖 200ms）
- 三个预设：经典写作（宋体 16px/1.8）、护眼模式（楷体 18px/2.0）、紧凑审阅（黑体 14px/1.5）

## Impact
- Affected code:
  - `src/views/writer/FloatingToolbar.vue`（排版按钮 + 齿轮按钮）
  - `src/views/writer/FormatPreviewPanel.vue`（新建）
  - `src/views/writer/FontSettingsPopover.vue`（新建）
  - `src/views/writer/EditorSurface.vue`（CSS 变量应用）
  - `src/views/writer/DeepAnalysisPanel.vue`（预估 + 暂停 + 成果卡片）
  - `src/views/SettingsView.vue`（导出/导入按钮）
  - `src/stores/writing.ts`（formatDocument、exportProject、importProject、previousContent、getPendingChangesInfo）
  - `src/App.vue`（关闭确认增强）
  - `electron-main/workers/distill-worker-entry.ts`（segmentText 参数化）

## ADDED Requirements

### Requirement: 智能排版预检查
系统 SHALL 在用户点击排版按钮后，先检查编辑器文本是否为空（为空则不响应），再快速扫描文本是否已有格式（超过 5 个空行或存在 Markdown 标题），若已有格式则弹出确认提示。

#### Scenario: 文本为空
- **WHEN** 编辑器文本为空且用户点击排版按钮
- **THEN** 不执行任何操作

#### Scenario: 已有格式确认
- **WHEN** 文本已有 5 个以上空行或存在 Markdown 标题且用户点击排版
- **THEN** 弹出 `message.info` 提示"文档似乎已有基本格式，仍要重新排版吗？"
- **AND** 用户确认后继续，取消则中止

### Requirement: AI 排版调用
系统 SHALL 通过 `window.silly.ai.call` 非流式调用大模型，使用指定的格式化 System Prompt，调用期间排版按钮显示加载旋转图标。

#### Scenario: 排版成功
- **WHEN** AI 排版调用返回结果
- **THEN** 打开 FormatPreviewPanel 展示对比预览
- **AND** 不直接替换编辑器内容

### Requirement: 排版预览面板
系统 SHALL 在排版结果返回后打开左右分栏对比面板，左侧原文只读，右侧排版后效果，差异高亮新增空行和标题行。

#### Scenario: 全部应用
- **WHEN** 用户点击"全部应用"
- **THEN** 用格式化文本替换编辑器内容，保存 `previousContent`，设置 `isDirty = true`，关闭面板

#### Scenario: 仅应用段落
- **WHEN** 用户点击"仅应用段落"
- **THEN** 移除 `##` 标题标记后替换编辑器内容，关闭面板

#### Scenario: 放弃
- **WHEN** 用户点击"放弃"
- **THEN** 关闭面板，原文不变

### Requirement: 项目导出预览清单
系统 SHALL 在用户点击"导出项目"后，先收集数据计算清单并弹出预览 modal，展示项目名称、字数、章节数、角色卡数、世界书条目数、风格卡数、剧场消息数、预计文件大小。

#### Scenario: 确认导出
- **WHEN** 用户点击"开始导出"
- **THEN** 调用 `project:export` IPC，弹出保存对话框，默认文件名 `${项目名称}.sillynovel`
- **AND** 打包完成后提示"导出成功"

### Requirement: 项目导入预览与冲突解决
系统 SHALL 在用户选择 .sillynovel 文件后，先读取 manifest 展示项目摘要卡片，检测 ID 冲突时显示对比信息。

#### Scenario: 作为新项目导入
- **WHEN** 用户选择"作为新项目导入"
- **THEN** 调用 `project:import-confirm` with strategy='new'，重映射所有 ID
- **AND** 导入成功后切换到新项目，显示横幅提示

#### Scenario: 覆盖已有项目
- **WHEN** 用户选择"覆盖已有项目"
- **THEN** 调用 `project:import-confirm` with strategy='overwrite'，软删除旧数据后插入
- **AND** 导入成功后切换到该项目，显示横幅提示

### Requirement: 智能关闭确认
系统 SHALL 在窗口关闭、项目切换、路由离开写作页时，计算修改量。修改量 ≤50 字符时自动保存并放行；否则弹出三选项对话框。

#### Scenario: 少量修改自动保存
- **WHEN** 修改量 ≤50 字符且无资产变动
- **THEN** 自动保存，不弹窗，允许关闭/切换

#### Scenario: 大量修改确认
- **WHEN** 修改量 >50 字符
- **THEN** 弹出对话框"保存并关闭 / 放弃修改 / 继续写作"
- **AND** Enter 触发"保存并关闭"，Esc 触发"继续写作"
- **AND** 自动聚焦"继续写作"按钮

### Requirement: 深度分析预估面板
系统 SHALL 在用户点击"开始深度分析"后，先展示预估信息（字数、分段数、耗时、Token），用户确认后正式执行。

#### Scenario: 预估展示
- **WHEN** 用户点击"开始深度分析"
- **THEN** 展示预估面板：文本总字数、预计分段数、预计耗时、预计 Token 消耗
- **AND** 用户点击"确认开始"后执行，点击"取消"退出

### Requirement: 深度分析暂停与继续
系统 SHALL 支持分析过程中暂停和继续，暂停后已发送的请求继续完成，不再发送新分段。

#### Scenario: 暂停
- **WHEN** 用户点击"暂停"按钮
- **THEN** 循环中检查 `isPaused`，停止发送后续分段，已发送请求继续完成
- **AND** 按钮文字变为"继续"

#### Scenario: 继续
- **WHEN** 用户点击"继续"按钮
- **THEN** 恢复发送后续分段

### Requirement: 深度分析成果卡片
系统 SHALL 在分析结束后展示成果卡片，包含角色、世界书、风格指纹数量，角色以标签形式展示可跳转。

#### Scenario: 成果展示
- **WHEN** 分析完成（或取消/暂停后手动结束）
- **THEN** 面板顶部显示成果卡片"本次分析发现 X 个角色、Y 个世界书条目、1 个风格指纹"
- **AND** 角色以小型标签展示姓名和核心人设，点击跳转角色工坊

### Requirement: 编辑器字体实时调节
系统 SHALL 支持通过右下角 Aa 控件和悬浮工具栏齿轮按钮调节字体、字号、行高，实时生效并持久化到 localStorage。

#### Scenario: 滑块调节字号
- **WHEN** 用户拖拽字号滑块
- **THEN** 编辑器文字大小实时变化，防抖 200ms 后写入 localStorage

#### Scenario: 预设主题切换
- **WHEN** 用户选择"经典写作"预设
- **THEN** 字体设为宋体、字号 16px、行高 1.8，立即应用并保存

#### Scenario: 刷新保持设置
- **WHEN** 应用重启
- **THEN** 读取 localStorage 恢复之前的显示设置

## MODIFIED Requirements

### Requirement: 深度分析进度展示
DeepAnalysisPanel 已有进度展示和取消按钮，现增加预估面板、暂停按钮、成果卡片。

### Requirement: 关闭确认
已有 close 事件 + check-dirty 监听，现增加智能风险感知（≤50字符自动保存）和键盘支持。

### Requirement: 分段函数
segmentText 已有实现（默认 12000），现支持传入 `maxSegmentTokens`，云端默认 24000，本地默认 6000。
