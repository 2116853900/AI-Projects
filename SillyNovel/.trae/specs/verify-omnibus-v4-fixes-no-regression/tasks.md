# Tasks

## 阶段1：逐项验证 146 项修复落地（代码级审查）

### P0 Critical 修复验证（8项）

- [x] Task 1: 验证 OMNI-C0003 emotionalIntensity 注入条件修复
  - 文件：`src/stores/creation.ts`
  - 检查：`if (items.emotionalIntensity !== 5)` 不再依赖 `items.emotionalTone !== '自动'`

- [x] Task 2: 验证 OMNI-C0002 normalizeWorldbook 默认 injectPos 修复
  - 文件：`electron-main/workers/distill-worker-entry.ts`
  - 检查：默认值从 `'user'` 改为 `'system'`

- [x] Task 3: 验证 OMNI-C0001 worldbook_relations 软删除修复
  - 文件：`electron-main/ipc/project.ts`
  - 检查：两处 `DELETE FROM worldbook_relations` 改为 `UPDATE ... SET is_deleted=1`

- [x] Task 4: 验证 OMNI-C0005 worldbook_inject_stats 写入逻辑
  - 文件：`electron-main/ipc/ai.ts`
  - 检查：weaveContext 调用后有 INSERT/UPDATE worldbook_inject_stats 逻辑

- [x] Task 5: 验证 OMNI-C0004 剧场模式创作控制滑块移除
  - 文件：`src/views/TheaterView.vue`
  - 检查：创作控制区（5滑块+下拉框）已移除，NSlider/NSelect import 已清理

- [x] Task 6: 验证 OMNI-C0006 character_fields/character_relations 软删除迁移
  - 文件：`electron-main/db/migrations/014_add_is_deleted_to_character_sub_tables.sql`
  - 检查：迁移文件存在，ALTER TABLE 添加 is_deleted/deleted_at 列
  - 同时检查：`project.ts` 和 `db.ts` 中 DELETE FROM 改为 UPDATE 软删除
  - 验证结果：迁移存在；4 处 DELETE FROM 已改为 UPDATE 软删除；13 处 SELECT 已补 is_deleted=0 过滤（见 Task 59）

- [x] Task 7: 验证 OMNI-C0007 5个列表IPC错误处理
  - 文件：`electron-main/ipc/db.ts`
  - 检查：5处 catch 块的错误处理方式（折中方案或返回 {success:false}）

- [x] Task 8: 验证 OMNI-C0008 db:project:current 错误处理
  - 文件：`electron-main/ipc/db.ts`
  - 检查：catch 块不再静默返回 null

### P1 High 修复验证（28项）

- [x] Task 9: 验证 OMNI-H0001 truncatedWarning 写入逻辑
  - 文件：`src/stores/writing.ts`
  - 检查：continueWriting 的 onDone 回调中检测截断并设置 truncatedWarning.value

- [x] Task 10: 验证 OMNI-H0002 cancelGeneration 流式期间生效
  - 文件：`src/stores/writing.ts` / `src/stores/creation.ts`
  - 检查：currentTaskId 在 callStream resolve 前即可用（回调或 Promise 拆分）

- [x] Task 11: 验证 OMNI-H0003 TensionChart watch 刷新
  - 文件：`src/views/theater/TensionChart.vue`
  - 检查：添加 `watch(() => props.points, ...)` 并重绘 SVG

- [x] Task 12: 验证 OMNI-H0004 theater:send 事务包裹
  - 文件：`electron-main/ipc/theater.ts`
  - 检查：两次 INSERT chat_messages 包裹在 db.transaction 中

- [x] Task 13: 验证 OMNI-H0005 loadHistory ASC 排序
  - 文件：`electron-main/ipc/db.ts`
  - 检查：`ORDER BY cm.timestamp ASC`（不再是 DESC）

- [x] Task 14: 验证 OMNI-H0006 剧场历史截断 slice(-20)
  - 文件：`src/stores/theater.ts`
  - 检查：`historySnapshot.slice(-20)`（不再是 -10）

- [x] Task 15: 验证 OMNI-H0007 project:import 路径遍历防护
  - 文件：`electron-main/ipc/project.ts`
  - 检查：path.resolve + 白名单目录校验

- [x] Task 16: 验证 OMNI-H0008 project:export 保存路径限制
  - 文件：`electron-main/ipc/project.ts`
  - 检查：result.filePath 校验在白名单内

- [x] Task 17: 验证 OMNI-H0009 styleAdapter 读取 card.parameters
  - 文件：`src/utils/styleAdapter.ts`
  - 检查：injectWorldbook/injectCharacterCard/coherence 从 card.parameters 读取

- [x] Task 18: 验证 OMNI-H0010 callStream payload maxTokens 字段
  - 文件：`electron-main/preload.ts`
  - 检查：payload 类型添加 `maxTokens?: number`

- [x] Task 19: 验证 OMNI-H0011 isCharacterResult 类型守卫
  - 文件：`electron-main/types/guards.ts`
  - 检查：增加 `!('controlItems' in first)` 条件

- [x] Task 20: 验证 OMNI-H0012 createDiscreteApi darkTheme
  - 文件：`src/App.vue`
  - 检查：传入 `{ configProviderProps: { theme: darkTheme } }`

- [x] Task 21: 验证 OMNI-H0013 导出补充3张业务表
  - 文件：`electron-main/ipc/project.ts`
  - 检查：导出查询包含 worldbook_inject_stats/generation_results/ai_tasks

- [x] Task 22: 验证 OMNI-H0014 handleSave 先IPC后store
  - 文件：`src/views/CharacterWorkshop.vue`
  - 检查：先 await store.saveCharacter，成功后再变更 store.currentCharacter

- [x] Task 23: 验证 OMNI-H0015 appendToEditor 通过 writingStore action
  - 文件：`src/stores/creation.ts`
  - 检查：不再直接修改 writingStore.editorContent，通过 action 调用

- [x] Task 24: 验证 OMNI-H0016 polishText 通过 creationStore action
  - 文件：`src/stores/writing.ts`
  - 检查：不再直接修改 creationStore.rewriteSourceText

- [x] Task 25: 验证 OMNI-H0017 abortInFlightRequests acquire generationGuard
  - 文件：`src/stores/writing.ts`
  - 检查：abort 时 acquire creationStore.generationGuard

- [x] Task 26: 验证 OMNI-H0018 26处 console.error 改为 reportError
  - 文件：`src/stores/character.ts`、`src/stores/worldbook.ts`、`src/stores/style.ts`、`src/stores/theater.ts`
  - 检查：console.error 替换为 reportError

- [x] Task 27: 验证 OMNI-H0019 ContextWeaver 剧场模式代码层面隔离
  - 文件：`electron-main/services/ContextWeaver.ts`
  - 检查：剧场模式代码层面强制不注入创作指令（不仅依赖 IPC 兜底）

- [x] Task 28: 验证 OMNI-H0020 Semaphore.release 改为 logger.error
  - 文件：`electron-main/services/Semaphore.ts`
  - 检查：开发环境下 release 异常改为 logger.error 不抛出

- [x] Task 29: 验证 OMNI-H0021 4处 mainWindow! 改为安全检查
  - 文件：`electron-main/main.ts` 等
  - 检查：mainWindow! 非空断言改为 if (mainWindow && !mainWindow.isDestroyed()) 检查

- [x] Task 30: 验证 OMNI-H0022 style:adopt-branch JSON.parse catch 块
  - 文件：`electron-main/ipc/style.ts`
  - 检查：JSON.parse catch 块有错误处理逻辑

- [x] Task 31: 验证 OMNI-H0023 Logger.sanitize 路径过滤
  - 文件：`electron-main/services/Logger.ts`
  - 检查：sanitize 增加文件路径正则过滤

- [x] Task 32: 验证 OMNI-H0024 preload.ts 18处 any 替换
  - 文件：`electron-main/preload.ts`
  - 检查：any 替换为具体类型，与 electron.d.ts 一致

- [x] Task 33: 验证 OMNI-H0025 db:character:list N+1 查询消除
  - 文件：`electron-main/ipc/db.ts`
  - 检查：改为批量查询（IN clause 或 JOIN）

- [x] Task 34: 验证 OMNI-H0026 CharacterGrid loading 状态
  - 文件：`src/views/characters/CharacterGrid.vue`
  - 检查：加载期间显示 loading 状态

- [x] Task 35: 验证 OMNI-H0027 CharacterGrid error 状态
  - 文件：`src/views/characters/CharacterGrid.vue`
  - 检查：加载失败时显示 error 状态

- [x] Task 36: 验证 OMNI-H0028 ContinuePanel 分隔条键盘操作
  - 文件：`src/views/creation/ContinuePanel.vue`
  - 检查：分隔条支持键盘操作（arrow keys）

### P2 Medium 修复验证（65项，按模块分组）

- [x] Task 37: 验证后端IPC层8项修复
  - style:adopt-branch JSON.parse catch、db:list 折中方案、worldbook:save try-catch、character:save 错误消息、chapter:save 参数校验、creation:save 路径校验、settings:set 死代码清理、log-trash:restore 事务

- [x] Task 38: 验证后端核心服务7项修复
  - cloudSemaphore max=6→3、CSP unsafe-inline 收紧、DatabaseService.query 参数化校验、ConfigStore.save 文件锁、errorMapping 补充、dynamicTimeout 倍数提取、ContextWeaver.buildSystem 空字符串检查

- [x] Task 39: 验证Worker/迁移4项修复
  - Worker postMessage 后不立即 exit、worldbook_relations.deleted_at 类型统一、migration 009 索引、distill-worker-entry 类型守卫

- [x] Task 40: 验证前端Store 6项修复
  - theater tempCreationInstructions 清理、历史截断20条、writing/worldbook/theater 定时器泄漏、settings provider 切换保存

- [x] Task 41: 验证角色工坊5项修复
  - CharacterWorkshop any 类型、character-grid-panel 令牌、DetailPanel FieldGroupData、CharacterToolbar aria-label、CharacterCard 拖拽键盘

- [x] Task 42: 验证世界书4项修复
  - KeywordChips/InjectChart 令牌、WorldbookView 三态、saveEntry Promise.catch

- [x] Task 43: 验证风格实验室5项修复
  - StyleLabView gap 令牌、9字段暴露、coherence 类型、ControlsWrapper aria-valuetext、StyleListWrapper 防抖

- [x] Task 44: 验证创作模块4项修复
  - freeCreationInstruction prompt injection、evaluateResult LLM 调用、OutputArea 类型守卫、ControlPanel aria-live

- [x] Task 45: 验证写作编辑器6项修复
  - ChapterTree/EditorSurface setTimeout 清理、DeepAnalysisPanel 焦点陷阱、EditorTabs 快捷键、PolishComparePanel 差异高亮、WritingSuggestionsPanel 虚拟滚动

- [x] Task 46: 验证交互剧场5项修复
  - theater:insert-all 冒号统一、god 模式 type、parseTheaterResponse 冒号、模式切换确认、历史分页

- [x] Task 47: 验证设置/其他6项修复
  - settings.set 返回类型、SettingsView DOM、AppRail aria-label/:focus-visible、AppStatusBar progressbar、App.vue shortcut.catch

- [x] Task 48: 验证类型/工具5项修复
  - character.load/chapter.load/worldbook.loadEntry/style.updateConfig 返回类型、toPlain JSON 序列化

### P3 Low 修复验证（45项，按类型分组）

- [x] Task 49: 验证 any 类型15项替换
  - preload.ts/db.ts/character.ts/chapter.ts/project.ts/distill-deep.ts/ai.ts/main.ts/ipc-utils.ts/DeepAnalysisPanel.vue/electron.d.ts/App.vue/CharacterWorkshop.vue/WorldbookView.vue/TheaterView.vue

- [x] Task 50: 验证 a11y 8项修复
  - SVG aria-hidden、状态栏 role="status"、搜索结果键盘操作、AppRail aria-label、进度条 progressbar、滑块 aria-valuetext、模态框焦点陷阱、表单 label

- [x] Task 51: 验证 UI 令牌5项修复
  - NaiveProvider '#B83B3B'、tokens.css border-radius、InjectChart/KeywordChips border-radius、StyleLabView gap

- [x] Task 52: 验证性能4项修复
  - provider 切换保存两次、loadFromIPC 重复调用、deep:true watch、大文本替换

- [x] Task 53: 验证类型安全4项修复
  - toPlain JSON、callStream payload.type 联合类型、前端类型重复、非空断言

- [x] Task 54: 验证文档3项修复
  - importStyle 注释、void h hack、规格字段名注释

- [x] Task 55: 验证其他6项修复
  - 路由守卫、浏览目录持久化、app.whenReady 错误、快照 projectId、historySnapshot 类型、魔法数字

## 阶段2：回归检测

- [x] Task 56: 检查 IpcHandler 类型定义回归
  - 文件：`electron-main/ipc-utils.ts`
  - 检查：IpcHandler 的 ...args 类型是否为 any[]（unknown[] 会导致所有 IPC handler 类型不兼容）
  - 结果：已回退为 any[]，附 eslint-disable 注释说明 IPC 边界动态性

- [x] Task 57: 检查 ProjectRow null/undefined 类型回归
  - 文件：`electron-main/ipc/project.ts`
  - 检查：let project 声明类型是否与 queryOne 返回值兼容（null vs undefined）
  - 结果：已改为 `let project: ProjectRow | undefined = undefined`，与 queryOne<T> 返回类型 T | undefined 兼容

- [x] Task 58: 检查 DistillResult 联合类型导入与缩窄
  - 文件：`src/views/writer/DeepAnalysisPanel.vue`
  - 检查：DistillResult 已导入，运行时按模式分支后有类型断言缩窄
  - 结果：已导入 DistillResult；对 character/worldbook/style/preset 四种模式使用 `as` 类型断言缩窄

- [x] Task 59: 检查 migration 014/015 与现有查询一致性
  - 检查：所有查询 character_fields/character_relations 的 SQL 包含 `WHERE is_deleted = 0`
  - 检查：db.ts 的角色保存策略（DELETE→软删除）与迁移一致
  - 结果：发现 13 处 SELECT 漏 is_deleted=0、4 处 DELETE FROM 未改为软删除；**已全部修复**
    - character.ts：3 处 SELECT 补过滤（L36/L39/L114/L175）
    - db.ts：2 处 SELECT（N+1 JOIN）+ 1 处导出 SELECT + 2 处 DELETE→UPDATE（L150-166/L280-287/L396/L398）
    - project.ts：1 处导出 SELECT + 2 处 DELETE→UPDATE（L346/L349/L701-709）
    - theater.ts：1 处 SELECT 补过滤（L220）

- [x] Task 60: 检查 preload.ts 类型与 electron.d.ts 三端一致
  - 检查：callStream payload（含 maxTokens）在三端类型一致
  - 检查：settings.get/set 返回类型在三端一致
  - 结果：三端类型一致

- [x] Task 61: 检查 settings.ts apiConfig 类型断言
  - 文件：`src/stores/settings.ts`
  - 检查：`window.silly.settings.get('apiConfig')` 返回值有类型断言或泛型
  - 结果：已使用泛型 `settings.get<ApiConfig>('apiConfig', default)`

- [x] Task 62: 检查 TheaterView 滑块移除后的死代码清理
  - 文件：`src/views/TheaterView.vue`
  - 检查：NSlider/NSelect import 是否已移除、creationSectionRef 是否已移除、CSS 类是否已清理
  - 结果：NSlider/NSelect 已从 import 移除，无残留死代码

- [x] Task 63: 检查 ContextWeaver 剧场模式隔离的代码实现
  - 文件：`electron-main/services/ContextWeaver.ts`
  - 检查：剧场模式下 buildSliderInstruction 不被调用或结果被丢弃
  - 结果：theater.ts handler 中 `weaverInput.tempCreationInstructions = undefined` 硬隔离

- [x] Task 64: 检查 worldbook_inject_stats 写入的 SQL 正确性
  - 文件：`electron-main/ipc/ai.ts`
  - 检查：UPSERT 语法正确（INSERT ON CONFLICT DO UPDATE）
  - 检查：entry_id/chapter_id 字段名与 schema 一致
  - 结果：UPSERT 语法正确，字段名匹配

- [x] Task 65: 检查导出3张补充表的导入恢复逻辑
  - 文件：`electron-main/ipc/project.ts`
  - 检查：导入时 worldbook_inject_stats/generation_results/ai_tasks 有 INSERT 逻辑
  - 结果：导入恢复逻辑齐全

## 阶段3：多功能联动验证

- [x] Task 66: 创作续写链路联动验证
  - 验证：emotionalIntensity 修复后 6 滑块全旅程（creation.ts buildWeaverInput → ContextWeaver → LLM）
  - 验证：truncatedWarning 在 onDone 中写入，EditorSurface v-if 渲染
  - 验证：cancelGeneration 在流式期间可调用（currentTaskId 提前赋值）
  - 验证：maxTokens 三端一致（preload/electron.d.ts/main handler）
  - 结果：4 项联动验证全部通过

- [x] Task 67: 角色生命周期链路联动验证
  - 验证：删除项目时 character_fields/character_relations 软删除（migration 014）
  - 验证：worldbook_relations 软删除（OMNI-C0001）
  - 验证：回收站恢复时三表数据完整恢复
  - 验证：handleSave 先 IPC 后 store（OMNI-H0014）
  - 验证：导出/导入包含三表数据
  - 结果：发现 trash:restore 缺 3 张表（character_fields/character_relations/worldbook_relations）的恢复逻辑，**已在 log-trash.ts L377-390 补齐**

- [x] Task 68: 世界书注入链路联动验证
  - 验证：蒸馏世界书条目 injectPos 默认 'system' 不触发 DB CHECK
  - 验证：ContextWeaver 注入后 worldbook_inject_stats 表有写入
  - 验证：InjectChart 组件能读取统计数据显示
  - 验证：P0 强制注入不受关键词影响
  - 结果：4 项联动验证全部通过

- [x] Task 69: 风格控制链路联动验证
  - 验证：styleAdapter 从 card.parameters 读取 injectWorldbook/injectCharacterCard/coherence
  - 验证：四层指纹（styleFingerprint/structuralStyle/authorFingerprint/narrativeConstraint）完整传递
  - 验证：StyleLabView 编辑区暴露全部9个字段
  - 结果：3 项联动验证全部通过

- [x] Task 70: 交互剧场链路联动验证
  - 验证：TheaterView 无创作控制滑块，剧场推演控制保留
  - 验证：ContextWeaver 代码层面不注入创作指令
  - 验证：TensionChart watch props.points 刷新
  - 验证：theater:send 事务包裹两次 INSERT
  - 验证：loadHistory ASC 排序
  - 验证：历史截断 slice(-20)
  - 结果：6 项联动验证全部通过

- [x] Task 71: 项目导入导出链路联动验证
  - 验证：导出包含全部14张表（原11+补充3）
  - 验证：导入时路径遍历防护生效
  - 验证：导出保存路径白名单校验
  - 验证：导入 overwrite 模式使用软删除而非硬删除
  - 结果：4 项联动验证全部通过（含 Task 59 修复后软删除一致性）

- [x] Task 72: 应用生命周期链路联动验证
  - 验证：快照包含 currentProjectId
  - 验证：CSP 收紧 unsafe-inline
  - 验证：app.whenReady().catch() 向用户显示错误
  - 验证：createDiscreteApi 传入 darkTheme
  - 结果：4 项联动验证全部通过

## 阶段4：构建验证

- [x] Task 73: vue-tsc -b --force 零错误
  - 结果：exit code 0 ✅（修复 3 处回归后通过：IpcHandler/ProjectRow/DistillResult）
- [x] Task 74: vite build 零错误
  - 结果：exit code 0 ✅（3346+172+3 modules transformed）
- [x] Task 75: repack 打包成功且启动验证通过
  - 结果：exit code 0 ✅（"全部完成(打包 + 验证通过)!"，应用启动成功，日志正常写入）

# Task Dependencies
- Task 56-64（回归检测）依赖 Task 1-55（修复验证）完成
- Task 66-72（联动验证）依赖 Task 56-64（回归检测）完成
- Task 73-75（构建验证）依赖 Task 66-72 完成
- Task 1-55 可并行执行（按模块分组）
