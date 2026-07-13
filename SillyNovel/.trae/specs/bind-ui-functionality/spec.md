# SillyNovel UI 功能绑定 Spec

## Why

SillyNovel 的 UI 界面已全部完成并通过视觉验收，后端核心服务（LLMService、ContextWeaver、Semaphore、AiPolisher、DistillWorker、DatabaseService、ConfigStore、Logger）也已实现并通过 Phase 1 验收。但前端组件仍是静态占位——按钮点击只打印 console.log，输入框不存储数据，列表显示硬编码数据。

需要将 UI 元素绑定到真实后端能力，使应用成为可用的桌面软件。

## What Changes

### 新增 Pinia Stores（src/stores/）
- `useSettingsStore` — API 配置 + 人性化强度
- `useCharacterStore` — 角色列表 + 蒸馏状态 + 当前编辑角色
- `useWorldbookStore` — 条目树 + 搜索 + 当前条目
- `useWritingStore` — 编辑器内容 + 续写状态 + 分支卡片
- `useTheaterStore` — 消息列表 + 场景状态 + 对话模式

### 新增业务 IPC handler（electron-main/main.ts）
- `db:character:list/save/delete/export/import`
- `db:worldbook:list/save/delete`
- `db:project:list/save/current`
- `db:chat-history:list/save/clear`
- `distill:run` — 触发蒸馏 Worker
- `export:error-report` — 导出错误报告 ZIP

### UI 组件绑定（仅修改 `<script setup>`）
- **设置页**：API 表单双向绑定 + 保存/加载
- **角色工坊**：蒸馏流程 + CRUD + 编辑面板表单
- **世界书房**：条目树加载 + CRUD + 搜索 + 触发高亮
- **写作编辑器**：milkdown 集成 + 章节树 + 续写/仿写/分支
- **交互剧场**：消息列表 + 询问/推演 + 插入正文
- **全局**：呼吸灯 + 未保存红点 + 右键菜单 + 错误报告

### preload.ts 扩展
- 暴露 `db.character.*` / `db.worldbook.*` / `db.project.*` / `db.chatHistory.*`
- 暴露 `distill.run`
- 暴露 `export.errorReport`

## Impact

- **Affected specs**: implement-backend-phase-1（已完成的 IPC 骨架将被业务 handler 填充）
- **Affected code**:
  - `src/stores/`（新建 5 个 store）
  - `src/types/electron.d.ts`（扩展类型声明）
  - `src/views/**/*.vue`（仅 `<script setup>` 块）
  - `electron-main/main.ts`（新增业务 IPC handler）
  - `electron-main/preload.ts` + `preload.cjs`（扩展暴露 API）
  - `package.json`（新增 pinia、milkdown、jszip 依赖）

## ADDED Requirements

### Requirement: Settings Store & API Config Binding
系统 SHALL 提供 `useSettingsStore`，管理 `apiEndpoint`、`apiKey`、`modelName`、`humanityLevel` 状态，通过 `settings:get/set` IPC 与主进程同步。

#### Scenario: 保存 API 配置
- **WHEN** 用户在设置页输入 API 端点、密钥、模型名并点击保存
- **THEN** 配置通过 `settings:set` 加密存储到 electron-store
- **AND** 显示"设置已保存"成功提示

#### Scenario: 加载已有配置
- **WHEN** 设置页挂载
- **THEN** 通过 `settings:get` 读取配置并回填表单

### Requirement: Character Workshop Binding
系统 SHALL 提供 `useCharacterStore`，管理角色列表（从 DB 加载）、蒸馏状态、当前编辑角色，支持蒸馏/CRUD/导入导出。

#### Scenario: 从文本蒸馏角色
- **WHEN** 用户粘贴文本并点击"开始蒸馏"
- **THEN** 调用 `distill:run` IPC，主进程启动 DistillWorker
- **AND** Worker 分段并发蒸馏，返回 CharacterCard[]
- **AND** 前端展示角色预览卡片，用户勾选后批量保存

#### Scenario: 角色卡 CRUD
- **WHEN** 用户新建/编辑/删除角色
- **THEN** 通过 `db:character:save/delete` 操作数据库
- **AND** 保存时自动触发世界书 upsert（角色名 → 条目）

### Requirement: Worldbook Binding
系统 SHALL 提供 `useWorldbookStore`，管理条目树、搜索过滤、注入记录，支持 CRUD 和触发高亮。

#### Scenario: 条目 CRUD
- **WHEN** 用户新建/编辑/删除条目
- **THEN** 通过 `db:worldbook:save/delete` 操作数据库
- **AND** 树状列表实时刷新

#### Scenario: 续写时触发高亮
- **WHEN** 续写调用 ContextWeaver 返回 `triggeredEntries`
- **THEN** 对应条目添加高亮 class，2 秒后移除

### Requirement: Writing Editor Binding
系统 SHALL 提供 `useWritingStore`，集成 milkdown 编辑器，管理编辑器内容、续写状态、分支卡片，支持续写/仿写/分支生成。

#### Scenario: AI 续写
- **WHEN** 用户点击续写按钮
- **THEN** 取光标前文 500 字 → ContextWeaver 编织 → `ai:callStream` 流式输出
- **AND** 生成期间编辑器锁定，呼吸灯动画启动
- **AND** token 逐个追加到光标位置

#### Scenario: 分支生成
- **WHEN** 用户选择分支生成
- **THEN** Prompt 追加"请生成3个不同的续写方向"
- **AND** 前端按"1. 2. 3."分隔符拆分为 3 张分支卡片
- **AND** 点击卡片插入对应内容到正文

### Requirement: Theater Binding
系统 SHALL 提供 `useTheaterStore`，管理消息列表、场景状态、对话模式，支持询问/推演/插入正文。

#### Scenario: 推演模式
- **WHEN** 用户输入"突然停电"并发送
- **THEN** 激活所有勾选角色，ContextWeaver 编织
- **AND** `ai:callStream` 返回 `旁白：...\n角色名：...` 格式
- **AND** 前端按"角色名："前缀解析为气泡

#### Scenario: 插入正文
- **WHEN** 用户点击"插入正文"
- **THEN** 消息转为 Markdown（`**角色名**：内容`）
- **AND** 调用编辑器 API 插入到当前光标

### Requirement: Global Interaction Polish
系统 SHALL 提供呼吸灯动画、未保存红点、右键菜单、错误报告导出等全局交互功能。

#### Scenario: 错误报告导出
- **WHEN** 用户在设置页点击"导出错误报告"
- **THEN** 主进程打包 `logs/` 近 7 天文件为 ZIP
- **AND** 通过 `dialog.showSaveDialog` 选择保存路径

## MODIFIED Requirements

### Requirement: IPC Channel Coverage
**原**: 仅 settings/db:query/dialog/window/ai/weaver 骨架 IPC
**改**: 新增 character/worldbook/project/chat-history/distill/export 业务 IPC，全部包含 try-catch 和日志记录

## Constraints

1. **UI 保护**：禁止修改 `src/views/**` 和 `src/components/**` 的 `<template>` 与 `<style scoped>`，只能修改 `<script setup>`
2. **技术栈锁定**：Electron + Vue3 + NaiveUI + better-sqlite3 + electron-store + Pinia + milkdown
3. **网络隔离**：渲染进程禁止直接 fetch LLM API
4. **编织器强制**：所有 LLM 调用必须经过 ContextWeaver
5. **日志全覆盖**：所有 IPC handler 包含 try-catch 和 Logger 记录
6. **错误友好**：所有错误向用户展示中文提示
7. **设计令牌**：如需新增动画样式，必须使用 tokens.css 变量
