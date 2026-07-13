# SillyNovel 后端技术实施方案 Spec

## Why

UI 前端已 100% 通过像素级验收，进入后端集成阶段。当前前端使用静态 mock 数据、无 Pinia、无 Electron 主进程、无 IPC、无数据库。后续编程智能体需要一份零歧义、可直接转化为代码的《SillyNovel 后端技术实施方案》，作为唯一权威依据，避免实现期临时决策导致与 UI 红线、研发纲要冲突。

本 spec 描述该方案文档必须满足的内容、深度与一致性约束。

## What Changes

- **新增** `c:\Users\heor\Documents\AI\SillyNovel\后端技术实施方案.md` — 唯一交付物
- 方案必须**只描述设计**（函数签名、IPC 频道表、SQL 字段、Pinia 结构、流程步骤），**不写具体实现代码**
- 方案中所有命名必须与现有 UI 代码、研发纲要完全一致
- 方案不得要求修改任何已验收的 Vue 组件 `<template>` / `<style scoped>`
- 方案须覆盖研发纲要 §7 阶段 0–7 全部技术单元
- **BREAKING** 无（纯文档产出，不影响现有代码）

## Impact

- 受影响资产：
  - `c:\Users\heor\Documents\AI\SillyNovel\UI\ui完成总结与后端衔接文档.md`（页面/组件/IPC 建议来源）
  - `c:\Users\heor\Documents\AI\SillyNovel\UI\SillyNovel核心研发纲要（最终版）.md`（数据结构、禁止行为、编织器逻辑、去 AI 味引擎、SQL、IPC 速查表来源）
  - `c:\Users\heor\Documents\AI\SillyNovel\src\**`（实际 Vue 组件结构核对来源）
- 受影响代码：暂无（方案产出后才进入实现）
- 后续衔接：方案经用户确认后，编程智能体严格按方案分阶段实现

## ADDED Requirements

### Requirement: 现有 UI 代码理解总结

方案 §1 必须基于实际代码核对，列出：

- 6 个路由（`/writer` `/characters` `/worldbook` `/style-lab` `/theater` `/settings`）对应的视图文件路径与核心交互元素
- 跨页面复用组件（`src/components/` 15 个）与页面级子组件的 props/emits 占位情况：哪些已预留、哪些仍是纯静态
- 每个页面的待绑定交互点清单（按钮、表单、输入、拖拽、右键菜单），每项注明所在组件文件路径与建议 IPC 频道
- 顶级 `App.vue` Grid 布局确认（40px / 1fr / 24px × 60px / 1fr），AppTitlebar variant 切换、AppStatusBar variant 与 items/progress 来源

#### Scenario: 完整核对
- **WHEN** 审查方案 §1
- **THEN** 每个页面交互点均能映射到具体 `.vue` 文件路径，且与 `ui完成总结与后端衔接文档.md` §3 一致或对其遗漏处有补充

---

### Requirement: 技术栈与架构确认

方案 §2 必须明确：

- 最终技术栈：Electron ^31 + Vue 3.5 + Naive UI 2.40 + better-sqlite3 ^11 + electron-store ^10 + Pinia ^2.3 + milkdown（编辑器）+ vite-plugin-electron + electron-builder ^24
- 主进程职责：窗口管理、IPC、LLM fetch、文件系统、SQLite、日志
- 渲染进程职责：UI、用户交互、Pinia 状态、通过 preload 暴露的 API 通信
- preload 脚本：`contextBridge.exposeInMainWorld` + `contextIsolation: true` + `nodeIntegration: false` + CSP `connect-src 'self' ipc:`
- 完整数据流向（用户操作 → Vue 方法 → Pinia action → `ipcRenderer.invoke` → `ipcMain.handle` → 返回 → Pinia → UI）
- 流式数据路径（主进程 SSE 解析 → `event.sender.send('ai:stream-chunk', chunk)` → 渲染进程监听 → 逐 token 追加）

#### Scenario: 边界清晰
- **WHEN** 审查方案 §2
- **THEN** 主进程与渲染进程职责无重叠，渲染进程不得直接 `fetch` LLM API（与研发纲要 §2.3 R-01 一致）

---

### Requirement: 数据结构与接口定义细化

方案 §3 必须包含 4 个子节，每个接口/表/频道均为完整代码块或表格，不允许省略：

#### §3.1 TypeScript 接口

- 覆盖研发纲要 §3 全部接口：`Project` / `Volume` / `Chapter` / `CharacterCard` / `CharacterFieldGroup` / `Dialogue` / `CharacterRelation` / `WorldbookEntry` / `InjectStat` / `WorldbookGroup` / `SceneContext` / `ContextWeaverInput` / `ContextWeaverOutput` / `ChatMessage` / `StyleRole` / `StyleConfig` / `GenerationResult` / `GenerationBranch` / `AiTask`
- 每个字段必须标注类型、可选标记、默认值建议
- 必须明确 `CharacterFieldGroup.dialogues` 的数组结构、`StyleConfig` 各数值字段范围、`isStyleCard` 等歧义字段

#### §3.2 数据库表结构 SQL

- 完整 `CREATE TABLE` 语句，覆盖：`projects` / `volumes` / `chapters` / `characters` / `character_fields` / `character_relations` / `worldbook_entries` / `worldbook_inject_stats` / `style_roles` / `generation_results` / `chat_messages` / `ai_tasks`
- 包含字段类型、默认值、主键、外键、CHECK 约束
- 索引：`idx_characters_project_id` / `idx_worldbook_entries_project_id` / `idx_worldbook_entries_priority` / `idx_chapters_volume_id` / `idx_chat_messages_chapter_id` 等全部列出
- 与研发纲要 §9.4 完全一致，不得新增/删除字段

#### §3.3 IPC 通信协议完整定义

- 用表格列出全部 IPC 频道，列含：频道名、模式（invoke / send-on）、方向、请求参数类型、响应类型、用途
- 必须覆盖：`api:call` / `api:stream-chunk` / `api:stream-done` / `ai:progress` / `ai:error` / `ai:cancel` / `settings:get` / `settings:set` / `file:read` / `file:write` / `file:save-as` / `dialog:open-file` / `dialog:save-file` / `db:*`（character/worldbook/project/style/chapter/chat-history CRUD） / `window:minimize|maximize|close` / `log:write` / `log:export` / `search:open|query` / `error-report:export` / `worldbook:triggered`
- 频道命名必须与研发纲要 §9.3、UI 衔接文档 §6.1 一致；冲突时以研发纲要为准

#### §3.4 Pinia Store 结构

- 为以下 Store 写出 state / getters / actions 草稿：`useProjectStore` / `useCharacterStore` / `useWorldbookStore` / `useWritingStore` / `useTheaterStore` / `useSettingsStore` / `useUIStore` / `useAiStore`
- 每个 action 描述逻辑流程（如 `saveCharacter` → IPC `db:character-save` → 触发世界书 upsert → 更新本地列表）
- Store 字段名必须与 UI 衔接文档 §5 对齐

#### Scenario: 零歧义
- **WHEN** 编程智能体读取方案 §3
- **THEN** 可直接复制接口/SQL/IPC 表到代码文件，无需二次设计

---

### Requirement: 核心模块实现方案

方案 §4 必须按研发纲要 §7 阶段 0–7 展开，每阶段细化到函数签名、参数类型、返回类型、流程步骤级：

#### §4.1 阶段 0：Electron 集成增强

- vite-plugin-electron 集成配置（main/preload 入口路径）
- `main.ts` 主进程结构：窗口创建、`ipcMain.handle` 注册、数据库初始化、日志启动
- 日志系统：`logger.info/warn/error/debug` 签名、文件路径 `app.getPath('userData')/logs/YYYY-MM-DD.log`、按日切割、单文件 10MB 上限、格式 `[HH:mm:ss.SSS][LEVEL][module] message\nstack`
- `preload.ts` 完整 API 暴露清单（`contextBridge.exposeInMainWorld('silly', {...})`），每个方法映射到 `ipcRenderer.invoke` 或 `ipcRenderer.on`
- 数据库迁移脚本位置与回滚策略（与研发纲要 §4.3 D-04 一致）

#### §4.2 阶段 1：API 代理与上下文编织引擎

- `LLMService.callLLM` 完整签名：
  `async function callLLM(messages: ChatMessage[], config: ApiConfig, streamCallback?: (chunk: string) => void, abortSignal?: AbortSignal): Promise<string>`
- 默认端点 `https://api.deepseek.com/v1`、默认模型 `deepseek-chat`、超时 30s（`AbortSignal.timeout(30000)`）
- 错误映射表：401→密钥无效、429→限流自动重试（Retry-After）、超时→网络超时、其他→未知错误
- `Semaphore` 类实现并发控制（最大并发 6，蒸馏场景 4）
- `ContextWeaver` 纯函数：输入/输出类型、system 与 user 拼接顺序（与研发纲要 §5.2 一致）、占位符替换正则 `/\{\{char:(.+?)\}\}/g`、世界书触发匹配算法
- 流式输出传递机制：SSE 解析、`event.sender.send('api:stream-data', chunk)`、`api:stream-end` / `api:stream-error`、`AbortController.abort()` 中止
- `AiPolisher` L3 后处理：连接词稀释、句式打散、删除万能开头、保留 `originalText` 支持撤销

#### §4.3 阶段 2：角色工坊

- 蒸馏流程步骤（用户点击 → 侧边面板 → 粘贴文本 → IPC → 主进程 `callLLM` 不经编织器 → 长文本切分 ≤5000 字 / 4 并发 → JSON 解析容错最多 2 次 → 返回角色卡数组）
- 蒸馏 Prompt 模板引用研发纲要 §9.1
- 角色卡保存与世界书自动 upsert 规则：
  - `appearance` 非空 → upsert `${char.name}的外貌`（system, priority 5, triggers 含 name/nickname）
  - `background` 非空 → upsert `${char.name}的背景`（system, priority 5）
  - `secret` 非空 → upsert `${char.name}的秘密`（author_note, priority 9）
  - `styleNote` 非空 → upsert `描写${char.name}的风格`（author_note, priority 7）
  - upsert 逻辑：按 title + scope='global' 查询，存在 UPDATE 不存在 INSERT
- 角色删除联动：删除角色时同步删除 `title LIKE '%角色名%'` 的世界书条目
- 导入/导出：JSON 格式 + `dialog:save-file` / `dialog:open-file`

#### §4.4 阶段 3：世界书房

- `worldbook_entries.triggers` 字段存 JSON 数组字符串
- CRUD 通过 `db:worldbook-*` IPC 频道
- 自动提取设定 Prompt 输出格式 `[{title, content, triggers}]`
- 编织器集成时机：续写/剧场调用前从上下文文本（用户输入 + 最近正文 500 字）调用 `matchWorldbook`
- 注入可视化：编织器返回 `injectedItems.worldbook` → 前端对条目添加高亮 class → 2 秒后移除

#### §4.5 阶段 4：写作与风格实验室

- milkdown 集成方式（通过 Pinia `useWritingStore` 管理内容）
- 续写流程：取光标前文 500 字 → 构建 `ContextWeaverInput` → 流式 `api:call` → 追加到光标处 → 生成期间 `contentEditable=false`
- 仿写流程：选中文本 + 目标风格 → 编织器注入风格卡示例 → 非流式调用 → 对比面板
- 分支生成 Prompt：在 user 消息后追加 "请生成3个不同的续写方向，用 1. 2. 3. 分隔"，前端按分隔符切分渲染为三张 `BranchCard`
- 拖拽角色插入：从角色列表拖拽到编辑器，插入 `{{char:name}}` 占位符
- 去 AI 味 L1/L2/L3 完整集成（与研发纲要 §6 一致）
- L2 参数随机化范围表（与研发纲要 §9.2 完全一致）

#### §4.6 阶段 5：交互剧场

- `useTheaterStore` 管理消息列表和场景状态
- 询问模式：仅激活目标角色卡，编织器注入"你正以创作者身份询问角色，请以角色口吻回答"
- 推演模式：激活所有勾选角色，Prompt 要求返回 `旁白：...\n角色名：...` 格式
- 前端解析：按 "角色名：" 前缀切分为不同气泡，无前缀为旁白
- 插入正文：推演消息转 Markdown（旁白为段落，角色对话为 `**角色名**：内容`），调用编辑器 API 插入
- 对话保存为示例：右键气泡 → 追加到角色卡 `dialogueExamples` 并保存（不自动覆盖，需用户确认）
- 历史持久化：每次新消息实时存入 `chat_messages` 表，项目切换时加载最近 50 条

#### §4.7 阶段 6–7：打磨与打包

- 微交互：呼吸灯 CSS `@keyframes`、保存红/绿点（Pinia `isDirty`）、世界书高亮（动态 class + `setTimeout`）、右键菜单（`n-dropdown`）、引导提示（`n-popover` + localStorage）
- 错误报告导出：主进程读取 `logs/` 近 7 天文件 + `archiver` 打包 ZIP + `dialog.showSaveDialog`，含数据库快照（脱敏，API Key 字段为 `***`）+ 系统信息
- 打包：`electron-builder` 配置 NSIS（Windows）/ dmg（macOS）/ AppImage（Linux），`better-sqlite3` 原生模块编译配置（`nodeGypRebuild` / `electron-rebuild`）
- 体积控制目标：安装包 <200MB，运行时内存 <500MB

#### Scenario: 可直接转化代码
- **WHEN** 编程智能体读取方案 §4 任一阶段
- **THEN** 能直接按步骤实现，无需猜测函数签名、IPC 频道名、SQL 字段或流程顺序

---

### Requirement: 错误处理与日志策略

方案 §5 必须列出：

- 全局异常捕获：主进程 `process.on('uncaughtException')` / `process.on('unhandledRejection')`；渲染进程 `window.onerror` + `app.config.errorHandler` + IPC 上报主进程
- IPC handler 错误模板：所有 `ipcMain.handle` 内 `try-catch`，错误记录日志后返回 `{ success: false, error: '用户可读中文提示' }`
- 用户提示映射表：401 / 429 / 超时 / 网络错误 / JSON 解析失败 / 文件读写失败 / 数据库锁定 / 流式中断 的中文文案
- 日志导出 IPC `log:export` 实现要点

#### Scenario: 错误可追溯
- **WHEN** 任何 IPC 调用失败
- **THEN** 渲染进程收到中文提示，主进程日志文件含 `[ERROR][module]` 记录

---

### Requirement: 开发顺序与依赖关系

方案 §6 必须用依赖图或列表说明：

- 阶段 0（基建）→ 阶段 1（引擎）→ 阶段 2/3（可部分并行）→ 阶段 4/5（依赖 2/3）→ 阶段 6（依赖全部）→ 阶段 7
- 每阶段前置条件：依赖的模块、UI 组件、数据库表

#### Scenario: 依赖明确
- **WHEN** 编程智能体按方案实施
- **THEN** 不会出现"未实现的依赖导致返工"

---

### Requirement: 潜在风险与应对

方案 §7 必须识别至少 5 个技术难点并给出应对方案，覆盖：

- 流式输出断连 → 自动重试或提示手动续写
- 大量世界书条目匹配性能 → 预编译正则或限制扫描文本长度
- API 并发限流 → 信号量控制 + 队列等待
- better-sqlite3 原生模块在 Electron 中的编译 → `electron-rebuild` 配置
- 超长文稿编辑器性能 → milkdown 虚拟滚动或分段加载
- API Key 安全 → `safeStorage` 加密 + 不缓存到渲染进程

#### Scenario: 风险有预案
- **WHEN** 实施过程中遇到列出的难点
- **THEN** 方案已提供可执行的应对策略

---

### Requirement: 输出格式与命名一致性

- 文档格式：Markdown，标题 `# SillyNovel 后端技术实施方案`
- 语言：中文，信息密度高，所有技术决策必须说明原因
- 函数签名用 TypeScript 语法、IPC 协议用表格、复杂流程用步骤列表
- 引用的文件路径、组件名、变量名必须与实际项目匹配（如 `src/views/WriterView.vue`、`useWritingStore`、`api:stream-chunk`）
- **不写具体实现代码**，但精确到函数签名、参数类型、返回类型、IPC 频道名、数据库字段级别

#### Scenario: 命名零冲突
- **WHEN** 对比方案中的命名与研发纲要 / UI 衔接文档
- **THEN** 完全一致，无同名异义或异名同义

---

### Requirement: UI 红线遵守

方案不得要求任何违反研发纲要 §4.2 UI 保护红线的行为：

- 不修改已验收 Vue 组件 `<template>` / `<style scoped>`
- 不新增硬编码颜色 / 尺寸 / 间距
- 不删除或重命名 `src/styles/tokens.css` 中的 CSS 变量
- 不修改 `src/router/index.ts` 路由路径
- 不修改 `src/App.vue` 顶级 Grid 布局
- 后端逻辑只能在 `<script setup>` 中补充或通过 props/emits 通信
- 若必须新增 DOM 节点（如 Teleport 弹窗），方案须显式标注"需用户确认"

#### Scenario: 红线零违反
- **WHEN** 审查方案全部章节
- **THEN** 无任何要求修改 UI 视觉层的描述

## REMOVED Requirements

无（纯新增文档）。
