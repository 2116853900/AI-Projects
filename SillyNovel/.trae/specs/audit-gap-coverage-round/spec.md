# 补盲审核：错误处理/安全/性能/边界/a11y Spec

## Why

上一轮地毯式审核（`audit-round-after-tier-fixes`）覆盖了创作模块协同、ContextWeaver 与提示词、IPC 与 DB 一致性、UI 视觉交互 4 个维度，但遗漏了 5 个 equally 关键的维度。本轮通过 5 个并行子代理补盲审查，共发现约 97 个问题，其中 High 级别 19 项、Medium 59 项、Low 19 项。本 spec 聚焦 High 级别与少量关键 Medium 级别问题的修复，避免过度工程化。

## What Changes

### 错误处理与日志（3 High）
- 修复 `electron-main/ipc/db.ts` 中 6 个 list/current handler 静默吞错误问题：将 `return []`/`return null` 改为通过 withErrorHandler 抛出，让前端感知失败
- 修复 8 处 SQLite 原始英文错误消息直接透传到前端的问题：在 catch 块中通过 errorMapping 转中文
- 修复 `electron-main/services/ConfigStore.ts:210` 和 `DatabaseService.ts:161` 的英文 `throw new Error` 暴露内部类名问题

### 安全与输入校验（4 High）
- 修复 `electron-main/ipc/style.ts:417, 474` 路径遍历风险：`style:import`/`style:export` 的 `filePath` 必须校验在 `app.getPath('userData')` 或用户通过 dialog 选择的路径下
- 修复 `electron-main/ipc/settings.ts:29-36` 任意配置覆盖风险：`settings:set` 加白名单校验，禁止覆盖 `apiConfig.apiKey`/`apiConfig.endpoint` 等敏感字段（仅允许 UI 暴露的设置项）
- 修复 `electron-main/ipc/creation.ts:43` `JSON.parse(row.creation_draft_json)` 未包裹 try-catch 问题
- **不修复** CSP `unsafe-inline`（NaiveUI 等组件依赖 inline style，移除会破坏 UI）

### 边界条件与异常恢复（3 High）
- 修复 `electron-main/ipc/project.ts:64-86` `project:create` 4 条 db.execute 未包裹事务问题：volume/chapter INSERT 失败时留下孤儿 project 记录
- 优化 `src/views/writer/EditorSurface.vue:274-288` 大文本全量替换卡顿：当 `newContent.length > 50000` 时记录 warn 日志并分块更新（或退化警告用户）
- 新增崩溃恢复机制：将 `editorContent` 每 5 秒快照到 `localStorage`（独立于 30 秒 DB 自动保存），应用启动时检测崩溃标记并提示恢复

### 可访问性与 UX（4 High）
- 修复 `src/styles/tokens.css:36` `--text-tertiary: #666B75` 对比度仅 3.3:1 未达 WCAG AA 4.5:1：调整为 `#82878F`（对比度约 4.6:1）
- 修复 `src/views/SettingsView.vue` 等多文件表单 label 未通过 `for`/`id` 关联 input 问题（仅修复 SettingsView 关键表单）
- 修复 `src/views/worldbook/KeywordChips.vue:9-19` SVG `@click` 无 `role`/`tabindex`/键盘事件问题
- 修复 `src/views/writer/EditorSurface.vue:111, 116` 错误文案暴露技术术语（"根节点"、"挂载点"）问题

### 不修复项（已评估）
- **无浅色模式**：当前 UI 是有意设计的暗色风格，硬编码 `darkTheme` 是产品决策非缺陷
- **Ctrl+N 快捷键虚假承诺**：UX 优化，非阻断性问题，可在后续迭代中实现
- **N+1 查询 / SQL 无缓存**：性能优化，当前数据量未达瓶颈，避免过度工程化
- **同步文件 I/O 阻塞主进程**：低频操作（项目导入导出），影响有限
- **25+ 处前端 e.message 透传**：错误已通过 withErrorHandler 中文化，前端透传属次要问题
- **CSP unsafe-inline**：NaiveUI 依赖 inline style，移除会破坏 UI

## Impact

- **Affected specs**: `audit-round-after-tier-fixes`（前置，已完成）
- **Affected code**:
  - `electron-main/ipc/db.ts` — 6 个 list handler 错误处理
  - `electron-main/ipc/style.ts` — 路径遍历防护
  - `electron-main/ipc/settings.ts` — 配置白名单
  - `electron-main/ipc/creation.ts` — JSON.parse 容错
  - `electron-main/ipc/project.ts` — project:create 事务
  - `electron-main/services/ConfigStore.ts` — 错误消息中文化
  - `electron-main/services/DatabaseService.ts` — 错误消息中文化
  - `electron-main/services/errorMapping.ts` — 新增 SQLite 错误映射
  - `src/styles/tokens.css` — 对比度调整
  - `src/views/SettingsView.vue` — label 关联
  - `src/views/worldbook/KeywordChips.vue` — a11y
  - `src/views/writer/EditorSurface.vue` — 错误文案 + 大文本处理 + 崩溃恢复
  - `src/stores/writing.ts` — 崩溃恢复快照

## ADDED Requirements

### Requirement: 崩溃恢复机制
The system SHALL provide a crash recovery mechanism for editor content. When the application starts, if a crash marker is detected (process exit without normal unmount), the system SHALL prompt the user to restore the last 5-second snapshot from localStorage.

#### Scenario: 正常启动
- **WHEN** 应用正常启动（无崩溃标记）
- **THEN** 不显示恢复提示

#### Scenario: 崩溃后启动
- **WHEN** 应用因崩溃或强制关闭后再次启动
- **AND** localStorage 中存在 `crashRecovery:snapshot` 且内容非空
- **THEN** 弹出对话框提示"检测到上次未正常关闭，是否恢复未保存的内容？"
- **AND** 用户确认后将快照写入当前章节的 editorContent
- **AND** 用户取消则清空快照

### Requirement: IPC 配置写入白名单
The system SHALL restrict `settings:set` IPC to only allow whitelisted configuration keys. Sensitive keys like `apiConfig.apiKey`, `apiConfig.endpoint`, `apiConfig.model` SHALL NOT be writable through `settings:set`; they must go through dedicated IPC channels with their own validation.

#### Scenario: 写入白名单内的 key
- **WHEN** 渲染进程调用 `settings:set('logPath', '/new/path')`
- **THEN** 配置成功写入

#### Scenario: 写入白名单外的 key
- **WHEN** 渲染进程调用 `settings:set('apiConfig.apiKey', 'sk-xxx')`
- **THEN** 返回 `{ success: false, error: '不允许通过 settings:set 修改此配置项' }`
- **AND** 配置未被修改

### Requirement: 文件路径遍历防护
The system SHALL validate that file paths provided to `style:import` and `style:export` IPC channels are within the application's userData directory or user-selected through Electron dialog. Paths containing `..` traversal or absolute paths outside the allowed root SHALL be rejected.

#### Scenario: 合法路径
- **WHEN** `style:import` 收到 filePath = `${userData}/exports/style.json`
- **THEN** 正常读取并导入

#### Scenario: 路径遍历攻击
- **WHEN** `style:import` 收到 filePath = `/etc/passwd` 或 `../../../etc/passwd`
- **THEN** 返回 `{ success: false, error: '文件路径不在允许范围内' }`
- **AND** 文件未被读取

## MODIFIED Requirements

### Requirement: IPC 错误处理一致性
所有 IPC list/current handler 必须通过 withErrorHandler 统一捕获异常并返回 `{ success: false, error, code? }` 格式。禁止在内层 try-catch 中返回 `[]`/`null` 绕过 withErrorHandler，导致前端无法感知失败。

#### Scenario: list handler 失败
- **WHEN** `db:character:list` 因数据库错误失败
- **THEN** 返回 `{ success: false, error: '加载角色列表失败：<中文化原因>', code: 'CHARACTER_LIST_FAILED' }`
- **AND** 前端可通过 `result.success === false` 判断失败并显示错误提示

### Requirement: WCAG AA 颜色对比度
所有文本颜色 token 必须在 `--bg-base-default` 背景下达到 WCAG AA 4.5:1 对比度标准。`--text-tertiary` 从 `#666B75`（3.3:1）调整为 `#82878F`（约 4.6:1）。

#### Scenario: 三级文本可读性
- **WHEN** UI 元素使用 `--text-tertiary` 颜色
- **THEN** 在 `--bg-base-default` 背景下对比度 ≥ 4.5:1

### Requirement: project:create 事务一致性
`project:create` 必须将 projects/volumes/chapters 的 INSERT 包裹在 `db.transaction` 中，确保任一语句失败时全部回滚，避免产生孤儿记录。

#### Scenario: 创建项目时 volumes 插入失败
- **WHEN** `project:create` 执行过程中 volumes INSERT 因约束失败
- **THEN** projects INSERT 也回滚
- **AND** 返回 `{ success: false, error: '创建项目失败：...' }`
- **AND** 数据库中无孤儿 project 记录

### Requirement: 表单 label 关联
SettingsView 中所有表单 input 必须通过 `<label for="...">` 与 `<input id="...">` 关联，确保屏幕阅读器可正确识别标签。

#### Scenario: 屏幕阅读器读取表单
- **WHEN** 屏幕阅读器聚焦到 SettingsView 的 input
- **THEN** 朗读对应的 label 文本

### Requirement: 非按钮元素键盘可访问性
所有可点击的非按钮元素（如 `KeywordChips.vue` 中的 SVG）必须添加 `role="button"`、`tabindex="0"` 和 `@keydown.enter`/`@keydown.space` 事件处理。

#### Scenario: 键盘操作 SVG 按钮
- **WHEN** 用户通过 Tab 聚焦到 SVG 删除图标
- **AND** 按下 Enter 或 Space
- **THEN** 触发与点击相同的删除操作

## REMOVED Requirements

### Requirement: 无
本轮不移除任何已有需求，所有修复均为补强。

## 待办参考（Medium/Low 级别，本轮不强制实施）

以下问题在审查中发现但本轮不修复，记录供后续迭代参考：

**Medium（59 项）**：
- CSP unsafe-inline（NaiveUI 依赖）
- IPC 通道白名单
- payload schema 校验
- 文件名净化不完整
- N+1 查询（db:character:list 循环内查 character_fields/relations）
- SQL 预编译语句无缓存
- 同步文件 I/O 阻塞主进程
- 大文本字符串拼接 O(n²)
- 无虚拟滚动
- 无 LLM 缓存
- ConfigStore 无内存缓存
- deep watch 滥用
- switchChapter 丢数据
- ai:call 无法取消
- ai.cancel 失败无提示
- 无 focus trap
- 无 aria-live
- 加载反馈缺失
- 空状态缺失
- 撤销功能缺失
- 校验反馈缺失
- 必填字段无标记
- 无最小窗口尺寸
- 侧边栏不可折叠
- 文案不一致

**Low（19 项）**：
- 英文日志（30+ 处）
- updateAiTaskStatus 重复定义
- SELECT * 标识符插值
- Logger sanitize 仅匹配 sk- 前缀
- cancelGeneration 未重置 generatingMode
- 字数目标无 maxlength
- 空状态视觉不一致
- 标题层级不一致
- 快捷键不可自定义
