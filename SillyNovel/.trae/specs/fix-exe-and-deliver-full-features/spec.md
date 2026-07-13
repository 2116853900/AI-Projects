# SillyNovel EXE 启动修复与全功能交付 Spec

## Why

用户报告无法从 `C:\Users\heor\Documents\AI\SillyNovel\release\SillyNovel-Portable-0.1.0.exe` 启动程序。诊断发现：portable exe 进程启动后 NSIS 包装器在运行，但 Electron 主进程未实际启动（日志无新增）。同时根据核心研发纲要审查报告，整体功能完成度仅 78%，存在 6 项高严重度缺口、8 项中严重度缺口，距离"全功能交付"还有较大差距。本 spec 旨在彻底解决 exe 启动问题并完成纲要要求的全部功能交付。

## What Changes

### 启动修复
- **诊断 NSIS portable exe 启动失败根因**：检查解压临时目录、子进程、杀毒拦截、native 模块 unpack 情况
- **改进打包策略**：在 repack.mjs 中确保 native 模块正确 unpack，验证 `%TEMP%` 解压目录的 better-sqlite3.node ABI 匹配
- **新增启动验证脚本**：自动化验证 portable exe 启动后 Electron 主进程实际运行 + 日志写入 + 窗口显示
- **回退方案**：若 NSIS portable 仍不可靠，改用 `--win dir` 模式 + release 目录快捷方式启动器

### P0 功能缺口修复（高严重度，影响核心链路）
- **L3 防 AI 味引擎集成**：在 `ai:call` 流程中调用 `AiPolisher.polish()`，保留 originalText 供 UI 撤销
- **L2 参数范围修正**：`temperature = base ± 0.05` 联动 humanityLevel，记录 frequency_penalty/presence_penalty 扰动值
- **`style:*` IPC 通道实现**：`style:list/save/delete/apply` 全部注册，风格卡从 electron-store 迁移到 `style_roles` 数据库表
- **`theater:*` IPC 通道实现**：`theater:send/save-dialogue-example/insert-to-editor/clear-history` 全部注册
- **`worldbook:triggered` 事件推送**：ContextWeaver 计算出 triggeredEntries 后通过 `webContents.send` 推送到前端高亮
- **`ai:stream-chunk/done/progress/error` 事件流补全**：通过 IPC 事件推送细粒度进度反馈

### P1 类型一致性修复（中严重度）
- **AiTaskType 统一**：`continue/polish/branch` → `continue-write/rewrite/ask-character/chat/generate/distill`
- **theater mode 统一**：`inquiry/simulation` → `ask/god`（与 SceneContext 对齐）
- **theater payload 补全**：增加 `projectId/chapterId/placeholders/aiLevel`
- **ChatMessage.role 转换层**：IPC 层转换 `system/user/assistant` ↔ DB 层 `system/author/character/god`

### P2 IPC 命名空间补全（中严重度）
- **`character:load/create/update-field/distill/save-dialogue-example`** IPC 实现
- **`chapter:load/close`** IPC 实现
- **`search:open/query`** IPC 实现
- **`shortcut:register/unregister`** IPC 实现
- **`project:switch/create/open`** IPC 实现
- **`worldbook:load-entry/create-entry/extract-from-text/export`** IPC 实现
- **`log:write`、`app:get-user-data-path`** IPC 实现

### P3 扩展功能（低严重度）
- **Anthropic 原生 API 支持**：在 LLMService 中新增 Anthropic 端点支持
- **数据库快照脱敏导出**：`export:error-report` 增加脱敏 DB 快照导出
- **distill 真实 LLM 调用链路**：Worker 通过 `parentPort` 请求主进程调用 LLM（不直接联网）

## Impact

- **Affected specs**: 
  - `implement-backend-phase-1/` — LLM 引擎、ContextWeaver、Worker
  - `bind-ui-functionality/` — 6 大视图业务逻辑绑定
  - `generate-backend-implementation-plan/` — 数据库 schema、IPC 协议
- **Affected code**:
  - `electron-main/main.ts` — IPC 通道注册（新增 ~30 个通道）
  - `electron-main/services/LLMService.ts` — L2 参数范围、L3 集成、Anthropic API
  - `electron-main/services/AiPolisher.ts` — 保留 originalText
  - `electron-main/services/ContextWeaver.ts` — triggeredEntries 事件推送
  - `electron-main/services/DatabaseService.ts` — style_roles 表读写
  - `electron-main/preload.ts` + `preload.cjs` — 新 IPC 通道暴露
  - `src/types/electron.d.ts` — 类型定义补全
  - `src/stores/style.ts` — 从 electron-store 迁移到 DB
  - `src/stores/theater.ts` — mode 类型 + payload 补全
  - `src/stores/writing.ts` — AiTaskType 统一
  - `src/types/index.ts` — ChatMessage.role 转换
  - `repack.mjs` — 打包策略改进
  - `package.json` — build 配置调整

## ADDED Requirements

### Requirement: EXE 启动可靠性验证
系统 SHALL 在每次 repack 后自动验证 portable exe 启动成功，包括：进程存活、日志写入、Electron 主进程启动、窗口显示。

#### Scenario: portable exe 启动成功
- **WHEN** 用户双击 `release/SillyNovel-Portable-0.1.0.exe`
- **THEN** Electron 主进程启动，日志文件 `%APPDATA%\sillynovel\logs\YYYY-MM-DD.log` 在 5 秒内写入新条目
- **AND** 应用窗口在 10 秒内显示

#### Scenario: native 模块 ABI 匹配
- **WHEN** portable exe 解压到 `%TEMP%\SillyNovel-Portable-0.1.0\`
- **THEN** `resources/app/node_modules/better-sqlite3/build/Release/better_sqlite3.node` 为 Electron 31 ABI (MODULE_VERSION 125)

### Requirement: L3 防 AI 味引擎集成
系统 SHALL 在 `ai:call` 流程中调用 `AiPolisher.polish()` 对 LLM 输出进行后处理，并保留 `originalText` 字段供 UI 撤销。

#### Scenario: L3 后处理生效
- **WHEN** LLM 返回非流式响应
- **THEN** `AiPolisher.polish()` 应用 diluteConnectives/breakLongSentences/removeTemplateOpenings 三种策略
- **AND** 返回结果包含 `originalText` 字段保留 LLM 原始输出
- **AND** 日志记录 L3 处理前后的差异

### Requirement: L2 动态扰动联动 humanityLevel
系统 SHALL 基于 `humanityLevel` 设置 L2 扰动参数：`temperature = base ± 0.05`，`frequency_penalty/presence_penalty = base ± 0.1`。

#### Scenario: L2 参数扰动
- **WHEN** humanityLevel = 0.7
- **THEN** temperature 在 `[base - 0.05, base + 0.05]` 范围内随机扰动
- **AND** frequency_penalty/presence_penalty 在 `[base - 0.1, base + 0.1]` 范围内扰动
- **AND** 日志记录所有扰动值

### Requirement: style_roles 数据库表对接
系统 SHALL 将风格卡持久化从 electron-store 迁移到 `style_roles` 数据库表，通过 `style:*` IPC 通道读写。

#### Scenario: 风格卡持久化
- **WHEN** 用户保存风格卡
- **THEN** 通过 `style:save` IPC 写入 `style_roles` 表
- **AND** 加载时通过 `style:list` IPC 从表读取

### Requirement: theater IPC 通道与类型对齐
系统 SHALL 实现 `theater:*` IPC 通道，并统一 mode 类型为 `ask/god`（与 SceneContext 对齐）。

#### Scenario: theater 模式调用
- **WHEN** 用户在交互剧场选择"询问"模式
- **THEN** store 调用 `theater:send` IPC，payload.mode = `'ask'`
- **AND** ContextWeaver 接收的 SceneContext.mode = `'ask'`

### Requirement: worldbook 触发高亮推送
系统 SHALL 在 ContextWeaver 计算出 triggeredEntries 后，通过 `worldbook:triggered` IPC 事件推送到前端高亮显示。

#### Scenario: 世界书触发高亮
- **WHEN** 用户输入触发世界书条目
- **THEN** 主进程通过 `webContents.send('worldbook:triggered', entryIds)` 推送
- **AND** 前端世界书房视图高亮对应条目

### Requirement: SSE 流式细粒度进度
系统 SHALL 通过 `ai:stream-chunk/done/progress/error` IPC 事件推送流式进度，支持进度条和错误提示。

#### Scenario: 流式进度推送
- **WHEN** 用户触发续写
- **THEN** 主进程逐 chunk 推送 `ai:stream-chunk` 事件
- **AND** 完成时推送 `ai:stream-done`
- **AND** 错误时推送 `ai:stream-error`

## MODIFIED Requirements

### Requirement: AiTaskType 类型统一
AiTaskType SHALL 使用 `'continue-write'/'rewrite'/'ask-character'/'chat'/'generate'/'distill'`，与核心研发纲要一致。

### Requirement: ChatMessage.role 转换层
IPC 层 SHALL 转换 OpenAI 格式 `system/user/assistant` ↔ DB 格式 `system/author/character/god`，转换逻辑封装在 DatabaseService 中。

### Requirement: repack.mjs 打包策略
repack.mjs SHALL 在每次打包后验证 portable exe 启动，若失败则回退到 `--win dir` 模式生成 win-unpacked 目录 + 启动器。

## REMOVED Requirements

### Requirement: NSIS portable 单文件交付（条件性移除）
**Reason**: 若 NSIS portable exe 持续存在启动可靠性问题，改用 dir 模式 + 启动器
**Migration**: release/ 目录下保留 win-unpacked/ 子目录 + 创建 SillyNovel.bat 启动器指向 win-unpacked/electron.exe
