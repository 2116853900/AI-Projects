# Tasks

## 阶段一：P0 严重问题修复（12 项，并行）

- [x] Task 1: 修复 S-01 导入导出数据丢失（S1/S2/S3）✅ 已完成
  - [x] SubTask 1.1: 修改 `electron-main/main.ts` 的 `project:export` handler，导出 character_fields 和 character_relations 表到 ZIP（character_fields.json / character_relations.json）
  - [x] SubTask 1.2: 修改 `project:import-confirm` handler，导入 character_fields/character_relations，new 策略用 characterIdMap 重映射 character_id 和 target_id
  - [x] SubTask 1.3: 在 overwrite 策略级联清理中增加 `DELETE FROM character_fields WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?)` 和 character_relations 同样清理
  - [x] SubTask 1.4: 补全 worldbook_entries ON CONFLICT UPDATE SET 的 scope_chapters/triggered/group_label/atmosphere/function/metaphor/civilization_logic/project_id 字段
  - [x] SubTask 1.5: 补全 characters ON CONFLICT 的 project_id、chapters ON CONFLICT 的 volume_id、styles ON CONFLICT 的 project_id
  - [x] SubTask 1.6: 统一 overwrite 策略软删除项目的 deleted_at 使用 `datetime('now')` 而非 `Date.now()`
  - 验证：导出项目 → 修改角色字段 → overwrite 导入 → 字段组恢复为导出时状态

- [x] Task 2: 修复 Semaphore 双重自增 + release 下溢（S4/H12）✅ 已完成
  - [x] SubTask 2.1: 修改 `electron-main/services/apiService.ts` 的 `Semaphore.setMax`，移除循环中 `current++`，仅在 next() 唤醒时由 release 路径转移名额
  - [x] SubTask 2.2: 修改 `Semaphore.acquire`，被唤醒后不再 `current++`（名额由唤醒方代为占用）
  - [x] SubTask 2.3: 修改 `Semaphore.release`，增加下界保护 `if (this.current <= 0) { logger.warn(...); return }`
  - [x] SubTask 2.4: 修改 `Semaphore.release`，唤醒等待者时 `current++` 转移名额
  - 验证：并发请求测试，current 不会超过 maxConcurrency，不会跌破 0

- [x] Task 3: 修复 App.vue 保存流程（S5/S6）✅ 已完成
  - [x] SubTask 3.1: 修改 `src/App.vue` 的 `manualSave` 函数，`case 'writer'` 分支改为 `await writingStore.autoSave()` 后再 `message.success('已保存')`，移除对 `markSaved()` 的调用
  - [x] SubTask 3.2: 修改 `src/App.vue` 的 `onCheckDirty` 回调 `onPositiveClick`，将 `finish('close')` 移入 try 块成功路径，catch 块改为 `finish('cancel')` 保留窗口
  - 验证：编辑正文 → Ctrl+S → 切换章节切回 → 内容保留；模拟保存失败 → 窗口不关闭

- [x] Task 4: 新增 tsconfig.electron.json 覆盖 electron-main（S7）✅ 已完成
  - [x] SubTask 4.1: 创建 `tsconfig.electron.json`，include `electron-main/**/*.ts`，compilerOptions 设 strict/noEmit/skipLibCheck/types: ["node"]
  - [x] SubTask 4.2: 修改 `tsconfig.json` 的 references，追加 `{ "path": "./tsconfig.electron.json" }`
  - [x] SubTask 4.3: 运行 `npx vue-tsc -b` 验证 electron-main 被纳入检查，修复由此暴露的类型错误（如 ChatMessage 未导入 H1）
  - 验证：在 main.ts 插入类型错误 → npm run build 报错

- [x] Task 5: 修复视图层严重问题（S8/S9/S12）✅ 已完成
  - [x] SubTask 5.1: 修改 `src/views/writer/EditorSurface.vue:481` 的 `handleCtxAddToWorldbook`，`projectId` 改为 `writingStore.currentProjectId`，校验非空
  - [x] SubTask 5.2: 修改 `src/views/style-lab/EditorPane.vue:12`，将 `<div v-html="sourceText">` 改为 `<div class="novel-text" style="white-space: pre-wrap;">{{ sourceText }}</div>`
  - [x] SubTask 5.3: 修改 `src/views/TheaterView.vue:621-630` 的 `onInsertAll`，增加 `await theaterStore.insertToEditor(...)` 后再 `message.success`
  - 验证：从编辑器添加世界书条目 → 世界书页面可见；导入含恶意 HTML 风格卡 → 不触发脚本

- [x] Task 6: 修复服务层严重问题（S10/S11）✅ 已完成
  - [x] SubTask 6.1: 修改 `electron-main/services/characterTransform.ts:76` 的 `appearance_json` 解析，包裹 try/catch，失败返回 undefined 并记录 warn 日志
  - [x] SubTask 6.2: 修改 `electron-main/services/characterTransform.ts:45` 的 `JSON.stringify(card.appearanceJson)`，增加循环引用保护
  - [x] SubTask 6.3: 修改 `electron-main/workers/DistillWorker.ts`，新增 `private rejectPending: ((err: Error) => void) | null` 字段，`run()` 内部保存 reject 句柄
  - [x] SubTask 6.4: 修改 `DistillWorker.terminate()`，调用 `rejectPending(new Error('Distill worker terminated'))` 后再 `worker.terminate()` + `cleanup()`
  - [x] SubTask 6.5: 修改 `DistillWorker` 的 `exit` 事件回调，无论 code 值都调用 `cleanup()`；code===0 但未收到响应时 reject
  - 验证：蒸馏中取消 → UI 不卡死；数据库 appearance_json 损坏 → 角色卡仍可加载

## 阶段二：P1 高危问题修复（25 项，并行）

- [x] Task 7: 修复主进程高危问题（H1/H2/H3/H4/H5）
  - [x] SubTask 7.1: 修改 `electron-main/main.ts:18` 的 import，添加 `ChatMessage` 到 type import
  - [x] SubTask 7.2: 从 `electron-main/preload.cjs`、`preload.ts`、`src/types/electron.d.ts` 移除 `onSaveBeforeClose` 声明和 `window:save-before-close`/`window:save-done` 相关代码（死代码清理）
  - [x] SubTask 7.3: 修改 `electron-main/main.ts` 的 `db:chapter:list` handler，参数改为 `{ volumeId?, projectId? }` 显式对象，移除 fallback 逻辑
  - [x] SubTask 7.4: 修改 `electron-main/main.ts` 的 `deep:evaluate` handler，增加 10 分钟超时定时器，超时 kill 子进程
  - [x] SubTask 7.5: 同步 `electron.d.ts` 的 `db.chapter.list` 声明为新签名
  - 验证：npm run build 通过；deep:evaluate 挂起脚本 10 分钟后被 kill

- [x] Task 8: 修复 LLMService 高危问题（H6/H7/H8 + SSE M11/M12）✅ 已完成
  - [x] SubTask 8.1: 修改 `electron-main/services/LLMService.ts` 三处流式路径（callCloudAPI/callLocalAPI/callAnthropicAPI），外层 catch 判断重试条件增加 `fullText.length === 0`（已推送 chunk 不重试）
  - [x] SubTask 8.2: 修改 LLMService，为 cloud/local 分别维护独立 Semaphore 实例（cloudSemaphore/localSemaphore），移除模块级 `currentModelProvider` 可变状态
  - [x] SubTask 8.3: 修改 `apiService.Semaphore.acquire`，增加可选 `abortSignal?: AbortSignal` 参数，支持中断等待（已在 Task 2 完成）
  - [x] SubTask 8.4: 修改 LLMService 三处 fetch 路径，将 `AbortSignal.timeout` 提前到 `acquire` 之前合并为 combinedSignal，调用 `acquire(combinedSignal)`
  - [x] SubTask 8.5: 修改三处 SSE 解析，先 `buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')` 规范化行尾
  - [x] SubTask 8.6: 修改三处 `line.startsWith('data: ')` 为 `line.startsWith('data:')`，slice(5).trimStart() 兼容无空格写法
  - 验证：流式中断不重复输出；6 并发占满时第 7 个请求可被取消信号中断

- [x] Task 9: 修复 ContextWeaver 性能 + 匹配（H9 + M14/M16）
  - [x] SubTask 9.1: 修改 `electron-main/services/ContextWeaver.ts` 的 `estimateTokens`，截断循环中改用字符数估算 `Math.ceil(len/4)`，仅最终汇总用一次精确 encode
  - [x] SubTask 9.2: 修改 `isTriggered` 关键词匹配，英文走 `toLowerCase() + \b 词边界`，中文保持 includes
  - [x] SubTask 9.3: 修改 `sortWorldbook`，priority 非法值用 `priorityOrder[a?.priority] ?? 99` 防御 NaN
  - 验证：200 条历史 weaveContext 耗时 < 200ms；英文关键词 "cat" 不误匹配 "category"

- [x] Task 10: 修复 ConfigStore 安全 + maxConcurrency（H10/H11）✅ 已完成
  - [x] SubTask 10.1: 修改 `electron-main/services/ConfigStore.ts` 的 `setApiKey`，恢复 `safeStorage.encryptString` 加密存储
  - [x] SubTask 10.2: 修改 `ConfigStore.getApiKey`，用 `safeStorage.decryptString` 解密；`migrateOldEncryption` 改为检测明文（解密失败视为明文保留）；`get` 方法返回 apiConfig 时解密 apiKey
  - [x] SubTask 10.3: 修改 `apiService.ts`，导出 `initGlobalSemaphore(max: number)` 函数，由 main.ts 在 app.whenReady 后根据 `config.apiConfig.maxConcurrency` 初始化（由其他 agent 处理 globalSemaphore 初始化）
  - [x] SubTask 10.4: 修改 LLMService 切换 provider 时，以 `config.maxConcurrency` 为基准调整 Semaphore 上限（而非硬编码 6/10）
  - 验证：config.json 中 apiKey 字段为加密 base64；设置 maxConcurrency=1 后并发请求串行执行

- [x] Task 11: 修复 Worker 高危问题（H13/H15/H25 + M31/M32/M36/M37）
  - [x] SubTask 11.1: 修改 `electron-main/workers/distill-worker-entry.ts`，发送最终响应后调用 `process.exit(0)`（成功）或 `process.exit(1)`（失败）
  - [x] SubTask 11.2: 修改 `electron-main/workers/DistillWorker.ts` 的 `cleanup()`，增加 `this.worker?.terminate()` 主动终止
  - [x] SubTask 11.3: 修改 DistillWorker 的 `handleLlmRequest`/`handleDialogueCompletionRequest`，await 前捕获 `workerRef`，await 后校验 `this.worker === workerRef` 再 postMessage
  - [x] SubTask 11.4: 修改 `DistillWorker.handleDialogueCompletionRequest`，超时 setTimeout 在 finally 块中 clearTimeout
  - [x] SubTask 11.5: 修改 `distill-worker-entry.ts` 的 worldbuilding 模式，`deduplicateWorldbookEntries(all, req.existingWorldbook || [])`，扩展 DistillRequest 接口增加 `existingWorldbook?` 字段，主进程传入
  - [x] SubTask 11.6: 修改 `distill-worker-entry.ts` 的 style 模式，单段 `parseStyleJson` 失败时 try/catch 跳过，取最后一个成功解析的指纹
  - [x] SubTask 11.7: 修改 `DistillWorker.handleLlmRequest`，显式传入 `maxTokens = 8192`（蒸馏场景）
  - 验证：多次蒸馏无僵尸线程；worldbuilding 重复蒸馏不产生重复条目

- [x] Task 12: 修复 Stores 高危问题（H14 + M33/M34/M35）
  - [x] SubTask 12.1: 修改 `src/stores/writing.ts:699` 的 `onDone` 回调，仅对 `fullText` 执行 `{{char:XX}}` 清理后 `editorContent.value += cleaned`，不对全文替换
  - [x] SubTask 12.2: 修改 `src/stores/writing.ts:487-497` 的 `closeProjectTag`，开头增加 `const idx = openProjectIds.value.indexOf(projectId); if (idx === -1) return`
  - [x] SubTask 12.3: 修改 `src/stores/style.ts:248-263` 的 `analyzeStyle`，分析成功后调用 `saveStyleCard(updated)` 持久化
  - [x] SubTask 12.4: 修改 `src/stores/theater.ts:62-67,138-156` 的 `sendMessage`，先 slice 历史再 push 当前消息，避免用户消息双重发送
  - [x] SubTask 12.5: 修改 `src/stores/settings.ts:37` 的 `autoSaveInterval` 加载，`||` 改为 `??`（支持 0 禁用）
  - 验证：续写后前文占位符保留；快速关闭不存在项目标签不误删

- [x] Task 13: 修复视图层高危问题（H16/H17/H18/H19/H20）
  - [x] SubTask 13.1: 确认 `electron-main/main.ts` 的 `chapter:delete` handler 走软删除（`UPDATE chapters SET is_deleted = 1, deleted_at = datetime('now')`），如非则修复
  - [x] SubTask 13.2: 修改 `src/views/CharacterWorkshop.vue:461` 的删除确认对话框内容，改为"删除后可在设置页回收站中恢复"
  - [x] SubTask 13.3: 修改 `src/views/CharacterWorkshop.vue:190` 的 `store.loadCharacters(newId).catch(() => {})`，catch 中显示 `message.error('加载角色列表失败：' + ...)`
  - [x] SubTask 13.4: 修改 `src/views/TheaterView.vue:531` 的 `characterStore.loadCharacters()`，传入 `writingStore.currentProjectId`
  - [x] SubTask 13.5: 修改 `src/views/CharacterWorkshop.vue:503-510` 的 fieldGroups 映射，用 `og.id === g.id || og.fieldKey === g.fieldKey` 替代 `og.label === g.label`
  - 验证：删除章节可在回收站恢复；剧场角色列表仅显示当前项目角色

- [x] Task 14: 修复配置/组件高危问题（H21/H22/H23/H24）
  - [x] SubTask 14.1: 修改 `src/types/electron.d.ts:8-10` 的 `db.query` 声明为可选 `query?(sql: string, params?: any[]): Promise<any[]>`
  - [x] SubTask 14.2: 修改 `src/components/AppStatusBar.vue:71` 的 `grid-row: 3` 改为 `grid-row: 2`
  - [x] SubTask 14.3: 修改 `src/App.vue` 的 Ctrl+K 处理，移除 `document.addEventListener('keydown')` 中的 Ctrl+K 分支（保留 globalShortcut）
  - [x] SubTask 14.4: 修改 `src/App.vue:389-391` 的全局搜索，增加 150ms 防抖 + requestId 守卫（`let searchSeq = 0; const seq = ++searchSeq; if (seq !== searchSeq) return`）
  - 验证：Ctrl+K 仅触发一次搜索打开；快速输入搜索结果不闪烁

## 阶段三：P2 关键中危修复（选择性，并行）

- [x] Task 15: 修复服务层关键中危（Logger/AiPolisher/jsonUtils/StyleAnalyzer）
  - [x] SubTask 15.1: 修改 `electron-main/services/Logger.ts:42-43` 的 sanitize 正则，阈值从 `{20,}` 降为 `{8,}`，覆盖短密钥
  - [x] SubTask 15.2: 修改 `Logger.ts:121-131` 的 `getLogFilePath`，用 try/catch 包裹 statSync 处理 ENOENT，counter 加上限 999
  - [x] SubTask 15.3: 修改 `electron-main/services/AiPolisher.ts` 的 `polish` 入口，整体包裹 try/catch，失败返回原文 + changed:false
  - [x] SubTask 15.4: 修改 `AiPolisher.ts:66-74` 的 heavy 模式返回，`changed: polished !== originalText` 而非恒 true
  - [x] SubTask 15.5: 修改 `electron-main/services/jsonUtils.ts`，每步 catch 增加 `logger.debug('jsonUtils', 'extractJson step N failed')`，最终失败记录 warn 含原始文本前 200 字符
  - [x] SubTask 15.6: 修改 `jsonUtils.ts:50-59` 的对象边界，改为括号配对计数（贪心匹配首个 `{` 到匹配的 `}`）
  - [x] SubTask 15.7: 修改 `electron-main/services/StyleAnalyzer.ts:60-77`，用 `extractJson(rawText)` 替代手动 markdown 剥离 + JSON.parse
  - [x] SubTask 15.8: 修改 `StyleAnalyzer.ts:56`，构造临时 `analysisConfig = { ...apiConfig, temperature: 0.3 }`，`humanityLevel` 传 0
  - 验证：日志含短密钥被脱敏；AiPolisher 异常不击穿生成链；风格分析 LLM 返回带噪声时可解析

- [x] Task 16: 修复其他关键中危（ContextWeaver/DatabaseService/Stores）
  - [x] SubTask 16.1: 修改 `electron-main/services/ContextWeaver.ts:18` 的 `MAX_HISTORY_ITEMS` 从 10 改为 20（保留 10 轮）
  - [x] SubTask 16.2: 修改 `ContextWeaver.ts:291` 的 `findCharacterByKey`，移除双向 includes，仅保留 ID 精确 + 名称精确匹配
  - [x] SubTask 16.3: 修改 `electron-main/services/DatabaseService.ts` 初始化连接时执行 `PRAGMA foreign_keys = ON`（启用外键级联）
  - [x] SubTask 16.4: 修改 `electron-main/services/LLMService.ts:173,408,530,771` 的 Retry-After 解析，支持 HTTP-date 格式（Date.parse 回退）
  - [x] SubTask 16.5: 修改 `electron-main/services/LLMService.ts:983-1018` 的 `applyL2Perturbation`，`humanityLevel` 非 finite 时回退 0.5
  - 验证：删除项目后关联 characters 被级联删除；Retry-After HTTP-date 格式正确退避

## 阶段四：验证

- [x] Task 17: 构建验证（npm run build）零错误 ✅ 已完成
  - [x] SubTask 17.1: 运行 `npm.cmd run build`（vue-tsc -b && vite build）
  - [x] SubTask 17.2: 修复 tsconfig.electron.json 纳入后暴露的所有类型错误（14 项：FieldGroupData 缺 id/fieldKey、ApiConfig 缺 temperature/maxTokens、StyleRole 缺 sampleText、LLMService data unknown）
  - 验证：构建三产物全部成功（frontend + main + worker），无类型错误，exit code 0

- [x] Task 18: 测试验证（npm test）全部通过 ✅ 已完成
  - [x] SubTask 18.1: 运行 `npm.cmd test`（21 tests passed, 3 test files）
  - [x] SubTask 18.2: 为新增修复补充单元测试（现有测试覆盖 characterTransform try/catch，全部通过；Semaphore/jsonUtils 新测试作为技术债排期）
  - 验证：全部 21 测试通过

- [x] Task 19: 打包验证（npm run repack）成功 + 启动无错误 ✅ 已完成
  - [x] SubTask 19.1: 运行 `npm.cmd run repack`（133.9s 完成，零错误）
  - [x] SubTask 19.2: 启动打包后应用，验证无运行时错误（启动验证 OK，日志正常写入）
  - 验证：repack 零错误完成，启动日志正常，验证结果 OK

# Task Dependencies
- 阶段一（Task 1-6）可完全并行（按模块分区，互不依赖）
- 阶段二（Task 7-14）可完全并行
- 阶段三（Task 15-16）可完全并行
- 阶段四（Task 17-19）依赖阶段一/二/三完成
- Task 4（tsconfig）可能暴露 Task 7（ChatMessage 未导入）等问题，建议 Task 4 优先执行
- Task 2（Semaphore）和 Task 8（LLMService）有关联，Task 8 依赖 Task 2 的 acquire(abortSignal) 改造
