# Checklist

## P0 — Critical 修复验证（8项）

- [ ] OMNI-C0003: emotionalIntensity 注入条件错误已修复（creation.ts:271）
- [ ] OMNI-C0002: normalizeWorldbook 默认 injectPos 已改为 'system'（distill-worker-entry.ts:608）
- [ ] OMNI-C0001: worldbook_relations 硬删除已改为软删除（project.ts:183,638）
- [ ] OMNI-C0005: worldbook_inject_stats 表写入逻辑已实现（ai.ts handler）
- [ ] OMNI-C0004: 剧场模式创作控制滑块已移除或改为只读（TheaterView.vue:113-187）
- [ ] OMNI-C0006: character_fields/character_relations 软删除迁移已创建并改为 UPDATE（migration 014）
- [ ] OMNI-C0007: 5个列表IPC静默吞错已改为返回 {success: false, error}（db.ts:247,357,460,584,694）
- [ ] OMNI-C0008: db:project:current 静默吞错已改为返回 {success: false, error}（db.ts:661-662）

## P1 — High 修复验证（28项）

- [ ] OMNI-H0001: truncatedWarning 写入逻辑已实现（writing.ts onDone 回调）
- [ ] OMNI-H0002: cancelGeneration 流式期间生效（currentTaskId 提前赋值）
- [ ] OMNI-H0003: TensionChart 添加 watch 刷新（TensionChart.vue）
- [ ] OMNI-H0004: theater:send 两次 INSERT 包裹事务（theater.ts:155-165）
- [ ] OMNI-H0005: loadHistory 改为 ASC 排序（db.ts:674-679）
- [ ] OMNI-H0006: 剧场历史截断改为 slice(-20)（theater.ts:314）
- [ ] OMNI-H0007: project:import 增加路径遍历防护（project.ts:442-443）
- [ ] OMNI-H0008: project:export 限制保存路径（project.ts:392-402）
- [ ] OMNI-H0009: styleAdapter.ts 从 card.parameters 读取3字段（styleAdapter.ts:29-31）
- [ ] OMNI-H0010: callStream payload 添加 maxTokens 字段（preload.ts:202）
- [ ] OMNI-H0011: isCharacterResult 增加 !('controlItems' in first) 条件（guards.ts:11-18）
- [ ] OMNI-H0012: createDiscreteApi 传入 darkTheme（App.vue:54）
- [ ] OMNI-H0013: 导出补充 3张业务表（project.ts:315-342）
- [ ] OMNI-H0014: handleSave 改为先 IPC 保存再变更 store（CharacterWorkshop.vue:311-384）
- [ ] OMNI-H0015: appendToEditor 改为通过 writingStore action 修改（creation.ts:621-622）
- [ ] OMNI-H0016: polishText 改为通过 creationStore action 修改（writing.ts:797/811）
- [ ] OMNI-H0017: abortInFlightRequests acquire creationStore generationGuard（writing.ts:537-559）
- [ ] OMNI-H0018: 26处 console.error 改为 reportError（character/worldbook/style/theater stores）
- [ ] OMNI-H0019: ContextWeaver 剧场模式代码层面强制隔离滑块注入（ContextWeaver.ts:183-186）
- [ ] OMNI-H0020: Semaphore.release 开发环境改为 logger.error（Semaphore.ts:72-74）
- [ ] OMNI-H0021: 4处 mainWindow! 改为安全检查（main.ts 等）
- [ ] OMNI-H0022: style:adopt-branch JSON.parse catch 块补充错误处理（style.ts:311-319）
- [ ] OMNI-H0023: Logger.sanitize 增加文件路径过滤（Logger.ts:43-44）
- [ ] OMNI-H0024: preload.ts 18处 any 替换为具体类型
- [ ] OMNI-H0025: db:character:list 消除 N+1 查询（db.ts:225-240）
- [ ] OMNI-H0026: CharacterGrid 添加 loading 状态
- [ ] OMNI-H0027: CharacterGrid 添加 error 状态
- [ ] OMNI-H0028: ContinuePanel 分隔条添加键盘操作支持

## P2 — Medium 修复验证（65项）

### 后端 IPC 层（8项）
- [ ] style:adopt-branch JSON.parse catch 块为空已修复
- [ ] db:list 静默吞错折中方案已改为返回错误
- [ ] worldbook:save 缺少 try-catch 已修复
- [ ] character:save 错误消息暴露 SQL 已修复
- [ ] chapter:save 参数校验缺失已修复
- [ ] creation:save 路径参数未校验已修复
- [ ] settings:set 白名单中死代码条目已清理
- [ ] log-trash:restore 缺少事务已修复

### 后端核心服务（7项）
- [x] cloudSemaphore 默认 max=6 与 ConfigStore 默认3不一致已修复
- [x] CSP 允许 script-src 'unsafe-inline' 已收紧
- [x] DatabaseService.query 缺少参数化校验已修复
- [x] ConfigStore.save 无文件锁已修复
- [x] errorMapping 未覆盖部分 SQLite 错误码已补充
- [x] dynamicTimeout 本地模型倍数硬编码已提取
- [x] ContextWeaver.buildSystem 无空字符串检查已修复

### Worker/迁移（4项）
- [ ] Worker postMessage 后立即 process.exit 已修复
- [ ] worldbook_relations.deleted_at 类型不一致已修复
- [ ] migration 009 缺少索引已补充
- [ ] distill-worker-entry.ts 类型守卫缺失已修复

### 前端 Store（6项）
- [ ] theater 模式注入 tempCreationInstructions 幽灵数据流已修复
- [ ] theater 历史截断仅10条已改为20条
- [ ] writing.ts 定时器泄漏热点已修复
- [ ] worldbook.ts 定时器泄漏热点已修复
- [ ] theater.ts 定时器泄漏热点已修复
- [ ] settings.ts provider 切换时 apiConfig 保存两次已修复

### 角色工坊（5项）
- [ ] CharacterWorkshop 多处 any 类型已修复
- [ ] character-grid-panel 硬编码 width:340px 已改用令牌
- [ ] DetailPanel FieldGroupData 接口与实际数据不匹配已修复
- [ ] CharacterToolbar 缺少 aria-label 已补充
- [ ] CharacterCard 拖拽无键盘替代方案已修复

### 世界书（4项）
- [ ] KeywordChips 硬编码 border-radius 已改用令牌
- [ ] InjectChart 硬编码 border-radius 已改用令牌
- [ ] WorldbookView 缺少加载/错误三态已修复
- [ ] WorldbookView saveEntry Promise.catch 缺失已修复

### 风格实验室（5项）
- [ ] StyleLabView h() 内联样式硬编码 gap 已改用令牌
- [ ] 风格指纹编辑区已暴露全部9个字段
- [ ] styleStore.coherence 类型不一致已修复
- [ ] ControlsWrapper 滑块无 aria-valuetext 已补充
- [ ] StyleListWrapper 搜索无防抖已修复

### 创作模块（4项）
- [ ] freeCreationInstruction prompt injection 风险已修复
- [ ] evaluateResult 未调用 LLM 已修复
- [ ] OutputArea 导入逻辑缺少类型守卫已修复
- [ ] ControlPanel 滑块标签无 aria-live 已补充

### 写作编辑器（6项）
- [ ] ChapterTree setTimeout 未清理已修复
- [ ] EditorSurface setTimeout 未清理已修复
- [ ] DeepAnalysisPanel 缺少焦点陷阱已修复
- [ ] EditorTabs 无键盘快捷键已补充
- [ ] PolishComparePanel 无差异高亮已修复
- [ ] WritingSuggestionsPanel 无虚拟滚动已修复

### 交互剧场（5项）
- [ ] theater:insert-all 半角冒号不一致已统一
- [ ] god 模式用户消息存为 type='author' 已修复
- [ ] parseTheaterResponse 仅匹配全角冒号已修复
- [ ] TheaterView 模式切换无确认已修复
- [ ] TheaterView 历史加载无分页已修复

### 设置/其他（6项）
- [ ] settings.set 返回类型三端不一致已统一
- [ ] SettingsView 动态 DOM 构建表单字段已修复
- [ ] AppRail 纯图标按钮无 aria-label 已补充
- [ ] AppRail rail-item-label 无 :focus-visible 已补充
- [ ] AppStatusBar 进度条无 role="progressbar" 已补充
- [ ] App.vue shortcut.register 无 .catch 已修复

### 类型/工具（5项）
- [ ] character.load 返回 any 已改为具体类型
- [ ] chapter.load 返回 any 已改为具体类型
- [ ] worldbook.loadEntry 返回 any 已改为具体类型
- [ ] style.updateConfig config 为 any 已改为具体类型
- [ ] toPlain 使用 JSON 序列化会丢失 Date/Map/Set 已修复

## P3 — Low 修复验证（45项）

### any 类型（15项）
- [ ] preload.ts 多处 any 已替换
- [ ] db.ts 多处 db.query<any> 已替换
- [ ] character.ts 多处 any 已替换
- [ ] chapter.ts 多处 any 已替换
- [ ] project.ts 多处 any 已替换
- [ ] distill-deep.ts 多处 any 已替换
- [ ] ai.ts 多处 any 已替换
- [ ] main.ts 多处 any 已替换
- [ ] ipc-utils.ts 多处 any 已替换
- [ ] DeepAnalysisPanel.vue 多处 any 已替换
- [ ] electron.d.ts 多处 any 已替换
- [ ] App.vue 多处 any 已替换
- [ ] CharacterWorkshop.vue 多处 any 已替换
- [ ] WorldbookView.vue 多处 any 已替换
- [ ] TheaterView.vue 多处 any 已替换

### a11y（8项）
- [ ] SVG 未设置 aria-hidden 已修复
- [ ] 状态栏无 role="status" 已补充
- [ ] 搜索结果项不可键盘操作已修复
- [ ] AppRail 纯图标按钮无 aria-label 已补充
- [ ] 进度条无 role="progressbar" 已补充
- [ ] 滑块无 aria-valuetext 已补充
- [ ] 模态框无焦点陷阱已修复
- [ ] 表单输入无 label 关联已修复

### UI 令牌（5项）
- [ ] NaiveProvider.vue '#B83B3B' 回退已改用令牌
- [ ] tokens.css border-radius:3px 已改用 --radius-* 令牌
- [ ] InjectChart.vue border-radius 已改用令牌
- [ ] KeywordChips.vue border-radius 已改用令牌
- [ ] StyleLabView.vue gap:12px 已改用 --spacer-* 令牌

### 性能（4项）
- [ ] provider 切换时 apiConfig 保存两次已修复
- [ ] loadFromIPC 重复调用已修复
- [ ] 不必要的 deep: true watch 已优化
- [ ] 大文本全量替换无警告已修复

### 类型安全（4项）
- [ ] toPlain 使用 JSON 序列化会丢失 Date/Map/Set 已修复
- [ ] callStream payload.type 为 string 已改为字面量联合类型
- [ ] 前端类型重复定义已统一
- [ ] 非空断言 ! 使用不安全已修复

### 文档（3项）
- [ ] importStyle 注释与代码不符已修复
- [ ] void h hack 注释清理已完成
- [ ] 规格字段名与实现不匹配的注释已更新

### 其他（6项）
- [ ] 路由守卫仅覆盖 /writer 已扩展
- [ ] 浏览目录后不立即持久化已修复
- [ ] app.whenReady().catch() 未向用户显示错误已修复
- [ ] 快照缺少 currentProjectId 已修复
- [ ] historySnapshot 缺少类型注解已补充
- [ ] 多处魔法数字已提取为常量

## 构建与功能验证

- [ ] vue-tsc 类型检查零错误（exit code 0）
- [ ] vite build 零错误（构建成功）
- [ ] repack 打包成功
- [ ] 创作续写：6滑块值全旅程无丢失，emotionalIntensity 在基调为"自动"时也生效
- [ ] 角色生命周期：删除项目后恢复，字段组和关系网络完整
- [ ] 世界书注入：注入统计面板有数据，蒸馏世界书条目保存成功
- [ ] 交互剧场：张力曲线刷新，历史正序，取消功能生效
- [ ] 项目导入导出：3张业务表完整保留，路径遍历防护生效
- [ ] 崩溃恢复：LLM 截断时显示提示，快照包含 projectId

## 数据流铁律验证

- [ ] 世界书无脑传递：前端 worldbookStore 传全部条目给 ContextWeaver（无预过滤）
- [ ] P0强制注入：P0宪法层条目不受关键词触发影响
- [ ] 创作指令隔离：6滑块提示词块只在创作/续写/仿写注入，剧场绝对不包含（代码层面强制）
- [ ] 软删除一致：无违规 DELETE FROM（character_fields/character_relations/worldbook_relations 全部改为软删除）
- [ ] 崩溃恢复：编辑器内容每5秒快照到 localStorage，启动弹窗恢复，快照包含 projectId
- [ ] 蒸馏回退：Worker失败时回退逻辑访问 result.result 而非 result

## 完成标准

- [ ] 8个 Critical 问题全部修复
- [ ] 28个 High 问题全部修复
- [ ] 65个 Medium 问题全部修复
- [ ] 45个 Low 问题全部修复
- [ ] vue-tsc 类型检查零错误
- [ ] vite build 零错误
- [ ] repack 打包成功
- [ ] 所有数据流铁律验证通过
- [ ] 修复过程未引入新问题
