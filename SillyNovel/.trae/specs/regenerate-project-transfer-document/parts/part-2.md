# 4. 架构分层与进程模型

SillyNovel 基于 Electron 31 + Vue 3 + TypeScript 构建，采用典型的 Electron 四层架构：主进程、Preload 桥接、渲染进程、Worker Threads。各层职责严格隔离，通过 IPC 与 postMessage 通信，所有用户数据本地存储，渲染进程不直接访问网络或文件系统。

## 4.1 主进程职责

主进程由 `electron-main/main.ts` 入口启动，承担窗口管理、IPC 注册、数据库、LLM 代理、文件系统、全局快捷键、CSP 配置、应用生命周期等核心职责。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| 应用入口 | `electron-main/main.ts` | `app.whenReady()` 串联初始化链：Semaphore → ConfigStore → apiKey 加密迁移 → import-config.json 一次性导入 → DatabaseService → MigrationService → ensureDefaultProject → electron-store `styleCards` 迁移到 `style_roles` 表 → ensureDefaultStyleTemplates → registerIpcHandlers → CSP → createWindow |
| 窗口管理 | `electron-main/main.ts` | `createWindow()` 创建 `BrowserWindow`（1440×900），`autoHideMenuBar: true` + `titleBarStyle: 'hidden'` + `setMenuBarVisibility(false)` 隐藏原生菜单栏；`webPreferences` 强制 `contextIsolation: true` + `nodeIntegration: false` + `sandbox: true`；生产环境 `devTools: !app.isPackaged`；CDP 调试时通过 `--remote-debugging-port` 显式打开 DevTools |
| 关闭拦截 | `electron-main/main.ts` | `mainWindow.on('close')` 拦截关闭，通过 `window:check-dirty` 事件询问渲染进程脏数据，渲染进程回复 `'close' \| 'cancel'` 后决定是否销毁；带 10 秒超时强制关闭兜底，`closingGuard` 防止重复触发 |
| IPC 注册 | `electron-main/main.ts` | `registerIpcHandlers()` 创建 `IpcContext`（含 `mainWindow`、`abortControllers`、`importMetaCache`、`aiSemaphore`），按 16 个 `register*IpcHandlers(ctx)` 函数分发到 `electron-main/ipc/*.ts` |
| 数据库 | `electron-main/services/DatabaseService.ts` | `initDatabaseService(dbPath)` 初始化 better-sqlite3 同步连接；`MigrationService` 执行 14 个迁移脚本；`ensureDefaultProject()` 幂等创建 `default-project`；`ensureDefaultStyleTemplates()` 插入 3 张预设风格卡（古风雅韵 / 现代都市 / 科幻冷峻） |
| 配置存储 | `electron-main/services/ConfigStore.ts` | `initConfigStore()` 初始化 electron-store；`migrateApiKeyEncryption()` 一次性迁移旧版 safeStorage 加密 apiKey 为明文；支持 `import-config.json` 一次性明文导入后删除 |
| LLM 代理 | `electron-main/services/LLMService.ts` | 渲染进程与 Worker Threads 均不直接访问网络，所有 LLM 请求由主进程 `LLMService` 统一代理；支持 OpenAI 兼容端点（`/v1/chat/completions` SSE 流式）与 Anthropic 原生 API；`Semaphore`（max=3）控制并发 |
| 信号量 | `electron-main/services/Semaphore.ts` | 主进程全局 `aiSemaphore = new Semaphore(3)`，延迟到 `app.whenReady()` 内初始化避免 Logger 路径回退 |
| 全局异常 | `electron-main/main.ts` | `process.on('uncaughtException')` / `process.on('unhandledRejection')` 捕获异常，仅记录日志 + `dialog.showErrorBox` 提示用户，不自动退出避免数据丢失 |
| 应用退出 | `electron-main/main.ts` | `app.on('before-quit')` 中止所有 `abortControllers` 中的 AI 流、`globalShortcut.unregisterAll()`、`getDatabaseService().close()` |
| 全局快捷键 | `electron-main/ipc/shortcut.ts` | 通过 `globalShortcut` 注册/注销系统级快捷键，触发时通过 `shortcut:triggered` 事件通知渲染进程 |

## 4.2 渲染进程职责

渲染进程入口为 `src/main.ts`，基于 Vue 3 + Pinia + Vue Router 构建完整 UI，通过 `window.silly` 访问主进程能力。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| 应用入口 | `src/main.ts` | `createApp(App)` + `app.use(createPinia())` + `app.use(router)` + `app.mount('#app')`；引入 `styles/tokens.css`（设计令牌）与 `styles/ui-components.css`（组件样式） |
| UI 组件 | `src/App.vue` 及 `src/components/**/*.vue` | Vue 3 单文件组件，使用 Naive UI 作为基础组件库，根级包裹 `<n-message-provider>` 与 `<n-dialog-provider>` 提供 message/dialog 上下文 |
| 状态管理 | `src/stores/*.ts` | 8 个 Pinia store：`writing`、`creation`、`character`、`worldbook`、`style`、`theater`、`settings`、`projectContext`；`projectContext` 托管 `currentProjectId` / `currentChapterId`，消除子 store 循环依赖 |
| 路由 | `src/router/index.ts` | Vue Router 管理页面切换（写作、角色、世界书、风格、剧场、设置等） |
| IPC 调用 | `src/stores/*.ts` 及组件 | 通过 `window.silly.*` 命名空间调用主进程 IPC，所有 Vue reactive proxy 对象在 IPC 序列化前通过 `JSON.parse(JSON.stringify())` 或 `toPlain()` 深拷贝为普通对象 |
| 竞态保护 | `src/utils/raceGuard.ts` | `createRaceGuard()` 提供 `acquire()` / `isValid(token)` 令牌机制，项目切换/快速操作时丢弃过期回调 |
| 错误报告 | `src/utils/errorReport.ts` | `reportError(scope, action, err, showMessage)` 统一错误处理，向用户展示中文提示 |
| 设计令牌 | `src/styles/tokens.css` | 所有 CSS 值使用设计令牌（`--bg-base-default`、`--text-default` 等），2K 分辨率（`min-width: 1920px` + `min-resolution: 1.5dppx`）媒体查询调整字号 |

## 4.3 Worker Threads 职责

Worker Threads 用于将 CPU 密集的蒸馏任务隔离在独立线程，避免阻塞主进程事件循环。Worker 文件严禁导入 Electron / DB / Logger / LLMService（红线约束），仅做纯计算，LLM 请求通过 `parentPort` 反向请求主进程代理。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| Worker 包装类 | `electron-main/workers/DistillWorker.ts` | 主进程侧 `DistillWorker` 类管理 Worker 生命周期；`run(sourceText, existingCharacters, apiConfig, mode, humanityLevel, existingWorldbook, onProgress, onSegmentProgress)` 启动蒸馏；`terminate()` 取消；监听 Worker 的 `llm-request` / `dialogue-completion-request` 消息，调用 `LLMService` 后通过 `postMessage` 返回 `llm-response` / `dialogue-completion-response` |
| Worker 入口 | `electron-main/workers/distill-worker-entry.ts` | Worker Thread 内运行，纯计算；包含 `segmentText`（按段落切分，单段 ≤ 字符上限）、`parseCharacterJson` / `parseWorldbookJson` / `parseStyleJson` / `parsePresetJson`（JSON 解析 + 3 次重试 + 截断容错 `extractCompleteJsonObjects`）、`deduplicateCharacters` / `deduplicateWorldbookEntries`（去重）、`checkCharacterFieldCompleteness` / `checkWorldbookFieldCompleteness` / `checkStyleFieldCompleteness`（字段完整率检测）、`SimpleSemaphore`（max=4 并发控制）、`requestLlm()`（通过 `parentPort` 请求 LLM，requestId 分发） |
| 支持模式 | `electron-main/workers/distill-worker-entry.ts` | 4 种 `DistillMode`：`character`（角色卡，完整率阈值 85%）、`worldbuilding`（世界书，90%）、`style`（风格指纹，80%）、`preset`（创作预设方案） |
| 类型守卫 | `electron-main/types/guards.ts` | `isCharacterResult` / `isWorldbookResult` / `isStyleResult` / `isPresetResult` 对 `DistillResult` 联合类型做 null 检查与判别字段检查，主进程 `executeDistill` 消费时必须使用类型守卫区分后再写入 DB |

## 4.4 Preload 职责

Preload 脚本由 `electron-main/preload.ts` 编译为 `preload/preload.cjs`，通过 `contextBridge.exposeInMainWorld('silly', api)` 暴露类型安全的 API 命名空间到渲染进程。`contextIsolation: true` 确保 preload 与渲染进程隔离，渲染进程仅能通过 `window.silly.*` 访问白名单 IPC 通道。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| IPC 桥接 | `electron-main/preload.ts` | 所有 `ipcRenderer.invoke('channel', ...args)` 调用封装为命名空间方法，渲染进程不直接接触 `ipcRenderer` |
| 类型安全 | `electron-main/preload.ts` + `src/types/electron.d.ts` | API 参数与返回值均标注具体类型（如 `aiLevel: 'off' \| 'light' \| 'medium' \| 'heavy'`、`style.analyze` 返回 `Promise<{ success; fingerprint?; structuralStyle?; authorFingerprint?; narrativeConstraint?; error? }>`），关键 API 与 `main.ts` handler 双向匹配 |
| 事件监听 | `electron-main/preload.ts` | `onStreamChunk` / `onStreamDone` / `onStreamError` / `onStreamProgress` / `onTruncated` / `onWorldbookTriggered` / `onCheckDirty` / `onOpen`（search） / `onTriggered`（shortcut） / `onProgress`（distill） / `onDistillProgress` / `onEvaluateProgress` 返回取消监听函数，组件 `onUnmounted` 时调用避免泄漏 |
| 流式调用 | `electron-main/preload.ts` | `ai.callStream` 先 `await invoke('ai:call-stream')` 拿到 `taskId`，再注册 `ai:stream-chunk` / `ai:stream-done` / `ai:stream-error` 监听器，监听器内部按 `data.taskId !== taskId` 过滤避免并发串扰；带 15 分钟安全超时；Promise 在 `done` / `error` 事件后才 resolve/reject |
| db 命名空间 | `electron-main/preload.ts` | `db.query` 仅在 `NODE_ENV === 'development'` 暴露，生产环境不暴露原始 SQL 接口 |

## 4.5 IPC 通信架构

IPC 通信统一采用 `ipcRenderer.invoke(channel, ...args)` → `ipcMain.handle(channel, handler)` 的请求-响应模型。主进程通过 `electron-main/ipc-utils.ts` 的 `withErrorHandler(handler, code)` 高阶函数包裹所有 handler，统一捕获异常、记录日志、通过 `mapErrorToChinese` / `mapSqliteError` 将技术错误映射为中文提示，避免向用户暴露技术栈。

| 通信方向 | 机制 | 示例 |
| --- | --- | --- |
| 渲染进程 → 主进程（请求-响应） | `ipcRenderer.invoke` → `ipcMain.handle` | `window.silly.ai.call(payload)` → `ai:call` handler |
| 主进程 → 渲染进程（事件推送） | `webContents.send` → `ipcRenderer.on` | `safeSend(sender, 'ai:stream-chunk', data)` → `onStreamChunk` 监听器 |
| 渲染进程 → 主进程（事件回复） | `ipcRenderer.send` → `ipcMain.on` / `ipcMain.once` | `window:check-dirty-reply` 回复脏数据检查结果 |
| 主进程 → 渲染进程（一次性查询） | `webContents.send` + `ipcMain.once` | `window:check-dirty` 询问脏数据，等待 `window:check-dirty-reply` 一次性回复 |

IPC handler 按模块拆分到 `electron-main/ipc/*.ts`，每个文件导出 `register*IpcHandlers(ctx: IpcContext)` 函数，由 `main.ts` 统一注册。`IpcContext` 携带 `mainWindow`、`abortControllers`（AI 流式调用取消映射）、`importMetaCache`（项目导入 meta 缓存）、`aiSemaphore`（全局并发信号量）。

## 4.6 Worker 通信架构

Worker Threads 通过 `worker_threads` 模块的 `parentPort.postMessage` / `Worker.postMessage` 双向通信。Worker 不直接访问 LLMService，所有 LLM 请求反向通过 `parentPort` 发送给主进程 `DistillWorker`，由主进程代理调用 `LLMService` 后回传结果。

| 通信方向 | 消息类型 | 说明 |
| --- | --- | --- |
| 主进程 → Worker | `start` | `DistillWorker.run()` 通过 `worker.postMessage({ type: 'start', sourceText, existingCharacters, apiConfig, mode, humanityLevel, existingWorldbook })` 启动蒸馏 |
| Worker → 主进程 | `llm-request` | Worker 调用 `requestLlm()` 时通过 `parentPort.postMessage({ type: 'llm-request', requestId, messages, apiConfig, stream })` 请求 LLM 调用 |
| 主进程 → Worker | `llm-response` | 主进程 `DistillWorker` 监听 `llm-request`，调用 `LLMService` 后通过 `worker.postMessage({ type: 'llm-response', requestId, text/error })` 回传 |
| Worker → 主进程 | `dialogue-completion-request` | Worker 请求对话补全（带历史消息） |
| 主进程 → Worker | `dialogue-completion-response` | 主进程回传对话补全结果 |
| Worker → 主进程 | `progress` | Worker 上报进度 `{ stage, percent, message }`，主进程通过 `distill:progress` 事件转发给渲染进程 |
| Worker → 主进程 | `done` / `error` | Worker 完成 or 失败，主进程通过 `distill:run` IPC 返回结果 |
| 主进程 → Worker | `terminate` | `DistillWorker.terminate()` 主动终止 Worker |

Worker 内 `requestLlm()` 使用全局 `Map<requestId, { resolve, reject }>` 分发响应，支持并发 LLM 请求。`SimpleSemaphore`（max=4）控制 Worker 内并发 LLM 调用上限。主进程侧 `executeDistill` 设置整体超时 3600 秒（60 分钟）、单段超时 600 秒（10 分钟），超时通过 `dynamicTimeout.ts` 的 `computeDynamicTimeout` 动态计算（30s + 每 500 字 10s + 每 4096 tokens 30s，本地模型 3x，上限 600s）。

## 4.7 四层架构图

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        渲染进程 (Renderer)                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │  Vue 3 UI    │  │  Pinia Store │  │  Vue Router              │  │
│  │  (App.vue +  │←→│  (writing /  │  │  (写作/角色/世界书/       │  │
│  │  components) │  │   creation / │  │   风格/剧场/设置)        │  │
│  │              │  │   character /│  │                          │  │
│  │  Naive UI    │  │   worldbook /│  └──────────────────────────┘  │
│  │              │  │   style /    │                                │
│  │              │  │   theater /  │                                │
│  │              │  │   settings / │                                │
│  │              │  │   projectCtx)│                                │
│  └──────┬───────┘  └──────┬───────┘                                │
│         │ window.silly.* (contextBridge 暴露)                       │
└─────────┼─────────────────┼─────────────────────────────────────────┘
          │                 │
          ↓ ipcRenderer     ↑ webContents.send
┌─────────┼─────────────────┼─────────────────────────────────────────┐
│        Preload (preload/preload.cjs)                                 │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  contextBridge.exposeInMainWorld('silly', api)               │   │
│  │  命名空间: settings/db/distill/deep/preset/export/dialog/    │   │
│  │           window/app/ai/weaver/style/creation/theater/       │   │
│  │           trash/character/chapter/search/shortcut/project/   │   │
│  │           worldbook/log + onWorldbookTriggered               │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────┬─────────────────┬─────────────────────────────────────────┘
          │ ipcMain.handle  │ worker.postMessage
          ↓                 ↓
┌─────────────────────────────────────────────────────────────────────┐
│                        主进程 (Main)                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │ IPC Handlers │  │ Services     │  │ Lifecycle                │  │
│  │ (ipc/*.ts)   │  │ - Database   │  │ - app.whenReady          │  │
│  │ 16 个 register │  │ - ConfigStore│  │ - before-quit           │  │
│  │  函数         │  │ - LLMService │  │ - uncaughtException      │  │
│  │ withErrorHandler│ │ - ContextWeaver│ - window:check-dirty    │  │
│  │              │  │ - AiPolisher │  └──────────────────────────┘  │
│  │ IpcContext:  │  │ - EvaluateSvc│                                │
│  │  mainWindow  │  │ - StyleAnalyz│                                │
│  │  abortCtrls  │  │ - Semaphore  │                                │
│  │  importMeta  │  │ - Logger     │                                │
│  │  aiSemaphore │  │ - Migrations │                                │
│  └──────┬───────┘  └──────┬───────┘                                │
│         │                 │                                          │
│         │    parentPort.postMessage / worker.postMessage            │
│         ↓                 ↓                                          │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              Worker Threads (distill-worker-entry.ts)        │   │
│  │  纯计算: segmentText / parseXxxJson / deduplicateXxx /       │   │
│  │          checkXxxFieldCompleteness / SimpleSemaphore         │   │
│  │  LLM 请求反向通过 parentPort → DistillWorker → LLMService    │   │
│  │  红线: 不导入 Electron / DB / Logger / LLMService            │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

# 5. 核心模块详解

SillyNovel 共有 9 大核心模块，覆盖创作、角色、世界书、风格、剧场、蒸馏、深度分析、ContextWeaver、Crash Recovery。各模块在渲染进程通过 Pinia store 管理 UI 状态，在主进程通过 IPC handler + Service 处理业务逻辑，所有 LLM 请求经 ContextWeaver 编织上下文后由 LLMService 代理调用。

## 5.1 创作模块

创作模块是 SillyNovel 的核心功能，支持三种创作模式：写作（从无到有）、续写（从有到更多）、仿写（从彼到此），通过 19 个高阶创作控制项 + 6 个滑块档位（吸附到 0/2.5/5/7.5/10）精细控制生成结果。

| 维度 | 内容 |
| --- | --- |
| 职责 | 三种创作模式（writing/continue/rewrite）、19 个高阶控制项、6 个档位滑块、5 个内置预设方案、配置快照撤销、输出区流式生成、结果评估、微调、深度分析提取预设加载、草稿持久化 |
| 关键文件 | `src/stores/creation.ts`（832 行，主 store）、`src/stores/writing.ts`（续写/仿写/分支生成/智能排版复用 `buildWeaverInput`）、`electron-main/services/context-weaver/slider-instructions.ts`（滑块档位 LLM 提示词）、`electron-main/ipc/ai.ts`（`ai:call` / `ai:call-stream`）、`electron-main/ipc/creation.ts`（草稿持久化） |
| 关键函数 | `buildWeaverInput(userInput, overrideMode?)` 收集角色/世界书/关系网络/风格卡/场景/临时指令，组装 `ContextWeaverInput`（深拷贝为普通对象）；`streamToEditor(input)` 调用 `ai.callStream` 流式输出到输出区；`generateWriting()` / `generateContinue(customContext?)` / `generateRewrite()` 三种模式入口；`applyPreset(name)` 应用内置或提取的预设；`pushSnapshot()` / `popSnapshot()` 配置快照栈（最多 10 个，Ctrl+Z 撤销）；`refineResult(instruction)` 微调；`evaluateResult(rating)` 本地启发式评估；`cancelGeneration()` 取消；`saveDraft()` / `loadDraft(projectId)` 草稿持久化（防抖 3 秒） |
| 数据流 | 用户输入控制项 → `buildWeaverInput` 收集资产 → `streamToEditor` 调用 `ai.callStream`（type='create'，maxTokens=8192）→ 主进程 `ai:call-stream` handler → ContextWeaver 编织 12 层 system 消息 → LLMService SSE 流式 → `ai:stream-chunk` 实时推送 → `onChunk` 累积到 `outputContent` → `onDone` 清理 `{{char:XX}}` 占位符 + 显示评估条 + 注册 Ctrl+Z 撤销 → 用户确认 `appendToEditor()` 追加到 `editorContent` |
| 关联模块 | 角色模块（`characterIntentions` 过滤激活角色）、世界书模块（条目 + 关系网络）、风格模块（`toStyleRole` 转换）、设置模块（`humanityLevel` 作为 `aiLevel`）、writing 模块（`setGenerating` / `editorContent` / `setEditorContent`）、深度分析模块（`extractedPresets` 加载） |

## 5.2 角色模块

角色模块管理角色卡（CharacterCard），含深度字段（corePersona/hiddenPersona/realPersona/thoughtFragment/reactionPattern/appearanceJson）与旧 fieldGroup 兼容字段，支持 CRUD、导入导出、蒸馏提取、单字段更新、对话示例保存。

| 维度 | 内容 |
| --- | --- |
| 职责 | 角色 CRUD、按项目隔离加载、蒸馏提取（mode='character'）、单字段更新、对话示例保存、导入导出、深度字段优先注入 |
| 关键文件 | `src/stores/character.ts`（store）、`electron-main/ipc/character.ts`（`character:*` IPC）、`electron-main/ipc/db.ts`（`db:character:*` CRUD）、`electron-main/services/transform/characterTransform.ts`（`characterCardToRow` / `characterRowToCard`）、`electron-main/services/transform/characterFieldTransform.ts`（字段组转换）、`electron-main/services/context-weaver/system-builders.ts`（`buildCharacterInfo` 注入） |
| 关键函数 | `loadCharacters(projectId?)` 按项目加载（竞态保护 `loadRequestGuard`）；`saveCharacter(character)` 深拷贝后保存 + 刷新列表；`runDistill(text)` 调用 `distill:run` mode='character'，用 `isCharacterResult` 类型守卫收窄结果；`saveDistillResults(selectedIds)` 批量保存预览角色；`loadCharacterById` / `createCharacter` / `updateCharacterField` / `saveDialogueExample` 新命名空间便捷方法 |
| 数据流 | 渲染进程 `loadCharacters` → `db:character:list` → 主进程批量 JOIN 查询（消除 N+1，1+2N → 3 次查询）→ 返回 `CharacterCard[]`；保存时主进程 `saveCharacter` 事务内 UPSERT 角色 → 软删除旧字段组 + 插入新字段组 → 重建关系 → 联动 upsert 世界书条目（`char-wb-${id}` 汇总条目 + `char-wb-${id}-${fieldKey}` 字段条目，根据标题关键词差异化设置 injectPos/priority：含"秘密"→author_note+p0，含"风格"→author_note+p1，其余→system+p1） |
| 关联模块 | 世界书模块（联动创建角色相关条目）、创作模块（`characterIntentions` 过滤激活角色）、剧场模块（在场角色选择）、蒸馏模块（mode='character'）、ContextWeaver（`buildCharacterInfo` 注入深度字段优先） |

## 5.3 世界书模块

世界书模块管理设定条目（WorldbookEntry），支持 P0/P1/P2 三级优先级、system/author_note 注入位置、关键词触发匹配、P2 关系网络（WorldbookRelation）、AI 提取、导出。

| 维度 | 内容 |
| --- | --- |
| 职责 | 条目 CRUD、按项目隔离加载、P0/P1/P2 三级优先级、system/author_note 注入位置、关键词触发匹配、P2 关系网络 CRUD、AI 提取（`worldbook:extract-from-text`）、导出 JSON、触发高亮、注入状态展示 |
| 关键文件 | `src/stores/worldbook.ts`（store）、`electron-main/ipc/worldbook.ts`（`worldbook:*` IPC）、`electron-main/ipc/db.ts`（`db:worldbook:*` CRUD）、`electron-main/services/transform/worldbookTransform.ts`（`worldbookEntryToRow` / `worldbookRowToEntry` / `relationRowToObject`）、`electron-main/services/context-weaver/utils.ts`（`isTriggered` 关键词匹配）、`electron-main/services/context-weaver/system-builders.ts`（`buildL2Block` 注入 system 条目）、`electron-main/services/context-weaver/user-message.ts`（author_note 条目注入用户消息） |
| 关键函数 | `loadEntries(projectId?)` 按项目加载（缺失 projectId 时惰性解析，绝不加载全量）；`saveEntry` / `deleteEntry` 软删除；`highlightTriggered(ids)` 高亮 2 秒；`setLastInjectionStatus(count, names)` 注入状态；`loadRelations` / `createRelation` / `saveRelation` / `deleteRelation` P2 关系网络；`extractFromText(text, projectId?)` AI 提取；`exportWorldbook` 导出 |
| 数据流 | ContextWeaver 调用 `isTriggered(entry, { userInput, history, sceneLocation })` 关键词匹配 → 分类为 `p0Entries`（P0 强制注入）/ `systemEntries`（system 位置）/ `authorNoteEntries`（author_note 位置）→ `buildL2Block` 注入 system 条目到 L2 指令块 → `buildUserNonHistoryParts` 注入 author_note 条目 + P0 条目 + 关系网络到用户消息 → 触发的条目 ID 通过 `worldbook:triggered` 事件推送给渲染进程 `highlightTriggered` |
| 关联模块 | 角色模块（联动创建 `char-wb-*` 条目）、创作模块（`forcedWorldbookEntryIds` 强制注入）、剧场模块（场景匹配）、ContextWeaver（P0/P1/P2 分级注入 + 仲裁框架 `generateArbitrationHints`） |

## 5.4 风格模块

风格模块管理风格卡（StyleCard），支持四层风格指纹：styleFingerprint（技术性，9 字段含 emotionalResonance）、structuralStyle（结构性，8 字段）、authorFingerprint（作者思想，4 字段）、narrativeConstraint（叙事约束，5 字段），通过 LLM 分析文本生成完整风格卡。

| 维度 | 内容 |
| --- | --- |
| 职责 | 风格卡 CRUD、按项目隔离加载、按项目持久化激活（`projects.active_style_id`）、四层风格指纹 LLM 分析（`style:analyze`）、从文本自动生成完整风格卡（`style:generate-from-text`）、风格卡导入导出 JSON、预设方案管理（`preset:*`）、风格历史加载、分支采纳、结果采纳、配置更新 |
| 关键文件 | `src/stores/style.ts`（store）、`electron-main/ipc/style.ts`（`style:*` + `preset:*` IPC）、`electron-main/services/StyleAnalyzer.ts`（`analyzeStyle` 调用 LLM + `DEEP_STYLE_EXTRACT_PROMPT`）、`electron-main/services/transform/styleTransform.ts`（`styleCardToRow` / `styleRowToCard` / `presetRowToCard`）、`electron-main/services/context-weaver/system-builders.ts`（`buildL3Block` 注入四层指纹）、`src/utils/styleAdapter.ts`（`toStyleRole` StyleCard → StyleRole 转换） |
| 关键函数 | `loadStyleCards(projectId?)` 加载 + 恢复持久化激活 ID；`saveStyleCard(card)` 保存；`analyzeStyle(text)` 调用 `style:analyze` 写入四层指纹（竞态保护 `analyzeStyleGuard`）；`generateFromText(text, name?)` 从文本生成完整风格卡；`createEmptyStyleCard` 创建空卡（含 9 字段 styleFingerprint 默认值，`emotionalResonance: ''`）；`deactivateCurrentStyle` 项目切换时重置 |
| 数据流 | `style:analyze` → `StyleAnalyzer.analyzeStyle` 调用 LLM（`DEEP_STYLE_EXTRACT_PROMPT`）→ 返回 `StyleAnalysisResult`（含 fingerprint + structuralStyle? + authorFingerprint? + narrativeConstraint?）→ `parseStyleJson` 解析（`normalizeStyleFingerprint` 字段兜底 + `sanitizeNarrativeConstraint` "不适用"清洗）→ 写入 `style_roles` 表的 `style_fingerprint_json` / `structural_style_json` / `author_fingerprint_json` / `narrative_constraint_json` 四列 → ContextWeaver `buildL3Block` 读取并注入 L3 指令块 |
| 关联模块 | 创作模块（`toStyleRole` 转换 + `currentStyle`）、剧场模块（`toStyleRole` 转换）、ContextWeaver（L3 指令块 + `buildGuidanceLayer` 理念传递指导）、深度分析模块（StyleAnalyzer 共用 `DEEP_STYLE_EXTRACT_PROMPT`） |

## 5.5 剧场模块

剧场模块提供交互式对话推演，支持 ask（询问单个角色）与 god（上帝指令推演多角色）两种模式，推演结果按"角色名：对话内容"格式解析为气泡消息，可插入到正文或保存为角色对话示例。

| 维度 | 内容 |
| --- | --- |
| 职责 | 对话推演（ask/god 模式）、消息历史分页加载（初始 50 条 + 加载更多）、场景上下文持久化（`chapters.tags` 的 `__scene__:` 标记）、推演控制项（5 个滑块 + 推演风格 + 前情提示 + 角色行为提示）、消息转 Markdown 插入正文、保存对话示例到角色卡、项目切换刷新 |
| 关键文件 | `src/stores/theater.ts`（store）、`electron-main/ipc/theater.ts`（`theater:*` IPC，8 个通道）、`electron-main/ipc/db.ts`（`db:chat-history:*` 历史持久化）、`electron-main/services/context-weaver/system-builders.ts`（`buildTheaterInstructions` 推演指令） |
| 关键函数 | `sendMessage(text, characters, contextText?)` 推演入口（竞态保护 `sendMessageGuard`，零角色防御，历史快照 slice 末尾 20 条）；`parseTheaterResponse(text)` 按"角色名："前缀拆分气泡（同时匹配全角：和半角:）；`loadHistory(projectId?)` 分页加载；`loadMoreHistory` 加载更早历史；`loadScene(chapterId)` 从 `chapters.tags` 回填场景；`insertToEditor(insertFn?)` 最近 5 条 assistant 消息转 Markdown；`saveAsDialogueExample(msg, characterId)`；`refreshForProject(projectId)` 项目切换刷新 |
| 数据流 | `sendMessage` 收集历史快照 + 角色卡 + 世界书 + 关系网络 + 风格卡 + 推演控制项 + 场景上下文 + 占位符 → 深拷贝 → `theater:send` IPC → 主进程 ContextWeaver 编织 → LLMService 调用 → AiPolisher L3 后处理（aiLevel 非 'off' 时）→ 返回 `response` → `parseTheaterResponse` 解析气泡 → push 到 `messages` → 自动截断（>200 条保留最新 200） |
| 关联模块 | 角色模块（`activeCharacters` + `targetCharacterId`）、世界书模块（条目 + 关系网络）、风格模块（`toStyleRole`）、创作模块（`controlItems` 的 `freeCreationInstruction` / `forbiddenElements` / `forcedWorldbookEntryIds` / `rewriteSourceText`）、设置模块（`aiLevel`）、writing 模块（`currentChapterId` / `editorContent` + 场景自动保存 `theater:update-scene`） |

## 5.6 蒸馏模块

蒸馏模块从用户提供的文本中提取深度创作资产：角色卡（mode='character'）、世界书（mode='worldbuilding'）、风格指纹（mode='style'）、创作预设方案（mode='preset'）。CPU 密集计算在 Worker Threads 执行，LLM 请求反向通过主进程代理。

| 维度 | 内容 |
| --- | --- |
| 职责 | 4 种蒸馏模式、文本分段（按段落切分，单段 ≤ 字符上限）、LLM 提取（`DEEP_*_EXTRACT_PROMPT`）、JSON 解析（3 次重试 + 截断容错 `extractCompleteJsonObjects`）、去重（与现有资产比对）、字段完整率检测（角色 85% / 世界书 90% / 风格 80%）、进度上报、主动取消、并发控制（Worker 内 SimpleSemaphore max=4，主进程 MAX_CONCURRENT_DISTILL=3） |
| 关键文件 | `electron-main/ipc/distill-deep.ts`（`distill:run` / `distill:cancel` / `deep:evaluate` IPC + `executeDistill` 函数）、`electron-main/workers/DistillWorker.ts`（Worker 包装类）、`electron-main/workers/distill-worker-entry.ts`（Worker 入口纯计算）、`electron-main/prompts/deep-character-extract.ts` / `deep-worldbuilding-extract.ts` / `deep-style-extract.ts` / `deep-preset-extract.ts`（4 个提取 Prompt）、`electron-main/config/constants.ts`（`DISTILL_TOTAL_TIMEOUT_MS=3600s`、`DISTILL_SEGMENT_CHAR_LIMIT`、`DISTILL_MAX_TOKENS_MAP`、`CHARACTER_COMPLETENESS_THRESHOLD`） |
| 关键函数 | `executeDistill(text, options, sender)` 主进程入口，创建 `DistillWorker` 实例，`onProgress` / `onSegmentProgress` 回调通过 `distill:progress` 事件转发；`DistillWorker.run()` 启动 Worker；`segmentText(text, maxLen)` 按段落切分；`parseCharacterJson` / `parseWorldbookJson` / `parseStyleJson` / `parsePresetJson` 解析 + 重试；`deduplicateCharacters` / `deduplicateWorldbookEntries` 去重；`checkCharacterFieldCompleteness` / `checkWorldbookFieldCompleteness` / `checkStyleFieldCompleteness` 完整率检测；`requestLlm()` Worker 内通过 parentPort 请求 LLM |
| 数据流 | 渲染进程 `distill.run(text, { mode, projectId })` → `distill:run` IPC → `executeDistill` 创建 `DistillWorker` → Worker `segmentText` 分段 → 每段 `requestLlm`（parentPort → 主进程 `LLMService` → 回传）→ `parseXxxJson` 解析 → `deduplicateXxx` 去重 → `checkXxxFieldCompleteness` 检测 → `done` 消息回传 → 主进程 `executeDistill` 用类型守卫（`isCharacterResult` 等）区分 `DistillResult` 联合类型 → 写入 DB → 返回渲染进程 |
| 关联模块 | 角色模块（mode='character' 结果写入 `characters` 表）、世界书模块（mode='worldbuilding'）、风格模块（mode='style' 写入 `style_roles` 表四层指纹列）、深度分析模块（`deep:evaluate` 评估蒸馏结果）、ContextWeaver（蒸馏结果作为创作资产被注入） |

## 5.7 深度分析模块

深度分析模块替代旧蒸馏评估功能，对蒸馏结果与黄金标准比对评估，覆盖角色字段完整率、深度达标率、语义相似度、世界书 P0/P1/P2 分布、风格四层 26 字段完整率，通过 `DeepAnalysisPanel.vue` 展示进度与报告。

| 维度 | 内容 |
| --- | --- |
| 职责 | 角色卡评估（14 字段完整率 + 深度达标率 + 2-gram Jaccard 语义相似度）、世界书评估（11 字段完整率 + P0/P1/P2 三层分布）、风格评估（四层 26 字段：styleFingerprint 9 + structuralStyle 8 + authorFingerprint 4 + narrativeConstraint 5）、整体达标判断、迭代轮次进度上报 |
| 关键文件 | `electron-main/services/EvaluateService.ts`（`evaluateDistillResult` 纯函数）、`electron-main/ipc/distill-deep.ts`（`deep:evaluate` IPC handler）、`src/components/DeepAnalysisPanel.vue`（UI 面板，固定在写作编辑器工具栏） |
| 关键函数 | `evaluateDistillResult(distilledCharacters, distilledWorldbook, distilledStyle)` 主入口，返回 `EvalResult`（含 `success` / `passed` / `rounds` / `characters` / `worldbook` / `style` / `report`）；角色评估：`CORE_CHARACTERS`（5 核心）+ `MINOR_CHARACTERS`（3 次要），`CHARACTER_FIELDS`（14 字段），核心文本字段 2-gram Jaccard 相似度，数组字段深度达标率；世界书评估：`WORLDBOOK_FIELDS`（11 字段）+ P0/P1/P2 计数；风格评估：`STYLE_FIELDS`（9 字段含 emotionalResonance）+ `STRUCTURAL_STYLE_KEYS`（8）+ `AUTHOR_FINGERPRINT_KEYS`（4）+ `NARRATIVE_CONSTRAINT_KEYS`（5），`totalFields = 26` |
| 数据流 | `DeepAnalysisPanel` 调用 `deep.evaluate({ characters?, worldbook?, style? })` → `deep:evaluate` IPC → `evaluateDistillResult` 纯函数执行（不依赖 CDP / 子进程 / 网络）→ 通过 `deep:distill-progress` 与 `deep:evaluate-progress` 事件推送进度（`{ current, total }` 与 `{ round, maxRounds, metrics }`）→ 返回 `EvalResult` → 面板展示报告 |
| 关联模块 | 蒸馏模块（评估蒸馏结果）、风格模块（`StyleAnalyzer` 共用 `DEEP_STYLE_EXTRACT_PROMPT`，`parseStyleJson` 共用解析逻辑）、ContextWeaver（评估结果指导风格指纹注入） |

## 5.8 ContextWeaver

ContextWeaver 是 SillyNovel 的核心上下文编织器，将角色卡、世界书、风格卡、场景、历史消息、用户输入、临时创作指令等组装为 LLM 可消费的消息序列。采用 12 层 system 消息 + 三区架构（system 不可变前缀 + sampleText few-shot 半稳定 + history+user 追加日志），支持 token 估算与历史截断。

| 维度 | 内容 |
| --- | --- |
| 职责 | 12 层 system 消息组装、世界书关键词触发匹配、P0/P1/P2 分级注入、占位符 `{{char:XX}}` 替换、token 估算与历史截断（>32000 时保留最新 10 轮 = 20 条）、仲裁框架注入、L1/L2/L3 三层指令块、滑块档位提示词、理念传递指导层 |
| 关键文件 | `electron-main/services/ContextWeaver.ts`（主入口 `weaveContext(input): ContextWeaverOutput`）、`electron-main/services/context-weaver/system-builders.ts`（system 消息构建：`buildSceneState` / `buildCharacterInfo` / `buildL1Block` / `buildL2Block` / `buildL3Block` / `buildTempInstructions` / `buildTheaterInstructions` / `buildGuidanceLayer` / `buildAuthorFingerprintSection` / `buildStructuralStyleSection`）、`electron-main/services/context-weaver/slider-instructions.ts`（`buildSliderInstruction` 6 滑块档位提示词）、`electron-main/services/context-weaver/arbitration.ts`（`shouldInjectArbitrationFramework` / `generateArbitrationHints` + 4 个框架常量）、`electron-main/services/context-weaver/user-message.ts`（`replacePlaceholders` / `buildUserNonHistoryParts`）、`electron-main/services/context-weaver/utils.ts`（`findField` / `sortWorldbook` / `sortCharacters` / `estimateTokens` / `isTriggered` / `getAuthorFingerprint` / `getStructuralStyle` / `getNarrativeConstraint` / `buildFieldSection` + 常量 `GLOBAL_DIRECTIVE` / `L1_DIRECTIVES` / `MAX_TOKENS`） |
| 12 层 system 消息顺序 | 1. `GLOBAL_DIRECTIVE`（全局指令）→ 2. `customSystemPrefix`（用户自定义前缀，启用时）→ 3. `L1_DIRECTIVES`（L1 去 AI 指令，按 aiLevel 选择）→ 4. `styleRole.description`（风格角色描述）→ 5. `ARBITRATION_FRAMEWORK_PREAMBLE`（仲裁框架前言，触发时）→ 6. `buildL1Block`（L1 叙事约束指纹 5 字段 + 禁止元素）→ 7. `ARBITRATION_FRAMEWORK_L2_HEADER`（L2 头）→ 8. `buildL2Block`（L2 角色卡 + system 世界书条目 + 临时创作指令 + 剧场推演指令）→ 9. `ARBITRATION_FRAMEWORK_L3_HEADER`（L3 头）→ 10. `buildL3Block`（L3 技术性风格指纹 9 字段 + 结构性子风格 8 字段 + 作者思想指纹 4 字段）→ 11. `ARBITRATION_FRAMEWORK_L4_EPILOGUE`（L4 尾声）→ 12. `buildGuidanceLayer`（理念传递指导层）+ `buildSliderInstruction`（滑块档位提示词） |
| 用户消息组装 | `replacePlaceholders(userInput, input)` 替换 `{{char:XX}}` 占位符 → `buildUserNonHistoryParts(sceneState, authorNoteEntries, matchedRelations, p0Entries, userInputProcessed)` 组装非历史部分（场景状态 + author_note 世界书条目 + P0 宪法条目 + 关系网络 + 仲裁提示）→ history 作为独立消息在用户消息之前 → 用户消息合并非历史部分 |
| 数据流 | `weaveContext(input)` 入口 → 世界书 `isTriggered` 关键词匹配分类（P0/system/author_note）→ `replacePlaceholders` 替换占位符 → 按顺序拼接 12 层 system 消息 → `buildUserNonHistoryParts` 组装用户消息非历史部分 → history 作为独立消息 → `estimateTokens` 估算 token → 超 32000 时截断保留最新 20 条 → 返回 `ContextWeaverOutput`（`messages` / `triggeredEntries` / `estimatedTokens` / `metadata: { totalTokens, systemTokens, userTokens, weaverDurationMs }`） |
| 关联模块 | 所有创作类模块（创作/剧场/续写/仿写/分支生成/智能排版均调用 `weaver:build` 或通过 `ai:call` / `ai:call-stream` 间接调用）、风格模块（四层指纹）、世界书模块（触发匹配）、角色模块（`buildCharacterInfo` 深度字段优先） |

## 5.9 Crash Recovery

Crash Recovery 模块通过 5 秒间隔的 localStorage 快照机制，在应用崩溃或异常关闭后恢复未保存的编辑内容，独立于 3 秒防抖 DB 自动保存。

| 维度 | 内容 |
| --- | --- |
| 职责 | 5 秒间隔 localStorage 快照、崩溃后恢复、快照清除、项目归属校验 |
| 关键文件 | `src/stores/writing.ts`（`startCrashRecoverySnapshot` / `stopCrashRecoverySnapshot` / `clearCrashRecoverySnapshot` / `getCrashRecoverySnapshot` 导出函数 + `restoreFromSnapshot` action）、`src/components/EditorSurface.vue`（启动/停止快照定时器 + 启动时检测快照并提示恢复） |
| 关键函数 | `startCrashRecoverySnapshot(getEditorContent, getChapterId, getCurrentProjectId)` 启动 5 秒 `setInterval`，写入 `localStorage['crashRecovery:snapshot']`（含 `content` / `chapterId` / `currentProjectId` / `timestamp`）；`stopCrashRecoverySnapshot()` 清除定时器；`clearCrashRecoverySnapshot()` 删除快照（用户主动放弃或成功恢复后调用）；`getCrashRecoverySnapshot()` 读取快照（解析失败返回 null）；`restoreFromSnapshot(snapshot)` 恢复：写入 `editorContent` → 设置 `currentChapter` → 若 `currentProjectId` 不同则切换项目 → 立即 `autoSave` 落盘 |
| 数据流 | `EditorSurface` `onMounted` 启动快照定时器 → 每 5 秒 `localStorage.setItem` → 应用崩溃 → 下次启动 `EditorSurface` `onMounted` 调用 `getCrashRecoverySnapshot` → 检测到快照 → 弹出确认对话框 → 用户确认 → `restoreFromSnapshot` 恢复 + `autoSave` → `clearCrashRecoverySnapshot` 清除 |
| 关联模块 | writing 模块（`editorContent` / `currentChapterId` / `currentProjectId` / `autoSave`）、projectContext 模块（`setCurrentChapter` / `setCurrentProject`） |

# 6. IPC 通道完整清单

SillyNovel 共有 96 个 IPC 通道（含 `db:query` 仅开发环境），按 16 个模块分组如下。所有 handler 通过 `electron-main/ipc-utils.ts` 的 `withErrorHandler(handler, code)` 包裹，统一异常处理与中文错误映射。事件型通道（主进程 → 渲染进程推送）与 preload API 命名空间见本章末尾。

## 6.1 ai 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `ai:call` | `payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }` | `Promise<{ success; text?; originalText?; changed?; error?; taskId: string }>` | 非流式 LLM 调用，经 ContextWeaver 编织 + AiPolisher L3 后处理（aiLevel 非 'off' 时），入参校验失败返回 `taskId: ''` |
| `ai:call-stream` | `payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }` | `Promise<{ success; taskId: string }>` | 流式 LLM 调用，返回 taskId 后通过 `ai:stream-chunk` / `ai:stream-done` / `ai:stream-error` 事件推送结果，入参校验失败返回 `taskId: ''` |
| `ai:cancel` | `taskId: string` | `Promise<{ success; error? }>` | 取消指定 taskId 的流式调用，通过 `abortControllers` 映射 abort |
| `ai:analyze-writing` | `projectId: string, chapterId: string` | `Promise<{ success; conflicts?; deviations?; error? }>` | AI 写作建议，分析当前章节剧情矛盾与角色偏离 |
| `weaver:build` | `input: ContextWeaverInput` | `Promise<{ messages; triggeredEntries; estimatedTokens; metadata?; success?; error? }>` | 调试用，直接调用 ContextWeaver 编织上下文，返回消息序列与触发条目 |

## 6.2 character 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `character:load` | `id: string` | `Promise<{ success; data?; error? }>` | 按 ID 加载单个角色（含字段组和关系） |
| `character:create` | `options?: { name?; role?; projectId? }` | `Promise<{ success; id?; error? }>` | 创建空角色卡，生成新 ID，role 白名单校验（protagonist/supporting/antagonist/group），缺失时默认 'supporting' |
| `character:update-field` | `data: { characterId; fieldKey; content?; preview?; dialogues? }` | `Promise<{ success; error? }>` | 单字段更新（更新 `character_fields` 表指定 `field_key` 的 content） |
| `character:save-dialogue-example` | `data: { characterId; speaker; text }` | `Promise<{ success; error? }>` | 保存对话示例到角色卡（写入 type='dialogue' 字段） |
| `character:distill` | `text: string, selectedModel?: string, projectId?: string` | `Promise<{ success; result?: CharacterCard[]; error? }>` | 废弃兼容通道，转发到 `distill:run`（mode='character'） |

## 6.3 worldbook 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `worldbook:relation-list` | `projectId?: string` | `Promise<WorldbookRelation[]>` | 查询 P2 关系网络列表（直接返回数组） |
| `worldbook:relation-create` | `relation: WorldbookRelation` | `Promise<{ success; id?; error? }>` | 创建关系网络条目 |
| `worldbook:relation-update` | `relation: WorldbookRelation` | `Promise<{ success; error? }>` | 更新关系网络条目 |
| `worldbook:relation-delete` | `id: string` | `Promise<{ success; error? }>` | 删除关系网络条目 |
| `worldbook:load-entry` | `id: string` | `Promise<{ success; data?; error? }>` | 按 ID 加载单个世界书条目 |
| `worldbook:create-entry` | `options?: { title?; projectId?; priority? }` | `Promise<{ success; id?; error? }>` | 创建空世界书条目 |
| `worldbook:extract-from-text` | `data: { text; projectId? }` | `Promise<{ success; entries?; count?; error? }>` | AI 提取世界书（调用 LLM + 解析 JSON + 批量插入） |
| `worldbook:export` | `options?: { projectId?; filePath? }` | `Promise<{ success; count?; filePath?; error? }>` | 导出世界书为 JSON 文件 |

## 6.4 chapter 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `chapter:load` | `chapterId: string` | `Promise<{ success; data?: ChapterRow; error? }>` | 按 chapterId 加载章节内容 |
| `chapter:close` | `chapterId: string` | `Promise<{ success; error? }>` | 关闭章节（释放资源，当前为 no-op） |

## 6.5 style 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `style:list` | `projectId?: string` | `Promise<StyleCard[]>` | 查询风格卡列表（按项目过滤） |
| `style:save` | `card: StyleCard` | `Promise<{ success; id?; error? }>` | 保存风格卡（UPSERT 到 `style_roles` 表） |
| `style:delete` | `id: string` | `Promise<{ success; error? }>` | 删除风格卡（软删除） |
| `style:apply` | `id: string` | `Promise<{ success; error? }>` | 应用风格卡（设置为激活） |
| `style:get-active` | 无 | `Promise<{ success; activeStyleId; error? }>` | 读取持久化的 activeStyleId |
| `style:set-active-for-project` | `projectId: string, styleId: string \| null` | `Promise<{ success; error? }>` | 按项目持久化激活风格卡（写入 `projects.active_style_id`） |
| `style:get-active-for-project` | `projectId: string` | `Promise<{ success; activeStyleId; error? }>` | 读取指定项目的激活风格卡 ID |
| `style:update-config` | `{ styleId; config: Partial<StyleConfig> }` | `Promise<{ success; error? }>` | 更新风格卡配置 |
| `style:adopt-branch` | `{ branchId; resultId? }` | `Promise<{ success; error? }>` | 采纳分支 |
| `style:adopt-result` | `result: string, chapterId?: string` | `Promise<{ success; error? }>` | 采纳结果 |
| `style:load-history` | `{ historyId?; limit?; styleId? }` | `Promise<{ success; data?; error? }>` | 加载风格历史 |
| `style:import` | `{ filePath; projectId }` | `Promise<{ success; id?; error? }>` | 从 JSON 文件导入风格卡（UPSERT） |
| `style:export` | `{ styleId; filePath }` | `Promise<{ success; error? }>` | 导出风格卡到 JSON 文件 |
| `style:analyze` | `text: string` | `Promise<{ success; fingerprint?; structuralStyle?; authorFingerprint?; narrativeConstraint?; error? }>` | LLM 分析文本写作风格，返回四层风格指纹 |
| `style:generate-from-text` | `text: string, name?: string` | `Promise<{ success; styleCard?; error? }>` | 从文本自动生成完整风格卡（分析风格 + 生成描述 + 保存到 DB） |
| `preset:list` | `projectId: string` | `Promise<PresetCard[]>` | 查询创作预设方案列表 |
| `preset:save` | `card: PresetCard` | `Promise<{ success; id?; error? }>` | 保存预设方案 |
| `preset:delete` | `id: string` | `Promise<{ success; error? }>` | 删除预设方案 |

## 6.6 theater 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `theater:send` | `payload: { messages; worldbookEntries; worldbookRelations?; theaterControls?; tempCreationInstructions?; freeCreationInstruction?; forbiddenElements?; forcedWorldbookEntryIds?; rewriteSourceText?; contextText?; activeCharacters; sceneContext; styleRole?; aiLevel?; placeholders?; mode?; userInput; projectId?; chapterId? }` | `Promise<{ success; response?; triggeredEntries?; error? }>` | 剧场推演，调用 ContextWeaver + LLM + AiPolisher 处理 |
| `theater:save-dialogue-example` | `data: { characterId; speaker; text }` | `Promise<{ success; error? }>` | 保存对话示例到角色卡 |
| `theater:insert-to-editor` | `data: { text; chapterId }` | `Promise<{ success; error? }>` | 插入对话到当前章节正文 |
| `theater:clear-history` | `projectId: string` | `Promise<{ success; error? }>` | 清空对话历史 |
| `theater:load-messages` | `{ chapterId }` | `Promise<{ success; messages; error? }>` | 加载剧场消息 |
| `theater:insert-all` | `{ messageIds; chapterId }` | `Promise<{ success; count?; error? }>` | 批量插入消息到章节 |
| `theater:update-scene` | `{ chapterId; scene: SceneContext }` | `Promise<{ success; error? }>` | 更新场景状态（持久化到 `chapters.tags` 的 `__scene__:` 标记） |
| `theater:add-character` | `{ chapterId; characterId }` | `Promise<{ success; presentCharacters?; error? }>` | 添加在场角色 |

## 6.7 distill 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `distill:run` | `text: string, options?: { mode?; selectedModel?; humanityLevel?; projectId? } \| string` | `Promise<{ success; mode; result?: DistillResult; error? }>` | 启动蒸馏任务，创建 DistillWorker，进度通过 `distill:progress` 事件推送 |
| `distill:cancel` | 无 | `Promise<{ success; cancelled?; error? }>` | 主动取消在途蒸馏任务（fire-and-forget） |
| `deep:evaluate` | `params: { characters?; worldbook?; style? }` | `Promise<{ success; report?; rounds; passed; characters?; worldbook?; style?; error? }>` | 深度分析评估，与黄金标准比对，进度通过 `deep:distill-progress` / `deep:evaluate-progress` 事件推送 |

## 6.8 project 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `project:switch` | `projectId: string` | `Promise<{ success; error? }>` | 切换当前项目（更新 ConfigStore 的 `lastOpenedProjectId`） |
| `project:create` | `data: { name; path?; targetWordCount? }` | `Promise<{ success; id?; chapterId?; error? }>` | 创建新项目（INSERT + 同时创建默认卷和第一章） |
| `project:open` | `projectId?: string` | `Promise<{ success; id?; error? }>` | 打开项目（同 switch，可触发文件选择对话框） |
| `project:delete` | `projectId: string` | `Promise<{ success; error? }>` | 删除项目（软删除，可从回收站恢复） |
| `project:stats` | `projectId: string` | `Promise<{ success; stats?; error? }>` | 查询项目统计数据（字数/章节/角色/世界书/风格/剧场/估算大小） |
| `project:export` | `projectId: string, options?: { mode?: 'default' \| 'custom' }` | `Promise<{ success; path?; mode?; error?; code? }>` | 导出项目为 `.sillynovel`（ZIP）文件 |
| `project:import` | `filePath: string` | `Promise<{ success; conflict?; projectId?; projectName?; error? }>` | 读取 `.sillynovel` 文件，校验并返回冲突状态 |
| `project:import-confirm` | `filePath: string, strategy: 'overwrite' \| 'new'` | `Promise<{ success; projectId?; error? }>` | 确认导入，执行事务化导入 |

## 6.9 search 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `search:open` | 无 | `Promise<{ success; error? }>` | 打开全局搜索 overlay（通知前端） |
| `search:query` | `query: string, projectId?: string` | `Promise<{ success; results: Array<{ type; id; title; preview; route }>; error? }>` | 执行搜索，返回聚合结果（可选 projectId 限定） |

## 6.10 shortcut 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `shortcut:register` | `accelerator: string` | `Promise<{ success; error? }>` | 注册全局快捷键，触发时通过 `shortcut:triggered` 事件通知前端 |
| `shortcut:unregister` | `accelerator: string` | `Promise<{ success; error? }>` | 注销快捷键 |

## 6.11 settings 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `settings:get` | `key: string` | `Promise<unknown>` | 读取配置项 |
| `settings:set` | `key: string, value: unknown` | `Promise<{ success; error? }>` | 写入配置项 |

## 6.12 db 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `db:query` | `sql: string, params?: (string \| number \| null)[]` | `Promise<unknown>` | 数据库查询（仅开发环境暴露） |
| `db:character:list` | `projectId?: string` | `Promise<CharacterCard[]>` | 查询角色列表（含字段组和关系，批量 JOIN 消除 N+1） |
| `db:character:save` | `character: CharacterCard` | `Promise<{ success; id?; error? }>` | 保存角色（事务内 UPSERT + 重建字段组/关系 + 联动世界书） |
| `db:character:delete` | `id: string` | `Promise<{ success; error? }>` | 删除角色（软删除 + 关联世界书条目软删除） |
| `db:character:export` | `id: string` | `Promise<unknown>` | 导出角色为 JSON |
| `db:character:import` | `data: CharacterCard` | `Promise<{ success; error? }>` | 导入角色 JSON |
| `db:worldbook:list` | `projectId?: string` | `Promise<WorldbookEntry[]>` | 查询世界书条目列表（按项目过滤） |
| `db:worldbook:save` | `entry: WorldbookEntry` | `Promise<{ success; error? }>` | 保存世界书条目 |
| `db:worldbook:delete` | `id: string` | `Promise<{ success; error? }>` | 删除世界书条目（软删除） |
| `db:chapter:list` | `params?: { volumeId?; projectId? }` | `Promise<ChapterRow[]>` | 查询章节列表 |
| `db:chapter:save` | `chapter: Record<string, unknown>` | `Promise<{ success; error? }>` | 保存章节 |
| `db:chapter:delete` | `id: string` | `Promise<{ success; error? }>` | 删除章节（软删除） |
| `db:chapter:get` | `id: string` | `Promise<ChapterRow \| null>` | 按 ID 查询单个章节 |
| `db:project:list` | 无 | `Promise<ProjectRow[]>` | 查询项目列表（含软删除过滤） |
| `db:project:get` | `id: string` | `Promise<ProjectRow \| null>` | 按 ID 查询项目 |
| `db:project:save` | `project: Record<string, unknown>` | `Promise<{ success; error? }>` | 保存项目 |
| `db:project:current` | 无 | `Promise<ProjectRow \| null>` | 获取当前项目（按 `lastOpenedProjectId`） |
| `db:chat-history:list` | `projectId: string, limit?: number, offset?: number` | `Promise<ChatMessageRow[]>` | 查询聊天历史（支持分页） |
| `db:chat-history:save` | `msg: Record<string, unknown>` | `Promise<{ success; error? }>` | 保存聊天消息 |
| `db:chat-history:clear` | `projectId: string` | `Promise<{ success; error? }>` | 清空项目聊天历史 |

## 6.13 log 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `log:write` | `data: { level; module; message; stack? }` | `Promise<{ success; error? }>` | 前端写入日志（根据 level 调用对应 logger 方法） |

## 6.14 app 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `app:version` | 无 | `Promise<string>` | 获取应用版本 |
| `app:get-user-data-path` | 无 | `Promise<{ success; path?; error? }>` | 获取 `app.getPath('userData')` |
| `dialog:open` | `options: Electron.OpenDialogOptions` | `Promise<Electron.OpenDialogReturnValue>` | 打开文件选择对话框 |
| `dialog:save` | `options: Electron.SaveDialogOptions` | `Promise<Electron.SaveDialogReturnValue>` | 打开保存文件对话框 |
| `window:minimize` | 无 | `Promise<void>` | 最小化窗口 |
| `window:maximize` | 无 | `Promise<void>` | 最大化/还原窗口 |
| `window:close` | 无 | `Promise<void>` | 关闭窗口（触发 `window:check-dirty` 脏数据检查流程） |

## 6.15 trash 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `trash:list` | `type: string, projectId?: string` | `Promise<{ success; items; error? }>` | 按类型查询已软删除的实体（character/worldbook/style/chapter/project，可选 projectId 限定） |
| `trash:restore` | `data: { type; id }` | `Promise<{ success; error? }>` | 按 ID 恢复已软删除的实体（角色恢复时同时恢复关联的 `char-wb-*` 世界书条目） |

## 6.16 export 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `export:error-report` | `options?: { filePath? }` | `Promise<{ success; filePath?; error?; code? }>` | 打包日志 + DB 快照为 ZIP 文件（脱敏后让用户选择保存路径），含 `system-info.json` / `config.json` / `database.json` / `logs/` |

## 6.17 creation 模块（补充）

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `creation:save-draft` | `projectId: string, draft: CreationDraft` | `Promise<{ success; error? }>` | 保存项目的创作草稿（写入 `projects.creation_draft_json`） |
| `creation:load-draft` | `projectId: string` | `Promise<{ success; draft?: CreationDraft \| null; error? }>` | 加载项目的创作草稿 |

## 6.18 事件型通道（主进程 → 渲染进程推送）

事件型通道由主进程通过 `safeSend(sender, channel, ...args)` 推送，渲染进程通过 `ipcRenderer.on` 监听，preload 封装为 `onXxx` 方法返回取消监听函数。

| 通道名 | 推送时机 | payload | preload 监听方法 |
| --- | --- | --- | --- |
| `ai:stream-chunk` | LLM 流式生成每个 chunk | `{ taskId; chunk }` | `ai.onStreamChunk` |
| `ai:stream-done` | LLM 流式生成完成 | `{ taskId; fullText; originalText?; changed? }` | `ai.onStreamDone` |
| `ai:stream-error` | LLM 流式生成出错 | `{ taskId; error }` | `ai.onStreamError` |
| `ai:stream-progress` | LLM 流式生成进度 | `{ taskId; progress; total?; stage? }` | `ai.onStreamProgress` |
| `ai:truncated` | LLM 因 max_tokens 截断 | `{ taskId }` | `ai.onTruncated` |
| `ai:error` | LLM 调用出错（旧事件，向后兼容） | `{ taskId; error }` | `ai.onStreamError`（同时监听） |
| `worldbook:triggered` | AI 调用触发世界书条目 | `entryIds: string[]` | `onWorldbookTriggered`（顶层函数） |
| `shortcut:triggered` | 全局快捷键触发 | `accelerator: string` | `shortcut.onTriggered` |
| `search:open` | 主进程通知打开搜索 overlay | 无 | `search.onOpen` |
| `window:check-dirty` | 窗口关闭前询问脏数据 | 无 | `window.onCheckDirty`（回调返回 `'close' \| 'save' \| 'cancel'`，通过 `window:check-dirty-reply` 回复） |
| `distill:progress` | 蒸馏阶段进度 | `{ stage; percent; message }` | `distill.onProgress` |
| `deep:distill-progress` | 深度分析蒸馏进度 | `{ current; total }` | `deep.onDistillProgress` |
| `deep:evaluate-progress` | 深度分析评估进度 | `{ round; maxRounds; metrics }` | `deep.onEvaluateProgress` |

## 6.19 preload API 命名空间

preload 通过 `contextBridge.exposeInMainWorld('silly', api)` 暴露以下命名空间到渲染进程 `window.silly`：

| 命名空间 | 包含方法 | 对应 IPC 通道前缀 |
| --- | --- | --- |
| `silly.settings` | `get` / `set` | `settings:*` |
| `silly.db` | `query`(dev only) / `character` / `worldbook` / `chapter` / `project` / `chatHistory` 子命名空间 | `db:*` |
| `silly.distill` | `run` / `cancel` / `onProgress` | `distill:*` |
| `silly.deep` | `evaluate` / `onDistillProgress` / `onEvaluateProgress` | `deep:*` |
| `silly.preset` | `list` / `save` / `delete` | `preset:*` |
| `silly.export` | `errorReport` | `export:*` |
| `silly.dialog` | `showOpenDialog` / `showSaveDialog` | `dialog:*` |
| `silly.window` | `minimize` / `maximize` / `close` / `onCheckDirty` | `window:*` |
| `silly.app` | `getVersion` / `getUserDataPath` | `app:*` |
| `silly.ai` | `call` / `callStream` / `cancel` / `analyzeWriting` / `onStreamChunk` / `onStreamDone` / `onStreamError` / `onStreamProgress` / `onTruncated` | `ai:*` |
| `silly.weaver` | `build` | `weaver:*` |
| `silly.style` | `list` / `save` / `delete` / `apply` / `getActive` / `setActiveForProject` / `getActiveForProject` / `updateConfig` / `adoptBranch` / `adoptResult` / `loadHistory` / `import` / `export` / `analyze` / `generateFromText` | `style:*` |
| `silly.creation` | `saveDraft` / `loadDraft` | `creation:*` |
| `silly.theater` | `send` / `saveDialogueExample` / `insertToEditor` / `clearHistory` / `loadMessages` / `insertAll` / `updateScene` / `addCharacter` | `theater:*` |
| `silly.trash` | `list` / `restore` | `trash:*` |
| `silly.character` | `load` / `create` / `updateField` / `saveDialogueExample` / `distill` | `character:*` |
| `silly.chapter` | `load` / `close` | `chapter:*` |
| `silly.search` | `open` / `query` / `onOpen` | `search:*` |
| `silly.shortcut` | `register` / `unregister` / `onTriggered` | `shortcut:*` |
| `silly.project` | `switch` / `create` / `open` / `delete` / `exportProject` / `getStats` / `importProject` / `importProjectConfirm` | `project:*` |
| `silly.worldbook` | `loadEntry` / `createEntry` / `extractFromText` / `export` / `relationList` / `createRelation` / `updateRelation` / `deleteRelation` | `worldbook:*` |
| `silly.log` | `write` | `log:*` |
| `silly.onWorldbookTriggered` | 顶层函数（非命名空间） | `worldbook:triggered` 事件 |
