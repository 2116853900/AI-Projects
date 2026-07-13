# SillyNovel 后端阶段 0:Electron 基础集成 Spec

## Why

SillyNovel 前端 UI 已完成(Vue 3 + TypeScript + Naive UI),但当前仅是纯前端项目,无法访问本地文件系统、数据库、LLM API。阶段 0 是所有后续功能(角色蒸馏、世界书、写作编辑器、交互剧场)的前置依赖,必须先建立 Electron 主进程架构、数据库服务、日志系统、preload API 桥梁,才能进入阶段 1 的 LLM 调用与上下文编织。

## What Changes

- 引入 `vite-plugin-electron` ^0.30,将现有 Vite 项目改造为 Electron 应用
- 创建 `electron-main/main.ts` 主进程入口,管理应用生命周期与窗口
- 实现 `Logger` 模块(按日切割、单文件 10MB 上限、格式 `[HH:mm:ss.SSS][LEVEL][module] message\nstack`)
- 实现 `DatabaseService`(基于 `better-sqlite3` ^11,支持 query/execute/transaction/prepare/backup/close)
- 编写数据库迁移脚本,创建 12 张表 + 11 个索引 + 1 个视图(与研发纲要 §9.4 SQL 逐字一致)
- 实现 `electron-store` ^10 配置存储(API Key 使用 `safeStorage.encryptString` 加密)
- 编写 `preload.ts`,通过 `contextBridge.exposeInMainWorld('silly', api)` 暴露单一入口 API
- 配置 CSP(`connect-src 'self' ipc:`)与 `contextIsolation: true`、`nodeIntegration: false`

## Impact

- **Affected specs**: 无(首个后端 spec)
- **Affected code**:
  - 新增:`electron-main/main.ts` / `electron-main/services/Logger.ts` / `electron-main/services/DatabaseService.ts` / `electron-main/db/migrations/001_init.sql` / `electron-main/preload.ts` / `electron-store` 配置
  - 修改:`vite.config.ts`(添加 vite-plugin-electron 配置) / `package.json`(添加依赖与 scripts)
  - **不修改**:任何 `src/` 下的 Vue 组件、路由、tokens.css、App.vue Grid 布局

## ADDED Requirements

### Requirement: Electron 应用可启动

系统 SHALL 在执行 `npm run dev` 后启动 Electron 主进程,加载渲染进程(http://localhost:5173),并在关闭窗口时退出应用(macOS 除外)。

#### Scenario: 正常启动
- **WHEN** 开发者执行 `npm run dev`
- **THEN** Vite 启动开发服务器,Electron 主进程加载窗口,渲染进程显示现有 Vue UI
- **AND** 控制台无报错,日志文件 `userData/logs/YYYY-MM-DD.log` 创建成功

#### Scenario: 生产构建
- **WHEN** 开发者执行 `npm run build`
- **THEN** Vite 构建渲染进程到 `dist/`,主进程编译到 `dist-electron/`
- **AND** `package.json` 含 `electron-builder` 配置入口

### Requirement: 数据库初始化

系统 SHALL 在应用首次启动时执行迁移脚本,创建与研发纲要 §9.4 完全一致的数据库结构。

#### Scenario: 首次启动建表
- **WHEN** 应用启动且 `userData/database.db` 不存在
- **THEN** 创建 `database.db` 并执行 `001_init.sql`
- **AND** 12 张应用表(`projects` / `volumes` / `chapters` / `characters` / `character_fields` / `character_relations` / `worldbook_entries` / `worldbook_inject_stats` / `style_roles` / `generation_results` / `chat_messages` / `ai_tasks`)+ `_migrations` 表全部创建
- **AND** 11 个索引 + 1 个视图(`v_project_overview`)创建完成
- **AND** PRAGMA `journal_mode = WAL`、`busy_timeout = 5000` 设置成功

#### Scenario: 重复启动不重建
- **WHEN** 应用启动且 `database.db` 已存在且 `_migrations` 表记录 `001_init` 已执行
- **THEN** 跳过迁移脚本,直接打开数据库连接
- **AND** 日志记录 `[db] migrations skipped, already at version 1`

### Requirement: Logger 日志系统

系统 SHALL 提供全局 Logger,按级别(INFO/WARN/ERROR/DEBUG)输出到文件与控制台。

#### Scenario: 日志写入
- **WHEN** 任何模块调用 `logger.info('module', 'message')`
- **THEN** 日志写入 `userData/logs/YYYY-MM-DD.log`,格式 `[HH:mm:ss.SSS][INFO][module] message`
- **AND** 开发环境下同时输出到控制台

#### Scenario: 日志切割
- **WHEN** 单个日志文件超过 10MB
- **THEN** 滚动创建 `YYYY-MM-DD.1.log`
- **AND** 旧文件保留 7 天后自动删除

### Requirement: preload API 桥梁

系统 SHALL 通过 `contextBridge` 暴露 `window.silly` 对象,包含所有后续阶段需要的 IPC 调用入口(阶段 0 仅注册骨架,handler 可为空实现)。

#### Scenario: API 可访问
- **WHEN** 渲染进程执行 `window.silly.settings.get('apiConfig')`
- **THEN** 通过 IPC 调用主进程 `settings:get` handler
- **AND** 返回 `Promise<ApiConfig>`(阶段 0 可返回默认值)

#### Scenario: contextIsolation 启用
- **WHEN** 渲染进程尝试访问 `require` 或 `process`
- **THEN** 访问失败(`nodeIntegration: false`、`contextIsolation: true`)
- **AND** 仅 `window.silly` 命名空间可用

### Requirement: electron-store 配置存储

系统 SHALL 使用 `electron-store` 持久化用户配置,API Key 通过 `safeStorage.encryptString` 加密。

#### Scenario: API Key 加密存储
- **WHEN** 用户保存 API Key(通过后续阶段 6 的 SettingsView)
- **THEN** 主进程调用 `safeStorage.encryptString(apiKey)` 加密后写入 `userData/config.json`
- **AND** 读取时实时解密,不在渲染进程缓存明文

#### Scenario: 配置读取
- **WHEN** 主进程启动
- **THEN** 读取 `config.json` 中的 `apiConfig`(endpoint/model/maxConcurrency/timeout)
- **AND** 默认值:`endpoint='https://api.deepseek.com/v1'` / `model='deepseek-chat'` / `maxConcurrency=3` / `timeout=30000`

### Requirement: 全局异常捕获

系统 SHALL 在主进程捕获 `uncaughtException` 与 `unhandledRejection`,记录 ERROR 日志并显示中文提示。

#### Scenario: 未捕获异常
- **WHEN** 主进程抛出未捕获异常
- **THEN** Logger 记录 `[ERROR][main] uncaughtException: ${message}\n${stack}`
- **AND** 显示 `dialog.showErrorBox('应用异常', '应用遇到错误,请重启。最近的错误已记录到日志。')`
- **AND** 应用不自动退出(避免数据丢失)

## 权威依据与冲突解决声明

本 spec 以下列文档为权威依据,优先级从高到低:

1. **《SillyNovel 核心研发纲要(最终版)》** — 最高权威
2. **《SillyNovel 后端技术实施方案 v1.1》** — 已通过审核修复
3. **《后端技术实施方案审核报告》** — 审核结果
4. **UI 完成总结与后端衔接文档**
5. **前端项目代码**

### 关于用户启动提示词中的两处冲突

用户启动提示词中存在两处与技术方案 v1.1(已修复)和研发纲要不一致的描述,本 spec 以研发纲要为准:

1. **占位符替换规则**:
   - 用户提示词:`{{char:XX}}` → `（此处需展开角色$1的出场描写...）`(指令文字)
   - 研发纲要 §5.3:`{{char:角色ID}}` → 角色的 `coreSetting.content` + `narrativeStyle.content`(实际角色卡内容)
   - **采用**:研发纲要 §5.3(审核报告 S2 已据此修正方案 v1.1)

2. **世界书字段名**:
   - 用户提示词:`triggers` 字段
   - 研发纲要 §9.4 SQL:`keywords` 字段
   - **采用**:研发纲要 §9.4 的 `keywords`(审核报告 M1 已确认)

### 阶段范围

本 spec 仅覆盖**阶段 0(Electron 基础集成)**。后续阶段(1-7)将在阶段 0 验收通过后另行创建 spec:

- 阶段 1:API 代理与编织引擎(LLMService / ContextWeaver / AiPolisher / Semaphore)
- 阶段 2:角色工坊(蒸馏 / 世界书 upsert)
- 阶段 3:世界书房(CRUD / 自动提取 / 编织器集成)
- 阶段 4:写作与风格实验室(milkdown / 续写 / 仿写 / 分支 / 去 AI 味)
- 阶段 5:交互剧场(询问 / 推演 / 插入正文)
- 阶段 6-7:打磨与打包(快捷键 / 错误报告 / electron-builder)
