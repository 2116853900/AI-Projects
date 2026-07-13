# SillyNovel 全面逻辑一致性深度审核 Spec

## Why
上一轮 `audit-prompt-design-logic-consistency` 审核揭示了三类核心问题——设计约束偏离、类型安全保障不足、技术债务累积。这些问题不仅存在于 Prompt 相关代码，可能遍布整个代码库，尤其影响最近实现的三个功能（理念传递指导层、深度分析字数限制、指令优先级裁决框架）。本次审核旨在从五个维度对软件进行全面、深入的逻辑一致性审核，覆盖所有潜在的同类型风险，确保设计约束、类型安全、逻辑一致性、代码健康度、文档同步度全面达标。

## What Changes
- 对 5 个维度执行深度审核并修复发现的问题：
  - **规则符合度**（P0）：裁决框架四级优先级、叙事约束五字段、理念传递指导注入条件、深度分析字数限制、P0/P1/P2 世界书注入优先级
  - **边界清晰度**（P1）：IPC 数据传递类型安全、Worker 消息类型守卫、Pinia Store 类型安全、ContextWeaver 数据输入类型、深度分析提取结果解析与存储链路
  - **逻辑一致性**（P0）：流式与非流式 LLM 调用路径、续写/仿写/分支生成路径、蒸馏/深度分析/对话补全路径、JSON 解析容错逻辑、数据库写入读取映射逻辑
  - **代码健康度**（P1）：死代码清理、过时逻辑标记、错误处理一致性、默认值与回退逻辑、日志级别与内容
  - **文档同步度**（P2）：约束文档与实现一致性
- 修复所有 P0/P1 级发现的问题
- 更新 project_memory 约束文档以反映实现现状

## Impact
- Affected specs: `audit-prompt-design-logic-consistency`（前置审核，本次扩展其范围至全代码库）, `task-21-constraint-doc-sync`（Task 21 约束文档与实现一致性审核：修复 L3 触发参数 humanityLevel→aiLevel、ContextWeaverOutput 增加 metadata 字段、LLM 调用 ContextWeaver 约束澄清 distill 豁免、新增 emotionalResonance/parseStyleJson narrativeConstraint 修复/IPC 类型安全/Store 类型安全/aiLevel vs humanityLevel 参数区分等约束条款）
- Affected code:
  - `electron-main/services/ContextWeaver.ts`（裁决框架、理念传递、消息构建）
  - `electron-main/services/LLMService.ts`（流式/非流式调用、customSystemPrefix）
  - `electron-main/main.ts`（IPC handler、ai:call/ai:call-stream）
  - `electron-main/workers/distill-worker-entry.ts`（类型守卫、JSON 解析）
  - `electron-main/prompts/deep-*.ts`（深度提取 Prompt、字数限制）
  - `electron-main/db/`（数据库 schema、读写映射）
  - `src/stores/`（Pinia Store 类型安全）
  - `src/types/`（类型定义）
  - `electron/preload.ts`（IPC 边界类型）
  - `~/.trae-cn/memory/.../project_memory.md`（约束文档）

## ADDED Requirements

### Requirement: 规则符合度审核
系统 SHALL 审核以下设计约束在所有代码路径中的符合度：
1. 裁决框架四级优先级（L1>L2>L3>L4）在所有 ContextWeaver 注入路径中生效，包括流式/非流式、续写/仿写/分支/剧场
2. 叙事约束指纹五个字段（narrativeTemperature/sentenceRhythm/endingRule/technicalMode/emotionalResonance）从 DB 到 Prompt 的完整传递链路无丢失
3. 理念传递指导层注入条件正确（仅当 styleRole 存在 guidanceConcepts/guidanceScenes 等字段时注入）
4. 深度分析字数限制在三个深度提取 Prompt 中统一应用（【分析深度要求】指令、上限不设说明）
5. P0/P1/P2 世界书条目注入优先级正确（P0 系统级→system，P1 角色关联→user，P2 关系网络→user）

#### Scenario: 裁决框架在所有路径生效
- **WHEN** 审核续写/仿写/分支/剧场四条 LLM 调用路径
- **THEN** 每条路径都经过 ContextWeaver.weaveContext
- **AND** shouldInjectArbitrationFramework 判断条件一致
- **AND** 注入顺序为 PREAMBLE → L1 → L2_HEADER → L2 → L3_HEADER → L3 → L4_EPILOGUE

#### Scenario: 叙事约束五字段完整传递
- **WHEN** 审核从 style_roles 表 → styleRowToCard → IPC → Store → ContextWeaver → Prompt 的链路
- **THEN** 五个字段在每一环无丢失、无类型错误
- **AND** 空值/默认值场景有合理回退

#### Scenario: 理念传递指导注入条件正确
- **WHEN** 审核 buildGuidanceLayer 函数
- **THEN** 仅当 styleRole 存在 guidanceConcepts/guidanceScenes 等字段时注入
- **AND** 空值场景不注入

#### Scenario: 深度分析字数限制统一
- **WHEN** 审核三个深度提取 Prompt 文件
- **THEN** 都包含【分析深度要求】指令块
- **AND** 都包含"上限不设"说明
- **AND** 标题格式统一为【】而非 #

#### Scenario: 世界书注入优先级正确
- **WHEN** 审核 ContextWeaver 的世界书注入逻辑
- **THEN** P0 系统级条目注入到 system 消息
- **AND** P1 角色关联条目注入到 user 消息
- **AND** P2 关系网络条目注入到 user 消息

### Requirement: 边界清晰度审核
系统 SHALL 审核以下类型安全边界：
1. IPC 数据传递类型安全（preload 暴露的 API 与 main.ts handler 参数/返回值类型一致）
2. Worker 消息类型守卫（distill-worker-entry.ts 的 DistillResult 区分使用类型守卫）
3. Pinia Store 类型安全（state/getters/actions 类型定义完整）
4. ContextWeaver 数据输入类型（WeaveContext 接口字段与实际传入数据匹配）
5. 深度分析提取结果解析与存储链路（LLM JSON 响应 → parseXxxJson → DB INSERT 字段映射）

#### Scenario: IPC 类型边界清晰
- **WHEN** 审核 preload.ts 暴露的 API 与 main.ts 的 ipcMain.handle
- **THEN** 参数类型和返回值类型双向匹配
- **AND** 无 any 类型逃逸

#### Scenario: Worker 类型守卫完备
- **WHEN** 审核 distill-worker-entry.ts 及其消费方
- **THEN** DistillResult 通过类型守卫区分
- **AND** 主进程消费时使用 isCharacterResult/isWorldbookResult/isStyleResult

#### Scenario: 深度分析解析存储链路类型安全
- **WHEN** 审核 LLM JSON 响应 → parseXxxJson → DB INSERT 的字段映射
- **THEN** 字段名、类型、嵌套结构一致
- **AND** 可选字段有默认值处理

### Requirement: 逻辑一致性审核
系统 SHALL 审核以下逻辑路径的一致性：
1. 流式与非流式 LLM 调用路径（ai:call vs ai:call-stream）在 ContextWeaver 调用、L3 后处理、错误处理上一致
2. 续写/仿写/分支生成路径在消息构建、LLM 调用、结果处理上一致
3. 蒸馏/深度分析/对话补全路径在 Worker 调用、JSON 解析、结果存储上一致
4. JSON 解析容错逻辑（parseCharacterJson/parseWorldbookJson/parseStyleJson）重试策略一致
5. 数据库写入读取映射逻辑（INSERT 字段 ↔ SELECT 字段 ↔ Row 转换函数）一致

#### Scenario: 流式与非流式路径一致
- **WHEN** 对比 ai:call 和 ai:call-stream 两个 handler
- **THEN** 两者都调用 ContextWeaver.weaveContext
- **AND** 两者都按 aiLevel 条件调用 AiPolisher
- **AND** 两者错误处理格式一致

#### Scenario: 续写仿写分支路径一致
- **WHEN** 对比续写/仿写/分支三条路径
- **THEN** 消息构建逻辑一致
- **AND** LLM 调用方式一致
- **AND** 结果处理一致

#### Scenario: JSON 解析容错一致
- **WHEN** 对比三个 parseXxxJson 函数
- **THEN** 重试策略一致（3 次重试）
- **AND** 都使用 extractCompleteJsonObjects 作为最终容错
- **AND** 错误日志格式一致

#### Scenario: 数据库读写映射一致
- **WHEN** 审核 characters/worldbook_entries/style_roles/chat_messages 四张表
- **THEN** INSERT 字段 ↔ SELECT 字段 ↔ Row 转换函数映射一致
- **AND** 无字段丢失、无类型不匹配

### Requirement: 代码健康度审核
系统 SHALL 审核以下代码健康度指标：
1. 死代码清理（无不可达代码、无未使用的导入/变量/函数、无恒真/恒假条件分支）
2. 过时逻辑标记（废弃的 IPC/函数有明确 @deprecated 标记，过渡期兼容逻辑有清晰注释）
3. 错误处理一致性（try-catch 覆盖、错误返回格式统一）
4. 默认值与回退逻辑（所有可选字段有合理默认值、降级路径明确）
5. 日志级别与内容（error/warn/info 使用恰当、日志含上下文信息、无敏感信息泄露）

#### Scenario: 无死代码
- **WHEN** 审核 ContextWeaver/LLMService/main.ts/workers
- **THEN** 无不可达代码块
- **AND** 无未使用的常量/导入
- **AND** 无恒真/恒假条件分支

#### Scenario: 错误处理一致
- **WHEN** 审核 IPC handler 和 Worker
- **THEN** 所有 IPC handler 有 try-catch 覆盖
- **AND** 错误返回格式统一（{success: false, error: string}）

#### Scenario: 默认值与回退合理
- **WHEN** 审核可选字段和降级路径
- **THEN** 所有可选字段有合理默认值
- **AND** ConfigStore 未初始化等场景有 try-catch 降级

### Requirement: 文档同步度审核
系统 SHALL 审核 project_memory 约束文档与代码实现的一致性：
1. 约束 1（消息构建顺序）与 ContextWeaver.weaveContext 实现一致
2. 约束 14（character:distill IPC）与 main.ts 实现一致
3. 所有约束条款都有对应代码实现
4. 代码中的关键设计决策都记录在约束文档中

#### Scenario: 约束文档与实现同步
- **WHEN** 逐条审核 project_memory 的约束条款
- **THEN** 每条约束都能在代码中找到对应实现
- **AND** 代码中的关键设计决策都记录在约束文档中

## MODIFIED Requirements
无

## REMOVED Requirements
无
