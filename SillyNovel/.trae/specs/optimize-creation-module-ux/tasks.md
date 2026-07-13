# Tasks

## 阶段一：类型定义与 ContextWeaver 适配（后端基础）

- [x] Task 1: 扩展 TempCreationInstructions 接口和 ContextWeaver 适配
  - [ ] SubTask 1.1: 在 `electron-main/types/index.ts` 修改 TempCreationInstructions 接口：characterIntentions 类型从 `Record<string, string>` 改为 `Record<string, { enabled: boolean, intention: string }>`；新增 `characterRelationPairs?: Array<{ charA: string, charB: string, dynamic: string }>` 字段；删除 `characterRelationDynamic?: string` 字段
  - [ ] SubTask 1.2: 修改 `electron-main/services/ContextWeaver.ts` 的 buildTempInstructions 函数：适配新的 characterIntentions 结构（仅注入 enabled=true 且 intention 非空的角色）；适配 characterRelationPairs（注入格式"角色A ↔ 角色B：关系方向"）
  - [ ] SubTask 1.3: 同步 `src/types/electron.d.ts` 类型声明
  - [ ] SubTask 1.4: 修改 `src/stores/creation.ts` 的 buildWeaverInput：适配新的 characterIntentions 和 characterRelationPairs 结构

## 阶段二：创作 Store 扩展（核心逻辑）

- [x] Task 2: 扩展 creation store 支持冲突检测、预设、快照、评估、微调
  - [ ] SubTask 2.1: 修改 DEFAULT_CONTROL_ITEMS：characterIntentions 改为 `{} as Record<string, { enabled: boolean, intention: string }>`；新增 `characterRelationPairs: [] as Array<{ charA: string, charB: string, dynamic: string }>`；删除 characterRelationDynamic 字段
  - [ ] SubTask 2.2: 新增 `conflicts` computed 属性和 `detectConflicts()` 函数：实现 3 条冲突规则（对话比例=10+剧情走向=场景描写/环境渲染、情节转折强度≥8+情绪基调=舒缓、信息释放密度=0+剧情走向=情节推进）
  - [ ] SubTask 2.3: 新增 `PRESETS` 常量（5 个预设方案）和 `applyPreset(name: string)` action：应用预设时设置相关控制项值，不覆盖自由创作指令和禁止元素列表
  - [ ] SubTask 2.4: 新增 `configSnapshots` 栈（最多 10 个）和 `pushSnapshot()` / `popSnapshot()` 函数：pushSnapshot 在 generate* action 调用前执行；popSnapshot 供编辑器撤销时调用
  - [ ] SubTask 2.5: 新增 `generatedWordCount` ref（实时字数统计）：在 streamToEditor 的 onChunk 回调中累计字数；生成完成或取消时清零
  - [ ] SubTask 2.6: 新增 `cancelGeneration()` action：调用 `window.silly.ai.cancel(taskId)` 终止生成，恢复编辑器到生成前状态（保存 preGenerationContent），重置 isGenerating
  - [ ] SubTask 2.7: 新增 `evaluationResult` ref 和 `evaluateResult(rating: 'satisfied' | 'neutral' | 'unsatisfied')` action：点击"不满意"时基于启发式规则生成优化建议
  - [ ] SubTask 2.8: 新增 `refineResult(instruction: string)` action：构建微调 ContextWeaverInput（creationMode='rewrite'，userInput 为当前编辑器末尾内容 + 微调指令），调用 ai.callStream 追加局部修改
  - [ ] SubTask 2.9: streamToEditor 保存生成前 editorContent 快照（preGenerationContent），供取消时恢复
  - [ ] SubTask 2.10: 三个 generate* action 调用前执行 pushSnapshot()；isControlModified 适配新的 characterIntentions 结构（判断 enabled 且 intention 非空的条目数>0）

## 阶段三：ControlPanel UI 扩展

- [ ] Task 3: ControlPanel 新增冲突提示、预设选择器、角色意图卡片化、关系动态列表化
  - [ ] SubTask 3.1: 面板顶部新增冲突提示条（v-if="store.conflicts.length > 0"），显示冲突数量和简述；新增"冲突检测"按钮（点击展开完整冲突列表）
  - [ ] SubTask 3.2: 基础配置区上方新增预设选择器（n-select，选项为 5 个预设），选择后调用 store.applyPreset
  - [ ] SubTask 3.3: 角色行为意图区域改为独立卡片组：每个角色一张卡片，包含角色名、n-switch（启用开关）、n-input（意图输入框，开关关闭时禁用）；getCharIntention/setCharIntention 适配新结构
  - [ ] SubTask 3.4: 角色关系动态从单一 n-select 改为动态列表：每行两个 n-select（选择角色 A 和 B）+ 一个 n-select（关系方向）+ 删除按钮；底部"添加关系"按钮；数据绑定到 store.controlItems.characterRelationPairs
  - [ ] SubTask 3.5: 冲突项添加警告样式（CSS class `conflict-warning`，使用 --accent-amber 或 --status-warning 变量）
  - [ ] SubTask 3.6: 2K 分辨率字体大小调整适配新增组件

## 阶段四：模式面板扩展（生成反馈与评估）

- [x] Task 4: 三个模式面板新增字数统计、取消按钮、评估条、微调入口
  - [ ] SubTask 4.1: 三个模式面板在生成按钮旁新增"取消"按钮（v-if="store.isGenerating"，点击调用 store.cancelGeneration）
  - [ ] SubTask 4.2: 三个模式面板在生成中显示字数统计（v-if="store.isGenerating"，显示"正在生成…（已生成 {{ store.generatedWordCount }} 字）"）
  - [ ] SubTask 4.3: 三个模式面板在生成完成后（非生成中且最近有生成）显示评估条：三个按钮（满意/一般/不满意），点击调用 store.evaluateResult
  - [ ] SubTask 4.4: 评估条下方显示优化建议（v-if="store.evaluationResult === 'unsatisfied'"，显示 store.evaluationSuggestion）
  - [ ] SubTask 4.5: 评估条下方显示微调入口（n-input + "微调"按钮），点击调用 store.refineResult
  - [ ] SubTask 4.6: 生成中状态样式适配（字数统计用 --text-brand，取消按钮用 --status-error）

## 阶段五：回归验证

- [x] Task 5: 编译与类型检查
  - [ ] SubTask 5.1: vue-tsc (tsconfig.app.json) 零错误
  - [ ] SubTask 5.2: vue-tsc (tsconfig.electron.json) 零错误
  - [ ] SubTask 5.3: check-preload-sync 通过

- [x] Task 6: 功能验证
  - [ ] SubTask 6.1: 控制项冲突检测：设置对话比例=10+剧情走向=场景描写，面板顶部显示冲突提示
  - [ ] SubTask 6.2: 角色行为意图：打开角色 A 启用开关并输入意图，角色 B 保持关闭，仅 A 的意图注入
  - [ ] SubTask 6.3: 角色关系动态：添加 A-B 走向对立关系对，该关系注入 ContextWeaver
  - [ ] SubTask 6.4: 生成过程字数统计：生成中显示"已生成 XXX 字"实时更新
  - [ ] SubTask 6.5: 取消生成：点击取消按钮，编辑器恢复到生成前状态
  - [ ] SubTask 6.6: 预设方案：选择"悬疑氛围渲染"，相关控制项自动调整
  - [ ] SubTask 6.7: 配置快照：生成后撤销编辑器内容，控制项配置回退
  - [ ] SubTask 6.8: 结果评估：生成后点击"不满意"，显示优化建议；输入微调指令点击"微调"，AI 追加局部修改

- [x] Task 7: 打包与启动验证
  - [ ] SubTask 7.1: repack 打包成功零错误
  - [ ] SubTask 7.2: 启动验证通过 — 进程正常启动、创作模块优化功能可正常访问

# Task Dependencies
- Task 1（类型定义与 ContextWeaver 适配）是所有任务的基础，必须最先完成
- Task 2（store 扩展）依赖 Task 1 完成
- Task 3（ControlPanel UI）和 Task 4（模式面板）依赖 Task 2，两者可并行
- Task 5-7（回归验证）依赖 Task 1-4 全部完成
