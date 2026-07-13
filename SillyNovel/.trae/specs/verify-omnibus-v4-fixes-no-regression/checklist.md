# Checklist

## 阶段1：P0 Critical 修复验证（8项）
- [x] OMNI-C0003: emotionalIntensity 注入条件不再依赖 emotionalTone（creation.ts）
- [x] OMNI-C0002: normalizeWorldbook 默认 injectPos 为 'system'（distill-worker-entry.ts）
- [x] OMNI-C0001: worldbook_relations 两处 DELETE FROM 改为 UPDATE 软删除（project.ts）
- [x] OMNI-C0005: worldbook_inject_stats 表有 INSERT/UPDATE 写入逻辑（ai.ts）
- [x] OMNI-C0004: TheaterView 创作控制滑块已移除，NSlider/NSelect import 已清理
- [x] OMNI-C0006: migration 014 存在，character_fields/character_relations 有 is_deleted 列，DELETE 改为软删除
- [x] OMNI-C0007: 5个列表IPC catch 块有错误处理（折中方案或返回 {success:false}）
- [x] OMNI-C0008: db:project:current catch 块不再静默返回 null

## 阶段1：P1 High 修复验证（28项）
- [x] OMNI-H0001: truncatedWarning 在 continueWriting onDone 中写入（writing.ts）
- [x] OMNI-H0002: cancelGeneration 流式期间生效（currentTaskId 提前赋值）
- [x] OMNI-H0003: TensionChart 有 watch(props.points) 刷新（TensionChart.vue）
- [x] OMNI-H0004: theater:send 两次 INSERT 包裹 db.transaction（theater.ts）
- [x] OMNI-H0005: loadHistory ORDER BY timestamp ASC（db.ts）
- [x] OMNI-H0006: 剧场历史截断 slice(-20)（theater.ts）
- [x] OMNI-H0007: project:import 有 path.resolve + 白名单校验（project.ts）
- [x] OMNI-H0008: project:export 保存路径白名单校验（project.ts）
- [x] OMNI-H0009: styleAdapter 从 card.parameters 读取3字段（styleAdapter.ts）
- [x] OMNI-H0010: callStream payload 有 maxTokens?: number（preload.ts）
- [x] OMNI-H0011: isCharacterResult 有 !('controlItems' in first) 条件（guards.ts）
- [x] OMNI-H0012: createDiscreteApi 传入 darkTheme（App.vue）
- [x] OMNI-H0013: 导出包含 worldbook_inject_stats/generation_results/ai_tasks（project.ts）
- [x] OMNI-H0014: handleSave 先 IPC 保存再变更 store（CharacterWorkshop.vue）
- [x] OMNI-H0015: appendToEditor 通过 writingStore action 修改（creation.ts）
- [x] OMNI-H0016: polishText 通过 creationStore action 修改（writing.ts）
- [x] OMNI-H0017: abortInFlightRequests acquire creationStore generationGuard（writing.ts）
- [x] OMNI-H0018: 26处 console.error 改为 reportError（4个 store 文件）
- [x] OMNI-H0019: ContextWeaver 代码层面强制隔离剧场模式创作指令（ContextWeaver.ts）
- [x] OMNI-H0020: Semaphore.release 开发环境改为 logger.error（Semaphore.ts）
- [x] OMNI-H0021: 4处 mainWindow! 改为安全检查（main.ts 等）
- [x] OMNI-H0022: style:adopt-branch JSON.parse catch 块有错误处理（style.ts）
- [x] OMNI-H0023: Logger.sanitize 增加文件路径过滤（Logger.ts）
- [x] OMNI-H0024: preload.ts 18处 any 替换为具体类型
- [x] OMNI-H0025: db:character:list 消除 N+1 查询（db.ts）
- [x] OMNI-H0026: CharacterGrid 有 loading 状态
- [x] OMNI-H0027: CharacterGrid 有 error 状态
- [x] OMNI-H0028: ContinuePanel 分隔条支持键盘操作

## 阶段1：P2 Medium 修复验证（65项）
- [x] 后端IPC层8项：style:adopt-branch catch、db:list 折中、worldbook:save try-catch、character:save 错误消息、chapter:save 校验、creation:save 校验、settings:set 死代码、log-trash:restore 事务
- [x] 后端核心服务7项：cloudSemaphore max、CSP、query 参数化、ConfigStore 文件锁、errorMapping、dynamicTimeout、buildSystem 空检查
- [x] Worker/迁移4项：Worker exit、deleted_at 类型、migration 009 索引、distill-worker 类型守卫
- [x] 前端Store 6项：theater 幽灵数据流、历史截断20条、writing/worldbook/theater 定时器、settings 保存两次
- [x] 角色工坊5项：any 类型、令牌、FieldGroupData、aria-label、拖拽键盘
- [x] 世界书4项：令牌、三态、saveEntry catch
- [x] 风格实验室5项：gap 令牌、9字段、coherence 类型、aria-valuetext、防抖
- [x] 创作模块4项：prompt injection、evaluateResult、类型守卫、aria-live
- [x] 写作编辑器6项：setTimeout 清理×2、焦点陷阱、快捷键、差异高亮、虚拟滚动
- [x] 交互剧场5项：冒号统一、god type、parse冒号、模式确认、历史分页
- [x] 设置/其他6项：返回类型、DOM、aria-label×2、progressbar、shortcut.catch
- [x] 类型/工具5项：返回类型×4、toPlain

## 阶段1：P3 Low 修复验证（45项）
- [x] any 类型15项：preload/db/character/chapter/project/distill-deep/ai/main/ipc-utils/DeepAnalysisPanel/electron.d.ts/App/CharacterWorkshop/WorldbookView/TheaterView
- [x] a11y 8项：SVG aria-hidden、role=status、搜索键盘、aria-label、progressbar、aria-valuetext、焦点陷阱、label
- [x] UI 令牌5项：NaiveProvider颜色、tokens.css半径、InjectChart半径、KeywordChips半径、StyleLabView gap
- [x] 性能4项：provider保存、loadFromIPC、deep watch、大文本
- [x] 类型安全4项：toPlain、payload.type联合、类型重复、非空断言
- [x] 文档3项：importStyle注释、void h、规格字段名
- [x] 其他6项：路由守卫、浏览持久化、whenReady错误、快照projectId、historySnapshot类型、魔法数字

## 阶段2：回归检测
- [x] IpcHandler ...args 类型为 any[]（非 unknown[]）
- [x] ProjectRow let 声明类型与 queryOne 返回值兼容
- [x] DistillResult 已导入，联合类型有断言缩窄
- [x] migration 014/015 后所有查询 character_fields/character_relations 包含 is_deleted=0（修复 13 处 SELECT + 4 处 DELETE→UPDATE）
- [x] preload.ts 类型与 electron.d.ts 三端一致
- [x] settings.get('apiConfig') 有类型断言
- [x] TheaterView 滑块移除后无残留死代码
- [x] ContextWeaver 剧场模式代码层面不调用 buildSliderInstruction
- [x] worldbook_inject_stats UPSERT 语法正确
- [x] 导出3张补充表有对应导入 INSERT 逻辑

## 阶段3：多功能联动验证
- [x] 创作续写：6滑块全旅程 + truncatedWarning + cancelGeneration + maxTokens 三端一致
- [x] 角色生命周期：删除/恢复/导出/导入 全链路软删除一致（修复 trash:restore 补齐 3 张表恢复）
- [x] 世界书注入：inject_stats 写入 + injectPos 默认值 + 蒸馏保存
- [x] 风格控制：styleAdapter parameters + 四层指纹传递
- [x] 交互剧场：滑块移除三层一致 + TensionChart + 事务 + ASC + 截断20
- [x] 项目导入导出：3表补充 + 路径防护 + 软删除
- [x] 应用生命周期：快照projectId + CSP + 错误提示 + darkTheme

## 阶段4：构建验证
- [x] vue-tsc -b --force 零错误（exit code 0）
- [x] vite build 零错误（构建成功）
- [x] repack 打包成功且启动验证通过（"全部完成(打包 + 验证通过)!"）

## 完成标准
- [x] 146 项修复全部验证通过（代码级审查）
- [x] 10 项回归检测全部通过（含 1 处严重回归已修复）
- [x] 7 条链路联动验证全部通过（含 1 处联动缺陷已修复）
- [x] 3 道构建关卡全部通过
- [x] fix-omnibus-v4-all-findings/checklist.md 验证项已勾选
