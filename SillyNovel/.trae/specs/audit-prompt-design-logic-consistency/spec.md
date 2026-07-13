# Prompt 设计逻辑一致性审核与修复 Spec

## Why

软件 Prompt 体系在多次功能迭代（裁决框架、理念传递指导、深度分析字数限制等）后，部分实现与 project_memory 中记录的设计约束产生偏离。需要系统性审核 Prompt 相关代码是否符合软件本身的设计逻辑，修复真正的不一致，同步更新过时的约束描述。

## 审核结论概述

本次审核覆盖 14 条 Prompt 相关硬约束，发现：
- **10 条约束合规**（约束 2/3/4/5/6/7/9/10/11/12）
- **1 条严重不一致**（约束 13：类型守卫缺失）
- **3 条中等不一致**（约束 1/8/14，其中约束 1 和 14 属于设计演进需更新约束描述，约束 8 需修复代码）
- **4 条轻微问题**（死代码、parseStyleJson 容错缺失、字段名不匹配、few-shot 数量）

## What Changes

### 代码修复（3 项）

- 修复 `ai:call` 与 `ai:call-stream` 的 AiPolisher 调用方式不一致（`ai:call` 无条件调用，`ai:call-stream` 有条件调用）
- 为 `distill-worker-entry.ts` 补充三种返回类型的 TypeScript 接口和类型守卫函数
- 为 `parseStyleJson` 增加 `extractCompleteJsonObjects` 截断容错重试（与 `parseCharacterJson`/`parseWorldbookJson` 一致）

### 约束同步（2 项）

- 更新约束 1：反映裁决框架引入后的实际 system/user 消息构建顺序
- 更新约束 14：将"废弃 character:distill IPC"调整为"character:distill 标记废弃并转发到 distill:run，过渡期保留"

### 死代码清理（1 项）

- 移除 `ContextWeaver.ts` 中永远不会执行的 Token 二次截断代码块（`MIN_HISTORY_ITEMS === MAX_HISTORY_ITEMS === 20` 导致条件恒为 false）

### 不修改项（2 项，附理由）

- **Prompt 字段名与 types/index.ts 不匹配**：已有 `normalizeDialogueExamples`/`normalizeWorldbookEntries` 归一化函数兜底，运行时无问题。统一字段名涉及 Prompt 重写和归一化函数移除，风险较大且无功能影响，暂不修改。
- **few-shot 示例仅 2 个角色**：约束未规定 few-shot 数量，2 个代表性示例（1 主角 + 1 次要）已足够展示字段格式，无需修改。

## Impact

- Affected code: `electron-main/main.ts`（ai:call L3 调用）、`electron-main/workers/distill-worker-entry.ts`（类型守卫 + parseStyleJson 容错）、`electron-main/services/ContextWeaver.ts`（死代码清理）
- Affected specs: project_memory 约束 1 和 14 需同步更新
- 无 BREAKING CHANGE

## ADDED Requirements

### Requirement: distill-worker-entry.ts 类型守卫

`distill-worker-entry.ts` SHALL 定义三个独立的返回类型接口（CharacterDistillResponse / WorldbookDistillResponse / StyleDistillResponse）和对应的类型守卫函数（isCharacterResult / isWorldbookResult / isStyleResult），用于在主进程消费 DistillResult 时做类型安全区分。

#### Scenario: 类型守卫正确识别返回类型
- **WHEN** Worker 返回 mode='character' 的结果
- **THEN** `isCharacterResult(result)` 返回 true，TypeScript 编译器将 result 窄化为 `CharacterCard[]`

### Requirement: parseStyleJson 截断容错

`parseStyleJson` SHALL 在前两次解析失败后，第三次使用 `extractCompleteJsonObjects` 提取完整 JSON 对象并重组，与 `parseCharacterJson`/`parseWorldbookJson` 的 3 次重试逻辑保持一致。

#### Scenario: 风格指纹 JSON 被 max_tokens 截断
- **WHEN** LLM 返回的风格指纹 JSON 被 max_tokens 截断导致直接解析失败
- **AND** 移除 markdown 和正则提取均失败
- **THEN** 使用 `extractCompleteJsonObjects` 提取完整对象后重组重试
- **AND** 日志记录"已重试 3 次"

## MODIFIED Requirements

### Requirement: ai:call L3 后处理调用方式

`ai:call` handler SHALL 在调用 `aiPolisher.polish` 前检查 `aiLevel === 'medium' || aiLevel === 'heavy'`，与 `ai:call-stream` 保持一致。

#### Scenario: ai:call 在 light 模式下不调用 AiPolisher
- **WHEN** 用户触发非流式 ai:call 且 aiLevel='light'
- **THEN** 不调用 `aiPolisher.polish`（与 ai:call-stream 行为一致）

### Requirement: ContextWeaver 消息构建顺序（约束 1 更新）

ContextWeaver 的消息构建顺序 SHALL 为：
- **system 消息**：全局指令 → L1去AI指令 → 风格角色描述 → customSystemPrefix → 裁决框架声明(PREAMBLE → L1指令块 → L2_HEADER → L2指令块 → L3_HEADER → L3指令块 → L4_EPILOGUE) → 理念传递指导层
- **user 消息**：场景状态 → author_note 世界书 → P2关系网络 → 三层裁决链提示 → 用户输入
- **历史消息**：作为独立 messages 元素在 user 消息之前追加

### Requirement: character:distill IPC 过渡期保留（约束 14 更新）

`character:distill` IPC handler SHALL 标记为废弃，打印警告日志并转发到 `distill:run` 逻辑。过渡期保留以兼容旧前端代码，后续版本应移除。
