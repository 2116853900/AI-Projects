# Tasks

## 阶段0：自动化扫雷 ✅ 已完成

- [x] Task 0: 自动化扫雷预审查 — 热点地图如下

### Task 0 热点问题地图

**0.1 硬编码颜色（1处可疑）**：
- `NaiveProvider.vue:33` — `'#B83B3B'` 作为 `--bg-brand` 为空时的运行时回退（Low，合理但可评估改用令牌引用）
- `tokens.css` 61行设计令牌定义（合法，非问题）
- `TheaterView.vue:319` — Grep 误报（`#badge` 模板插槽，非颜色）

**0.2 硬编码字号（0处违规）**：仅 tokens.css 中有设计令牌定义（合法），所有 .vue 文件无硬编码字号 ✓

**0.3 硬编码间距（1处）**：
- `StyleLabView.vue:256` — `gap: 12px` 在 h() 渲染函数内联样式（Medium，应使用 --spacer-* 令牌）
- 其他 `1px var(--spacer-*)` 组合是边框宽度（合理）

**0.4 硬编码圆角（3处）**：
- `tokens.css:424` — `border-radius: 3px`（Low，应使用 --radius-* 令牌）
- `InjectChart.vue:59` — `border-radius: 2px 2px 0 0`（Medium）
- `KeywordChips.vue:103` — `border-radius: 2px`（Medium）

**0.5 事件监听器泄漏（0处）**：22 个有 addEventListener 的文件全部有清理机制 ✓

**0.6 定时器泄漏（3处热点）**：
- `src/stores/writing.ts` — 有 setInterval/setTimeout 无 clearInterval/clearTimeout（Store 单例，需检查是否在应用退出时清理）
- `src/stores/worldbook.ts` — 同上
- `src/stores/theater.ts` — 同上

**0.7 Observer 泄漏（0处）**：无 IntersectionObserver/MutationObserver/ResizeObserver 使用 ✓

**0.8 DELETE FROM 语句（13处）**：
- `db.ts:102/116` — character_fields/character_relations 硬删除（表无 is_deleted 列，角色保存时清空重建，需评估是否应添加 is_deleted 列）
- `db.ts:757` — chat_messages 硬删除（表无 is_deleted 列，历史决策）
- `project.ts:166/170/183/193/621/625/638/648/653` — 导入 overwrite 模式硬删除（character_fields/character_relations/worldbook_relations/chat_messages/volumes，表无 is_deleted 列）
- `theater.ts:286` — chat_messages 硬删除（同上）
- 注：character_fields/character_relations/worldbook_relations/chat_messages/volumes 表均无 is_deleted 列；软删除要求仅适用于 characters/worldbook/projects/chapters/style_roles

**0.9 硬编码数值判断（7处，全部合法）**：
- `creation.ts:266-281` — `!== 5` 档位化中间值检查（合法业务逻辑，检测用户是否修改了默认值）
- `ControlsWrapper.vue:352` — 注释编号（误报）
- 无遗留的 `=== 8` 旧值判断 ✓（cohesionDensity 已更新为 5）

**0.10 any 类型使用（热点文件）**：
- 后端：`preload.ts`（15+处）、`db.ts`（20+处 db.query<any>）、`character.ts`、`chapter.ts`、`project.ts`、`distill-deep.ts`、`ai.ts`、`main.ts`、`ipc-utils.ts`
- 前端：`DeepAnalysisPanel.vue`（15+处）、`electron.d.ts`（10+处）、`App.vue`、`CharacterWorkshop.vue`、`WorldbookView.vue`、`TheaterView.vue`、`ContextPanel.vue`、`writing.ts`、`theater.ts`、`SettingsView.vue`、`WriterView.vue`

**0.11 Promise.catch 缺失（3处热点）**：
- `App.vue:503` — `void performSearch(query).then(...)` 无 .catch
- `App.vue:620` — `void window.silly.shortcut.register(...).then(...)` 无 .catch
- `App.vue:760` — `void writingStore.restoreFromSnapshot(snapshot).then(...)` 无 .catch
- `WorldbookView.vue:1020` — `store.saveEntry(entry).then(...)` 需检查
- `DeepAnalysisPanel.vue:1120` — `.then(res => ...)` 需检查

## 阶段1：逐文件静态诊断（12 个并行审查单元）✅ 已完成

- [x] Task 1.1: 后端 IPC 层审查（electron-main/ipc/*.ts）
  - 覆盖文件：project.ts / db.ts / character.ts / worldbook.ts / style.ts / creation.ts / theater.ts / settings.ts / log-trash.ts / distill.ts / helpers.ts / ipc-utils.ts
  - 十大维度全覆盖，重点：维度2(错误处理)、维度3(安全校验)、维度8(IPC契约对齐)、维度9(数据持久化)

- [x] Task 1.2: 后端核心服务审查（electron-main/services/ + ContextWeaver + main.ts）
  - 覆盖文件：ContextWeaver.ts / DatabaseService.ts / ConfigStore.ts / Logger.ts / Semaphore.ts / dynamicTimeout.ts / errorMapping.ts / main.ts / preload.ts
  - 十大维度全覆盖，重点：维度7(提示词工程)、维度0(ContextWeaver消息编排正确性)、维度2(启动catch)

- [x] Task 1.3: 后端 Worker + 迁移脚本审查
  - 覆盖文件：distill-worker-entry.ts / workers/*.ts / migrations/001-013.sql
  - 十大维度全覆盖，重点：维度8(Schema一致性)、维度9(事务完整性)、维度0(蒸馏回退result.result)

- [x] Task 1.4: 前端 Store 层审查（src/stores/*.ts）
  - 覆盖文件：writing.ts / character.ts / worldbook.ts / style.ts / creation.ts / theater.ts / settings.ts
  - 十大维度全覆盖，重点：维度0(数据旅程)、维度1(类型安全)、维度8(Store间依赖)

- [x] Task 1.5: 角色工坊模块审查（src/views/CharacterWorkshop.vue + characters/*.vue）
  - 覆盖文件：CharacterWorkshop.vue / DetailPanel.vue / CharacterToolbar.vue / CharacterCard.vue 等角色相关组件
  - 十大维度全覆盖，重点：维度0(selectedFieldGroups保留id/fieldKey)、维度5(a11y)、维度6(令牌合规)

- [x] Task 1.6: 世界书模块审查（src/views/WorldbookView.vue + worldbook/*.vue）
  - 覆盖文件：WorldbookView.vue / KeywordChips.vue / 世界书相关子组件
  - 十大维度全覆盖，重点：维度0(世界书全量传递)、维度7(P0强制注入)、维度6(令牌合规)

- [x] Task 1.7: 风格实验室模块审查（src/views/StyleLabView.vue + style-lab/*.vue）
  - 覆盖文件：StyleLabView.vue / ControlsWrapper.vue / StyleListWrapper.vue 等风格相关组件
  - 十大维度全覆盖，重点：维度0(四层风格指纹完整传递)、维度6(滑块绑定store)、维度7(风格提示词)

- [x] Task 1.8: 创作模块审查（src/views/CreationView.vue + creation/*.vue）
  - 覆盖文件：CreationView.vue / WritingPanel.vue / ContinuePanel.vue / RewritePanel.vue / ControlPanel.vue / OutputArea.vue
  - 十大维度全覆盖，重点：维度0(6滑块档位提示词注入)、维度0(OutputArea导入)、维度7(创作指令隔离)

- [x] Task 1.9: 写作编辑器模块审查（src/views/WriterView.vue + writer/*.vue）
  - 覆盖文件：WriterView.vue / EditorSurface.vue / FloatingToolbar.vue / BranchPanel.vue / ChapterTree.vue / ContextPanel.vue / DeepAnalysisPanel.vue / EditorTabs.vue / PolishComparePanel.vue / WritingSuggestionsPanel.vue / FontSettingsPopover.vue
  - 十大维度全覆盖，重点：维度0(continueWriting闭环)、维度4(监听器清理)、维度2(崩溃恢复)

- [x] Task 1.10: 交互剧场模块审查（src/views/TheaterView.vue）
  - 覆盖文件：TheaterView.vue 及剧场相关子组件
  - 十大维度全覆盖，重点：维度7(创作指令隔离-剧场禁注入)、维度0(God/Asking模式)

- [x] Task 1.11: 设置与其他模块审查（src/views/SettingsView.vue + App.vue + router + providers）
  - 覆盖文件：SettingsView.vue / App.vue / router/index.ts / providers/NaiveProvider.vue / components/AppRail.vue / components/AppStatusBar.vue
  - 十大维度全覆盖，重点：维度3(配置白名单)、维度5(a11y)、维度4(全局事件清理)

- [x] Task 1.12: 类型定义与工具审查（src/types/ + src/utils/）
  - 覆盖文件：electron.d.ts / 其他类型定义 / utils/errorReport.ts / utils/ 其他工具
  - 十大维度全覆盖，重点：维度1(类型安全)、维度8(IPC三端对齐)

## 阶段2：业务链路追踪（7条核心链路）✅ 已完成

- [x] Task 2.1: 创作续写链路追踪
  - 追踪：ControlPanel滑块 → creationStore.buildWeaverInput → ai:call-stream IPC → ContextWeaver.buildSystem → buildSliderInstruction → LLM → 流式返回 → editorContent
  - 验证：6滑块值(0/2.5/5/7.5/10)全旅程无丢失/错误转换；续写结果追加到编辑器；{{char:XX}}占位符清除

- [x] Task 2.2: 角色生命周期链路追踪
  - 追踪：新建(handleNewCharacter→createCharacter IPC→7默认字段组) → 编辑(selectedFieldGroups保留id/fieldKey) → 保存(UNIQUE约束无冲突) → 注入({{char:XX}}→ContextWeaver展开)
  - 验证：14项深度人格字段全旅程完整；appearanceJson/reactionPattern等深层字段不丢失

- [x] Task 2.3: 世界书注入链路追踪
  - 追踪：worldbookStore.loadEntries(全量) → buildWeaverInput → ContextWeaver → P0强制注入 + 关键词触发
  - 验证：前端无脑传递全部条目（无预过滤）；P0宪法层强制注入不受关键词影响

- [x] Task 2.4: 风格控制链路追踪
  - 追踪：ControlsWrapper滑块 → styleStore → buildL3Block → 四层风格指纹(技术/结构/思想/约束)完整传递
  - 验证：9个StyleFingerprint字段（含emotionalResonance）完整传递；narrativeConstraint不丢失

- [x] Task 2.5: 交互剧场链路追踪
  - 追踪：theaterStore → ai:call → ContextWeaver消息编排
  - 验证：创作指令隔离（剧场模式绝对不包含6滑块提示词块）；God/Asking模式正确

- [x] Task 2.6: 项目导入导出链路追踪
  - 追踪：导出(全表覆盖+事务) → .sillynovel文件 → 导入(creation_draft_json/presets/volumes/characters/worldbook/chapters完整)
  - 验证：导入导出数据同步；updated_at保留原始值；volumes恢复完整

- [x] Task 2.7: 应用生命周期与崩溃恢复链路追踪
  - 追踪：启动(app.whenReady.catch) → 快照(5秒localStorage) → 崩溃检测 → 恢复弹窗 → 正常退出清除标记
  - 验证：崩溃恢复5要素完整（startSnapshot/stopSnapshot/getSnapshot/clearSnapshot/restoreFromSnapshot）

## 阶段3：跨维度交叉验证 ✅ 已完成

- [x] Task 3: 跨维度交叉验证
  - [x] 3.1: 类型定义与数据库字段一致性（electron.d.ts ↔ migrations ↔ INSERT/UPDATE）
  - [x] 3.2: 提示词注入与前端控制项对应关系（6滑块→buildSliderInstruction映射）
  - [x] 3.3: IPC契约三端对齐交叉验证（preload ↔ electron.d.ts ↔ main handler 参数/返回值）
  - [x] 3.4: 软删除一致性全仓扫描（DELETE FROM 零容忍 + 查询过滤 is_deleted=0）
  - [x] 3.5: 历史包袱清单6项交叉验证（character:distill移除/排版AI分段删除/DELETE替换/类型统一/cohesionDensity=5/档位化）

## 阶段4：历史债务复查 ✅ 已完成

- [x] Task 4: 历史债务复查
  - [x] 4.1: 复查 urgent-bugfix-and-full-audit-round 的 31 个 Task 修复是否引入新问题
  - [x] 4.2: 复查 audit-gap-coverage-round 的 14 个 Task 修复是否持续有效
  - [x] 4.3: 复查其他历史审计报告中的 Medium/Low 问题和"暂缓修复"项
  - [x] 4.4: 更新历史遗留问题状态

## 阶段5：汇总去重 + 生成报告 ✅ 已完成

- [x] Task 5: 汇总去重 + 生成 OMNIBUS-AUDIT-REPORT-v4.md
  - [x] 5.1: 合并阶段1+2+3+4所有发现，按文件+行号+问题类型去重
  - [x] 5.2: 按严重度分级（Critical/High/Medium/Low）
  - [x] 5.3: 每个问题条目包含完整16字段
  - [x] 5.4: 生成报告8个章节（执行摘要/Critical清单/High清单/Medium-Low表格/链路健康度/架构整洁度/历史遗留状态/附录）
  - [x] 5.5: 生成覆盖矩阵（文件×维度）
  - [x] 5.6: 签署最终声明

# Task Dependencies

- Task 0（自动化扫雷）必须先完成，产出热点地图指导后续审查
- Task 1.1-1.12（逐文件诊断）可并行执行，依赖 Task 0 的热点地图
- Task 2.1-2.7（链路追踪）可并行执行，依赖 Task 1 的初步发现
- Task 3（交叉验证）依赖 Task 1 + Task 2 完成
- Task 4（历史复查）可与 Task 3 并行
- Task 5（汇总报告）依赖 Task 3 + Task 4 完成
- 审查优先级：同级内按用户故事重要性排序（创作 > 角色 > 世界书 > 风格 > 剧场 > 导入导出）
