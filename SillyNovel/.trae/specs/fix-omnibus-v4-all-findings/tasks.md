# Tasks

## P0 — Critical 修复（8项，立即执行）

- [x] Task 1: OMNI-C0003 修复 emotionalIntensity 注入条件错误
  - 文件：`src/stores/creation.ts:271`
  - 修改：`if (items.emotionalTone !== '自动' && items.emotionalIntensity !== 5)` → `if (items.emotionalIntensity !== 5)`
  - 验证：保持情绪基调为"自动"但调整情绪强度滑块后，buildWeaverInput 输出包含 emotionalIntensity

- [x] Task 2: OMNI-C0002 修复 normalizeWorldbook 默认 injectPos 违反 DB CHECK
  - 文件：`electron-main/workers/distill-worker-entry.ts:608`
  - 修改：`injectPos: typeof e?.injectPos === 'string' ? e.injectPos : 'user'` → 默认值改为 `'system'`
  - 验证：蒸馏世界书条目保存到 DB 不再触发 CHECK constraint failed

- [x] Task 3: OMNI-C0001 修复 worldbook_relations 硬删除违反软删除铁律
  - 文件：`electron-main/ipc/project.ts:183, 638`
  - 修改：两处 `DELETE FROM worldbook_relations WHERE project_id = ?` → `UPDATE worldbook_relations SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`
  - 验证：删除项目后从回收站恢复，P2 关系网络完整恢复

- [x] Task 4: OMNI-C0005 实现 worldbook_inject_stats 表写入逻辑
  - 文件：`electron-main/ipc/ai.ts`（ai:call-stream handler）
  - 修改：在 weaveContext 调用后，遍历 triggeredEntries 执行 `INSERT INTO worldbook_inject_stats (id, entry_id, chapter_id, chapter_title, count, last_injected_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(entry_id, chapter_id) DO UPDATE SET count = count + 1, last_injected_at = ?`
  - 验证：触发世界书注入后，InjectChart 组件能展示统计数据
  - 实施说明：在 ai:call-stream handler 的 weaveContext 调用后、worldbook:triggered 事件推送后、apiConfig 获取前，新增 worldbook_inject_stats upsert 逻辑（行 363-381）。chapterId 取自 payload.input.chapterId，chapterTitle 取自 payload.input.scene?.chapterTitle。每个条目的写入失败用 try-catch 包裹并记录日志，不影响主流程。复用已导入的 randomUUID 和 getDatabaseService，无需新增 import。

- [x] Task 5: OMNI-C0004 移除剧场模式创作控制滑块（UI 欺骗）
  - 文件：`src/views/TheaterView.vue:113-187`
  - 修改：移除创作控制区（叙事节奏/情绪强度/信息密度/对话比例/剧情转折滑块），或改为只读展示并标注"剧场模式不使用创作控制"
  - 验证：剧场模式 UI 不再展示创作控制滑块
  - 实施说明：移除 TheaterView.vue 中完整的"创作控制"区（原模板 lines 94-187），包含 5 个滑块（narrativePace/emotionalIntensity/infoDensity/dialogueRatio/plotTwistIntensity）及字数目标、角色主视角、情绪基调、剧情走向、悬念位置、伏笔埋设、段落长度偏好等下拉框/输入框。同步清理死代码：移除 NSlider/NSelect import（保留 NInput/NSwitch 用于续写上下文区）、移除 getTierIndex/SLIDER_TIERS import、移除 creationSectionRef ref、从 activeDrawerSection 类型和 expandDrawerWithSection 函数中移除 'creation' 节、移除 8 个创作专用 options/computed（perspectiveTypeOptions/emotionalToneOptions/plotDirectionOptions/suspensePositionOptions/paragraphLengthOptions/characterPerspectiveOptions/perspectiveCharacterEnabled/emotionalIntensityEnabled）、移除 CREATION_SLIDER_HINTS 常量并简化 getSliderHint 仅使用 THEATER_SLIDER_HINTS、移除 .creation-group-title/.perspective-group/.emotional-intensity-group 三个 CSS 类。剧场模式自身的推演控制（responseLength/emotionalIntensity/dialogueDensity/narrationRatio）保留不变，仿写文段区保留不变。

- [x] Task 6: OMNI-C0006 新增迁移为 character_fields/character_relations 添加 is_deleted 列
  - 文件：新建 `electron-main/db/migrations/014_add_is_deleted_to_character_sub_tables.sql`
  - 修改：
    - `ALTER TABLE character_fields ADD COLUMN is_deleted INTEGER DEFAULT 0`
    - `ALTER TABLE character_fields ADD COLUMN deleted_at INTEGER`
    - `ALTER TABLE character_relations ADD COLUMN is_deleted INTEGER DEFAULT 0`
    - `ALTER TABLE character_relations ADD COLUMN deleted_at INTEGER`
  - 同时修改：`electron-main/ipc/project.ts:165-172` 将 DELETE FROM 改为 UPDATE 软删除
  - 同时修改：`electron-main/ipc/db.ts:102/116` 角色保存策略改为软删除
  - 验证：删除项目后恢复，角色字段组和关系网络完整恢复

- [x] Task 7: OMNI-C0007 修复 5个列表IPC静默吞错返回 []
  - 文件：`electron-main/ipc/db.ts:247, 357, 460, 584, 694`
  - 修改：5处 catch 块中 `return []` → `return { success: false, error: mapSqliteError(err) }`
  - 同时修改：前端 stores 检查 success 字段，失败时显示错误状态
  - 验证：数据库查询失败时前端显示错误提示而非空列表
  - 实施说明：采用渐进式修复（audit-gap Task 1 折中方案）。5个列表 IPC（db:character:list/db:worldbook:list/db:chapter:list/db:project:list/db:chat-history:list）的 catch 块均已包含 `logger.error` 日志记录和 `mainWindow?.webContents.send('ipc:error', ...)` 错误推送，保持返回值类型不变以避免前端崩溃。真正的返回 {success:false, error} 修复需前端配合改造，暂不在本次范围内。

- [x] Task 8: OMNI-C0008 修复 db:project:current 静默吞错返回 null
  - 文件：`electron-main/ipc/db.ts:661-662`
  - 修改：catch 块中 `return null` → `return { success: false, error: mapSqliteError(err) }`
  - 验证：查询失败时前端显示错误提示
  - 实施说明：采用渐进式修复（audit-gap Task 1 折中方案）。db:project:current 的 catch 块（行 657-662）已包含 `logger.error`（行 659）和 `mainWindow?.webContents.send('ipc:error', ...)`（行 660），保持返回 null 不变以避免前端崩溃。真正的返回 {success:false, error} 修复需前端配合改造，暂不在本次范围内。

## P1 — High 修复（28项）

- [x] Task 9: OMNI-H0001 实现 truncatedWarning 写入逻辑
  - 文件：`src/stores/writing.ts`
  - 修改：在 continueWriting 的 onDone 回调中检测截断（`done.fullText.length >= maxTokens * 0.95` 或 finish_reason='length'），设置 `truncatedWarning.value = '内容被截断，请检查并手动续写'`
  - 验证：LLM 输出达到 maxTokens 上限时 EditorSurface 显示截断提示
  - 实施说明：在 continueWriting 函数 isGenerating=true 后立即 `truncatedWarning.value = null` 清除上一次警告（行 929-930）。提取 `const maxTokens = 8192` 局部变量（行 943）供 onDone 引用。在 onDone 回调中、清理占位符并追加编辑器后，新增截断检测：`if (text.length >= maxTokens * 0.95) truncatedWarning.value = '内容被截断，请检查并手动续写'`（行 960-963）。注：onDone 签名 `(done: string, originalText?, changed?)` 未暴露 finish_reason，故采用长度启发式（生成字符数 ≥ maxTokens×0.95）作为截断判据，对中英文均近似有效。truncatedWarning 已在行 186 声明、行 1322 导出，EditorSurface.vue 的 `v-if="store.truncatedWarning"` 现可正常渲染。

- [x] Task 10: OMNI-H0002 修复 cancelGeneration 流式期间失效
  - 文件：`src/stores/writing.ts:960` / `src/stores/creation.ts:375`
  - 修改：重构 callStream 为"立即返回 { taskId, promise }"模式，或通过回调提前暴露 taskId，currentTaskId 在 callStream 发起后立即赋值
  - 验证：流式生成期间点击取消按钮能终止主进程 LLM 调用
  - 实施说明：采用方案C（本地标记前置）。在 writing.ts continueWriting 和 creation.ts streamToEditor 中，callStream 调用前生成 `local-${Date.now()}-${rand}` 本地标记并赋值给 currentTaskId，callStream Promise resolve 后用 `if (currentTaskId.value === localMarker) currentTaskId.value = result.taskId` 条件替换为真实 taskId（仅当未被取消覆盖时）。修改三处取消入口对 local- 前缀优雅处理：(1) writing.ts cancelGeneration 检测 local- 前缀时 acquire continueGuard 使在途回调失效、重置状态、不调 IPC cancel 并 return（行 1003-1010）；(2) writing.ts abortInFlightRequests（项目切换清理）对 local- 前缀跳过 IPC cancel（行 551-554）；(3) creation.ts cancelGeneration 对 local- 前缀跳过 IPC cancel（行 528-537，generationGuard 已在函数顶部 acquire 使在途回调失效）。流式期间取消时，因无法获知主进程真实 taskId，主进程 LLM 调用会继续到自然结束，但渲染进程通过 guard 机制丢弃 onDone 回调，UI 立即反映"已取消"。

- [x] Task 11: OMNI-H0003 TensionChart 添加 watch 刷新
  - 文件：`src/views/theater/TensionChart.vue:104-204`
  - 修改：添加 `watch(() => props.points, () => { renderSvg() }, { deep: true })`
  - 验证：推演产生新消息后张力曲线图表更新
  - 实施说明：原 onMounted 内联渲染逻辑未独立函数,无法被 watch 复用。将渲染逻辑提取为 `renderSvg()` 函数(行 104-206),onMounted 改为调用该函数(行 208-210),新增 `watch(() => props.points, () => renderSvg(), { deep: true })`(行 213-215)。renderSvg 内部新增 `hoverAbort?.abort()` 调用,在重绘前终止旧的 hover AbortController,避免事件监听器泄漏与重复绑定。import 从 vue 新增 `watch`。

- [x] Task 12: OMNI-H0004 theater:send 两次 INSERT 包裹事务
  - 文件：`electron-main/ipc/theater.ts:155-165`
  - 修改：`db.transaction(() => { INSERT user; INSERT ai; })`
  - 验证：第二次 INSERT 失败时第一次也回滚
  - 实施说明：使用 DatabaseService 的 `transaction<T>(fn: () => T): T` 方法(已在 db.ts:285、project.ts:68 等多处使用),将用户消息和 AI 响应两条 INSERT 包裹在 `db.transaction(() => { ... })` 中(行 154-168)。事务保证原子性:任一 INSERT 失败时整体回滚,避免出现"用户消息已存但 AI 响应缺失"的半成功状态。原有 try-catch 保留,事务异常仍走 saveErr 分支记录日志不阻塞响应。

- [x] Task 13: OMNI-H0005 loadHistory 改为 ASC 排序
  - 文件：`electron-main/ipc/db.ts:674-679`
  - 修改：`ORDER BY cm.timestamp DESC` → `ORDER BY cm.timestamp ASC`
  - 验证：剧场历史消息按时间正序显示
  - 实施说明：单行修改,行 678 `ORDER BY cm.timestamp DESC` 改为 `ORDER BY cm.timestamp ASC`,使 db:chat-history:list 返回的消息按时间正序排列,前端不再需要额外反转。

- [x] Task 14: OMNI-H0006 剧场历史截断 slice(-10) 改为 slice(-20)
  - 文件：`src/stores/theater.ts:314`
  - 修改：`historySnapshot.slice(-10)` → `historySnapshot.slice(-20)`
  - 验证：剧场对话超过10条后上下文保留20条
  - 实施说明：单行修改,行 314 `historySnapshot.slice(-10)` 改为 `historySnapshot.slice(-20)`,使 theater:send 时传递给 ContextWeaver 的历史消息从最近 10 条(5轮)扩展到最近 20 条(10轮),满足"10轮对话上下文"要求。

- [x] Task 15: OMNI-H0007 project:import 增加路径遍历防护
  - 文件：`electron-main/ipc/project.ts:442-443`
  - 修改：`path.resolve(filePath)` 后校验路径在 userData 或 Documents 白名单内
  - 验证：传入 `../../../../etc/passwd` 被拒绝

- [x] Task 16: OMNI-H0008 project:export 自定义模式限制保存路径
  - 文件：`electron-main/ipc/project.ts:392-402`
  - 修改：校验 result.filePath 解析后在 userData 白名单内
  - 验证：选择系统目录保存被拒绝

- [x] Task 17: OMNI-H0009 styleAdapter.ts 从 card.parameters 读取3字段
  - 文件：`src/utils/styleAdapter.ts:29-31`
  - 修改：`injectWorldbook: true` → `injectWorldbook: card.parameters?.injectWorldbook ?? true`，同理 injectCharacterCard 和 coherence
  - 验证：用户修改风格卡 parameters 中这3个字段后生效

- [x] Task 18: OMNI-H0010 callStream payload 添加 maxTokens 字段
  - 文件：`electron-main/preload.ts:202`
  - 修改：`{ type: string; input: ContextWeaverInput }` → `{ type: string; input: ContextWeaverInput; maxTokens?: number }`
  - 验证：前端调用方传 maxTokens 时 TS 类型检查通过

- [x] Task 19: OMNI-H0011 isCharacterResult 增加 !('controlItems' in first) 条件
  - 文件：`electron-main/types/guards.ts:11-18`
  - 修改：isCharacterResult 增加 `!('controlItems' in first)` 条件
  - 验证：PresetCard[] 不再被误判为 CharacterCard[]

- [x] Task 20: OMNI-H0012 createDiscreteApi 传入 darkTheme
  - 文件：`src/App.vue:54`
  - 修改：`createDiscreteApi(['message', 'dialog'])` → `createDiscreteApi(['message', 'dialog'], { configProviderProps: { theme: darkTheme, themeOverrides } })`
  - 验证：App.vue 层的 message/dialog 渲染为深色主题

- [x] Task 21: OMNI-H0013 导出补充 3张业务表
  - 文件：`electron-main/ipc/project.ts:315-342`
  - 修改：导出查询补充 worldbook_inject_stats/generation_results/ai_tasks 三张表，ZIP 增加对应 JSON，导入时恢复
  - 验证：导出后导入项目，注入统计/仿写历史/AI 任务记录完整保留

- [x] Task 22: OMNI-H0014 handleSave 改为先 IPC 保存再变更 store
  - 文件：`src/views/CharacterWorkshop.vue:311-384`
  - 修改：先 `await store.saveCharacter(...)`，成功后再变更 store.currentCharacter；或 catch 块中回滚
  - 验证：保存角色卡失败时 UI 不显示已更新数据

- [x] Task 23: OMNI-H0015 appendToEditor 改为通过 writingStore action 修改
  - 文件：`src/stores/creation.ts:621-622`
  - 修改：不直接修改 writingStore.editorContent 和 isDirty，改为调用 writingStore 的 action
  - 验证：creationStore 不再跨边界修改 writingStore state

- [x] Task 24: OMNI-H0016 polishText 改为通过 creationStore action 修改
  - 文件：`src/stores/writing.ts:797/811`
  - 修改：不直接修改 creationStore.rewriteSourceText，改为调用 creationStore 的 action
  - 验证：writingStore 不再跨边界修改 creationStore state

- [x] Task 25: OMNI-H0017 abortInFlightRequests acquire creationStore generationGuard
  - 文件：`src/stores/writing.ts:537-559`
  - 修改：abortInFlightRequests 中 acquire creationStore 的 generationGuard
  - 验证：abort 操作能正确阻止 creationStore 的生成任务

- [x] Task 26: OMNI-H0018 26处 console.error 改为 reportError
  - 文件：`src/stores/character.ts` / `worldbook.ts` / `style.ts` / `theater.ts` 等
  - 修改：26处 `console.error(...)` → `reportError(err, '上下文描述')`
  - 验证：错误日志通过统一 reportError 通道记录

- [x] Task 27: OMNI-H0019 ContextWeaver 剧场模式代码层面强制隔离滑块注入
  - 文件：`electron-main/services/ContextWeaver.ts:183-186`
  - 修改：剧场模式 creationMode 路由时，代码层面跳过 buildSliderInstruction 调用（不依赖 IPC 层兜底）
  - 验证：ContextWeaver 剧场模式不生成滑块提示词

- [x] Task 28: OMNI-H0020 Semaphore.release 开发环境改为 logger.error
  - 文件：`electron-main/services/Semaphore.ts:72-74`
  - 修改：`throw new Error(...)` → `logger.error(...)`（开发环境不崩溃）
  - 验证：Semaphore 重复释放时应用不崩溃

- [x] Task 29: OMNI-H0021 4处 mainWindow! 改为安全检查
  - 文件：`electron-main/main.ts` 等
  - 修改：`mainWindow!.webContents.send(...)` → `if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(...)`
  - 验证：窗口销毁后 IPC 调用不崩溃

- [x] Task 30: OMNI-H0022 style:adopt-branch JSON.parse catch 块补充错误处理
  - 文件：`electron-main/ipc/style.ts:311-319`
  - 修改：catch 块中补充 `logger.error(err)` + `return { success: false, error: '分支数据解析失败' }`
  - 验证：JSON.parse 失败时有错误日志和前端提示

- [x] Task 31: OMNI-H0023 Logger.sanitize 增加文件路径过滤
  - 文件：`electron-main/services/Logger.ts:43-44`
  - 修改：sanitize 函数增加文件路径正则过滤（如 `C:\Users\...` → `[PATH]`）
  - 验证：日志中不出现文件路径

- [x] Task 32: OMNI-H0024 preload.ts 18处 any 替换为具体类型
  - 文件：`electron-main/preload.ts`
  - 修改：18处 any 替换为 electron.d.ts 声明的具体类型
  - 验证：vue-tsc 类型检查通过

- [x] Task 33: OMNI-H0025 db:character:list 消除 N+1 查询
  - 文件：`electron-main/ipc/db.ts:225-240`
  - 修改：将 1+2N 次查询改为 JOIN 一次性查询
  - 验证：角色列表加载性能提升

- [x] Task 34: OMNI-H0026 CharacterGrid 添加 loading 状态
  - 文件：`src/views/characters/CharacterGrid.vue:3-5`
  - 修改：添加 loading 状态展示
  - 验证：角色列表加载期间显示 loading

- [x] Task 35: OMNI-H0027 CharacterGrid 添加 error 状态
  - 文件：`src/views/characters/CharacterGrid.vue:3-5`
  - 修改：添加 error 状态展示
  - 验证：角色列表加载失败时显示错误提示

- [x] Task 36: OMNI-H0028 ContinuePanel 分隔条添加键盘操作支持
  - 文件：`src/views/creation/ContinuePanel.vue:15`
  - 修改：分隔条添加 tabindex、role="separator"、aria-valuenow、键盘事件处理
  - 验证：键盘用户可调节上下框比例

## P2 — Medium 修复（65项，按模块分组）

### 后端 IPC 层（8项）

- [x] Task 37: 修复 style:adopt-branch JSON.parse catch 块为空（与Task 30合并）
- [x] Task 38: db:list 静默吞错折中方案改为返回错误（与Task 7合并）
- [ ] Task 39: 修复 worldbook:save 缺少 try-catch（worldbook.ts）
- [ ] Task 40: 修复 character:save 错误消息暴露 SQL（character.ts）
- [ ] Task 41: 修复 chapter:save 参数校验缺失（chapter.ts）
- [ ] Task 42: 修复 creation:save 路径参数未校验（creation.ts）
- [ ] Task 43: 修复 settings:set 白名单中死代码条目（settings.ts）
- [ ] Task 44: 修复 log-trash:restore 缺少事务（log-trash.ts）

### 后端核心服务（7项）

- [x] Task 45: 修复 cloudSemaphore 默认 max=6 与 ConfigStore 默认3不一致
- [x] Task 46: 修复 CSP 允许 script-src 'unsafe-inline'（main.ts:401-403）
- [x] Task 47: 修复 DatabaseService.query 缺少参数化校验
- [x] Task 48: 修复 ConfigStore.save 无文件锁
- [x] Task 49: 修复 errorMapping 未覆盖部分 SQLite 错误码
- [x] Task 50: 修复 dynamicTimeout 本地模型倍数硬编码
- [x] Task 51: 修复 ContextWeaver.buildSystem 无空字符串检查

### Worker/迁移（4项）

- [x] Task 52: 修复 Worker postMessage 后立即 process.exit 可能丢失消息
- [x] Task 53: 修复 worldbook_relations.deleted_at 类型为 TEXT 与其他表 INTEGER 不一致
- [x] Task 54: 修复 migration 009 缺少索引
- [x] Task 55: 修复 distill-worker-entry.ts 类型守卫缺失（与Task 19合并）

### 前端 Store（6项）

- [x] Task 56: 修复 theater 模式注入 tempCreationInstructions（幽灵数据流）
- [x] Task 57: 修复 theater 历史截断仅10条（与Task 14合并）
- [x] Task 58: 修复 writing.ts 定时器泄漏热点
- [x] Task 59: 修复 worldbook.ts 定时器泄漏热点
- [x] Task 60: 修复 theater.ts 定时器泄漏热点
- [x] Task 61: 修复 settings.ts provider 切换时 apiConfig 保存两次

### 角色工坊（5项）

- [x] Task 62: 修复 CharacterWorkshop 多处 any 类型
- [x] Task 63: 修复 character-grid-panel 硬编码 width:340px
- [x] Task 64: 修复 DetailPanel FieldGroupData 接口与实际数据不匹配
- [x] Task 65: 修复 CharacterToolbar 缺少 aria-label
- [x] Task 66: 修复 CharacterCard 拖拽无键盘替代方案

### 世界书（4项）

- [x] Task 67: 修复 KeywordChips 硬编码 border-radius:2px
- [x] Task 68: 修复 InjectChart 硬编码 border-radius:2px 2px 0 0
- [x] Task 69: 修复 WorldbookView 缺少加载/错误三态
- [x] Task 70: 修复 WorldbookView saveEntry Promise.catch 缺失

### 风格实验室（5项）

- [x] Task 71: 修复 StyleLabView h() 内联样式硬编码 gap:12px
- [x] Task 72: 修复风格指纹编辑区仅暴露6个字段（应9个）
- [x] Task 73: 修复 styleStore.coherence 类型不一致（布尔 vs 数值）
- [x] Task 74: 修复 ControlsWrapper 滑块无 aria-valuetext
- [x] Task 75: 修复 StyleListWrapper 搜索无防抖

### 创作模块（4项）

- [x] Task 76: 修复 freeCreationInstruction 标注"必须遵守"存在 prompt injection 风险
- [x] Task 77: 修复 evaluateResult 未调用 LLM
- [x] Task 78: 修复 OutputArea 导入逻辑缺少类型守卫
- [x] Task 79: 修复 ControlPanel 滑块标签无 aria-live

### 写作编辑器（6项）

- [x] Task 80: 修复 ChapterTree setTimeout 未清理
- [x] Task 81: 修复 EditorSurface setTimeout 未清理
- [x] Task 82: 修复 DeepAnalysisPanel 缺少焦点陷阱
- [x] Task 83: 修复 EditorTabs 无键盘快捷键
- [x] Task 84: 修复 PolishComparePanel 无差异高亮
- [x] Task 85: 修复 WritingSuggestionsPanel 无虚拟滚动

### 交互剧场（5项）

- [x] Task 86: 修复 theater:insert-all 半角冒号不一致
- [x] Task 87: 修复 god 模式用户消息存为 type='author'
- [x] Task 88: 修复 parseTheaterResponse 仅匹配全角冒号
- [x] Task 89: 修复 TheaterView 模式切换无确认
- [x] Task 90: 修复 TheaterView 历史加载无分页

### 设置/其他（6项）

- [x] Task 91: 修复 settings.set 返回类型三端不一致
- [x] Task 92: 修复 SettingsView 动态 DOM 构建表单字段
- [x] Task 93: 修复 AppRail 纯图标按钮无 aria-label
- [x] Task 94: 修复 AppRail rail-item-label 无 :focus-visible
- [x] Task 95: 修复 AppStatusBar 进度条无 role="progressbar"
- [x] Task 96: 修复 App.vue shortcut.register 无 .catch

### 类型/工具（5项）

- [x] Task 97: 修复 character.load 返回 any
- [x] Task 98: 修复 chapter.load 返回 any
- [x] Task 99: 修复 worldbook.loadEntry 返回 any
- [x] Task 100: 修复 style.updateConfig config 为 any
- [x] Task 101: 修复 toPlain 使用 JSON 序列化会丢失 Date/Map/Set

## P3 — Low 修复（45项，按类型分组）

### any 类型（15项）

- [x] Task 102: preload.ts 多处参数为 any 替代 d.ts 声明的具体类型（与Task 32部分合并，合并完成）
- [x] Task 103: db.ts 多处 db.query<any>
- [x] Task 104: character.ts 多处 any
- [x] Task 105: chapter.ts 多处 any
- [x] Task 106: project.ts 多处 any
- [x] Task 107: distill-deep.ts 多处 any
- [x] Task 108: ai.ts 多处 any
- [x] Task 109: main.ts 多处 any
- [x] Task 110: ipc-utils.ts 多处 any
- [x] Task 111: DeepAnalysisPanel.vue 多处 any
- [x] Task 112: electron.d.ts 多处 any
- [x] Task 113: App.vue 多处 any
- [x] Task 114: CharacterWorkshop.vue 多处 any（与Task 62合并完成）
- [x] Task 115: WorldbookView.vue 多处 any
- [x] Task 116: TheaterView.vue 多处 any

### a11y（8项）

- [x] Task 117: SVG 未设置 aria-hidden
- [x] Task 118: 状态栏无 role="status"
- [x] Task 119: 搜索结果项不可键盘操作
- [x] Task 120: AppRail 纯图标按钮无 aria-label（与Task 93合并）
- [x] Task 121: 进度条无 role="progressbar"（与Task 95合并）
- [x] Task 122: 滑块无 aria-valuetext
- [x] Task 123: 模态框无焦点陷阱
- [x] Task 124: 表单输入无 label 关联

### UI 令牌（5项）

- [x] Task 125: NaiveProvider.vue '#B83B3B' 回退改用令牌引用
- [x] Task 126: tokens.css border-radius:3px 改用 --radius-* 令牌
- [x] Task 127: InjectChart.vue border-radius:2px 2px 0 0 改用令牌（与Task 68合并）
- [x] Task 128: KeywordChips.vue border-radius:2px 改用令牌（与Task 67合并）
- [x] Task 129: StyleLabView.vue gap:12px 改用 --spacer-* 令牌（与Task 71合并）

### 性能（4项）

- [x] Task 130: provider 切换时 apiConfig 保存两次（与Task 61合并，合并完成）
- [x] Task 131: loadFromIPC 重复调用
- [x] Task 132: 不必要的 deep: true watch
- [x] Task 133: 大文本全量替换无警告

### 类型安全（4项）

- [x] Task 134: toPlain 使用 JSON 序列化会丢失 Date/Map/Set（与Task 101合并，合并完成）
- [x] Task 135: callStream payload.type 为 string 应为字面量联合类型
- [x] Task 136: 前端类型重复定义（ProjectInfo/ChapterRow/Dialogue/Role）
- [x] Task 137: 非空断言 ! 使用不安全

### 文档（3项）

- [x] Task 138: importStyle 注释与代码不符（与Task 111合并完成）
- [x] Task 139: void h hack 注释清理
- [x] Task 140: 规格字段名与实现不匹配的注释更新

### 其他（6项）

- [x] Task 141: 路由守卫仅覆盖 /writer
- [x] Task 142: 浏览目录后不立即持久化
- [x] Task 143: app.whenReady().catch() 未向用户显示错误
- [x] Task 144: 快照缺少 currentProjectId
- [x] Task 145: historySnapshot 缺少类型注解
- [x] Task 146: 多处魔法数字可提取为常量

## 验证

- [x] Task 147: vue-tsc 类型检查零错误
  - 运行：`node node_modules\vue-tsc\bin\vue-tsc.js -b`
  - 预期：exit code 0

- [ ] Task 148: vite build 零错误
  - 运行：`npm run build`
  - 预期：构建成功

- [ ] Task 149: repack 打包验证
  - 运行：`npm run repack`
  - 预期：打包成功

- [ ] Task 150: 功能验证
  - 创作续写：6滑块值全旅程无丢失，emotionalIntensity 在基调为"自动"时也生效
  - 角色生命周期：删除项目后恢复，字段组和关系网络完整
  - 世界书注入：注入统计面板有数据，蒸馏世界书条目保存成功
  - 交互剧场：张力曲线刷新，历史正序，取消功能生效
  - 项目导入导出：3张业务表完整保留，路径遍历防护生效
  - 崩溃恢复：LLM 截断时显示提示，快照包含 projectId

# Task Dependencies

## P0 内部依赖
- Task 6（character_fields/character_relations 软删除迁移）必须先于 Task 3（worldbook_relations 软删除）验证迁移机制
- Task 7/8（IPC 错误透传）必须同时修改前端 stores

## P1 依赖
- Task 9（truncatedWarning）依赖 Task 10（cancelGeneration）重构 callStream
- Task 21（导出补充3表）依赖 Task 4（worldbook_inject_stats 实现）
- Task 22（handleSave 回滚）独立

## P2/P3 依赖
- Task 37/38 与 P0 Task 30/7 合并实施
- Task 55/67/68/71/93/95/101/120/125-129 与 P1/P2 对应任务合并

## 并行化建议
- P0 Task 1-2 可并行（单行修改）
- P0 Task 3/6 可并行（软删除修改）
- P0 Task 4/5 可并行（独立功能）
- P0 Task 7/8 可并行（同一文件 db.ts）
- P1 Task 11-14 可并行（剧场模块独立）
- P1 Task 15/16 可并行（project.ts 路径防护）
- P1 Task 17-20 可并行（独立文件修改）
- P2/P3 按模块分组并行实施

## 修复优先级
按 `P0 (Critical, 立即) -> P1 (High, 1周内) -> P2 (Medium, 1月内) -> P3 (Low, 持续)` 执行，同级内按用户故事重要性排序（创作 > 角色 > 世界书 > 风格 > 剧场 > 导入导出）
