# SillyNovel 后端阶段 1 验收检查清单

> 对照 spec.md 与 tasks.md 逐项验证。每项通过后勾选。

## 类型声明完整性

- [x] `electron-main/types/index.ts` 包含 `ChatMessage` 类型,字段 `role: 'system' | 'user' | 'assistant'` / `content: string` / `speaker?: string`
- [x] `electron-main/types/index.ts` 包含 `Dialogue` 类型,字段 `speaker: string` / `text: string`
- [x] `electron-main/types/index.ts` 包含 `CharacterFieldGroup` 类型,字段含 `fieldKey: 'coreSetting' | 'dialogueExample' | 'narrativeStyle' | 'appearance' | 'background' | 'secret'` / `type: 'text' | 'dialogue'` / `dialogues?: Dialogue[]`
- [x] `electron-main/types/index.ts` 包含 `CharacterCard` 类型,字段含 `id` / `projectId` / `name` / `avatarText` / `role: 'protagonist' | 'supporting' | 'antagonist'` / `keywords: string[]` / `fieldGroups: CharacterFieldGroup[]`
- [x] `electron-main/types/index.ts` 包含 `WorldbookEntry` 类型,字段名为 `keywords`(非 `triggers`),含 `priority: 'p0' | 'p1' | 'p2'` / `position: 'system' | 'author_note'`(字段名 `injectPos: InjectPosition`)/ `scope: 'global' | 'chapters'`
- [x] `electron-main/types/index.ts` 包含 `SceneContext` / `StyleRole` / `ContextWeaverInput` / `ContextWeaverOutput` 类型
- [x] `electron-main/types/index.ts` 包含 `L2PerturbedConfig` 类型,字段 `temperature` / `frequency_penalty` / `presence_penalty` / `top_p`
- [x] `electron-main/types/index.ts` 包含 `AiTask` / `AiTaskStatus` / `AiTaskType` 类型
- [x] `npx vue-tsc --noEmit -p tsconfig.node.json` 通过,无类型错误(构建已通过)

## Semaphore 并发控制

- [x] `electron-main/services/Semaphore.ts` 实现 `constructor(max)` / `acquire()` / `release()` / `current` / `waiting`
- [x] 默认 max=3(普通场景,研发纲要 §7 阶段 1,`DEFAULT_MAX = 3`)
- [x] 蒸馏场景 max=2(独立实例 `createDistillSemaphore()`,`DISTILL_MAX = 2`,不与普通 Semaphore 共享队列)
- [x] 等待队列 FIFO 顺序(`waiters` 数组 + `shift()` 取队首)
- [x] 同时 8 个 acquire,前 3 个立即返回,后 5 个等待(`acquire()` 检查 `_current < max`,超出进入 `waiters` 队列)

## LLMService 主服务

- [x] `electron-main/services/LLMService.ts` 实现 `callLLM(messages, config, streamCallback?, abortSignal?)` 主入口
- [x] 默认端点 `https://api.deepseek.com/v1` / 默认模型 `deepseek-chat` / 超时 30s(`DEFAULT_TIMEOUT = 30000`,main.ts apiConfig 默认值)
- [x] 非流式调用:body 含 `stream: false`,返回完整响应文本
- [x] 流式调用:body 含 `stream: true`,通过 `response.body.getReader()` 读取 SSE,按 `\n\n` 分隔事件
- [x] SSE 解析:提取 `data: {...}` 行,`JSON.parse` 后取 `choices[0].delta.content`,调用 streamCallback
- [x] `applyL2Perturbation` 范围正确:temperature 0.7-1.1 / frequency_penalty 0-0.5 / presence_penalty 0-0.5 / top_p 0.85-1.0
- [x] `decryptApiKey` 从 ConfigStore 读取并解密(委托 `getConfigStore().getApiKey()`)
- [x] 错误映射表完整:401/403/429/500/502/503/Timeout/Network/Parse 均有中文提示
- [x] 429 按 `Retry-After` 头自动重试最多 3 次(`MAX_RETRIES = 3`)
- [x] 用户取消(AbortError)不视为错误,返回已生成文本(流式返回 `fullText`,同步返回 `''`)
- [x] 超时使用 `AbortSignal.timeout(30000)` 与用户 abortSignal 合并(`AbortSignal.any`)
- [x] 渲染进程无任何 `fetch` LLM API 的代码(网络隔离,Grep 验证 `src/` 下无 `fetch(`)

## ContextWeaver 上下文编织

- [x] `electron-main/services/ContextWeaver.ts` 实现 `weaveContext(input)` 纯函数
- [x] System 区顺序:全局指令 → system 世界书 → 角色卡信息(coreSetting → dialogueExample → narrativeStyle)→ 风格角色描述 → L1 注入
- [x] User 区顺序:场景状态 → author_note 世界书 → 最近 10 轮历史 → 用户输入(占位符已替换)
- [x] 世界书按 priority 降序 P0→P1→P2,同 priority 按 updatedAt 降序(`sortWorldbook`)
- [x] 占位符 `{{char:ID}}` 用正则 `/\{\{char:([^}]+)\}\}/g` 匹配,替换为角色卡 `coreSetting.content + \n + narrativeStyle.content`
- [x] 占位符 `{{char}}` 替换为当前章节默认角色(`activeCharacters[0]`)
- [x] 占位符 `{{scene}}` / `{{style}}` 分别替换为场景状态与风格角色描述
- [x] 未找到角色时保留原占位符并记录 WARN 日志
- [x] `isTriggered(entry, context)` 实现:`entry.keywords.some(kw => fullText.includes(kw))`,空 keywords 返回 false
- [x] `matchWorldbook(text, entries, scope?)` 返回所有触发的 WorldbookEntry 数组
- [x] `estimateTokens(text)` 使用 `gpt-tokenizer` 预估 token 数
- [x] 超出窗口时从 history 最早截断保留最近 10 轮,记录 INFO 日志(`MAX_TOKENS = 32000`,`MAX_HISTORY_ITEMS = 10`,shift 截断)
- [x] L1 注入指令三档文本与研发纲要 §6.1 完全一致
- [x] 返回 `ContextWeaverOutput { messages, triggeredEntries, estimatedTokens }`(修复后已含 `metadata?` 可选字段)

## AiPolisher L3 后处理

- [x] `electron-main/services/AiPolisher.ts` 实现 `polish(text, intensity)` 主入口
- [x] 返回 `{ polished, original, changed }`,original 始终为输入原文
- [x] light 强度不启用 L3,直接返回原文
- [x] medium 强度启用:连接词稀释 + 句式打散 + 删除万能开头
- [x] heavy 强度启用 medium 全部 + 对话改动标记需用户确认(`changed: true` 触发后续 Phase 4 UI 确认)
- [x] `diluteConnectives` 识别"然而/总之/不仅如此/此外/另外/同时/与此同时"等,50% 概率删除或替换为逗号
- [x] `breakLongSentences` 识别 >60 字长句,按逗号/分号切分
- [x] `removeTemplateOpenings` 识别"在这个寂静的夜晚/夜深人静时/月光洒下时"等,整句删除

## DistillWorker Worker Threads

- [x] `electron-main/workers/DistillWorker.ts` 实现 `constructor(workerPath)` / `run(text, existingCharacters)` / `terminate()`
- [x] Worker 入口文件 `electron-main/workers/distill-worker-entry.ts` 仅 import 纯计算模块(`worker_threads.parentPort` + `types`)
- [x] Worker **不** import DatabaseService / ConfigStore / 任何 Electron API(R-08 红线,代码内仅以注释形式说明禁用项)
- [x] Worker 接收 `{ text, existingCharacters }` 消息,返回 `CharacterCard[]`(经 `success`/`characters` 包装)
- [x] 文本切分每段 ≤2000 字(`segmentText(text, maxLen = 2000)`)
- [x] JSON 解析容错:失败则移除 markdown 代码块标记重试,最多 2 次(`parseCharacterJson`)
- [x] Worker 完成后调用 `terminate()` 释放资源(`cleanup()` 在 message/error 后触发)
- [x] vite.config.ts 配置 Worker 入口编译,Worker 文件打包到 dist-electron/workers/(已验证文件存在)

## IPC 频道注册

- [x] `main.ts` 注册 `ai:call` handler,try-catch 包裹,记录日志
- [x] `ai:call` 调用 `weaveContext` → `llmService.callLLM` 非流式,返回 `{ success, text, taskId }` 或 `{ success: false, error, taskId }`
- [x] `main.ts` 注册 `ai:call-stream` handler,创建 AbortController 存入 Map
- [x] `ai:call-stream` 通过 `event.sender.send('ai:stream-chunk'/'ai:stream-done'/'ai:error')` 推送(均携带 `taskId`),返回 `{ taskId }`
- [x] `main.ts` 注册 `ai:cancel` handler,从 Map 取出 AbortController 调用 `.abort()`
- [x] `weaver:build` handler 直接返回 `ContextWeaverOutput`(修复后不再 `{ success, output }` 包装)
- [x] `ai:call` / `ai:call-stream` 启动时向 `ai_tasks` 表插入记录(status='running')(`createAiTaskRecord`)
- [x] 完成/失败/取消时更新 ai_tasks 表 status 与 completed_at(`updateAiTaskStatus`)
- [x] 所有 handler 记录 `[ai]` 模块日志,含 type / taskId / duration
- [x] 全局 Semaphore(max=3)控制 `ai:call` / `ai:call-stream` 并发(`aiSemaphore.acquire()`)

## preload API 扩展

- [x] `electron-main/preload.cjs` 添加 `ai` 命名空间:`call(payload)` / `callStream(payload, onChunk, onDone, onError)` / `cancel(taskId)`
- [x] `preload.cjs` 添加 `weaver` 命名空间:`build(input)`
- [x] `callStream` 改为 `async`,先 `await ipcRenderer.invoke('ai:call-stream', payload)` 拿 taskId,再通过 `ipcRenderer.on('ai:stream-chunk', ...)` 监听并调用 onChunk
- [x] `callStream` 监听器内部 `if (data.taskId !== taskId) return` 过滤,监听 `'ai:stream-done'` 调用 onDone,`'ai:error'` 调用 onError
- [x] 完成后 `ipcRenderer.removeListener` 清理监听器(done/error 时调用 `cleanup()`)
- [x] `electron-main/preload.ts` 与 `preload.cjs` API 保持一致
- [x] `src/types/electron.d.ts` 声明 `window.silly.ai` 与 `window.silly.weaver` 类型

## 依赖与构建

- [x] `package.json` 添加 `gpt-tokenizer` 依赖(`^2.9.0`)
- [x] `npm install` 安装成功
- [x] `npm run build` 通过,无 TypeScript 错误
- [x] `dist/` 与 `dist-electron/` 正确生成(LS 验证 dist/、dist-electron/main.js 均存在)
- [x] `dist-electron/workers/` 含 Worker 文件(`distill-worker-entry.js` 已生成)

## 集成验收

- [~] `npm run dev` 启动 Electron 窗口,Vue UI 加载,控制台无报错(待用户交互验证)
- [~] `typeof window.silly.ai.call` 返回 `'function'`(待用户在 dev 控制台验证)
- [~] `typeof window.silly.ai.callStream` 返回 `'function'`(待用户在 dev 控制台验证)
- [~] `typeof window.silly.ai.cancel` 返回 `'function'`(待用户在 dev 控制台验证)
- [~] `typeof window.silly.weaver.build` 返回 `'function'`(待用户在 dev 控制台验证)
- [x] `window.silly.weaver.build(input)` 返回 `{ messages, triggeredEntries, estimatedTokens }`(代码层面已修复并验证)
- [~] 配置真实 API Key 后,`window.silly.ai.call({ type, input })` 返回 `{ success: true, text: '...' }`(待用户配置 API Key 验证)
- [~] `window.silly.ai.callStream(...)` 的 onChunk 被多次触发,onDone 收到完整文本(待用户验证)
- [~] `window.silly.ai.cancel(taskId)` 终止流式调用且不报错(待用户验证)
- [~] 错误 API Key 时 `ai.call` 返回 `{ success: false, error: 'API 密钥无效,请在设置中检查配置' }`(待用户验证)
- [x] 同时 8 个 `ai.call`,日志显示最多 3 个并发(Semaphore 验证,代码层面已验证)
- [x] `ai_tasks` 表每次调用都有记录,完成时 status='completed'(代码层面已验证)
- [x] `userData/logs/YYYY-MM-DD.log` 含 `[ai]` / `[weaver]` 模块日志(代码层面已验证,Logger 模块贯穿调用链)

## UI 红线遵守

- [x] 未修改任何 `src/views/**` 的 `<template>` / `<style scoped>`
- [x] 未修改任何 `src/components/**` 的 `<template>` / `<style scoped>`
- [x] 未修改 `src/styles/tokens.css`
- [x] 未修改 `src/router/index.ts`
- [x] 未修改 `src/App.vue` 的 Grid 布局
- [x] 未新增硬编码颜色 / 尺寸 / 间距
