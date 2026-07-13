# 共性问题模式审核 Spec

## Why
近期连续修复了三个 bug（字号切换不生效、蒸馏角色卡超时、编辑区滚动条不可见），这些 bug 表面上互不相关，但深入分析后发现存在共同的根因模式：第三方库 CSS 覆盖边界处理缺失、超时配置硬编码而非动态计算、交互元素默认状态可发现性差、测试与实现漂移。如果只修复表面 bug 而不排查同类模式，类似问题会反复出现。本次审核旨在系统性排查这三类共性问题模式在全项目的所有实例，并统一修复。

## What Changes
- **第三方库 CSS 覆盖审核**：排查所有使用 scoped style 试图覆盖第三方库（Milkdown/NaiveUI）动态创建 DOM 的场景，确认是否需要 `:deep()` 穿透；排查所有第三方库 CSS 变量（如 nord 主题的 `--text-base`）与项目设计 token 的冲突
- **超时配置审核**：排查全项目所有硬编码超时值（setTimeout/AbortSignal.timeout/config.timeout），确认是否基于任务规模（文本长度/分段数/数据量）动态计算；特别关注 LLM 调用链路（蒸馏/续写/仿写/排版/对话补全）的超时是否足够宽泛
- **交互元素可发现性审核**：排查所有默认隐藏、仅 hover 才显示的交互元素（滚动条/按钮/手柄），确认是否影响用户可发现性；排查所有 `transparent`/`opacity:0` 初始状态
- **测试与实现一致性审核**：排查所有测试用例中硬编码的期望值（如 MAX_HISTORY_ITEMS=20）是否与实现中的实际常量一致；排查测试描述与测试逻辑是否匹配
- **统一修复**：对发现的每一类问题模式，统一应用修复策略，而非逐个 patch

## Impact
- Affected specs: `fix-font-format-deepanalysis-bugs`（字号/排版/深度分析修复）、`competition-level-final-audit`（比赛级审核，其中超时相关检查项需重新审视）
- Affected code:
  - `src/views/writer/EditorSurface.vue`（Milkdown CSS 覆盖，已用 :deep() 修复，需验证是否还有遗漏）
  - `src/views/writer/FontSettingsPopover.vue`（字号设置写入 CSS 变量）
  - `electron-main/main.ts`（WORKER_TIMEOUT_MS 已改为动态，需排查其他超时）
  - `electron-main/utils/dynamicTimeout.ts`（动态超时公式，需评估是否足够宽泛）
  - `electron-main/workers/distill-worker-entry.ts`（requestLlm 超时）
  - `electron-main/workers/DistillWorker.ts`（handleDialogueCompletionRequest 超时）
  - `electron-main/services/LLMService.ts`（DEFAULT_TIMEOUT=180000，AbortSignal.timeout）
  - `src/__tests__/ContextWeaver.test.ts`（minKeep 测试已修复，需排查其他测试）
  - 全项目所有 .vue 文件的 scoped style 块
  - 全项目所有 setTimeout / AbortSignal.timeout / config.timeout 使用点

## ADDED Requirements

### Requirement: 第三方库 CSS 覆盖必须使用 :deep() 穿透
系统 SHALL 确保所有 Vue scoped style 中对第三方库（Milkdown/NaiveUI 等）动态创建 DOM 元素的 CSS 覆盖规则使用 `:deep()` 伪函数穿透 scoped 边界，而非直接使用后代选择器（后者因 `data-v-xxx` 属性不匹配而失效）。

#### Scenario: Milkdown 编辑器字号/字体/行高覆盖
- **WHEN** 用户通过 FontSettingsPopover 调整字号/字体/行高
- **THEN** Milkdown 编辑器内的 `.ProseMirror` 和 `p` 元素实际应用 `--editor-*` CSS 变量值
- **AND** 不被 nord 主题的 `font-size: var(--text-base)` 覆盖

#### Scenario: NaiveUI 组件主题覆盖
- **WHEN** 通过 scoped style 覆盖 NaiveUI 组件内部 DOM 样式
- **THEN** 使用 `:deep()` 穿透到 NaiveUI 动态创建的 DOM 节点
- **AND** 不因 `data-v-xxx` 属性缺失而失效

### Requirement: 超时配置必须基于任务规模动态计算
系统 SHALL 确保所有 LLM 调用链路的超时配置基于任务规模（文本长度/分段数/输出体量）动态计算，而非使用固定硬编码值。动态超时必须足够宽泛，避免因任务规模较大时误判超时导致正常工作被中断。

#### Scenario: 蒸馏任务整体超时
- **WHEN** 用户对长文本（如 3 万字以上）执行深度分析（角色/世界书/风格蒸馏）
- **THEN** 整体超时基于文本长度动态计算（基础 120 秒 + 每 5000 字 60 秒，本地模型翻倍，上限 600 秒）
- **AND** 不因固定 120 秒超时导致长文本蒸馏被误判失败

#### Scenario: 分段 LLM 调用超时
- **WHEN** Worker 对单个文本段调用 LLM
- **THEN** 该段超时基于该段实际长度动态计算（computeDynamicTimeout）
- **AND** 主进程 LLMService 的 AbortSignal.timeout 使用 >= Worker 超时的值

#### Scenario: 续写/仿写/排版 LLM 调用超时
- **WHEN** 用户触发续写/仿写/排版功能
- **THEN** LLM 调用超时基于输入文本长度动态计算
- **AND** 不使用固定 DEFAULT_TIMEOUT 导致长文本生成被中断

### Requirement: 交互元素默认状态必须可发现
系统 SHALL 确保所有可交互元素（滚动条/拖拽手柄/可点击区域）在默认状态下可见或通过视觉线索可发现，不依赖 hover 才显示。滚动条 thumb 必须始终可见（非透明），hover 时可加深颜色作为增强反馈。

#### Scenario: 编辑区滚动条
- **WHEN** 编辑区内容超出视口高度
- **THEN** 滚动条 thumb 始终可见（非透明背景色）
- **AND** hover 时颜色加深作为交互反馈
- **AND** thumb 最小高度保证可拖拽（>= 40px）

#### Scenario: 其他滚动容器
- **WHEN** 任何内容面板内容超出容器
- **THEN** 滚动条遵循统一的可见性规则（始终可见 + hover 加深）

### Requirement: 测试期望值必须与实现常量一致
系统 SHALL 确保所有测试用例中硬编码的期望值与实现代码中的实际常量/配置保持一致。当实现常量变更时，同步更新对应测试。测试描述必须准确反映测试逻辑。

#### Scenario: ContextWeaver token 截断测试
- **WHEN** ContextWeaver 的 minKeep 从 20 改为 10
- **THEN** 对应测试的期望值同步更新为 10
- **AND** 测试描述中的常量名同步更新

#### Scenario: 动态超时测试
- **WHEN** dynamicTimeout 的公式变更
- **THEN** 对应测试的期望值同步更新

## MODIFIED Requirements

### Requirement: 动态超时公式需更宽泛
现有 `computeDynamicTimeout` 公式为 `30000 + Math.floor(textLength / 500) * 10000`（每 500 字 10 秒）。对于长文本蒸馏场景（单段 5000 字），该公式给出 130 秒（云端），但实际 LLM 生成 16384 tokens 可能需要更长时间。需评估是否需要调整系数，特别是 character/worldbuilding 模式（maxTokens=16384）需要比 style 模式（maxTokens=8192）更宽泛的超时。

## REMOVED Requirements
无
