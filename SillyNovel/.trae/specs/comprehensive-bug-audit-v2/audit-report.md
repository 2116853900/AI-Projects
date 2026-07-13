# SillyNovel 地毯式全面 Bug 审核最终报告

**审核日期**：2026-07-09
**审核范围**：全部源码（electron-main/ + src/，约 120+ 文件，~15000+ 行）
**审核维度**：功能正确性、类型安全、IPC 一致性、错误处理、资源泄漏、竞态条件、安全性、性能、设计一致性、边界条件

---

## 一、审核总结

| 严重度 | 数量 | 说明 |
|--------|------|------|
| 🔴 严重 | 12 | 阻断性 bug / 数据丢失 / 安全漏洞 / 类型安全根本缺口 |
| 🟠 高危 | 25 | 功能失效 / 竞态 / 体验严重受损 |
| 🟡 中危 | 53 | 边缘情况 / 性能 / 一致性瑕疵 |
| 🔵 低危 | 54 | 代码质量 / 潜在风险 / 死代码 |
| **合计** | **144** | |

**最优先修复（P0 立即）**：
1. S-01 导出/导入丢失 character_fields/character_relations 表数据
2. apiService.Semaphore.setMax 双重自增导致并发上限失效
3. Ctrl+S 手动保存在 writer 路由下不持久化（数据丢失）
4. 关闭窗口时"保存"失败仍强制关闭窗口（数据丢失）
5. electron-main/ 目录完全不被任何 tsconfig 覆盖（类型检查盲区）
6. EditorSurface 创建世界书条目 projectId 为空字符串
7. EditorPane.vue v-html XSS 风险
8. characterRowToCard 解析 appearance_json 无 try/catch
9. DistillWorker.terminate() 不 reject 已 pending 的 Promise（UI 永久卡死）

---

## 二、🔴 严重问题（12 项）

### S1. S-01 项目导出/导入丢失 character_fields 和 character_relations 表数据
- **文件**：`electron-main/main.ts:3615`（导出）/ `electron-main/main.ts:3933-3944`（导入）
- **问题**：`project:export` 仅查询 `characters` 主表，未查询 `character_fields`（字段组）和 `character_relations`（角色关系）两张子表。导入时也未导入。
- **复现**：导出任意项目 → 导入该项目 → 角色卡所有字段组内容和角色关系全部丢失
- **修复**：导出时增加 `character_fields.json` 和 `character_relations.json`；导入时用 characterIdMap 重映射外键后 INSERT

### S2. S-01 overwrite 策略未清理 character_fields / character_relations 残留
- **文件**：`electron-main/main.ts:3789-3819`
- **问题**：overwrite 级联清理时未处理 character_fields / character_relations 表（无 is_deleted 列），旧数据残留导致数据不一致
- **修复**：在 overwrite 清理阶段增加 `DELETE FROM character_fields WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?)`

### S3. S-01 import-confirm worldbook ON CONFLICT 更新字段不完整
- **文件**：`electron-main/main.ts:3954-3958`
- **问题**：`ON CONFLICT(id) DO UPDATE SET` 缺少 scope_chapters/triggered/group_label/atmosphere/function/metaphor/civilization_logic/project_id 等深度字段。characters/chapters/styles 同样有缺失字段。
- **修复**：补全所有字段的 ON CONFLICT UPDATE SET 子句

### S4. apiService.Semaphore.setMax 双重自增导致并发计数错乱
- **文件**：`electron-main/services/apiService.ts:74-88`
- **问题**：`setMax` 在 while 循环中先 `current++` 再 `next()`，而 `acquire()` 被唤醒后又 `current++`，每次唤醒 `current` 被加 2 次。叠加 release 下溢，最终并发上限形同虚设。
- **复现**：切换本地模型触发 setMax(10) → current 从 6 涨到 10，但只放行 2 个请求 → 后续 release 让 current 跌破 0 → 并发上限失效
- **修复**：统一"由唤醒方负责自增"模型，acquire 被唤醒后不再自增

### S5. Ctrl+S 手动保存在 writer 路由下不持久化（数据丢失）
- **文件**：`src/App.vue:217-219` ↔ `src/stores/writing.ts:109-111`
- **问题**：`manualSave()` 在 writer 分支调用 `writingStore.markSaved()`，但 `markSaved()` 仅翻转 `isDirty = false`，**未写库**。用户按 Ctrl+S 看到"已保存"提示，实际内容从未持久化。
- **复现**：/writer → 编辑正文 → Ctrl+S → 提示"已保存" → 切换章节再切回 → 内容回退
- **修复**：`case 'writer': await writingStore.autoSave(); message.success('已保存'); break`

### S6. 关闭窗口时"保存"失败仍强制关闭窗口（数据丢失）
- **文件**：`src/App.vue:666-676`
- **问题**：`onCheckDirty` 的 `onPositiveClick` 中 `finish('close')` 在 try/catch 之外无条件执行。autoSave 抛错时用户只看到一闪而过的错误提示，窗口随即被销毁，未保存内容丢失。
- **修复**：将 `finish('close')` 移入 try 块成功路径，catch 块改为 `finish('cancel')`

### S7. electron-main/ 目录完全不被任何 tsconfig 覆盖
- **文件**：`tsconfig.json:3-6`、`tsconfig.app.json:29`、`tsconfig.node.json:22`
- **问题**：项目仅有 3 个 tsconfig，`include` 分别为 `src/**` 和 `vite.config.ts`，**electron-main/ 下 ~4560 行 main.ts + 9 个 service + workers + db 全部不参与 vue-tsc 类型检查**。vite-plugin-electron 用 esbuild 转译（transpile-only），类型错误 100% 漏检。
- **复现**：在 main.ts 插入 `const x: number = "string"` → `npm run build` 不报错
- **修复**：新增 `tsconfig.electron.json`（include `electron-main/**/*.ts`），在 `tsconfig.json` references 中追加

### S8. EditorSurface 创建世界书条目 projectId 为空字符串
- **文件**：`src/views/writer/EditorSurface.vue:481`
- **问题**：`handleCtxAddToWorldbook` 创建条目时 `projectId: ''`，导致条目在任何项目下都不可见，相当于数据"丢失"
- **修复**：`projectId: writingStore.currentProjectId || ''` → 应使用当前项目 ID 并校验非空

### S9. EditorPane.vue v-html 渲染用户可编辑文本存在 XSS 风险
- **文件**：`src/views/style-lab/EditorPane.vue:12`
- **问题**：`<div v-html="sourceText">` 渲染 `styleStore.currentStyle.sampleText`，该值可通过导入风格卡 JSON 或 LLM 生成结果携带恶意 HTML。代码注释声称"安全无 XSS"是错误的。
- **复现**：导入含 `<img src=x onerror=alert(1)>` 的风格卡 → XSS 触发
- **修复**：改用 `{{ sourceText }}` 文本插值 + `white-space: pre-wrap`

### S10. characterRowToCard 解析 appearance_json 无 try/catch
- **文件**：`electron-main/services/characterTransform.ts:76`
- **问题**：`JSON.parse(row.appearance_json)` 无 try/catch，数据库中该字段损坏时整条角色卡加载失败、IPC handler 抛 500
- **修复**：包裹 try/catch，解析失败返回 undefined 并记录 warn 日志

### S11. DistillWorker.terminate() 不 reject 已 pending 的 Promise（UI 永久卡死）
- **文件**：`electron-main/workers/DistillWorker.ts:328-334`
- **问题**：`terminate()` 调用 `worker.terminate()` + `cleanup()`，但未 reject `run()` 内部尚未 settle 的 Promise。用户取消蒸馏时 `await window.silly.character.distill(...)` 永久挂起，`finally { isDistilling = false }` 永不执行，蒸馏按钮永久禁用。
- **修复**：保存 reject 句柄，terminate 时主动 reject(new Error('Distill worker terminated'))

### S12. TheaterView.onInsertAll 未 await 异步操作
- **文件**：`src/views/TheaterView.vue:621-630`
- **问题**：`theaterStore.insertToEditor(callback)` 未 await，try-catch 无法捕获异步拒绝，操作失败时用户看到成功提示但正文未更新
- **修复**：`await theaterStore.insertToEditor(...)` 后再 `message.success`

---

## 三、🟠 高危问题（25 项）

### H1. ChatMessage 类型未导入，TypeScript 编译错误
- **文件**：`electron-main/main.ts:1764`
- **问题**：`style:generate-from-text` handler 使用 `ChatMessage[]` 类型注解，但 import 未导入 `ChatMessage`
- **修复**：在 import 中添加 `ChatMessage`

### H2. onSaveBeforeClose / window:save-done 为死代码，保存分支完全失效
- **文件**：`electron-main/preload.cjs:120-132` / `preload.ts:140-153` / `main.ts:118-160`
- **问题**：preload 注册了 `onSaveBeforeClose` 监听 `window:save-before-close`，但 main.ts 注释明确"'save' 分支已移除"，**主进程从不发送该事件**。死代码误导前端开发。
- **修复**：从 preload.cjs/preload.ts/electron.d.ts 移除 `onSaveBeforeClose` 相关代码

### H3. deleted_at 类型不一致：import-confirm 用 Date.now()，其余用 datetime('now')
- **文件**：`electron-main/main.ts:3791` vs 其他软删除位置
- **问题**：overwrite 策略软删除用 `Date.now()`（毫秒数字），其他用 `datetime('now')`（ISO 字符串）。混合存储导致回收站排序异常
- **修复**：统一使用 `datetime('now')`

### H4. db:chapter:list filter 参数歧义导致误查
- **文件**：`electron-main/main.ts:1828-1848`
- **问题**：handler 接收单个 filter 参数，先按 volume_id 查询，结果为空再 fallback 按 project_id 查询。空卷会误返回其他卷的章节
- **修复**：拆分为 `{ volumeId?, projectId? }` 显式参数

### H5. deep:evaluate 子进程无超时保护
- **文件**：`electron-main/main.ts:2307-2411`
- **问题**：spawn 启动评估脚本无超时，脚本挂起时 IPC Promise 永久阻塞
- **修复**：增加 10 分钟超时定时器，超时 kill 子进程

### H6. 流式响应中途网络错误重试导致重复输出
- **文件**：`electron-main/services/LLMService.ts:654-680`（三处流式路径）
- **问题**：流式分支 `reader.read()` 抛 TypeError 时外层 catch 重试，但 `streamCallback` 已推送过 chunk，重试后新流从头推送，造成内容重复
- **修复**：仅在 `fullText.length === 0`（未推送任何 chunk）时才重试

### H7. currentModelProvider 模块级可变状态存在竞态
- **文件**：`electron-main/services/LLMService.ts:27, 70-77`
- **问题**：并发请求混合 cloud/local 提供者时，后到请求覆盖 `currentModelProvider` 并调用 `setMax`，先到请求实际跑在被改写的并发上限下
- **修复**：为 cloud/local 分别维护独立 Semaphore 实例

### H8. globalSemaphore.acquire() 不响应 abort/timeout 信号
- **文件**：`electron-main/services/LLMService.ts:394, 516, 756`
- **问题**：`acquire()` 在 `AbortSignal.timeout` 之前调用，信号量已满时无限等待，用户点"停止生成"后请求卡在队列里几十秒才生效
- **修复**：`acquire` 支持可选 abortSignal 参数，将 `AbortSignal.timeout` 提前合并

### H9. weaveContext 同步 encode 阻塞主进程
- **文件**：`electron-main/services/ContextWeaver.ts:68-75, 535-583`
- **问题**：`estimateTokens` 调用 `gpt-tokenizer.encode`（纯同步 CPU 密集），100 条历史触发 100+ 次 BPE 分词，阻塞主进程导致 UI 卡死
- **修复**：改为 async + setImmediate 分片，或截断循环用字符数估算

### H10. API Key 明文落盘
- **文件**：`electron-main/services/ConfigStore.ts:142-145`
- **问题**：`setApiKey` 直接明文写入 `config.json`，任何能读取该文件的进程/用户/恶意软件均可获取 Key
- **修复**：恢复 `safeStorage.encryptString` 存储（基于 Windows DPAPI）

### H11. ConfigStore.apiConfig.maxConcurrency 配置被完全忽略
- **文件**：`ConfigStore.ts:34` / `apiService.ts:110` / `LLMService.ts:72-75`
- **问题**：`DEFAULT_CONFIG.apiConfig.maxConcurrency = 3`，但 `globalSemaphore = new Semaphore(6)` 硬编码 6。用户调整"最大并发数"完全无效，设置项是死控件
- **修复**：`apiService` 提供 `initGlobalSemaphore(max)`，由 main.ts 根据 config 初始化

### H12. apiService.Semaphore.release 可令 current 跌破 0
- **文件**：`electron-main/services/apiService.ts:60-66`
- **问题**：`release()` 无下界保护，配合 setMax 双自增，current 变负数后 `acquire()` 中 `current < maxConcurrency` 恒为真，信号量永久失效
- **修复**：`if (this.current <= 0) { logger.warn(...); return }`

### H13. Worker 线程泄漏——发送最终响应后不退出
- **文件**：`electron-main/workers/distill-worker-entry.ts:680` + `DistillWorker.ts:337-340`
- **问题**：Worker 发送最终响应后既不 `process.exit(0)` 也不 `parentPort.close()`，`DistillWorker.cleanup()` 也不调用 `terminate()`。多次蒸馏累积僵尸线程
- **修复**：Worker 入口发送响应后 `process.exit(0)`；cleanup 中主动 `worker.terminate()`

### H14. 续写后 {{char:XX}} 清理正则作用于整个 editorContent，误删合法占位符
- **文件**：`src/stores/writing.ts:699`
- **问题**：`editorContent.value.replace(/\{\{char(?::[^}]+)?\}\}/g, '')` 对整篇正文执行替换，用户前文故意保留的占位符被一次性清掉
- **修复**：仅清理本次追加的 `fullText` 片段，再拼回

### H15. DistillWorker exit 事件处理不调用 cleanup，code===0 无消息时 Promise 永久挂起
- **文件**：`electron-main/workers/DistillWorker.ts:189-194`
- **问题**：exit 回调仅 `code !== 0` 时 reject，既不 cleanup 也不处理 `code === 0` 但未收到响应的情况
- **修复**：exit 回调中无论 code 值都调用 cleanup；code===0 但未收到响应时 reject

### H16. ChapterTree 章节未实现软删除
- **文件**：`src/views/writer/ChapterTree.vue`
- **问题**：chapters 表有 `is_deleted` 列，但删除操作可能未走软删除路径，无法在回收站恢复
- **修复**：确认 IPC 层 `chapter:delete` 走 `UPDATE chapters SET is_deleted = 1`

### H17. CharacterWorkshop 删除提示与软删除机制矛盾
- **文件**：`src/views/CharacterWorkshop.vue:461`
- **问题**：确认对话框显示"删除后无法恢复"，但项目已实现软删除 + 回收站恢复，提示误导用户
- **修复**：改为"删除后可在设置页回收站中恢复"

### H18. CharacterWorkshop loadCharacters 错误被静默吞没
- **文件**：`src/views/CharacterWorkshop.vue:190`
- **问题**：`store.loadCharacters(newId).catch(() => {})` 空 catch 吞没所有错误，数据库故障时用户无反馈
- **修复**：catch 中显示 `message.error('加载角色列表失败：' + ...)`

### H19. TheaterView loadCharacters 未传 projectId，可能跨项目污染
- **文件**：`src/views/TheaterView.vue:531`
- **问题**：`await characterStore.loadCharacters()` 未传 projectId，可能加载全部项目的角色
- **修复**：`loadCharacters(writingStore.currentProjectId)`

### H20. CharacterWorkshop fieldGroups 按 label 匹配，重名时数据丢失
- **文件**：`src/views/CharacterWorkshop.vue:503-510`
- **问题**：`og.label === g.label` 匹配，两个字段组 label 相同时第二个丢失元数据
- **修复**：用 `og.id === g.id || og.fieldKey === g.fieldKey` 匹配

### H21. db.query 类型声明与运行时不一致（生产环境调用必崩）
- **文件**：`src/types/electron.d.ts:8-10` ↔ `preload.ts:13-15` / `main.ts:677-688`
- **问题**：`.d.ts` 将 `db.query` 声明为始终可用，但 preload/main 仅 dev 环境暴露。生产环境调用 `window.silly.db.query` 为 `undefined`
- **修复**：将 `query` 标为可选 `query?(...)`

### H22. AppStatusBar grid-row:3 与 2 行网格定义错位
- **文件**：`src/components/AppStatusBar.vue:71` / `src/App.vue:721-727`
- **问题**：网格定义为 `grid-template-rows: 1fr 24px`（2 行），AppStatusBar 声明 `grid-row: 3`，落入隐式行，content 与 statusbar 之间出现 24px 空白条
- **修复**：AppStatusBar 改为 `grid-row: 2`

### H23. Ctrl+K 双重触发（document keydown + globalShortcut 同时生效）
- **文件**：`src/App.vue:611-612, 625-644`
- **问题**：两套 Ctrl+K 同时启用，一次按键命中两次，`search.open` IPC 调用两次
- **修复**：保留 globalShortcut 时移除 keydown 中的 Ctrl+K 分支

### H24. 全局搜索无防抖 + 无 requestId 守卫，竞态覆盖
- **文件**：`src/App.vue:389-391, 518-602`
- **问题**：每次按键触发异步 `performSearch`，无防抖无 requestId，快速输入时旧结果覆盖新结果
- **修复**：增加 150ms 防抖 + requestId 守卫

### H25. handleLlmRequest/handleDialogueCompletionRequest 与 cleanup 竞态
- **文件**：`electron-main/workers/DistillWorker.ts:235-237, 322-324`
- **问题**：async handler 的 `await callLLM` 期间若 `terminate()`/`cleanup()` 被调用又发起新 `run()`，旧请求的 LLM 响应会 postMessage 给**新** Worker，污染新蒸馏
- **修复**：handler 内捕获 worker 引用，await 后校验 `this.worker === workerRef`

---

## 四、🟡 中危问题（53 项，节选关键）

### M1. db:character:list N+1 查询 — `main.ts:1110-1117`，每个角色 2 次子查询
### M2. onTruncated 类型声明含 reason? 但主进程从不发送 — `electron.d.ts:92`
### M3. db:query 返回类型不匹配（错误时返回对象而非数组）— `main.ts:678-687`
### M4. theater:send 消息 ID 毫秒级碰撞风险 — `main.ts:2699,2705`
### M5. ai:call-stream 渲染进程注册监听器前的竞态窗口 — `preload.cjs:151-204`
### M6. character:distill handler 无 try-catch 包裹 — `main.ts:3149-3161`
### M7. style:generate-from-text ID 用 style-${now} 可能碰撞 — `main.ts:1786`
### M8. project:open 未指定 projectId 时弹文件对话框后返回失败 — `main.ts:3512-3524`
### M9. applyL2Perturbation 对 NaN humanityLevel 无防御，污染 temperature — `LLMService.ts:983-1018`
### M10. Retry-After 头为 HTTP-date 格式时被当作秒数解析 — `LLMService.ts:173,408,530,771`
### M11. SSE 解析仅按 \n\n 切分，不兼容 \r\n\r\n — `LLMService.ts:267,564,882`
### M12. SSE data: 行未兼容无空格写法 — `LLMService.ts:273,571,889`
### M13. MAX_HISTORY_ITEMS=10 与"保留最新 10 轮"语义不符 — `ContextWeaver.ts:18`
### M14. isTriggered 关键词匹配区分大小写且无词边界 — `ContextWeaver.ts:92`
### M15. findCharacterByKey 双向 includes 模糊匹配误命中 — `ContextWeaver.ts:291`
### M16. sortWorldbook 对非法 priority 产生 NaN 比较 — `ContextWeaver.ts:47-54`
### M17. Logger sanitize 要求 20+ 字符才脱敏，短密钥泄露 — `Logger.ts:42-43`
### M18. getLogFilePath 文件轮转 TOCTOU 竞态 — `Logger.ts:121-131`
### M19. ConfigStore.AppConfig 与 types/index.ts AppConfig 字段不一致 — `ConfigStore.ts:20-27`
### M20. convertRoleToDb/convertRoleFromDb god 角色往返丢失 — `DatabaseService.ts:166-200`
### M21. AiPolisher heavy 模式恒返回 changed:true — `AiPolisher.ts:66-74`
### M22. AiPolisher 三大策略无 try/catch — `AiPolisher.ts:62-170`
### M23. StyleAnalyzer.analyzeStyle 重复实现 extractJson 逻辑 — `StyleAnalyzer.ts:60-77`
### M24. analyzeStyle 把 0.3 当 humanityLevel 传入，与 temperature 混淆 — `StyleAnalyzer.ts:56`
### M25. analyzeStyle 未传 onTruncated，截断时 JSON 必然解析失败 — `StyleAnalyzer.ts:56`
### M26. characterCardToRow/characterRowToCard 无入参 null 校验 — `characterTransform.ts:23,53`
### M27. characterCardToRow 深拷贝不防循环引用 — `characterTransform.ts:45`
### M28. jsonUtils.extractJson 对象边界启发式在多 JSON 片段时失败 — `jsonUtils.ts:50-59`
### M29. extractJson 全程无调试日志 — `jsonUtils.ts:18-72`
### M30. 两个 Semaphore 类同名但 API 不兼容 — `Semaphore.ts:16` vs `apiService.ts:26`
### M31. 蒸馏 worldbuilding 模式去重传空数组 — `distill-worker-entry.ts:662`
### M32. style 蒸馏任一分段解析失败即整体失败 — `distill-worker-entry.ts:664-672`
### M33. closeProjectTag 未处理 idx===-1 — `writing.ts:487-497`
### M34. style.analyzeStyle 直接修改响应式对象但不持久化 — `style.ts:248-263`
### M35. theater.sendMessage 用户消息双重发送 — `theater.ts:62-67,138-156`
### M36. 蒸馏场景未强制 maxTokens=8192 — `DistillWorker.ts:225`
### M37. handleDialogueCompletionRequest 超时 setTimeout 未在成功时清除 — `DistillWorker.ts:283-287`
### M38. WorldbookView 深度字段使用 as any 绕过类型检查 — `WorldbookView.vue:312-339`
### M39. WorldbookView onNewEntry projectId 可能为空 — `WorldbookView.vue:424`
### M40. SettingsView 回收站加载竞态条件 — `SettingsView.vue:484`
### M41. SettingsView 错误提示过于笼统 — `SettingsView.vue:521,543`
### M42. TheaterView document 事件监听器未用 AbortController — `TheaterView.vue:537,541`
### M43. EditorPane contenteditable + v-html 光标跳动竞态 — `EditorPane.vue:132-152`
### M44. 路由守卫用 window.confirm 且仅覆盖 /writer — `router/index.ts:46-55`
### M45. createDiscreteApi 与 NaiveProvider 形成双套 provider — `App.vue:50`
### M46. NaiveProvider 主题在 setup 期一次性读取，不响应切换 — `NaiveProvider.vue:19-46`
### M47. before-quit 不复检 isDirty — `main.ts:4558-4574`
### M48. preload.ts 是死源码，运行时用 preload.cjs — `vite.config.ts:30-45`
### M49. AppTitlebar 版本徽章硬编码 v0.3 — `AppTitlebar.vue:18`
### M50. variant-style-lab 标题栏背景与状态栏不一致 — `AppTitlebar.vue:328-332`
### M51. db:query 错误返回结构体违反 .d.ts 契约 — `main.ts:678-687`
### M52. 全局搜索 IPC 传原始 query，本地回退小写化 — `App.vue:428,422`
### M53. settings.autoSaveInterval=0 被当作 falsy 替换为默认值 — `settings.ts:37`

---

## 五、🔵 低危问题（54 项，节选）

### L1. withErrorHandler 覆盖率低（85 个 handler 中仅 10 个使用）
### L2. ai:call 中 release() 在 try 和 catch 中各调用一次（非 finally 模式）
### L3. db:project:save 忽略 active_style_id 字段
### L4. CSP 允许 script-src 'unsafe-inline'
### L5. db:chat-history:save 中 msg.timestamp || now 对 0 值处理错误（应用 ??）
### L6. worldbook:extract-from-text JSON 解析与 ai:analyze-writing 不一致
### L7. export:error-report DB 快照暴露非脱敏 PII
### L8. onTruncated 类型声明含 reason? 但主进程从不发送
### L9. SSelect modelValue 接受 number 但 emit 仅 string
### L10. SInput/SSelect/STextarea 中 void props 死代码
### L11. vitest.config.ts 测试环境为 node，无法跑组件测试
### L12. message.destroyAll() 误伤无关消息
### L13. STree 折叠状态不持久化
### L14. App.vue statusItems 用 (c: any) 抹类型
### L15. App.vue currentRoute 将 route.name 强转为 string
### L16. callAnthropicAPI (config as any).maxTokens 多余
### L17. response.body!.getReader() 非空断言
### L18. parseAnthropicSSEStream _abortSignal 未使用
### L19. mapError 中 TypeError/AbortError 分支为死代码
### L20. reader.releaseLock() 在 cancel() 之后冗余
### L21. 重试退避固定 2000ms，无指数退避
### L22. callLocalAPI URL 拼接可能产生 /v1/v1/chat/completions
### L23. OpenAI body 仅在 config.maxTokens 真值时含 max_tokens
### L24. callAPISync/callAPIStream 重复 Anthropic 分发检查
### L25. ContextWeaver 截断循环中 estimateTokens 重复计算
### L26. sampleTextToMessages prefixRegex 函数内定义
### L27. replacePlaceholders 重赋值参数 text
### L28. Logger write module 参数未 sanitize
### L29. getLogFilePath counter 无上限
### L30. Logger Proxy get 每次 bind
### L31. DatabaseService 未设 synchronous=NORMAL
### L32. query/execute 每次调用 prepare
### L33. close 错误未记录 stack
### L34. AiPolisher diluteConnectives 用 Math.random()
### L35. removeTemplateOpenings sentences.length===0 为死代码
### L36. StyleAnalyzer narrativeTemperature 未 clamp
### L37. characterTransform safeParseArray 返回 any[]
### L38. characterCardToRow 双重序列化
### L39. jsonUtils 第 41 行 replace 冗余
### L40. jsonUtils 不支持 JSON5/单引号字符串
### L41. jsonUtils 返回类型 any | null
### L42. parseCharacterJson/parseWorldbookJson 重试次数注释与实际不符
### L43. continueWriting 在 isGenerating 时返回 undefined，与返回类型 string 不一致
### L44. character/worldbook 删除后手动设置 currentId 被 loadXxx 重置覆盖（死代码）
### L45. theater.clearMessages 不重置 activeCharacters/targetCharacterId
### L46. extractCompleteJsonObjects 不处理单个截断对象，style 场景无兜底
### L47. DistillResponse 无 type 字段，意外消息会被误判为最终响应
### L48. 外键约束依赖 PRAGMA foreign_keys=ON，未在迁移中启用（待验证）
### L49. SettingsView 大量 DOM 操作替代 Vue 模板（反模式）
### L50. StyleLabView defineEmits 声明但未实际使用（死代码）
### L51. 多组件重复调用 createDiscreteApi 创建独立 NaiveUI 上下文
### L52. CharacterWorkshop handleImportCharacter 文件输入可能泄漏
### L53. Logger diskFull 探测重置机制（已实现但需验证 5 分钟探测间隔）
### L54. appearance_json 旧数据 NULL 时不包装进 face 字段（已实现但需验证）

---

## 六、IPC 四方一致性交叉验证结果

### 死代码通道（主进程从不发送/监听）
| 通道 | main.ts | preload.cjs | preload.ts | electron.d.ts | 状态 |
|------|---------|-------------|------------|---------------|------|
| `window:save-before-close` | ❌ 从不发送 | ✅ on (L130) | ✅ on (L151) | ✅ onSaveBeforeClose (L61) | 🔴 死代码 |
| `window:save-done` | ❌ 从不监听 | ✅ send (L127) | ✅ send (L148) | ✅ (隐含) | 🔴 死代码 |

### 类型声明不一致
| 通道 | 不一致说明 |
|------|------------|
| `db:query` | .d.ts 声明始终可用，实际仅 dev 环境；返回类型 `Promise<any[]>` 与错误返回 `{success,error}` 不符 |
| `ai:truncated` | .d.ts 声明含 `reason?: string`，main.ts 从不发送 reason |
| `db:chapter:list` | .d.ts/preload.ts 声明参数为 `volumeId`，main.ts 接受 volumeId 或 projectId 双语义 |
| `ai:stream-done` | main.ts 额外发送 `originalText` 和 `changed`，preload/d.ts 不声明 |
| `ai:error` | preload 中监听（向后兼容），electron.d.ts 无声明 |

### 参数签名一致性
| 通道 | main.ts 签名 | preload 签名 | 匹配 |
|------|--------------|--------------|------|
| `style:update-config` | `(payload: {styleId, config})` | `(styleId, config) → {styleId, config}` | ✅ |
| `style:adopt-branch` | `(payload: {branchId, resultId?})` | `(branchId, resultId) → {branchId, resultId}` | ✅ |
| `style:load-history` | `(payload: {historyId?, limit?, styleId?})` | `(historyId, limit, styleId) → {historyId, limit, styleId}` | ✅ |
| `theater:load-messages` | `(payload: {chapterId})` | `(chapterId) → {chapterId}` | ✅ |
| `theater:insert-all` | `(payload: {messageIds, chapterId})` | `(messageIds, chapterId) → {messageIds, chapterId}` | ✅ |
| `theater:update-scene` | `(payload: {chapterId, scene})` | `(chapterId, scene) → {chapterId, scene}` | ✅ |
| `theater:add-character` | `(payload: {chapterId, characterId})` | `(chapterId, characterId) → {chapterId, characterId}` | ✅ |
| `style:import` | `(payload: {filePath, projectId})` | `(filePath, projectId) → {filePath, projectId}` | ✅ |
| `style:export` | `(payload: {styleId, filePath})` | `(styleId, filePath) → {styleId, filePath}` | ✅ |
| `worldbook:export` | `(options?: {projectId?, filePath?})` | `(options) → options` | ✅ |

### 事件通道完整性
| 事件通道 | main.ts 发送 | preload 监听 | 前端使用 | 状态 |
|----------|--------------|--------------|----------|------|
| `window:check-dirty` | ✅ L138 | ✅ | ✅ App.vue L649 | ✅ 正常 |
| `worldbook:triggered` | ✅ L898,977,2669 | ✅ | ✅ WorldbookView.vue L692 | ✅ 正常 |
| `ai:stream-chunk` | ✅ L1001 | ✅ | ✅ callStream 内部 | ✅ 正常 |
| `ai:stream-done` | ✅ L1035 | ✅ | ✅ callStream 内部 | ✅ 正常 |
| `ai:stream-error` | ✅ L1042 | ✅ | ✅ callStream 内部 | ✅ 正常 |
| `ai:stream-progress` | ✅ L1003 | ✅ | ❌ 未在 stores 中使用 | ✅ 正常 |
| `ai:truncated` | ✅ L1014 | ✅ | ✅ writing.ts L682 | ✅ 正常 |
| `deep:distill-progress` | ✅ L2342 | ✅ | ❌ 未在 stores 中使用 | ✅ 正常 |
| `deep:evaluate-progress` | ✅ L2372 | ✅ | ❌ 未在 stores 中使用 | ✅ 正常 |
| `search:open` | ✅ L3277 | ✅ | ❌ 未在 stores 中使用 | ✅ 正常 |
| `shortcut:triggered` | ✅ L3397 | ✅ | ❌ 未在 stores 中使用 | ✅ 正常 |

---

## 七、修复优先级建议

### P0（立即修复，数据丢失/阻断性）
1. **S1/S2/S3** — S-01 导出/导入数据丢失（character_fields/character_relations/深度字段）
2. **S4** — Semaphore.setMax 双重自增（并发上限失效）
3. **S5/S6** — Ctrl+S 不存盘 + 关闭失败仍关窗（数据丢失）
4. **S7** — electron-main 未纳入 tsconfig（类型检查盲区）
5. **S8** — EditorSurface 创建世界书条目 projectId 为空
6. **S9** — EditorPane v-html XSS
7. **S10** — characterRowToCard appearance_json 无 try/catch
8. **S11** — DistillWorker.terminate() 不 reject（UI 永久卡死）

### P1（本迭代修复，功能失效/竞态）
9. **H1-H5** — 主进程：ChatMessage 未导入、onSaveBeforeClose 死代码、deleted_at 类型、chapter:list 歧义、deep:evaluate 无超时
10. **H6-H12** — 服务层：流式重试重复输出、currentModelProvider 竞态、acquire 不响应 abort、weaveContext 阻塞、API Key 明文、maxConcurrency 配置忽略、release 下溢
11. **H13-H15** — Worker：线程泄漏、{{char:XX}} 误删、exit 事件不 cleanup
12. **H16-H20** — 视图：章节软删除、删除提示矛盾、错误静默吞没、跨项目污染、fieldGroups 重名
13. **H21-H25** — 配置/组件：db.query 类型、AppStatusBar 网格、Ctrl+K 双重触发、搜索竞态、Worker 竞态

### P2（排期修复，边缘情况/性能/一致性）
- M1-M53 中危问题（详见第四节）

### P3（顺手修复，代码质量）
- L1-L54 低危问题（详见第五节）

---

## 八、已确认正确的关键点（无问题）

- **Worker 不直接调用 LLM**：distill-worker-entry.ts 严格遵守，无 LLMService/DatabaseService/Electron 导入 ✓
- **requestId 生成与校验**：requestLlm/requestDialogueCompletion 均生成唯一 requestId 并校验 ✓
- **globalSemaphore 使用**：acquire 在 fetch 前、release 在 finally ✓
- **is_deleted 列存在性**：characters/worldbook_entries/style_roles/chapters/projects 有；volumes/chat_messages 无 ✓
- **character_fields/character_relations 表存在**：001 第 66-92 行 ✓
- **001 不可变性**：001 为初始 schema，未被事后修改 ✓
- **迁移幂等性**：001 全用 CREATE TABLE IF NOT EXISTS ✓
- **MigrationService 事务回滚**：db.transaction 包裹 exec + INSERT ✓
- **loadRequestId 竞态保护**：theater.ts/style.ts/character.ts/worldbook.ts 均到位 ✓
- **Vue reactive proxy 深拷贝**：所有 IPC 调用前均 JSON.parse(JSON.stringify()) ✓
- **autoSave 防抖 3 秒**：writing.ts:117 AUTO_SAVE_DEBOUNCE_MS = 3_000 ✓
- **worldbook.loadEntries 必须接收 projectId**：缺失时报错返回空数组 ✓
- **settings S-03 本地模型字段**：modelProvider/localEndpoint/localModelName 读写完整 ✓
- **DeepAnalysisPanel AbortController**：startDistill 创建 / cancelAnalysis + onUnmounted abort ✓
- **ContextPanel lastInjectionStatus**：正确消费显示"本次注入 N 条" ✓
- **FloatingToolbar 仿写校验**：handlePolish 校验 selectedText 非空 ✓
- **router 全部懒加载**：hash 模式适配 file:// ✓
- **15 个基础组件**：props/emits/v-model 基本一致 ✓
- **main.ts check-dirty**：含 10s 超时 + closingGuard 防重复触发 ✓
- **NaiveProvider 正确包裹**：NConfigProvider > NMessageProvider > NDialogProvider ✓

---

**报告完成。共发现 144 个问题：🔴 严重 12 个、🟠 高危 25 个、🟡 中危 53 个、🔵 低危 54 个。**
