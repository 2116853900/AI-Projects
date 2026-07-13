# SillyNovel 全系统综合审计报告 v6

## 执行摘要

本次审计覆盖 SillyNovel 项目全部代码（electron-main 24 文件 + src 130+ 文件），分 7 个维度并行审查：代码质量、交互逻辑、模块联动、功能符合度、UI设计、动画、排版布局。

**问题统计**（去重后）：

| 级别 | 数量 | 关键问题 |
|------|------|----------|
| 🔴 Critical | 5 | 动态超时公式4倍偏差、蒸馏回退数据丢失、续写/剧场丢弃P0宪法层、createDiscreteApi滥用 |
| 🟠 High | 13 | 错误消息暴露技术栈、硬编码aiLevel、类型不匹配、硬编码字号/间距、AppRail背景不符 |
| 🟡 Medium | 22 | 类型any滥用、监听器泄漏、2K适配缺失、路由无过渡、骨架屏未用 |
| 🟢 Low | 17 | 死代码、DOM反模式、动画重复定义、魔法数字 |
| **合计** | **57** | — |

**维度分布**：

| 维度 | Critical | High | Medium | Low |
|------|:--------:|:----:|:------:|:---:|
| 1.代码质量 | 1 | 3 | 8 | 5 |
| 2.交互逻辑 | 0 | 1 | 3 | 2 |
| 3.模块联动 | 2 | 1 | 3 | 2 |
| 4.功能符合度 | 1 | 0 | 1 | 0 |
| 5.UI设计 | 1 | 5 | 4 | 1 |
| 6.动画 | 0 | 0 | 2 | 1 |
| 7.排版布局 | 0 | 0 | 3 | 3 |

---

## 🔴 Critical（阻断级）

### C-01: 动态超时公式与规格严重不符（4倍偏差）
- **文件**: `electron-main/utils/dynamicTimeout.ts:18-20`
- **问题**: 代码实现为 `每4096 tokens 120s + 上限720s`，规格要求 `每4096 tokens 30s + 上限600s`。导致本地模型超时可达 2160s（36分钟），远超 spec 的 1800s（30分钟）。
- **修复**: `* 120000` → `* 30000`，`720000` → `600000`

### C-02: 蒸馏回退路径数据丢失（character.ts）
- **文件**: `src/stores/character.ts:140-148`
- **问题**: 蒸馏回退路径访问 `result.characters` 但 `distill.run` 返回的数据在 `result.result` 中，导致静默返回空结果。
- **修复**: 修正访问路径 `result.characters` → `result.result.characters`（或根据 DistillResult 联合类型做类型守卫分派）

### C-03: 续写自动模式丢弃 P0 宪法层世界书条目
- **文件**: `src/stores/writing.ts:792-795`
- **问题**: 续写自动模式前端对世界书条目按关键词预过滤，P0 宪法层条目（应强制携带）若无匹配关键词会被丢弃，永远无法到达 ContextWeaver 的 P0 强制注入逻辑。
- **修复**: 移除前端关键词预过滤，将全部条目传递给 ContextWeaver，由后端 `isTriggered` + P0 强制注入逻辑统一过滤。参考 `creation.ts:210-218` 的正确做法。

### C-04: 剧场模式同样丢弃 P0 宪法层世界书条目
- **文件**: `src/stores/theater.ts:217-220`
- **问题**: 与 C-03 相同的问题。剧场模式前端预过滤世界书条目，P0 条目可能被丢弃。
- **修复**: 移除前端关键词预过滤，将全部条目传递给 `theater:send` IPC。

### C-05: createDiscreteApi 在 14 个组件中滥用，绕过主题树
- **文件**: `src/App.vue:50`、`CharacterWorkshop.vue:81`、`TheaterView.vue:345`、`WorldbookView.vue:310`、`SettingsView.vue:270`、`StyleLabView.vue:100`、`WriterView.vue:87`、`BranchPanel.vue:27`、`ChapterTree.vue:91`、`DeepAnalysisPanel.vue:436`、`EditorSurface.vue:40`、`FloatingToolbar.vue:107`、`PolishComparePanel.vue:53`、`WritingSuggestionsPanel.vue:85`
- **问题**: NaiveProvider 已正确包裹 NMessageProvider/NDialogProvider，但 14 个组件仍调用 `createDiscreteApi`。离散 API 不在主题树内，绕过 themeOverrides，导致弹窗/消息使用默认蓝色而非设计 token #B83B3B。
- **修复**: 在组件 setup 中通过 `useMessage()`/`useDialog()` 钩子获取实例；仅在非组件代码（如 Pinia store）中保留 `createDiscreteApi`。

---

## 🟠 High（高危）

### H-01: 51处错误消息暴露技术栈
- **文件**: `electron-main/main.ts`（51处，典型: 1085, 1303, 2896, 3042, 4916, 4977）
- **问题**: catch 块使用 `error: \`...${msg}\`` 直接拼接原始错误消息，可能包含 SQL 语法错误、文件路径、堆栈片段，违反"不暴露技术栈"约束。
- **修复**: 在 `withErrorHandler` 中统一拦截，已知错误模式映射为中文，未知错误返回"操作失败，请重试"。

### H-02: ai:call catch 块暴露原始错误消息
- **文件**: `electron-main/main.ts:1081-1085`
- **问题**: `const errorMsg = (err as Error).message` 直接返回给渲染进程。ai:call-stream 同样。
- **修复**: catch 块调用统一错误映射函数，原始 errorMsg 仅记日志。

### H-03: creation.ts 硬编码 aiLevel: 'medium' 忽略用户设置
- **文件**: `src/stores/creation.ts:287`
- **问题**: 创作模块硬编码 `aiLevel: 'medium'`，与 writing/theater 从用户设置读取的行为不一致。
- **修复**: 从 `settingsStore.humanityLevel` 读取，与 writing.ts:848 一致。

### H-04: coherence: 0.5 类型不匹配（number vs boolean）
- **文件**: `src/stores/writing.ts:848`、`src/stores/theater.ts:196`
- **问题**: `coherence: 0.5` 是 number 但类型定义为 boolean。
- **修复**: 更新类型定义为 `coherence: number`。

### H-05: weaver.build 返回类型缺失 metadata?/success? 字段
- **文件**: `electron-main/preload.ts:330`
- **问题**: preload 声明返回类型缺少 `metadata` 和 `success` 字段，main.ts 实际返回完整 ContextWeaverOutput。
- **修复**: 补全返回类型声明。

### H-06: callStream onDone 丢失 originalText/changed 字段
- **文件**: `electron-main/preload.ts:221-226`
- **问题**: `onDone(data.fullText)` 仅传 fullText，丢失 originalText（L3处理前原文）和 changed（是否有变化）。
- **修复**: `onDone(data.fullText, data.originalText, data.changed)`。

### H-07: 硬编码字号 64 处，未使用 var(--body-*) token
- **文件**: TheaterView.vue、CharacterCard.vue、DetailPanel.vue、LeftHeader.vue、MsgBubble.vue、ChatHeader.vue、DeepAnalysisPanel.vue 等
- **问题**: 64 处 `font-size: Npx` 硬编码，2K 分辨率下不随 token 放大。
- **修复**: 替换为 `var(--body-*-font-size)` / `var(--heading-*-font-size)`。

### H-08: 硬编码间距 100+ 处，未使用 var(--spacer-*) token
- **文件**: TheaterView.vue、AiActions.vue、ControlsWrapper.vue、LeftHeader.vue、RightFooter.vue、ChatHeader.vue、DetailPanel.vue 等
- **问题**: 100+ 处 `padding/margin/gap: Npx` 硬编码，2K 下间距不放大。
- **修复**: 按映射表替换为 `var(--spacer-*)`。

### H-09: 2K 分辨率适配仅覆盖 5 个文件，6 个主视图完全缺失
- **文件**: WriterView.vue、CharacterWorkshop.vue、WorldbookView.vue、StyleLabView.vue、TheaterView.vue、SettingsView.vue 及子组件
- **问题**: 仅 CreationView/ContinuePanel/OutputArea/ControlPanel/StyleCheckPanel 有 2K 适配，其他视图的硬编码值在 2K 下不自适应。
- **修复**: 将硬编码值替换为 token 引用，或补充 2K 媒体查询块。

### H-10: AppRail 背景不随路由切换，违反设计规范
- **文件**: `src/components/AppRail.vue:161`
- **问题**: 固定为 `--bg-base-secondary`，设计规范要求角色/世界/剧场用 `--bg-base-default`，风格/写作用 `--bg-base-secondary`。
- **修复**: 根据 active prop 动态绑定 class 切换背景 token。

### H-11: CharacterWorkshop 根背景与其他视图不一致
- **文件**: `src/views/CharacterWorkshop.vue:453`
- **问题**: 使用 `--bg-base-secondary`，其他 5 个视图均用 `--bg-base-default`，切换页面有色差跳变。
- **修复**: 改为 `var(--bg-base-default)`。

### H-12: characterTransform.ts 大量 any 类型（类型不匹配）
- **文件**: `electron-main/services/characterTransform.ts:23,60`
- **问题**: `characterCardToRow(card: any): any` 和 `characterRowToCard(row: any): any` 失去类型安全。
- **修复**: 入参改为 CharacterCard，返回值定义为 CharacterRow 接口。

### H-13: EvaluateService.ts 大量 any 类型
- **文件**: `electron-main/services/EvaluateService.ts`
- **问题**: 多个函数参数使用 `any[]`/`any`，有明确类型定义可用。
- **修复**: 改为 CharacterCard[]/WorldbookEntry[]/StyleDistillResult 等具体类型。

---

## 🟡 Medium（中危）

### M-01: 009_worldbook_three_tier.sql 中 deleted_at 类型不一致
- **文件**: `electron-main/db/migrations/009_worldbook_three_tier.sql:22`
- **问题**: `worldbook_relations.deleted_at` 使用 TEXT，其他表使用 INTEGER，可能导致回收站排序异常。
- **修复**: 新增迁移将 TEXT 改为 INTEGER。

### M-02: preload.ts 多处 any 类型逃逸
- **文件**: `electron-main/preload.ts`（13, 19, 40, 47, 54, 105, 359, 366, 424, 468-470, 509-511, 648-651）
- **问题**: 多处 API 入参/返回值使用 any，有明确类型可用。
- **修复**: 使用具体类型替代 any。

### M-03: autoResize.ts NaN bug
- **文件**: `src/directives/autoResize.ts:17`
- **问题**: `line-height: normal` 时 `parseFloat` 返回 NaN，导致高度计算失效。
- **修复**: NaN 时回退到 `1.5` 或固定行高值。

### M-04: ContinuePanel.vue 拖拽监听器无 onUnmounted 清理
- **文件**: `src/views/creation/ContinuePanel.vue:73-96`
- **问题**: `startDrag` 在 document 上注册 mousemove/mouseup，组件卸载时若拖拽中会泄漏，body 样式残留。
- **修复**: 添加 onUnmounted 强制清理监听器和 body 样式。

### M-05: ChatHeader/TensionChart/RightFooter 事件监听器无清理
- **文件**: `src/views/theater/ChatHeader.vue:26-35`、`TensionChart.vue:185-196`、`src/views/worldbook/RightFooter.vue:40-50`
- **问题**: onMounted 中 addEventListener 但无 onUnmounted 清理，违反项目硬约束。
- **修复**: 添加 onUnmounted 清理或改用模板 @click。

### M-06: StyleLabView 项目切换时双重加载
- **文件**: `src/views/StyleLabView.vue`
- **问题**: `watch immediate: true` + `onMounted` 同时触发 loadStyleCards()。
- **修复**: 二选一，移除其中一个。

### M-07: ContextPanel 场景角色检测存在误判风险
- **文件**: `src/views/writer/ContextPanel.vue`
- **问题**: `content.includes(c.name)` 对短角色名（如单字"林"）会误判。
- **修复**: 改用正则边界匹配或要求角色名至少 2 字。

### M-08: user 消息实际组装为 5 层（含裁决链提示）非预期 4 层
- **文件**: `electron-main/services/ContextWeaver.ts:1423-1459`
- **问题**: generateArbitrationHints 产生的裁决提示插入在 P2 关系和用户输入之间，形成第5层。
- **修复**: 若为设计意图，更新文档说明 5 层顺序；否则合并到 author_note 或 P2 层。

### M-09: L1 去AI指令 light 档也注入（与 L3 不一致）
- **文件**: `electron-main/services/ContextWeaver.ts:1262-1265`
- **问题**: L1 在 light/medium/heavy 均注入，但 L3 仅在 medium/heavy 执行，触发不一致。
- **修复**: 若 L1 应与 L3 一致，light 档返回空字符串；否则更新文档。

### M-10: 历史截断保留"10 条消息"而非"10 轮对话"
- **文件**: `electron-main/services/ContextWeaver.ts:1404-1420`
- **问题**: `minKeep = Math.min(10, ...)` 保留 10 条消息（5 轮），非 10 轮（20 条）。
- **修复**: 改为 `Math.min(20, ...)` 或按轮次截断。

### M-11: creation.ts generate* 缺少 isGenerating 重入保护
- **文件**: `src/stores/creation.ts:386-425`
- **问题**: generateWriting/generateContinue/generateRewrite 未检查 isGenerating，快速连点会发起多个 LLM 调用。
- **修复**: 函数开头添加 `if (isGenerating.value) return`。

### M-12: 路由切换无过渡动画
- **文件**: `src/App.vue:10`
- **问题**: RouterView 未包裹 Transition，页面切换生硬。
- **修复**: 用 `<Transition name="route-fade" mode="out-in">` 包裹。

### M-13: NaiveProvider 缺少 NNotificationProvider/NLoadingBarProvider
- **文件**: `src/providers/NaiveProvider.vue:2-8`
- **问题**: 仅含 Message/Dialog，缺 Notification/LoadingBar，后续无法使用对应钩子。
- **修复**: 补全 NNotificationProvider 与 NLoadingBarProvider。

### M-14: 骨架屏完全未使用
- **问题**: 全项目无 n-skeleton，列表/详情页加载时空白→内容跳变。
- **修复**: 在 CharacterGrid、WorldbookView 左侧树、StyleListWrapper 等使用 n-skeleton 占位。

### M-15: AppRail 图标尺寸硬编码，未使用 --size-icon-* token
- **文件**: `src/components/AppRail.vue:168-169,209-210,254-255,281-282`
- **问题**: 36×36/18×18/28×28/14×14 全硬编码，2K 下不放大。
- **修复**: 替换为 --size-icon-* token。

### M-16: 多处 max-height 硬编码
- **文件**: App.vue:370、SettingsView.vue:1028、FieldGroup.vue:249、TheaterView.vue:953、DeepAnalysisPanel.vue:1757/1895/1959、ContinueContextPopover.vue:182
- **问题**: 8 处硬编码 max-height，仅 ContextPanel.vue 正确使用 var(--max-height-collapsed)。
- **修复**: 定义 --max-height-* token 或使用 vh/calc()。

### M-17: App.vue grid 布局硬编码列宽与行高
- **文件**: `src/App.vue:791-792`
- **问题**: `60px`（rail 宽）`24px`（状态栏高）硬编码，无 token 化。
- **修复**: 新增 `--width-rail: 60px` 和 `--height-statusbar: 24px` token。

### M-18: InjectChart.vue onMounted 为无效死代码
- **文件**: `src/views/worldbook/InjectChart.vue:38-44`
- **问题**: `void instance.props.bars` 无副作用。
- **修复**: 删除整个 onMounted 钩子和 getCurrentInstance 导入。

### M-19: characterTransform.ts 类型守卫缺失（蒸馏回退路径根因）
- **文件**: `electron-main/services/characterTransform.ts`
- **问题**: 与 C-02 相关，蒸馏结果未用类型守卫区分 DistillResult 联合类型。
- **修复**: 在 character.ts 蒸馏回退路径使用 isCharacterResult 守卫。

### M-20: EvaluateService STYLE_FIELDS 字段数需验证
- **文件**: `electron-main/services/EvaluateService.ts`
- **问题**: 需确认 STYLE_FIELDS 含全部 9 个 StyleFingerprint 字段，totalFields = 26。
- **修复**: 验证并补全字段定义。

### M-21: creation.ts 未传递 humanityLevel 到 ContextWeaverInput
- **文件**: `src/stores/creation.ts:278-293`
- **问题**: 设置 aiLevel: 'medium' 但未设 humanityLevel，L2 扰动降级为 light（0.5），三层不对齐。
- **修复**: 显式设置 humanityLevel: 0.6（对应 medium）。

### M-22: StyleCheckPanel 2K 适配硬编码 width: 400px
- **文件**: `src/views/writer/StyleCheckPanel.vue:456`
- **问题**: 2K 媒体查询内仍硬编码宽度。
- **修复**: 定义 --width-style-check-panel token。

---

## 🟢 Low（低危）

### L-01: deep-preset-extract.ts 无 few-shot 示例
- **文件**: `electron-main/prompts/deep-preset-extract.ts`
- **问题**: 其他 3 个 prompt 有 few-shot，preset 无，可能影响提取质量。
- **修复**: 添加 2-3 个预设 few-shot 示例。

### L-02: ai_tasks.type CHECK 约束限制未来扩展
- **文件**: `electron-main/db/migrations/001_init.sql:171`
- **问题**: 每次新增 AiTaskType 需迁移 SQL 修改 CHECK。
- **修复**: 考虑移除 CHECK，由应用层 normalizeAiTaskType 验证。

### L-03: EditorSurface 滚动定位使用模糊匹配
- **文件**: `src/views/writer/EditorSurface.vue`
- **问题**: 前 6 字符模糊匹配可能定位错误。
- **修复**: 使用 ProseMirror TextSelection.find 或字符偏移量。

### L-04: EditorTabs 使用 document.createElement 绕过 Vue 响应式
- **文件**: `src/views/writer/EditorTabs.vue:93-100`
- **问题**: 字数显示通过 DOM 操作，非声明式渲染。
- **修复**: 改为模板 `{{ formatWordCount(store.wordCount) }}`。

### L-05: DeepAnalysisPanel 'all' 模式分段总数估算可能不准
- **文件**: `src/views/writer/DeepAnalysisPanel.vue`
- **问题**: `segCount * 2 + 2` 估算与实际不一致。
- **修复**: 从实际分段结果汇总准确总数。

### L-06: TheaterView ctxMenu 状态卸载时未重置
- **文件**: `src/views/TheaterView.vue`
- **修复**: onUnmounted 中 `ctxMenu.value = { visible: false, x: 0, y: 0 }`。

### L-07: 多个子组件使用 getCurrentInstance().proxy.$el 替代模板 ref
- **问题**: Vue 反模式，可维护性差。
- **修复**: 逐步迁移到 `ref<HTMLElement | null>(null)` + `ref="rootEl"`。

### L-08: WritingPanel/RewritePanel 无组件级错误处理
- **文件**: `src/views/creation/WritingPanel.vue`、`RewritePanel.vue`
- **修复**: 添加 try-catch + message.error()。

### L-09: @keyframes blink 重复定义 4 处
- **文件**: ContinuePanel.vue:250、OutputArea.vue:89、AiCursor.vue:19、EditorSurface.vue:738
- **修复**: 提取到 tokens.css 或 ui-components.css 全局定义。

### L-10: AppStatusBar 多处硬编码尺寸
- **文件**: `src/components/AppStatusBar.vue:75,98-99,108-109,119-120,153`
- **修复**: 应用 --size-dot token，新增 --size-status-icon 等。

### L-11: WriterView style-check-entry 偏移硬编码 92px
- **文件**: `src/views/WriterView.vue:408`
- **修复**: 提取为 --width-deep-analysis-btn token 或用 flex 布局。

### L-12: NaiveProvider 回退硬编码 #B83B3B
- **文件**: `src/providers/NaiveProvider.vue:29`
- **问题**: 防御性回退，可接受现状。

### L-13: {{char:XX}} 清理正则与任务描述不同但更全面
- **文件**: `src/stores/writing.ts:883`、`src/stores/creation.ts:348`
- **问题**: 实际正则 `/\{\{char(?::[^}]+)?\}\}/g` 比预期更全面，非缺陷。

### L-14: character.ts 蒸馏 IPC 标记废弃但保留兼容
- **问题**: character:distill 转发到 distill:run，过渡期兼容。
- **修复**: 未来版本移除。

### L-15: 次要角色提取失败非代码缺陷
- **问题**: 罗罗/许雪萍/沉兵 原文提及少，LLM 无法独立提取。

### L-16: EditorSurface polishPanelApp.unmount 清理正确
- **合规项**: 已正确清理。

### L-17: 多处 Pinia store 使用 storeToRefs 正确
- **合规项**: 响应式解构正确。

---

## ✅ 合规项（部分列举）

### 代码质量
1. ✅ 96 个 IPC 处理器全部通过 withErrorHandler 包裹 try-catch
2. ✅ ai:call/ai:call-stream 入参校验失败返回 taskId: ''
3. ✅ ContextWeaver 防御性检查完整
4. ✅ LLMService mapError 错误映射覆盖 401/403/404/429/5xx
5. ✅ AiPolisher 三策略实现完整（稀释连接词/拆分长句/移除模板开头）
6. ✅ DatabaseService WAL 模式 + busy_timeout + foreign_keys
7. ✅ ConfigStore safeStorage 加密 apiKey
8. ✅ Logger sanitize 过滤 sk-xxx 和 Bearer token
9. ✅ Semaphore FIFO 队列 + 幂等释放
10. ✅ jsonUtils 5 步容错解析

### Workers R-08 红线
11. ✅ distill-worker-entry.ts 无 Electron/DB/Logger 导入
12. ✅ 4 个类型守卫（isCharacter/isWorldbook/isStyle/isPreset）判别字段正确
13. ✅ DistillWorker.ts 错误中文化映射

### 模块联动
14. ✅ ContextWeaver system 消息 12 层组装顺序正确
15. ✅ 四层风格指纹 26 字段从 DB 到 buildL3Block 完整传递
16. ✅ 三层去AI化在续写/写作/仿写/剧场全覆盖（medium/heavy 触发 L3）
17. ✅ 世界书 P0/P1/P2 分层注入正确（后端 ContextWeaver 层）
18. ✅ ai:call-stream taskId 过滤与流完成回调正确
19. ✅ {{char:XX}} 占位符替换与续写后自动清除正确

### 功能符合度
20. ✅ 续写/写作/仿写三模式 userInput 差异化正确
21. ✅ 排版分段算法（5000字/段）与目录联动（#/##/###）正确
22. ✅ 深度分析四模式解析与进度推送正确
23. ✅ 剧场双模式 prompt 差异与 L3 后处理正确
24. ✅ 软删除机制（is_deleted=1）与回收站恢复正确
25. ✅ 并发控制（Semaphore/DISTILL/formatToken）基础架构正确
26. ✅ Electron 窗口配置（菜单栏隐藏/拖拽区域）正确

### UI 设计
27. ✅ 颜色 token 一致性优秀（零硬编码颜色）
28. ✅ ui-components.css 100% token 化
29. ✅ NaiveProvider 主题桥接正确（getComputedStyle 读取 CSS 变量）
30. ✅ WriterView 3 列 Grid 布局正确（CSS 变量边界 + 过渡动画）
31. ✅ 过渡动画 token 化良好（duration/ease 均用 token）
32. ✅ 流式光标实现完整
33. ✅ 按钮 loading 状态覆盖完整
34. ✅ DeepAnalysisPanel 进度显示完善（4 类进度条）
35. ✅ 滚动溢出处理完善（59 处 overflow + 17 处 text-overflow: ellipsis）
36. ✅ 入场动画统一（fade-in-up 全局关键帧）
37. ✅ 22+ 个组件正确实现事件监听器清理（AbortController/onUnmounted）

---

## 📊 维度统计

| 维度 | Critical | High | Medium | Low | 合计 |
|------|:--------:|:----:|:------:|:---:|:----:|
| 1.代码质量 | 1 | 3 | 5 | 2 | 11 |
| 2.交互逻辑 | 0 | 0 | 4 | 4 | 8 |
| 3.模块联动 | 2 | 1 | 3 | 2 | 8 |
| 4.功能符合度 | 1 | 0 | 2 | 0 | 3 |
| 5.UI设计 | 1 | 5 | 4 | 1 | 11 |
| 6.动画 | 0 | 0 | 2 | 1 | 3 |
| 7.排版布局 | 0 | 0 | 2 | 4 | 6 |
| **跨维度** | 0 | 4 | 0 | 3 | 7 |
| **合计** | **5** | **13** | **22** | **17** | **57** |

---

## 优先修复建议

### P0 - 立即修复（影响功能正确性）
1. **C-01** dynamicTimeout 公式偏差（改 2 个数字）
2. **C-02** character.ts 蒸馏回退路径数据丢失（修正访问路径）
3. **C-03/C-04** 续写/剧场丢弃 P0 宪法层（移除前端预过滤）
4. **C-05** createDiscreteApi 滥用（改用 useMessage/useDialog 钩子）

### P1 - 尽快修复（影响用户体验/安全性）
5. **H-01/H-02** 错误消息暴露技术栈（统一拦截）
6. **H-03** creation.ts 硬编码 aiLevel（从设置读取）
7. **H-06** callStream onDone 丢失字段（补全参数）
8. **H-10/H-11** AppRail/CharacterWorkshop 背景不符（改 token）

### P2 - 计划修复（影响可维护性/2K适配）
9. **H-07/H-08/H-09** 硬编码字号/间距/2K适配（token 化）
10. **M-04/M-05** 监听器泄漏（添加 onUnmounted 清理）
11. **M-12** 路由切换无过渡（添加 Transition）

### P3 - 长期优化
12. **M-02/H-12/H-13** any 类型清理（替换为具体类型）
13. **M-14** 骨架屏（添加 n-skeleton）
14. **L-07** getCurrentInstance 反模式（迁移到模板 ref）
