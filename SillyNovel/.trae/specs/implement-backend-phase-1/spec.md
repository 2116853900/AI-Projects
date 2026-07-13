# SillyNovel 后端阶段 1:API 代理与上下文编织引擎 Spec

## Why

阶段 0 已完成 Electron 基础集成(主进程、Logger、DatabaseService、ConfigStore、preload API 桥梁)。但渲染进程仍无法调用 LLM、无法构建上下文、无法流式输出文本。阶段 1 是后续所有 AI 功能(角色蒸馏、续写仿写、交互剧场、去 AI 味)的核心引擎层,必须先建立 LLMService / ContextWeaver / AiPolisher / Semaphore 四大基础模块,才能进入阶段 2 的角色蒸馏与后续阶段的业务实现。

## What Changes

- 新增 `electron-main/services/LLMService.ts` — DeepSeek API 代理(支持流式/非流式、错误映射、AbortSignal 中止、L2 参数扰动)
- 新增 `electron-main/services/Semaphore.ts` — 并发控制(默认 max=3,蒸馏场景 max=2)
- 新增 `electron-main/services/ContextWeaver.ts` — 上下文编织纯函数(system/user 拼接、占位符替换、世界书触发匹配、Token 预估)
- 新增 `electron-main/services/AiPolisher.ts` — L3 后处理(连接词稀释、句式打散、删除万能开头)
- 新增 `electron-main/workers/DistillWorker.ts` — Worker Threads 封装(蒸馏专用,纯计算不访问 DB/UI)
- 修改 `electron-main/types/index.ts` — 补充 `ChatMessage` / `L2PerturbedConfig` / `SceneContext` / `WorldbookEntry` / `CharacterCard` / `ContextWeaverInput` / `ContextWeaverOutput` / `AiTask` 等阶段 1 所需类型
- 修改 `electron-main/main.ts` — 注册 `ai:call` / `ai:call-stream` / `ai:cancel` / `weaver:build` IPC handler
- 修改 `electron-main/preload.cjs` + `electron-main/preload.ts` — 暴露 `window.silly.ai.call` / `ai.callStream` / `ai.cancel` / `weaver.build` API
- 修改 `src/types/electron.d.ts` — 补充 `ai` 与 `weaver` 命名空间类型
- 修改 `package.json` — 添加 `gpt-tokenizer` 依赖(Token 预估)

## Impact

- **Affected specs**:
  - `implement-backend-phase-0`(已通过验收,本阶段在其基础上扩展)
  - `generate-backend-implementation-plan`(本 spec 严格遵循其 §4.2)
- **Affected code**:
  - 新增:`electron-main/services/LLMService.ts` / `Semaphore.ts` / `ContextWeaver.ts` / `AiPolisher.ts` / `electron-main/workers/DistillWorker.ts`
  - 修改:`electron-main/types/index.ts` / `electron-main/main.ts` / `electron-main/preload.cjs` / `electron-main/preload.ts` / `src/types/electron.d.ts` / `package.json`
  - **不修改**:任何 `src/views/**` / `src/components/**` / `src/styles/tokens.css` / `src/router/**` / `src/App.vue`(UI 红线)

## ADDED Requirements

### Requirement: LLMService 主入口

系统 SHALL 提供 `LLMService.callLLM()` 主入口,通过主进程代理调用 OpenAI 兼容端点(默认 `https://api.deepseek.com/v1`),禁止渲染进程直接发起网络请求。

#### Scenario: 非流式调用成功
- **WHEN** 主进程 handler 调用 `llmService.callLLM(messages, config)`(不带 `streamCallback`)
- **THEN** 通过 `fetch` POST 到 `${endpoint}/chat/completions`,body 含 `stream: false`
- **AND** 返回 `Promise<string>`(完整响应文本)
- **AND** 调用前对 config 应用 `applyL2Perturbation()` 生成随机化参数

#### Scenario: 流式调用成功
- **WHEN** 主进程 handler 调用 `llmService.callLLM(messages, config, streamCallback, abortSignal)`(带 `streamCallback`)
- **THEN** 通过 `fetch` POST,body 含 `stream: true`
- **AND** 通过 `response.body.getReader()` 读取 SSE 流,按 `\n\n` 分隔事件
- **AND** 每个 chunk 调用 `streamCallback(deltaContent)` 推送
- **AND** 流结束后返回完整拼接文本

#### Scenario: 中止请求
- **WHEN** 渲染进程调用 `window.silly.ai.cancel(taskId)` 触发 `AbortController.abort()`
- **THEN** `fetch` 抛出 `AbortError`
- **AND** 主进程捕获后**不视为错误**,返回已生成的文本(可能为部分)
- **AND** 日志记录 `[ai] task ${taskId} aborted by user`

### Requirement: L2 参数随机化

系统 SHALL 在每次 `callLLM` 调用前对 config 应用 L2 动态扰动,生成随机化的 `temperature` / `frequency_penalty` / `presence_penalty` / `top_p`。

#### Scenario: L2 随机化范围
- **WHEN** `applyL2Perturbation(config)` 被调用
- **THEN** 返回 `L2PerturbedConfig`,范围如下(与研发纲要 §9.2 一致):
  - `temperature`: 0.7 ~ 1.1(基础 0.85 ± 0.2,保留 2 位小数)
  - `frequency_penalty`: 0.0 ~ 0.5(基础 0.25 ± 0.25,保留 2 位小数)
  - `presence_penalty`: 0.0 ~ 0.5(基础 0.25 ± 0.25,保留 2 位小数)
  - `top_p`: 0.85 ~ 1.0(基础 0.95 ± 0.05,保留 2 位小数)
- **AND** 每次调用记录 DEBUG 日志:`[ai] L2 perturbed: temperature=${t}, top_p=${p}`

### Requirement: 错误映射

系统 SHALL 将 HTTP 错误与异常映射为中文提示,不向用户暴露技术堆栈。

#### Scenario: 错误映射表
- **WHEN** `fetch` 返回非 2xx 状态码或抛出异常
- **THEN** 按下表映射错误:
  | HTTP 状态 | 中文提示 | 重试策略 |
  |-----------|----------|----------|
  | 401 | API 密钥无效,请在设置中检查配置 | 不重试 |
  | 403 | API 访问被拒绝,请检查权限 | 不重试 |
  | 429 | 请求过于频繁,正在自动重试... | 按 `Retry-After` 头等待,最多 3 次 |
  | 500 | 服务器内部错误,请稍后重试 | 重试 1 次 |
  | 502/503 | 服务暂时不可用,请稍后重试 | 重试 2 次,间隔 2s |
  | Timeout(AbortError,非用户取消) | 请求超时,请检查网络连接 | 不重试 |
  | Network(TypeError) | 网络连接失败,请检查网络 | 重试 1 次 |
  | Parse(SyntaxError) | AI 返回格式异常,请重试 | 不重试 |
- **AND** 用户取消(`AbortController.abort()`)不视为错误,返回已生成文本

### Requirement: Semaphore 并发控制

系统 SHALL 通过 `Semaphore` 限制 LLM 请求最大并发数,普通场景 max=3,蒸馏场景 max=2(与研发纲要 §7 阶段 1 强制约束一致)。

#### Scenario: 普通场景并发限制
- **WHEN** 同时发起 8 个普通 `ai:call` 请求(使用默认 max=3 Semaphore)
- **THEN** 最多 3 个请求并发执行,其余 5 个进入队列等待
- **AND** 每个请求完成(释放)后,队列中下一个请求自动开始
- **AND** `semaphore.current` 实时反映当前并发数,`semaphore.waiting` 反映队列长度

#### Scenario: 蒸馏场景并发限制
- **WHEN** 蒸馏场景使用 `new Semaphore(2)` 创建独立实例
- **THEN** 最多 2 个蒸馏分段并发执行
- **AND** 不与普通 Semaphore 共享队列

#### Scenario: 429 限流重试
- **WHEN** 收到 HTTP 429 响应
- **THEN** 按 `Retry-After` 头(缺失时默认 2s)延迟后重试
- **AND** 最多重试 3 次,仍失败则返回错误映射的中文提示

### Requirement: ContextWeaver 上下文编织

系统 SHALL 提供 `weaveContext(input)` 纯函数,按研发纲要 §5.2 顺序拼接 system 与 user 消息,执行占位符替换与世界书触发匹配。

#### Scenario: System 区拼接顺序
- **WHEN** `weaveContext(input)` 构造 system 消息
- **THEN** 按以下顺序拼接:
  1. 全局指令(固定系统 prompt:定义 AI 为小说创作助手)
  2. system 位置世界书条目(按 priority 降序 P0→P1→P2;同 priority 按 updatedAt 降序)
  3. 激活角色卡信息:角色人设(`coreSetting.content`)→ 对话示例(`dialogueExample.dialogues`,格式 `{speaker}: {text}`)→ 叙事风格备注(`narrativeStyle.content`)
  4. 当前风格角色描述(`styleRole.description`,若存在)
  5. 去 AI 味 L1 注入指令(根据 `aiLevel` 追加 light/medium/heavy 三档指令)

#### Scenario: User 区拼接顺序
- **WHEN** `weaveContext(input)` 构造 user 消息
- **THEN** 按以下顺序拼接:
  1. 场景状态(SceneContext:当前章节 + 地点 + 在场角色 + 模式)
  2. author_note 位置世界书条目(按 priority 降序;同 priority 按 updatedAt 降序)
  3. 最近 10 轮对话历史(ChatMessage[],格式 `{speaker}: {text}`;写作场景为最近 2000 字编辑文本)
  4. 处理占位符后的用户输入

#### Scenario: 占位符替换 — `{{char:ID}}`
- **WHEN** 用户输入含 `{{char:lin-wanqiu}}`
- **THEN** 用正则 `/\{\{char:([^}]+)\}\}/g` 匹配
- **AND** 按 `characterId` 精确查找 CharacterCard,未命中则按 `name` 模糊匹配
- **AND** 替换为该角色的 `coreSetting.content` + `\n` + `narrativeStyle.content`
- **AND** 未找到对应角色时保留原占位符,记录 WARN 日志 `[weaver] character not found: lin-wanqiu`

#### Scenario: 占位符替换 — `{{char}}` / `{{scene}}` / `{{style}}`
- **WHEN** 用户输入含 `{{char}}` / `{{scene}}` / `{{style}}`
- **THEN** `{{char}}` 替换为当前章节默认角色(逻辑同上)
- **AND** `{{scene}}` 替换为场景状态字符串
- **AND** `{{style}}` 替换为风格角色描述

#### Scenario: 世界书触发匹配
- **WHEN** 调用 `isTriggered(entry, context)` 或 `matchWorldbook(text, entries, scope)`
- **THEN** 拼接 `context.userInput + context.history.join('\n')` 为 fullText
- **AND** 任一 keyword 在 fullText 中子串包含匹配即触发(`entry.keywords.some(kw => fullText.includes(kw))`)
- **AND** `entry.keywords` 为空数组时返回 false
- **AND** `matchWorldbook` 返回所有触发的 WorldbookEntry 数组

#### Scenario: Token 预估与截断
- **WHEN** `weaveContext` 拼接完成后调用 `estimateTokens(text)`
- **THEN** 使用 `gpt-tokenizer` 预估 token 数
- **AND** 超出模型上下文窗口时,从 history 最早开始截断,保留最近 10 轮
- **AND** 截断后记录 INFO 日志 `[weaver] history truncated to fit context window`

### Requirement: AiPolisher L3 后处理

系统 SHALL 在流式输出完成后(中度以上 `aiLevel`)执行 L3 后处理,保留 `originalText` 支持撤销。

#### Scenario: L3 强度策略
- **WHEN** 流式输出完成且 `aiLevel` 为 `medium` 或 `heavy`
- **THEN** `medium` 启用:连接词稀释 + 句式打散 + 删除万能开头
- **AND** `heavy` 启用:medium 全部策略 + 对话改动需用户确认(通过 SModal 弹出对比)
- **AND** `light` 不启用 L3 后处理

#### Scenario: 连接词稀释
- **WHEN** `diluteConnectives(text)` 被调用
- **THEN** 识别"然而/总之/不仅如此/此外/另外/同时/与此同时"等连接词
- **AND** 50% 概率删除或替换为逗号
- **AND** 保留修改前的 `originalText`

#### Scenario: 句式打散
- **WHEN** `breakLongSentences(text)` 被调用
- **THEN** 识别超过 60 字的长句
- **AND** 按逗号/分号切分为短句
- **AND** 保留 `originalText`

#### Scenario: 删除万能开头
- **WHEN** `removeTemplateOpenings(text)` 被调用
- **THEN** 识别"在这个寂静的夜晚/夜深人静时/月光洒下时"等模板化开头
- **AND** 整句删除
- **AND** 保留 `originalText`

### Requirement: DistillWorker Worker Threads 封装

系统 SHALL 提供 `DistillWorker` 类,通过 Worker Threads 执行蒸馏的纯计算部分(JSON 解析、文本切分),禁止在 Worker 中访问数据库或 UI。

#### Scenario: Worker 纯计算
- **WHEN** 主进程启动 `DistillWorker.run(text, existingCharacters)`
- **THEN** Worker 接收文本与现有角色数组,执行文本切分与 JSON 解析
- **AND** Worker **不得** import DatabaseService / ConfigStore / 任何 Electron API
- **AND** Worker 通过 `postMessage` 返回 `CharacterCard[]` 给主进程
- **AND** 主进程独占 DB 写入,Worker 仅负责数据转换

#### Scenario: Worker 终止
- **WHEN** 用户取消蒸馏或蒸馏完成
- **THEN** 调用 `worker.terminate()` 释放资源
- **AND** 日志记录 `[distill] worker terminated`

### Requirement: IPC 频道注册

系统 SHALL 注册以下 IPC 频道,所有 handler 包含 try-catch 并记录日志。

#### Scenario: ai:call(非流式)
- **WHEN** 渲染进程调用 `window.silly.ai.call({ type, input })`(invoke `ai:call`)
- **THEN** 主进程 handler 构建 ContextWeaverInput → 调用 `weaveContext` → `llmService.callLLM`(非流式)
- **AND** 返回 `{ success: true, text: responseText }` 或 `{ success: false, error: '中文提示' }`
- **AND** 记录 `[ai] call type=${type} duration=${ms}ms` 日志

#### Scenario: ai:call-stream(流式)
- **WHEN** 渲染进程调用 `window.silly.ai.callStream({ type, input })`(invoke `ai:call-stream`)
- **THEN** 主进程创建 `AbortController` 并存入 `Map<taskId, AbortController>`
- **AND** 调用 `weaveContext` → `llmService.callLLM`(流式,通过 `event.sender.send('ai:stream-chunk', { taskId, chunk })` 推送)
- **AND** 完成后 `event.sender.send('ai:stream-done', { taskId, fullText })`
- **AND** 错误时 `event.sender.send('ai:error', { taskId, error: '中文提示' })`
- **AND** invoke 返回 `{ taskId }` 供渲染进程跟踪

#### Scenario: ai:cancel
- **WHEN** 渲染进程调用 `window.silly.ai.cancel(taskId)`(invoke `ai:cancel`)
- **THEN** 主进程从 Map 中取出 `AbortController` 并调用 `.abort()`
- **AND** 返回 `{ success: true }`
- **AND** 日志记录 `[ai] cancel taskId=${taskId}`

#### Scenario: weaver:build(调试)
- **WHEN** 渲染进程调用 `window.silly.weaver.build(input)`(invoke `weaver:build`)
- **THEN** 主进程调用 `weaveContext(input)` 返回完整 `ContextWeaverOutput`
- **AND** 返回值含 `messages` / `triggeredEntries` / `estimatedTokens` 字段
- **AND** 用于开发期验证编织器输出,不调用 LLM

### Requirement: 全局 ai_tasks 表追踪

系统 SHALL 在每次 `ai:call` / `ai:call-stream` 调用时向 `ai_tasks` 表插入记录,追踪任务状态。

#### Scenario: 任务记录字段
- **WHEN** 启动一次 AI 调用
- **THEN** 向 `ai_tasks` 表插入记录,字段:
  - `id`(UUID)、`project_id`(可空)、`type`(continue-write / imitate / branch / ask / deduce / distill)
  - `status`('pending' / 'running' / 'completed' / 'failed' / 'cancelled')
  - `progress`(0-100)、`progress_text`、`result`、`error`
  - `started_at`(时间戳)、`completed_at`(完成时更新)
- **AND** 调用完成(成功/失败/取消)时更新对应记录的 status 与 completed_at

### Requirement: 类型声明扩展

系统 SHALL 在 `electron-main/types/index.ts` 中补充阶段 1 所需的所有 TypeScript 类型,确保 vue-tsc 构建通过。

#### Scenario: 类型完整性
- **WHEN** 审查 `electron-main/types/index.ts`
- **THEN** 包含以下类型定义(与研发纲要 §3 / 后端方案 §3.1 一致):
  - `ChatMessage { role: 'system' | 'user' | 'assistant'; content: string; speaker?: string }`
  - `L2PerturbedConfig { temperature: number; frequency_penalty: number; presence_penalty: number; top_p: number }`
  - `SceneContext { chapterId: string; location: string; presentCharacters: string[]; mode: 'write' | 'ask' | 'deduce' }`
  - `WorldbookEntry { id; projectId; title; content; keywords: string[]; scope: 'global' | 'chapters'; position: 'system' | 'author_note'; priority: 'p0' | 'p1' | 'p2'; ... }`
  - `CharacterCard { id; projectId; name; avatarText; role; keywords; tags; fieldGroups; ... }`
  - `CharacterFieldGroup { id; characterId; fieldKey; label; preview; content; type; dialogues?: Dialogue[] }`
  - `Dialogue { speaker: string; text: string }`
  - `ContextWeaverInput { messages: ChatMessage[]; scene: SceneContext; characters: CharacterCard[]; worldbookEntries: WorldbookEntry[]; styleRole?: StyleRole; aiLevel: 'light' | 'medium' | 'heavy'; userInput: string; history: ChatMessage[] | string[] }`
  - `ContextWeaverOutput { messages: ChatMessage[]; triggeredEntries: WorldbookEntry[]; estimatedTokens: number }`
  - `AiTask { id; projectId?; type; status; progress; progressText; result?; error?; startedAt; completedAt? }`
  - `AiTaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'`

### Requirement: preload API 扩展

系统 SHALL 在 `preload.cjs` 与 `preload.ts` 中扩展 `window.silly.ai` 与 `window.silly.weaver` 命名空间。

#### Scenario: AI API 可访问
- **WHEN** 渲染进程执行 `window.silly.ai.call({ type, input })`
- **THEN** 通过 IPC invoke `ai:call` 调用主进程
- **AND** 返回 `Promise<{ success: boolean; text?: string; error?: string }>`

#### Scenario: 流式 API 与事件监听
- **WHEN** 渲染进程执行 `window.silly.ai.callStream({ type, input, onChunk, onDone, onError })`
- **THEN** 返回 `Promise<{ taskId: string }>`
- **AND** 主进程通过 `ai:stream-chunk` / `ai:stream-done` / `ai:error` 推送事件
- **AND** preload 内部通过 `ipcRenderer.on` 监听并调用对应回调

#### Scenario: 取消与编织器 API
- **WHEN** 渲染进程执行 `window.silly.ai.cancel(taskId)` / `window.silly.weaver.build(input)`
- **THEN** 分别 invoke `ai:cancel` / `weaver:build`
- **AND** `ai.cancel` 返回 `Promise<{ success: boolean }>`
- **AND** `weaver.build` 返回 `Promise<ContextWeaverOutput>`

## 权威依据与冲突解决声明

本 spec 以下列文档为权威依据,优先级从高到低:

1. **《SillyNovel 核心研发纲要(最终版)》** — 最高权威(§5 编织器逻辑、§6 去 AI 味引擎、§7 阶段 1、§9.1 蒸馏 Prompt、§9.2 L2 参数表、§9.3 IPC 速查表)
2. **《SillyNovel 后端技术实施方案 v1.1》** — §4.2 阶段 1 详细设计
3. **《后端技术实施方案审核报告》** — S1/S3/S4 已在 v1.1 修复(Semaphore 3/2、`ai:call-stream`、`weaver:build` 频道)
4. 阶段 0 已实现代码(Logger / DatabaseService / ConfigStore / main.ts / preload)

### 关键约束(与用户启动提示词一致)

1. **网络隔离**:所有 LLM 请求由主进程代理,渲染进程禁止直接 `fetch`(研发纲要 §2.3 R-01)
2. **编织器强制**:所有 LLM 调用(除蒸馏)经过 `ContextWeaver` 处理(研发纲要 §5)
3. **Semaphore 全局控制**:普通 max=3,蒸馏 max=2(研发纲要 §7 阶段 1)
4. **日志全覆盖**:所有 IPC handler / API 调用 / 错误记录日志,中文提示不暴露堆栈
5. **占位符替换**:用实际角色卡内容替换 `{{char:XX}}`,而非指令文字(与研发纲要 §5.3 一致)
6. **Worker Threads 红线**:Worker 仅纯计算,禁止访问 DB/UI(研发纲要 R-08)

### 阶段范围

本 spec 仅覆盖**阶段 1(API 代理与上下文编织引擎)**。后续阶段在阶段 1 验收通过后另行创建 spec:

- 阶段 2:角色工坊(蒸馏 / 世界书 upsert)— 依赖阶段 1 的 LLMService + DistillWorker
- 阶段 3:世界书房(CRUD / 自动提取 / 编织器集成)— 依赖阶段 1 的 ContextWeaver.matchWorldbook
- 阶段 4:写作与风格实验室 — 依赖阶段 1 的完整引擎
- 阶段 5:交互剧场 — 依赖阶段 1 的流式输出
- 阶段 6-7:打磨与打包
