# 10. 8 条核心链路数据流

本章基于 `linkages.config.json` 与 `architecture-summary.json` 的链路定义，逐一绘制 8 条核心链路的完整数据流。每条链路包含：涉及的符号、完整数据流箭头图、关键代码位置（文件:行号）、关键约束。

## 10.1 creation-continue（创作续写）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `TempCreationInstructions` | `electron-main/types/creation.ts:10` |
| 函数 | `buildSliderInstruction` | `electron-main/services/context-weaver/slider-instructions.ts:56` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| 函数 | `registerAiIpcHandlers` | `electron-main/ipc/ai.ts:110` |
| IPC | `ai:call-stream` | `electron-main/ipc/ai.ts:332` |
| Store | `useCreationStore` | `src/stores/creation.ts` |
| Store | `useWritingStore` | `src/stores/writing.ts:133` |

### 完整数据流

```
ControlPanel (UI 触发续写按钮)
  ↓
creationStore (TempCreationInstructions / freeCreationInstruction)
  ↓
writingStore.continueWriting(cursorContext?)
  ↓
build ContextWeaverInput (activeCharacters/worldbookEntries/styleRole/history/userInput/aiLevel/humanityLevel/tempCreationInstructions)
  ↓
ipcRenderer.invoke('ai:call-stream', { type, input, maxTokens? })
  ↓
ipcMain.handle('ai:call-stream')  [electron-main/ipc/ai.ts:332]
  ↓
weaveContext(input) → ContextWeaverOutput  [electron-main/services/ContextWeaver.ts:273]
  ├── buildSliderInstruction(tempCreationInstructions)  [slider-instructions.ts:56]
  ├── buildL1Block / buildL2Block / buildL3Block  [system-builders.ts:364/587/652]
  ├── triggerWorldbookEntries → isTriggered  [context-weaver/utils.ts:90]
  └── buildUserNonHistoryParts  [user-message.ts:91]
  ↓
LLMService.callStream(messages, options)  [electron-main/services/LLMService.ts:1208]
  ↓
OpenAI 兼容端点 /v1/chat/completions (SSE 流式)
  ↓
event.sender.send('ai:stream-chunk', { taskId, text })
  ↓
（流式完成后）aiPolisher.polish(text)  当 aiLevel ∈ {'medium','heavy'}
  ↓
event.sender.send('ai:stream-done', { taskId, text, originalText?, changed? })
  ↓
rendering: writingStore.editorContent += text（追加到编辑器）
  ↓
editorContent 自动保存定时器 → db:chapter:save IPC → SQLite 持久化
  ↓
正则 /\{\{char:[^}]+\}\}/g 清理编辑器中的角色占位符
```

### 关键约束

- 所有创作类 LLM 调用必须经 `ContextWeaver` 处理（蒸馏/深度分析走独立 Prompt 旁路）。
- `callStream` 必须等流式完成才 resolve；`editorContent` 在调用成功后才更新。
- `taskId` 由 preload 异步获取后再注册监听，过滤 `data.taskId !== taskId`。
- L3 后处理（`aiPolisher.polish`）仅当 `aiLevel` 为 `medium` 或 `heavy` 时触发；`originalText` 必须保留以支持 UI 撤销。
- L2 参数 `temperature/frequency_penalty/presence_penalty` 必须与 `humanityLevel` 联动（base ± 0.05）。
- 续写后必须用正则 `/\{\{char:[^}]+\}\}//g` 自动清除 `editorContent` 中的角色占位符。

## 10.2 character-injection（角色注入）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `CharacterCard` | `electron-main/types/character.ts:69` |
| 函数 | `buildCharacterInfo` | `electron-main/services/context-weaver/system-builders.ts:40` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| Store | `useCharacterStore` | `src/stores/character.ts` |

### 完整数据流

```
characterStore.activeCharacters (Pinia state)
  ↓
writingStore / theaterStore 构造 ContextWeaverInput.activeCharacters
  ↓
ipcRenderer.invoke('ai:call-stream' | 'ai:call' | 'theater:send', input)
  ↓
ipcMain handler 调用 weaveContext(input)
  ↓
sortCharacters(activeCharacters)  [context-weaver/utils.ts:57]
  ↓
buildL2Block(activeCharacters, ...) 内部循环调用：
  └── buildCharacterInfo(character, scene)  [system-builders.ts:40]
      ├── findField(character, 'coreSetting' | 'dialogueExample' | ...)
      ├── getCharacterPlaceholderText(character)
      └── 拼装核心设定 / 对白样例 / 外貌 / 背景 / 秘密 / 场景切片
  ↓
拼接到 SystemMessage 的 L2 角色层
  ↓
最终 messages: ChatMessage[] 返回给 LLMService
  ↓
LLM 输出中可使用 {{char:XX}} 占位符，事后由渲染端替换
```

### 关键约束

- `CharacterCard.fieldGroups` 必须用 `findField` 按 `fieldKey` 查找，避免直接索引。
- Vue reactive proxy 对象在 IPC 序列化前必须 `JSON.parse(JSON.stringify())` 深拷贝。
- `{{char:XX}}` 占位符必须用正则 `/\{\{char:(.+?)\}\}/g` 替换为扩展指令。
- 角色删除必须软删除（`UPDATE ... SET is_deleted = 1`），查询必须 `WHERE is_deleted = 0`。

## 10.3 worldbook-injection（世界书注入）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `WorldbookEntry` | `electron-main/types/worldbook.ts:14` |
| 函数 | `isTriggered` | `electron-main/services/context-weaver/utils.ts:90` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| 函数 | `buildUserNonHistoryParts` | `electron-main/services/context-weaver/user-message.ts:91` |
| 函数 | `shouldInjectArbitrationFramework` | `electron-main/services/context-weaver/arbitration.ts:51` |
| Store | `useWorldbookStore` | `src/stores/worldbook.ts` |

### 完整数据流

```
worldbookStore.loadEntries(projectId) → entries[]
  ↓
ContextWeaverInput.worldbookEntries 携带全部条目
  ↓
weaveContext(input)
  ↓
triggerWorldbookEntries(input, entries, triggerContext)
  ↓
for each entry: isTriggered(entry, { userInput, history, sceneLocation })  [utils.ts:90]
  ├── 关键词匹配（entry.keywords 与文本命中）
  ├── scope 校验（global / chapters 包含当前章节）
  └── 标记 entry.triggered = true
  ↓
sortWorldbook(triggeredEntries) 按 priority 排序（p0 → p1 → p2）
  ↓
分流：
  ├── injectPos === 'system'       → 进入 SystemMessage (L2 世界书层)
  └── injectPos === 'author_note'  → 进入 UserMessage (AuthorNote 段)
  ↓
P0 条目 → p0Entries
P1 条目 → matchedRelations（关联关系）
P2 条目 → authorNoteEntries
  ↓
shouldInjectArbitrationFramework(input, triggeredCount, customPrefixEnabled, customPrefixText)  [arbitration.ts:51]
  ↓
若需要：注入 ARBITRATION_FRAMEWORK_PREAMBLE → L1 → L2_HEADER → L2 block → L3_HEADER → L3 block → L4_EPILOGUE
  ↓
generateArbitrationHints(p0Entries, matchedRelations, authorNoteEntries) → hints[]
  ↓
buildUserNonHistoryParts(sceneState, authorNoteEntries, matchedRelations, p0Entries, userInputProcessed)
  ↓
worldbook:triggered 事件推送前端（携带 triggeredEntries 元信息）
  ↓
ContextWeaverOutput.triggeredEntries 返回前端用于 UI 高亮
```

### 关键约束

- `worldbookStore.loadEntries()` 必须接收 `projectId` 参数（默认当前项目 ID），缺失时记 error 并返回空数组，防止跨项目数据污染。
- `createEntry / saveEntry / deleteEntry / extractFromText` 必须 `loadEntries(projectId)` 显式传参。
- 软删除：`UPDATE ... SET is_deleted = 1, deleted_at = datetime('now')`。
- 关联角色的世界书条目删除必须按精确 ID（`char-wb-${character.id}`）匹配，禁止 `LIKE '%${row.name}%'`。
- 当 `totalTokens > 32000` 时按最早优先裁剪历史，保留最近 10 轮。

## 10.4 style-injection（风格注入）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `StyleCard` / `StyleRole` | `electron-main/types/style.ts:144` / `:116` |
| 函数 | `buildL3Block` | `electron-main/services/context-weaver/system-builders.ts:652` |
| 函数 | `buildL1Block` | `electron-main/services/context-weaver/system-builders.ts:364` |
| 函数 | `buildAuthorFingerprintSection` | `electron-main/services/context-weaver/system-builders.ts:222` |
| 函数 | `buildStructuralStyleSection` | `electron-main/services/context-weaver/system-builders.ts:280` |
| 函数 | `buildGuidanceLayer` | `electron-main/services/context-weaver/system-builders.ts:705` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| 函数 | `toStyleRole` | `src/utils/styleAdapter.ts:10` |
| Store | `useStyleStore` | `src/stores/style.ts` |

### 完整数据流

```
styleStore.activeStyle / styleStore.styleCards
  ↓
toStyleRole(card, projectId) → StyleRole | undefined  [src/utils/styleAdapter.ts:10]
  ↓
ContextWeaverInput.styleRole
  ↓
weaveContext(input)
  ↓
SystemMessage 12 层组装：
  ├── L1 层（去 AI 指令）：buildL1Block(styleRole, forbiddenElements)  [system-builders.ts:364]
  ├── 风格角色描述层：
  │   ├── buildAuthorFingerprintSection(styleRole)  [:222]
  │   │   └── 核心母题 / 叙事站立位置 / 留白位置与类型 / 对真相的态度
  │   ├── buildStructuralStyleSection(styleRole)  [:280]
  │   │   └── 段落模式 / 视角切换频率 / 信息释放密度 / 悬念钩子位置 / 对话叙述比例 / 修辞手法偏好 / 时间处理方式 / 环境描写功能
  │   └── narrativeConstraint（描写精度边界 / 情感呈现禁区 / 信息释放节制 / 对话沉默规则 / 高潮收束克制）
  ├── L3 层（风格指纹）：buildL3Block(styleRole)  [:652]
  │   ├── sentenceRhythm / endingRule / dialogueStyle / blankRule
  │   ├── philosophyExposure / narrativeTemperature / technicalMode
  │   ├── additionalConstraints（同时处理 string[] 与 string 换行分割）
  │   └── emotionalResonance（trim() 非空才注入"- 情感共鸣：..."行）
  └── Guidance Layer：buildGuidanceLayer(styleRole)  [:705]
  ↓
ContextWeaverOutput.messages → LLMService
```

### 关键约束

- `StyleFingerprint` 必须包含 `emotionalResonance`（第 8 字段），从 DB → `styleRowToCard` → IPC → Store → `buildL3Block` 完整传递。
- `buildL3Block` 对 `additionalConstraints` 必须同时处理 `string[]` 与 `string`（按换行符分割）两种类型，可用 `as any` 绕过类型窄化。
- `parseStyleJson` 必须保留 `narrativeConstraint`，对四层新格式 / `{ style: {...} }` 包裹 / 直接对象三种分支统一 `normalizeStyleFingerprint` 兜底。
- `importStyle` 必须使用 `StyleCard` 格式（`parameters` 字段）而非 `StyleRole`（`config` 字段）。
- `style:*` IPC 必须实现，数据迁移至 `style_roles` 表。

## 10.5 theater（交互剧场）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 函数 | `registerTheaterIpcHandlers` | `electron-main/ipc/theater.ts:23` |
| IPC | `theater:send` | `electron-main/ipc/theater.ts:28` |
| IPC | `theater:save-dialogue-example` / `theater:insert-to-editor` / `theater:clear-history` / `theater:load-messages` / `theater:insert-all` / `theater:update-scene` / `theater:add-character` | `electron-main/ipc/theater.ts` |
| 类型 | `TheaterMessage` | `src/stores/theater.ts:36` |
| 类型 | `TheaterControls` | `electron-main/types/creation.ts:33` |
| 函数 | `buildTheaterInstructions` | `electron-main/services/context-weaver/system-builders.ts:516` |
| Store | `useTheaterStore` | `src/stores/theater.ts` |

### 完整数据流

```
theaterStore.send(userInput, mode)  (mode: 'ask' | 'god')
  ↓
构造 payload: { mode, messages: ChatMessage[], activeCharacters, worldbookEntries, styleRole, theaterControls }
  ↓
ipcRenderer.invoke('theater:send', payload)
  ↓
ipcMain.handle('theater:send')  [theater.ts:28]
  ↓
weaveContext(ContextWeaverInput)  [ContextWeaver.ts:273]
  ├── buildTheaterInstructions(theaterControls, activeCharacters)  [system-builders.ts:516]
  │   ├── responseLength / emotionalIntensity / dialogueDensity / narrationRatio
  │   ├── narrativeStyle / contextHint
  │   └── characterHints: Record<string, string>
  └── 组装 SystemMessage + UserMessage
  ↓
LLMService.call(messages, options)
  ↓
AiPolisher.polish(text)  按 aiLevel 触发 L3 后处理
  ↓
parseTheaterResponse(text) → 解析角色对话（speaker / content / charClass）
  ↓
theaterStore.messages.push(...parsedMessages)  (TheaterMessage[])
  ↓
theater:save-dialogue-example IPC → 持久化对白样例到 characters 表
  ↓
theater:insert-to-editor / theater:insert-all IPC → 写入 writingStore.editorContent
  ↓
db:chat-history:save IPC → chat_history 表持久化
```

### 关键约束

- `theater:*` IPC 必须完整实现（send / save-dialogue-example / insert-to-editor / clear-history / load-messages / insert-all / update-scene / add-character）。
- `theater.insertToEditor` 必须修复 `'y is not a function'` 压缩后函数引用错误。
- `theater.send` 的 payload 必须使用具体类型（`ChatMessage[]` / `WorldbookEntry[]` / `CharacterCard[]` / `StyleRole`），不可 `any[]`。
- 剧场模式必须统一为 `ask` / `god`（旧 inquiry/simulation 已废弃）。
- `TheaterMessage.role` 必须与 DB schema 对齐（`system` / `author` / `character` / `god`）。

## 10.6 distill（蒸馏）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `DistillResult` / `DistillMode` | `electron-main/types/distill.ts:24` / `:9` |
| 函数 | `executeDistill` | `electron-main/ipc/distill-deep.ts:32` |
| 函数 | `registerDistillDeepIpcHandlers` | `electron-main/ipc/distill-deep.ts:219` |
| IPC | `distill:run` / `distill:cancel` / `deep:evaluate` | `electron-main/ipc/distill-deep.ts:226` |
| 函数 | `segmentText` | `electron-main/workers/distill-worker-entry.ts:171` |
| 函数 | `parseCharacterJson` | `electron-main/workers/distill-worker-entry.ts:371` |
| 函数 | `parseWorldbookJson` | `electron-main/workers/distill-worker-entry.ts:422` |
| 函数 | `parseStyleJson` | `electron-main/workers/distill-worker-entry.ts:494` |
| 函数 | `parsePresetJson` | `electron-main/workers/distill-worker-entry.ts:1353` |
| 函数 | `deduplicateCharacters` / `deduplicateWorldbookEntries` | `electron-main/workers/distill-worker-entry.ts:402` / `:544` |
| 函数 | `isCharacterResult` / `isWorldbookResult` / `isStyleResult` / `isPresetResult` | `electron-main/types/guards.ts:11` / `:21` / `:32` / `:39` |
| Worker | `DistillWorker` | `electron-main/workers/DistillWorker.ts` |
| 常量 | `DISTILL_TOTAL_TIMEOUT_MS` / `DISTILL_SEGMENT_CHAR_LIMIT` / `DISTILL_MAX_TOKENS_MAP` | `electron-main/config/constants.ts` |

### 完整数据流

```
前端触发蒸馏按钮（设定/角色工坊/风格实验室）
  ↓
ipcRenderer.invoke('distill:run', text, { mode, selectedModel?, humanityLevel?, projectId? })
  ↓
ipcMain.handle('distill:run')  [distill-deep.ts:226]
  ↓
executeDistill(text, options, sender)  [distill-deep.ts:32]
  ↓
new DistillWorker()  (Worker Thread，禁止 import Electron/DB/Logger)
  ↓
DistillWorker 内部：
  ├── segmentText(text, DISTILL_SEGMENT_CHAR_LIMIT) → string[]  [distill-worker-entry.ts:171]
  ├── for each segment:
  │   ├── 选择 Prompt: DEEP_CHARACTER_EXTRACT / DEEP_WORLDBUILDING_EXTRACT / DEEP_STYLE_EXTRACT / DEEP_PRESET_EXTRACT
  │   ├── LLMService.call(segment, { maxTokens: 8192, model: selectedModel })
  │   ├── computeDynamicTimeout(textLength, isLocal, maxTokens)  [utils/dynamicTimeout.ts:42]
  │   └── extractJson(text) → extractCompleteJsonObjects（处理截断）+ 3 次重试
  ├── parseCharacterJson / parseWorldbookJson / parseStyleJson / parsePresetJson
  ├── deduplicateCharacters / deduplicateWorldbookEntries（与已有数据去重）
  ├── checkCharacterFieldCompleteness / checkWorldbookFieldCompleteness / checkStyleFieldCompleteness
  └── postMessage({ success, mode, result }) → 主进程
  ↓
主进程 executeDistill 接收 worker 消息
  ↓
类型守卫分流：
  ├── isCharacterResult(r) → characterTransform.characterCardToRow → INSERT characters / character_fields
  ├── isWorldbookResult(r) → worldbookTransform.worldbookEntryToRow → INSERT worldbook_entries
  ├── isStyleResult(r)     → styleTransform.styleCardToRow → INSERT style_cards
  └── isPresetResult(r)    → presetRowToCard → INSERT presets
  ↓
sender.send('distill:progress', { phase, round, currentSegment, totalSegments })
  ↓
sender.send('distill:done', { success, mode, result? })
  ↓
前端 store 更新（character/worldbook/style store 重新 loadXxx()）
  ↓
可选：deep:evaluate IPC → EvaluateService.evaluateDistillResult → 生成评估报告
```

### 关键约束

- Worker 文件不得 import Electron / DB / Logger，只能 `worker_threads` + 自包含逻辑。
- 蒸馏 LLM 调用 `maxTokens = 8192`；OpenAI 兼容 API body 必须含 `max_tokens`，Anthropic 用 `config.maxTokens || 4096`。
- 整体超时 3600s（60 分钟），单段超时 600s（10 分钟），整体必须 > 单段；超时由 `computeDynamicTimeout` 动态计算（30s + 每 500 字 10s + 每 4096 tokens 30s，本地模型 ×3，上限 600s）。
- 最大并发 `MAX_CONCURRENT_DISTILL = 3`。
- `distill-worker-entry.ts` 必须定义三种返回类型 TS 接口 + 类型守卫；主进程消费位置必须用类型守卫区分 `DistillResult` 联合类型后再写 DB。
- `isCharacterResult/isWorldbookResult` 必须对 `r[0]` 做 `null/typeof` 检查防止 `TypeError`；`isStyleResult` 必须检查判别字段 `'styleFingerprint' in r || 'sentenceRhythm' in r`。
- `parseCharacterJson/parseWorldbookJson` 必须有 `extractCompleteJsonObjects` 处理截断 + 3 次重试 + 调试日志。
- 旧 `character:distill` IPC 标记废弃并转发到 `distill:run`，过渡期保留兼容。
- 深度分析替代现有蒸馏功能，不再保留两套 Prompt。

## 10.7 import-export（导入导出）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 函数 | `registerProjectIpcHandlers` | `electron-main/ipc/project.ts:39` |
| IPC | `project:export` | `electron-main/ipc/project.ts:315` |
| IPC | `project:import` | `electron-main/ipc/project.ts:496` |
| IPC | `project:import-confirm` | `electron-main/ipc/project.ts` |
| IPC | `project:switch` / `project:create` / `project:open` / `project:delete` / `project:stats` | `electron-main/ipc/project.ts` |
| 类型 | `ProjectImportMeta` | `electron-main/types/common.ts:66` |
| 函数 | `isPathSafe` | `electron-main/ipc/helpers.ts:94` |
| 函数 | `normalizeProjectId` | `electron-main/ipc/helpers.ts:75` |

### 完整数据流

```
========== 导出 ==========
settingsStore / writingStore 触发"导出项目"
  ↓
ipcRenderer.invoke('project:export', projectId, { mode: 'default' | 'custom' })
  ↓
ipcMain.handle('project:export')  [project.ts:315]
  ↓
查询项目所有表数据：
  ├── projects (单条，排除 is_deleted=1)
  ├── volumes
  ├── chapters (WHERE is_deleted = 0)
  ├── characters + character_fields + character_relations (WHERE is_deleted = 0)
  ├── worldbook_entries + worldbook_relations (WHERE is_deleted = 0)
  ├── style_cards (WHERE is_deleted = 0)
  ├── presets
  ├── chat_history
  └── creation_drafts
  ↓
mode === 'custom' 时执行脱敏（移除 API key / 用户路径 / 日志）
  ↓
JSZip 打包为 .sillynovel 文件
  ↓
dialog:save IPC → 用户选择保存路径
  ↓
isPathSafe(filePath) 校验路径白名单  [helpers.ts:94]
  ↓
fs.writeFileSync(targetPath, zipBuffer)
  ↓
返回 { success: true, path: targetPath }

========== 导入 ==========
ipcRenderer.invoke('project:import', filePath)
  ↓
ipcMain.handle('project:import')  [project.ts:496]
  ↓
isPathSafe(filePath) 校验路径
  ↓
fs.statSync 校验文件大小（防止过大文件）
  ↓
JSZip.loadAsync(fileBuffer)
  ↓
解析 meta.json → ProjectImportMeta
  ├── 检查 projectId 是否已存在（conflict = true/false）
  └── 缓存 importMeta 到 importMetaCache（带 TTL 定时器）
  ↓
返回 { projectId, conflict, meta } 给前端
  ↓
（用户确认覆盖后）
ipcRenderer.invoke('project:import-confirm', filePath)
  ↓
解压并按表顺序事务写入：
  ├── BEGIN TRANSACTION
  ├── INSERT projects ... ON CONFLICT(id) DO UPDATE (含 is_deleted = 0, deleted_at = NULL 恢复软删)
  ├── INSERT volumes ...
  ├── INSERT chapters ... ON CONFLICT(id) DO UPDATE
  ├── INSERT characters ... ON CONFLICT(id) DO UPDATE
  ├── INSERT character_fields ...
  ├── INSERT worldbook_entries ... ON CONFLICT(id) DO UPDATE
  ├── INSERT style_cards ... ON CONFLICT(id) DO UPDATE
  ├── INSERT presets ...
  ├── INSERT chat_history ...
  └── COMMIT
  ↓
清理 importMetaCache 对应条目
  ↓
project:switch IPC 切换到新项目
  ↓
writingStore / characterStore / worldbookStore / styleStore 重新 loadXxx()
```

### 关键约束

- 导入导出 IPC 必须实现：`project:switch` / `create` / `open` / `delete` / `stats` / `export` / `import` / `import-confirm`。
- 导入文件路径必须经 `isPathSafe` 白名单校验，禁止越权访问。
- 软删除条目导入时必须通过 `ON CONFLICT(id) DO UPDATE` 恢复（`is_deleted = 0, deleted_at = NULL`）。
- 数据库快照必须支持脱敏导出（`mode: 'custom'`）。
- `importMetaCache` 必须设置 TTL 自动清理。

## 10.8 crash-recovery（崩溃恢复）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 函数 | `startCrashRecoverySnapshot` | `src/stores/writing.ts:80` |
| 函数 | `stopCrashRecoverySnapshot` | `src/stores/writing.ts:106` |
| 函数 | `clearCrashRecoverySnapshot` | `src/stores/writing.ts:114` |
| 函数 | `getCrashRecoverySnapshot` | `src/stores/writing.ts:123` |
| Store | `useWritingStore` | `src/stores/writing.ts:133` |

### 完整数据流

```
========== 启动快照 ==========
App.vue onMounted 或 WriterView onMounted
  ↓
startCrashRecoverySnapshot(
  getEditorContent: () => writingStore.editorContent,
  getChapterId: () => projectCtx.currentChapterId,
  getCurrentProjectId: () => projectCtx.currentProjectId,
)  [writing.ts:80]
  ↓
setInterval(callback, 5000)  // 每 5 秒触发
  ↓
callback:
  ├── content = getEditorContent()
  ├── chapterId = getChapterId()
  ├── currentProjectId = getCurrentProjectId()
  └── if (content && chapterId):
      localStorage.setItem('crashRecovery:snapshot', JSON.stringify({
        content, chapterId, currentProjectId, timestamp: Date.now()
      }))

========== 崩溃检测与恢复 ==========
App 启动（下次开启）
  ↓
getCrashRecoverySnapshot()  [writing.ts:123]
  ↓
读取 localStorage['crashRecovery:snapshot']
  ├── 无快照 → 跳过恢复
  └── 有快照 → JSON.parse
      ↓
      校验 currentProjectId 是否匹配当前项目
      ↓
      弹出恢复确认弹窗（Naive UI n-dialog）
      ├── 用户点击"恢复"：
      │   ├── writingStore.editorContent = snapshot.content
      │   ├── projectCtx.setCurrentChapter(snapshot.chapterId)
      │   ├── 触发 db:chapter:save IPC 持久化
      │   └── clearCrashRecoverySnapshot()  [writing.ts:114]
      └── 用户点击"放弃"：
          └── clearCrashRecoverySnapshot()

========== 正常退出清理 ==========
window.onbeforeunload 或 App.vue onUnmounted
  ↓
stopCrashRecoverySnapshot()  [writing.ts:106]
  ↓
clearInterval(crashRecoveryTimer)
  ↓
clearCrashRecoverySnapshot()
  ↓
localStorage.removeItem('crashRecovery:snapshot')
```

### 关键约束

- 快照间隔固定 5 秒，写入 `localStorage`（key: `crashRecovery:snapshot`）。
- 快照必须包含 `currentProjectId` 字段，恢复时校验项目归属，防止跨项目误恢复。
- `localStorage` 满或禁用时静默处理（try-catch 空捕获），不得抛错。
- 正常退出（保存成功 / 用户主动放弃）必须 `clearCrashRecoverySnapshot` 清理。
- 启动时若发现快照存在，必须弹出恢复确认弹窗，不得静默覆盖现有内容。

---

# 11. 硬约束与开发规范

本章整理自 `project_memory.md`，共 103 条硬约束，按 7 类组织。所有约束为项目必须遵守的红线规则，新代码必须满足，旧代码不满足的需在审计中修复。

## 11.1 架构约束（进程模型 / Worker / IPC / 模块划分）

- [ ] UI 必须实现与设计稿像素级还原，无颜色/尺寸/字体不一致
- [ ] 所有 LLM 请求必须由主进程代理，渲染进程禁止直接网络访问
- [ ] 所有用户数据必须本地存储
- [ ] Worker 文件不得 import Electron / DB / Logger，只能用 `worker_threads` + 自包含逻辑
- [ ] `style:*` IPC 必须实现，数据迁移到 `style_roles` 表
- [ ] `theater:*` IPC 必须实现（send / save-dialogue-example / insert-to-editor / clear-history / load-messages / insert-all / update-scene / add-character）
- [ ] `worldbook:triggered` 事件必须推送到前端
- [ ] `ai:stream-chunk` / `ai:stream-done` / `ai:stream-progress` / `ai:stream-error` 事件流必须完整
- [ ] `character:load` / `create` / `update-field` / `distill` / `save-dialogue-example` IPC 必须实现
- [ ] `chapter:load` / `close` IPC 必须实现
- [ ] `search:open` / `query` IPC 必须实现
- [ ] `shortcut:register` / `unregister` IPC 必须实现
- [ ] 蒸馏 LLM 调用职责必须纠正：Worker 不直接调 LLM，由主进程 LLMService 调用
- [ ] `project:switch` / `create` / `open` / `delete` IPC 必须实现
- [ ] `worldbook:load-entry` / `create-entry` / `extract-from-text` / `export` IPC 必须实现
- [ ] `log:write`、`app:get-user-data-path` IPC 必须实现
- [ ] `trash:list` 与 `trash:restore` IPC 必须实现，支持查看和恢复软删除项
- [ ] `worldbookStore.loadEntries()` 必须始终接收 `projectId` 参数（默认当前项目 ID），防止跨项目数据污染
- [ ] `worldbookStore` 的 `createEntry / saveEntry / deleteEntry / extractFromText` 必须显式传 `projectId` 调用 `loadEntries()`
- [ ] `character:distill` IPC 标记废弃并转发到 `distill:run`，过渡期保留兼容旧前端

## 11.2 LLM 约束（ContextWeaver / L1/L2/L3 / 超时 / 并发 / 端点）

- [ ] 所有创作类 LLM 调用（`ai:call` / `ai:call-stream`）必须经 `ContextWeaver` 处理；蒸馏/深度分析使用专用提取 Prompt（`DEEP_*_EXTRACT_PROMPT`）旁路
- [ ] `ContextWeaver` 必须按特定顺序处理消息：system（全局指令 → customSystemPrefix → L1 去 AI → 风格角色描述 → 仲裁框架 PREAMBLE → L1 → L2_HEADER → L2 block → L3_HEADER → L3 block → L4_EPILOGUE → 引导层）；user（场景 → author_note → P2 关系 → 仲裁提示 → 用户输入）；history 作为独立消息位于 user 之前
- [ ] 占位符 `{{char:XX}}` 必须用正则 `/\{\{char:(.+?)\}\}/g` 替换为扩展指令
- [ ] 当 `totalTokens > 32000` 时裁剪历史，移除最早条目，保留最近 10 轮
- [ ] LLM 调用必须使用 OpenAI 兼容端点 `/v1/chat/completions`，SSE 流式；默认端点 `https://api.deepseek.com/v1`，模型 `deepseek-v4-flash`
- [ ] Semaphore 并发设置：`maxConcurrency` 默认 3，Semaphore max=3/2
- [ ] `ContextWeaverOutput` 必须返回 `{ messages: ChatMessage[]; triggeredEntries; estimatedTokens; metadata: { totalTokens; systemTokens; userTokens; weaverDurationMs } }`
- [ ] `callStream` 的 `taskId` 过滤必须先异步 preload 获取 taskId，再在监听器内按 `data.taskId !== taskId` 过滤
- [ ] L3 后处理（AiPolisher）必须集成到 `ai:call` 工作流用于去 AI 化
- [ ] L2 参数必须与 `humanityLevel` 联动，base ± 0.05，而非固定 `rand(0.7, 1.1)`
- [ ] L3 必须保留 `originalText` 用于 UI 撤销
- [ ] L2 日志必须记录 `frequency_penalty` / `presence_penalty`
- [ ] Anthropic 原生 API 必须实现
- [ ] `callStream` API 必须等流式完成才 resolve；渲染端 `editorContent` 必须在 LLM 调用成功后更新
- [ ] 续写后必须用正则 `/\{\{char:[^}]+\}\}//g` 自动清除 `editorContent` 中的角色占位符
- [ ] L3 后处理（`aiPolisher.polish`）必须在 `ai:call-stream` 流式完成后、返回渲染进程前调用，仅当 `aiLevel` 为 `medium` 或 `heavy`（注意：`aiLevel` 是字符串枚举 `'off'|'light'|'medium'|'heavy'` 控制 L1 指令与 L3 触发；`humanityLevel` 是独立数值 0-1 控制 L2 扰动）
- [ ] 蒸馏场景 LLM 调用必须设置 `maxTokens = 8192`
- [ ] OpenAI 兼容 API 请求 body 必须包含 `max_tokens` 参数；Anthropic API 使用 `config.maxTokens || 4096`
- [ ] 蒸馏 JSON 解析必须新增 `extractCompleteJsonObjects` 处理截断，`parseCharacterJson` / `parseWorldbookJson` 新增 3 次重试及调试日志
- [ ] 自动修改 Prompt 仅做简单规则追加，不调整 few-shot 示例；评估需增加不同风格作品泛化测试
- [ ] `aiLevel`（字符串枚举）与 `humanityLevel`（数值 0-1）是两个独立参数：`aiLevel` 控制 L1 去 AI 指令选择与 L3 后处理触发；`humanityLevel` 控制 L2 扰动幅度（`temperature` ±0.05、`frequency_penalty` / `presence_penalty` 基准映射 light<0.4→0.1 / medium 0.4~0.7→0.3 / heavy≥0.7→0.5）
- [ ] 蒸馏整体超时上限 3600 秒（60 分钟），单段超时上限 600 秒（10 分钟），整体必须大于单段
- [ ] 所有 LLM 相关超时必须使用 `dynamicTimeout.ts` 的 `computeDynamicTimeout` 动态计算：30s + 每 500 字 10s + 每 4096 tokens 30s，本地模型 ×3，上限 600s
- [ ] 蒸馏任务最大并发数 `MAX_CONCURRENT_DISTILL = 3`

## 11.3 数据库约束（软删除 / is_deleted 过滤 / 迁移 / 表结构）

- [ ] `characters.role` 列 CHECK 约束已被 `002_remove_role_check.sql` 移除；应用层（character store / `character:create` IPC）负责限制 role 值为 `('protagonist','supporting','antagonist','group')`，DB 层不再强制
- [ ] 角色 / 世界书 / 项目 / 章节 / 风格卡所有 DELETE 必须使用软删除（`UPDATE ... SET is_deleted = 1, deleted_at = datetime('now')`），禁止硬删除
- [ ] 角色 / 世界书 / 项目 / 章节 / 风格卡所有 SELECT 必须包含 `WHERE is_deleted = 0` 过滤
- [ ] 删除角色关联的世界书条目必须按精确 ID（`char-wb-${character.id}`）匹配，禁止 `LIKE '%${row.name}%'`
- [ ] `volumes` 表无 `is_deleted` 列；INSERT 语句不得包含 `is_deleted`
- [ ] 旧外貌数据不自动迁移，UI 显示旧字符串，编辑后保存新格式
- [ ] 旧数据 `appearance_json` 为 NULL 时不包装进 `face` 字段，直接显示旧字符串

## 11.4 UI 约束（设计 token / 2K 适配 / Naive UI / 组件规范）

- [ ] UI 必须实现与设计稿像素级还原，无颜色/尺寸/字体不一致
- [ ] 所有 CSS 值必须使用 `tokens.css` 中的设计 token，禁止硬编码颜色值
- [ ] 写作编辑器工作区边界必须使用 CSS 变量（`--sidebar-width` / `--context-width`）调整大小，不得新增 grid 列；grid 保持 3 列布局
- [ ] `SettingsView` 必须包含"回收站"入口访问软删除项
- [ ] 需要 message/dialog 上下文的 Naive UI 组件必须在根级别包裹 `<n-message-provider>` 和 `<n-dialog-provider>`
- [ ] UI 必须包含 2K 分辨率（`min-width: 1920px` 且 `min-resolution: 1.5dppx`）媒体查询调整字号
- [ ] 世界书抽取对话框必须通过 CSS 类使用设计 token，禁止内联样式
- [ ] Titlebar 背景必须使用 `--bg-base-default`，所有页面保持一致样式
- [ ] 2K 分辨率字号调整：正文（10→11、11→12、12→13、13→14）、标题（16→18、20→22、22→24），保留行高和字重
- [ ] 世界书抽取对话框 UI 必须使用设计 token（`--text-default` / `--text-secondary` / `--text-tertiary` / `--border-neutral-l1` / `--bg-overlay-l2` / `--spacer-*` / `--radius-*`）匹配主设计风格
- [ ] Titlebar `variant-style-lab` 必须使用 `--bg-base-default` 背景消除浅色顶部不一致
- [ ] 深度分析面板固定在写作编辑器工具栏，进度分文本分段和评估迭代轮次两维度显示
- [ ] `DeepAnalysisPanel.vue` 的风格指纹预览区必须显示全部 9 个字段（含 `emotionalResonance`），注释标注"9 个字段"
- [ ] Electron 窗口必须隐藏原生菜单栏：`autoHideMenuBar: true`、`titleBarStyle: 'hidden'`、`main.ts` 中 `setMenuBarVisibility(false)`
- [ ] 左侧导航栏（`AppRail.vue`）必须作为窗口拖拽区域 `-webkit-app-region: drag`，按钮排除 `-webkit-app-region: no-drag`

## 11.5 错误处理约束（try-catch / 中文提示 / 日志）

- [ ] 所有 IPC handler、API 调用、数据库操作必须包含 try-catch 和日志
- [ ] 所有错误必须向用户显示中文提示，禁止暴露技术堆栈
- [ ] `theater.insertToEditor` 必须修复 `'y is not a function'` 压缩后函数引用错误
- [ ] `export:errorReport` 必须解决超时问题并生成包含日志的 ZIP 文件
- [ ] `onMounted` 中注册的所有事件监听器必须在 `onUnmounted` 中对应 `removeEventListener`
- [ ] 事件监听器应使用 `AbortController` 统一管理，便于一次性移除
- [ ] `worldbookStore` 在 `loadEntries()` 缺失 `projectId` 时必须记 error 并返回空数组

## 11.6 类型安全约束（IPC 类型 / Store 类型 / 深拷贝）

- [ ] `AiTaskType` 必须统一（`continue` / `polish` / `branch` vs `continue-write` / `rewrite` / `ask-character` / ...）
- [ ] 剧场模式必须统一（`inquiry` / `simulation` vs `ask` / `god`）
- [ ] `ChatMessage.role` 必须与 DB schema 对齐（`system` / `author` / `character` / `god` vs `system` / `user` / `assistant`）
- [ ] `continueWriting(cursorContext?: string)` 函数有可选 `cursorContext` 参数，默认回退到 `editorContent.value`
- [ ] Vue reactive proxy 对象在 IPC 序列化前必须通过 `JSON.parse(JSON.stringify())` 深拷贝为普通对象
- [ ] `distill-worker-entry.ts` 必须明确定义三种返回类型的 TypeScript 接口并做类型守卫（`isCharacterResult` / `isWorldbookResult` / `isStyleResult`），主进程 `executeDistill` 消费位置必须用类型守卫区分 `DistillResult` 联合类型后再写 DB
- [ ] `StyleFingerprint` 必须包含 `emotionalResonance` 字段（情感共鸣，第 8 字段），从 DB（`style_fingerprint_json`）→ `styleRowToCard` → IPC → Store → `ContextWeaver.buildL3Block` 完整传递；空字符串表示未提取，`buildL3Block` 仅当 `trim()` 非空时注入"- 情感共鸣：..."行
- [ ] `parseStyleJson` 必须保留 `narrativeConstraint` 字段（四层风格指纹升级修复）：LLM 返回四层新格式 `{ styleFingerprint, structuralStyle, authorFingerprint, narrativeConstraint }` 时必须携带，不可静默丢弃；旧格式（直接对象 / 包裹对象）保持兼容
- [ ] IPC 类型安全：`preload.ts` 暴露的 API 必须使用具体类型替代 `any`（如 `aiLevel: 'off'|'light'|'medium'|'heavy'`、`style:analyze` 返回 `Promise<{ success; fingerprint?; structuralStyle?; authorFingerprint?; narrativeConstraint?; error? }>`），关键 API 参数与返回值需与 `main.ts` handler 双向匹配
- [ ] Pinia Store 类型安全：`character` / `worldbook` / `writing` store 的 state/actions 必须使用具体类型替代 `any`，Vue reactive proxy 对象在 IPC 序列化前必须通过 `JSON.parse(JSON.stringify())` 深拷贝
- [ ] `EvaluateService` 的 `STYLE_FIELDS` 常量必须包含全部 9 个 `StyleFingerprint` 字段（含 `emotionalResonance`），`totalFields` 计算为 26（9+8+4+5），评估分母不可遗漏
- [ ] `parseStyleJson` 必须对所有分支（四层新格式、`{ style: {...} }` 包裹、直接对象）统一使用 `normalizeStyleFingerprint` 进行字段兜底（`narrativeTemperature=5` / `technicalMode=false` / `additionalConstraints=[]` / `emotionalResonance=''`），并使用 `sanitizeNarrativeConstraint` 对 `narrativeConstraint` 做"不适用"清洗（空字符串 / "无" / "没有" → "不适用"），与 `StyleAnalyzer` 路径保持一致
- [ ] `parseStyleJson` 旧格式 `{ style: {...} }` 分支必须检查是否同时携带 `structuralStyle` / `authorFingerprint` / `narrativeConstraint`，若存在则返回四层 `StyleDistillResult` 避免数据丢失
- [ ] 类型守卫 `isCharacterResult` / `isWorldbookResult` 必须对 `r[0]` 做 `null` / `typeof` 检查防止 `TypeError`；`isStyleResult` 必须检查判别字段（`'styleFingerprint' in r || 'sentenceRhythm' in r`）而非接受任意非空对象
- [ ] `ContextWeaver.buildL3Block` 对 `additionalConstraints` 必须同时处理数组（`string[]`）和字符串（按换行符分割）两种类型，使用 `as any` 绕过 TypeScript 类型窄化
- [ ] `importStyle` 必须使用 `StyleCard` 格式（`parameters` 字段）而非 `StyleRole` 格式（`config` 字段）；`parameters` 包含 `length` / `creativity` / `temperature`(0.5) / `injectWorldbook` / `injectCharacterCard` / `coherence`(0.5 数值非布尔)
- [ ] `ai:call` 和 `ai:call-stream` 的入参校验失败路径必须返回 `taskId: ''`（空字符串），与 `preload.ts` / `electron.d.ts` 声明的 `taskId: string` 类型匹配
- [ ] `electron.d.ts` 中 `ai.call` 的 input 必须为 `ContextWeaverInput`（非 `any`）；`theater.send` 的 payload 必须使用 `ChatMessage[]` / `WorldbookEntry[]` / `CharacterCard[]` / `StyleRole`（非 `any[]`）；`distill.run` 的 result 必须为 `DistillResult`（非 `any`）；`style.generateFromText` 的 `styleCard` 必须为 `StyleCard`（非 `any`）
- [ ] `onStreamDone` 回调类型必须包含 `originalText?: string` 和 `changed?: boolean` 字段；`weaver.build` 返回类型必须包含 `metadata?` 和 `success?` 字段
- [ ] `style.list` 返回类型保持 `any[]`（因 `src/stores/style.ts` 的 `StyleCard` 与 `electron-main/types` 的 `StyleCard` 的 `parameters` 类型形状不兼容，前者为具体对象后者为 `Record<string,any>`）

## 11.7 其他约束（打包 / CI / 记忆 / 命名）

- [ ] Vue 项目必须通过 `vue-tsc` 和 `vite build` 零错误
- [ ] `better-sqlite3` 必须使用 `prebuild-install` 下载 Electron 31（ABI 125）预编译二进制，避免版本不匹配崩溃
- [ ] Repack 流程必须强制同步生产依赖，防止残留旧 `.node` 文件
- [ ] 数据库快照必须支持脱敏导出
- [ ] 次要角色（罗罗、许雪萍、沉兵）因原文提及次数少（1-2 次），LLM 可能无法作为独立角色提取，非代码缺陷
- [ ] 黄金标准需包含 8 个角色（5 核心 + 3 次要），世界观条目替换为"1207 号宇宙"、"单程递归"等关键设定
- [ ] 语义相似度评估使用 2-gram Jaccard 而非词重叠率
- [ ] 黄金标准角色数统一为 8 个，评估需覆盖全部角色
- [ ] `StyleAnalyzer` 与 `deep-style-extract` Prompt 统一命名，明确调用关系
- [ ] 深度分析替代现有蒸馏功能，不再保留两套 Prompt
- [ ] 评估脚本迭代优化后需验证核心角色字段完整率≥85%、深度达标率≥80%，次要角色≥60%

---

# 12. 构建打包与运行

## 12.1 npm scripts 完整表格

| 命令 | 用途 | 备注 |
|------|------|------|
| `npm run dev` | 启动 Vite 开发服务器（含 Electron 主进程热重载） | `vite`，使用 `vite-plugin-electron` 自动启动 Electron |
| `npm test` | 运行单元测试 | `vitest run`，单次执行不监听 |
| `npm run test:e2e` | 运行端到端导入导出测试 | `node scripts/test-import-export.mjs` |
| `npm run build` | 类型检查 + 生产构建 | `node scripts/check-preload-sync.mjs && vue-tsc -b && vite build`，先校验 preload 同步再类型检查再构建 |
| `npm run build:icons` | 生成应用图标（PNG/ICO） | `node build-icons.mjs`，依赖 `sharp` 与 `to-ico` |
| `npm run pack` | 完整打包 Windows 安装包 | `npm run build:icons && npm run build && electron-builder --win`，输出到 `release2/` |
| `npm run pack:dir` | 仅打包解压目录（不生成安装器） | `npm run build:icons && npm run build && electron-builder --win --dir`，用于本地快速验证 |
| `npm run repack` | 重打包原生模块（better-sqlite3） | `node repack.mjs`，同步生产依赖并重新编译 `.node` 二进制 |
| `npm run preview` | 预览构建产物 | `vite preview`，启动本地静态服务器 |
| `npm run postinstall` | 安装后自动执行 | `electron-builder install-app-deps`，自动为 Electron 重装原生依赖 |
| `npm run update-index` | 生成代码索引 | `npx ts-node scripts/generate-arch-summary.ts`，输出 `architecture-summary.json` |
| `npm run postupdate-index` | 索引更新后提示 | `echo 'Index updated: architecture-summary.json'` |

## 12.2 vite 构建配置要点

`vite.config.ts` 关键配置：

| 配置项 | 值 | 说明 |
|--------|-----|------|
| `plugins.vue()` | 启用 | Vue 3 SFC 支持 |
| `plugins.electron()` | 双入口 | 主进程 `electron-main/main.ts` + Worker `electron-main/workers/distill-worker-entry.ts` |
| `plugins.renderer()` | 启用 | 渲染进程 Node 集成 |
| `plugins.copyMigrationsPlugin()` | 自定义 | `closeBundle` 阶段复制 `electron-main/db/migrations/*.sql` 到 `dist-electron/db/migrations/` |
| `plugins.copyPreloadPlugin()` | 自定义 | 复制 `electron-main/preload.cjs` 到 `dist-electron/preload/preload.cjs`（绕过 ESM 限制） |
| `electron[0].vite.build.outDir` | `dist-electron` | 主进程输出目录 |
| `electron[0].vite.build.rollupOptions.external` | `['better-sqlite3', 'electron-store']` | 原生模块与 Electron 专属依赖外部化，不打包进 bundle |
| `electron[1].entry` | `{ 'workers/distill-worker-entry': 'electron-main/workers/distill-worker-entry.ts' }` | Worker 入口，对象 key 形式保留 `workers/` 子目录路径 |
| `resolve.alias['@']` | `fileURLToPath(new URL('./src', import.meta.url))` | `@/` 路径别名指向 `src/` |
| `base` | 默认 `'/'` | 未显式指定 |
| `target` | 默认 | 未显式指定（使用 Vite 默认 ES 模块目标） |

注意事项：

- `preload.cjs` 必须以 CommonJS 格式独立维护（因 `package.json` 中 `"type": "module"`），不经 Vite 编译。
- 主进程与 Worker 都必须 `external: ['better-sqlite3', 'electron-store']`，避免把原生 `.node` 二进制打包进 JS bundle 导致加载失败。
- SQL 迁移文件需手动通过 `copyMigrationsPlugin` 复制到 `dist-electron`，MigrationService 在生产环境从该路径加载。

## 12.3 electron-builder 配置

`package.json` 的 `build` 字段配置：

| 配置项 | 值 | 说明 |
|--------|-----|------|
| `appId` | `com.sillynovel.app` | 应用唯一标识 |
| `productName` | `SillyNovel` | 安装包显示名称 |
| `directories.output` | `release2` | 打包输出目录 |
| `directories.buildResources` | `build-resources` | 构建资源目录（图标等） |
| `files` | `dist/**/*`、`dist-electron/**/*`、`package.json` | 打包进 asar 的文件白名单 |
| `asar` | `false` | **不启用 asar 打包**（因 better-sqlite3 原生模块需直接文件访问） |
| `asarUnpack` | `**/*.node`、`node_modules/better-sqlite3/**/*` | 即使 asar 启用也需解包的原生模块（此处为冗余保险） |
| `win.icon` | `build-resources/icon.ico` | Windows 应用图标 |
| `win.target` | `portable` (arch: `x64`) | 仅打包便携版可执行文件 |
| `portable.artifactName` | `SillyNovel-Portable-${version}.exe` | 便携版输出文件名 |

## 12.4 repack 流程（原生模块重打包）

`repack.mjs` 核心流程：

```
1. prebuild-install 下载 better-sqlite3 预编译二进制
   ├── 目标 ABI: 125 (Electron 31)
   ├── 目标平台: win32-x64
   └── 失败时回退到 node-gyp 编译
2. 强制同步生产依赖到 dist-electron/node_modules
   ├── 防止残留旧 .node 文件
   └── 复制 better-sqlite3 编译产物到打包目录
3. electron-builder install-app-deps
   └── 重新链接 Electron 兼容的原生模块
4. 校验 .node 二进制 ABI 版本与 Electron 31 匹配
```

关键约束：

- `better-sqlite3` 必须使用 `prebuild-install` 下载 Electron 31（ABI 125）预编译二进制，避免版本不匹配崩溃。
- Repack 流程必须强制同步生产依赖，防止残留旧 `.node` 文件。
- `postinstall` 钩子自动执行 `electron-builder install-app-deps`，安装依赖后自动为 Electron 重装原生模块。

## 12.5 better-sqlite3 预编译二进制

| 项 | 值 |
|----|----|
| 依赖版本 | `better-sqlite3@^12.11.1` |
| 目标 Electron | `^31.7.7` |
| 目标 ABI | 125 |
| 目标平台 | `win32-x64` |
| 下载工具 | `prebuild-install`（由 `better-sqlite3` 安装脚本自动调用） |
| 类型声明 | `@types/better-sqlite3@^7.6.13` |
| Vite 外部化 | `rollupOptions.external: ['better-sqlite3', ...]` |
| asar 处理 | `asar: false`（避免 .node 加载失败） |

## 12.6 CI workflow（update-indexes.yml）

`.github/workflows/update-indexes.yml` 配置：

| 项 | 值 |
|----|----|
| Workflow 名称 | `Update Code Index` |
| 触发条件 | `push` 到 `main` 分支，且 paths 包含 `src/**` 或 `electron-main/**` |
| 运行环境 | `ubuntu-latest` |
| 权限 | `contents: write`（用于提交索引更新） |
| Node 版本 | `20`（通过 `actions/setup-node@v4`） |

执行步骤：

1. `actions/checkout@v4` 检出代码
2. `actions/setup-node@v4` 配置 Node 20
3. `npm ci` 安装依赖（严格按 lockfile）
4. `npm run update-index` 执行 `npx ts-node scripts/generate-arch-summary.ts` 生成 `architecture-summary.json`
5. 提交并推送索引更新（若 `git diff --staged --quiet` 检测到变化）：
   - 配置 `github-actions[bot]` 用户
   - `git add architecture-summary.json`
   - `git commit -m "chore: update code index"`
   - `git push`

## 12.7 tsconfig references 模式

项目采用 TypeScript Project References 模式，根 `tsconfig.json` 仅作聚合：

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" },
    { "path": "./tsconfig.electron.json" }
  ]
}
```

### tsconfig.app.json（渲染进程）

| 项 | 值 |
|----|----|
| `target` | `ES2020` |
| `module` | `ESNext` |
| `moduleResolution` | `bundler` |
| `lib` | `["ES2020", "DOM", "DOM.Iterable"]` |
| `strict` | `true` |
| `noUnusedLocals` | `true` |
| `noUnusedParameters` | `true` |
| `noFallthroughCasesInSwitch` | `true` |
| `noEmit` | `true`（由 Vite 负责产物） |
| `jsx` | `preserve` |
| `isolatedModules` | `true` |
| `moduleDetection` | `force` |
| `allowImportingTsExtensions` | `true` |
| `paths` | `@/* → src/*` |
| `include` | `src/**/*.ts`、`src/**/*.tsx`、`src/**/*.vue` |

### tsconfig.node.json（构建脚本）

| 项 | 值 |
|----|----|
| `target` | `ES2022` |
| `module` | `ESNext` |
| `lib` | `["ES2023"]` |
| `types` | `["node"]` |
| `strict` | `true` |
| `noEmit` | `true` |
| `include` | `vite.config.ts` |

### tsconfig.electron.json（主进程 / Worker）

| 项 | 值 |
|----|----|
| `target` | `ES2022` |
| `module` | `ESNext` |
| `moduleResolution` | `bundler` |
| `lib` | `["ES2023"]` |
| `types` | `["node"]` |
| `strict` | `true` |
| `noEmit` | `true` |
| `composite` | `true`（启用复合项目支持） |
| `esModuleInterop` | `true` |
| `resolveJsonModule` | `true` |
| `paths` | `@/* → src/*`（与 app 对齐，供 `src/utils/sliderTiers.ts` 等共享文件使用） |
| `include` | `electron-main/**/*.ts`、`src/shared/**/*.ts`、`src/data/sliderTiers.ts`、`src/utils/sliderTiers.ts` |

## 12.8 开发环境要求

| 项 | 要求 | 说明 |
|----|------|------|
| Node.js | `^20` | CI 使用 Node 20，本地建议对齐 |
| npm | `^10` | 随 Node 20 自带 |
| 操作系统 | Windows 10/11 x64 | 主打包平台，repack 流程依赖 win32-x64 预编译二进制 |
| Electron | `^31.7.7` | ABI 125 |
| Vite | `^6.0.5` | 构建工具 |
| Vue | `^3.5.13` | 渲染框架 |
| TypeScript | `~5.7.2` | 类型系统 |
| vue-tsc | `^2.2.0` | Vue 类型检查 |
| Python | 3.x（仅 rebuild 时需要） | `node-gyp` 编译原生模块备用 |
| Visual Studio Build Tools | 2019+（仅 rebuild 时需要） | Windows 下 `node-gyp` 编译 C++ |

## 12.9 构建产物结构

```
release2/
├── win-unpacked/                    # 解压版（pack:dir 产物）
│   ├── SillyNovel.exe
│   ├── resources/
│   │   └── app/
│   │       ├── dist/                # 渲染进程产物（index.html + assets/）
│   │       ├── dist-electron/       # 主进程产物
│   │       │   ├── main.js
│   │       │   ├── preload/
│   │       │   │   └── preload.cjs
│   │       │   ├── workers/
│   │       │   │   └── distill-worker-entry.js
│   │       │   └── db/
│   │       │       └── migrations/
│   │       │           └── 001_init.sql
│   │       └── package.json
│   ├── *.dll                        # Electron 运行时依赖
│   └── locales/                     # 国际化资源
└── SillyNovel-Portable-0.1.0.exe    # 便携版可执行文件（pack 产物）
```

## 12.10 关键构建脚本说明

### check-preload-sync.mjs

`npm run build` 前置步骤，校验 `electron-main/preload.cjs`（CommonJS）与 `electron-main/preload.ts`（TypeScript 类型声明）的 API 表面一致，防止类型与运行时漂移。

### generate-arch-summary.ts

由 `npm run update-index` 调用，使用 `ts-morph` 静态分析 `src/` 与 `electron-main/` 下所有 TypeScript 文件，提取：

- 每个 module 的导出符号、函数签名、import 依赖
- IPC handler 注册列表（从 `ipcMain.handle` 调用静态推断）
- 类型定义与字段结构

输出 `architecture-summary.json`，供代码索引系统、文档生成、IDE 智能提示消费。

### repack.mjs

详见 12.4 节，负责 better-sqlite3 原生模块的下载、同步与 ABI 校验。

### build-icons.mjs

使用 `sharp` 与 `to-ico` 从 `UI/app-icon-1024.jpg` 生成：

- `build-resources/icon.png`（1024×1024 PNG）
- `build-resources/icon.ico`（多尺寸 ICO，含 256/128/64/48/32/16）
- `public/assets/app-icon-*.jpg/png`（不同尺寸的应用图标资源）
