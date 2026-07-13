# 深度分析工作流端到端审核计划 Spec

## Why

本次会话在"镜子精选文本"深度分析测试中连续发现 5 个 bug：超时不一致（DistillWorker 硬编码 15s vs Worker entry 45s）、蒸馏 Prompt 未要求输出 P0/P1/P2 三层字段、deep:evaluate 依赖 CDP 子进程失效、style 模式进度条倒退、executeDistill 未覆盖 apiConfig.timeout 默认值泄漏。

这些 bug 的共性是**跨层一致性缺失**：Prompt 契约与 TypeScript 接口与 DB schema 不对齐；主进程超时与 Worker 超时与 LLMService fetch 超时不协调；前端数据结构与后端返回结构不匹配。单点修复只能扑灭眼前火情，无法阻止同类问题在未审核的链路节点再次出现。

本计划对深度分析工作流（从用户点击"开始深度分析"到评估报告展示的完整链路）执行系统性端到端审核，按"静态契约 → 跨层超时 → 注入逻辑 → 前缀覆盖 → 评估闭环 → Worker 生命周期 → UI 状态"七个维度逐节点验证，发现并修复所有跨层一致性问题。

## What Changes

- 执行深度分析工作流静态契约审核：核对角色卡 Prompt 14 字段、世界书 Prompt 11 字段、风格指纹三层结构 与 TypeScript 接口 (`CharacterCard`/`WorldbookEntry`/`StyleFingerprint`/`StyleDistillResult`) 与 DB schema (`characters`/`worldbook_entries`/`style_roles` 表列) 三者完全对齐
- 执行跨层超时与并发一致性审核：核对 LLMService fetch 超时、DistillWorker 主进程 Promise.race 超时、Worker entry requestLlm 超时、对话补全超时四层是否协调一致，无硬编码、无默认值泄漏
- 执行 ContextWeaver 三层注入端到端审核：验证 P0(宪法层)/P1(场景层)/P2(关系层) 注入条件、注入位置、前缀格式、裁决链 (P0 > P2 > P1) 是否真正生效
- 执行前缀注入全覆盖审核：确认所有 LLM 调用路径（蒸馏/对话补全/续写/仿写/剧场/写作建议/评估）均经过 `LLMService.callLLM` 统一入口，无绕过路径
- 执行评估系统完整性审核：核对黄金标准 JSON 字段与蒸馏 Prompt 输出契约与 EvaluateService 字段定义三者对齐，阈值合理
- 执行 Worker 生命周期与错误处理审核：核对 DistillWorker 创建/销毁、activeDistillWorkers 管理、错误传播链、取消机制
- 执行 UI 状态管理审核：核对进度条数据源、暂停/停止/取消语义、Vue reactive 对象 IPC 序列化
- 修复审核中发现的所有问题

## Impact

- Affected specs: audit-deep-analysis-speed-quality-progress, upgrade-worldbook-three-tier-memory, upgrade-distillation-to-deep-creative-assets, audit-40k-text-parsing-resilience
- Affected code:
  - `electron-main/prompts/deep-character-extract.ts` / `deep-worldbuilding-extract.ts` / `deep-style-extract.ts` — Prompt 契约
  - `electron-main/types/index.ts` — TypeScript 接口定义
  - `electron-main/main.ts` — executeDistill, worldbookEntryToRow, characterCardToRow, IPC handlers
  - `electron-main/workers/DistillWorker.ts` — 主进程 Worker 管理
  - `electron-main/workers/distill-worker-entry.ts` — Worker entry 逻辑
  - `electron-main/services/LLMService.ts` — LLM 调用入口与前缀注入
  - `electron-main/services/ContextWeaver.ts` — 三层注入逻辑
  - `electron-main/services/EvaluateService.ts` — 评估服务
  - `electron-main/db/migrations/*.sql` — DB schema
  - `electron-main/preload.ts` / `preload.cjs` — IPC 桥接
  - `src/views/writer/DeepAnalysisPanel.vue` — 前端面板
  - `src/stores/writing.ts` / `settings.ts` / `worldbook.ts` — 状态管理
  - `UI/mirror_golden_standard.json` — 黄金标准

## ADDED Requirements

### Requirement: 静态契约三方对齐
深度分析的每个数据对象（角色卡、世界书条目、风格指纹）在 Prompt 输出契约、TypeScript 接口、DB schema 三方必须字段名一致、类型一致、必填/可选一致。

#### Scenario: 角色卡字段对齐
- **WHEN** 审核 `deep-character-extract.ts` Prompt 要求的 14 字段
- **THEN** `CharacterCard` 接口包含全部 14 字段且类型匹配
- **AND** `characters` 表及 `character_fields` 表的列覆盖全部 14 字段
- **AND** `characterCardToRow` / `normalizeChar` 函数正确映射全部 14 字段

#### Scenario: 世界书三层字段对齐
- **WHEN** 审核 `deep-worldbuilding-extract.ts` Prompt 要求的 11 字段（含 priority/injectPos/sceneTag/typicalBehavior）
- **THEN** `WorldbookEntry` 接口包含全部 11 字段
- **AND** `worldbook_entries` 表列覆盖全部 11 字段（含 scene_tag/trigger_behaviors/typical_behavior）
- **AND** `worldbookEntryToRow` / `worldbookRowToEntry` 正确映射

#### Scenario: 风格指纹三层对齐
- **WHEN** 审核 `deep-style-extract.ts` Prompt 要求的三层结构
- **THEN** `StyleFingerprint` + `StructuralStyle` + `AuthorFingerprint` 接口覆盖
- **AND** `style_roles` 表的 style_fingerprint_json/structural_style_json/author_fingerprint_json 列存在
- **AND** 蒸馏结果导入时三层完整保存

### Requirement: 跨层超时协调一致
深度分析中所有涉及 LLM 调用的超时（LLMService fetch、DistillWorker 主进程、Worker entry、对话补全）必须动态关联，无硬编码、无默认值泄漏。

#### Scenario: 四层超时一致
- **WHEN** 本地模型模式下执行深度分析
- **THEN** LLMService fetch 超时 ≥ 120s
- **AND** DistillWorker 对话补全超时 = 45s（本地）/ 15s（云端）
- **AND** Worker entry requestLlm 超时 ≥ 120s
- **AND** 对话补全 Worker entry 超时 = 45s（本地）/ 15s（云端）
- **AND** 四层超时无任一层先于其他层不合理超时

### Requirement: ContextWeaver 三层注入端到端生效
P0 宪法层、P1 场景层、P2 关系层的三层注入逻辑必须在实际续写中真正触发，裁决链 P0 > P2 > P1 生效。

#### Scenario: P0 注入
- **WHEN** worldbook_entries 中存在 priority='p0' 且 injectPos='system' 的条目
- **THEN** ContextWeaver 在 system 消息中以 `【P0 宪法·{title}】` 前缀注入
- **AND** 注入内容包含 typicalBehavior 字段
- **AND** 每轮续写都强制携带（不依赖触发词）

#### Scenario: P1 场景触发
- **WHEN** worldbook_entries 中存在 priority='p1' 且 sceneTag 匹配当前场景
- **THEN** ContextWeaver 在 user 消息中以 `【P1 场景·{sceneTag}】` 前缀注入
- **AND** 注入内容包含 triggerBehaviors 列表

#### Scenario: P2 关系检索
- **WHEN** 当前场景中有两个角色同时在场
- **AND** worldbook_relations 表存在该角色对的记录
- **THEN** ContextWeaver 在 user 消息中以 `【P2 关系·{A}↔{B}】` 前缀注入
- **AND** 注入内容包含 public_pattern + private_pattern + inertia_action

#### Scenario: 裁决链
- **WHEN** P0 与 P1 内容冲突
- **THEN** ContextWeaver 附加 `【P0 裁决】` 提示，P0 优先
- **WHEN** P2 与 P1 内容冲突
- **THEN** ContextWeaver 附加 `【P2 裁决】` 提示，P2 优先

### Requirement: 前缀注入全覆盖
所有 LLM 调用路径必须经过 `LLMService.callLLM` 统一入口注入 customSystemPrefix，无绕过路径。

#### Scenario: 无绕过路径
- **WHEN** 审核全部 LLM 调用点（蒸馏/对话补全/续写/仿写/剧场/写作建议/评估）
- **THEN** 每个调用点均通过 `getLLMService().callLLM()` 或等价入口
- **AND** 不存在直接 `fetch` 调用 LLM API 的代码

### Requirement: 评估系统契约对齐
黄金标准 JSON 字段、蒸馏 Prompt 输出契约、EvaluateService 字段定义三者必须完全对齐。

#### Scenario: 评估字段一致
- **WHEN** EvaluateService 评估角色卡
- **THEN** CHARACTER_FIELDS 常量与 Prompt 要求的 14 字段一致
- **AND** WORLDBOOK_FIELDS 常量与 Prompt 要求的 11 字段一致
- **AND** STYLE_FIELDS 常量与 Prompt 要求的 8 字段一致
- **AND** 黄金标准 JSON 包含全部字段

### Requirement: Worker 生命周期健壮
DistillWorker 的创建、销毁、错误传播、取消机制必须完整，无资源泄漏。

#### Scenario: 错误传播
- **WHEN** Worker entry 抛出异常
- **THEN** DistillWorker 捕获并转发到主进程
- **AND** 主进程转发到前端
- **AND** 前端显示中文错误提示
- **AND** activeDistillWorkers 中移除该 Worker

#### Scenario: 取消机制
- **WHEN** 用户点击"取消"
- **THEN** distill:cancel IPC 触发
- **AND** 所有活跃 Worker 被 terminate
- **AND** pendingTimers 被清理
- **AND** 前端状态重置

### Requirement: UI 状态准确反映后端
进度条、状态按钮、结果展示的数据源必须与后端实际状态一致。

#### Scenario: 进度条无倒退
- **WHEN** 任意模式下深度分析执行中
- **THEN** 进度条 total 值在分析过程中保持不变
- **AND** current 单调递增

#### Scenario: Vue 对象序列化
- **WHEN** 前端通过 IPC 传递 reactive 对象到后端
- **THEN** 对象先经 `JSON.parse(JSON.stringify())` 或 deepCopy 转为纯对象

## MODIFIED Requirements

### Requirement: 深度分析工作流
深度分析工作流在镜子精选文本（3789 字单段）上执行时，必须无超时、无字段丢失、无进度异常、无评估失效，端到端产出符合黄金标准的角色卡/世界书/风格指纹。
