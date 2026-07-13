# 理念传递指导层、深度分析字数限制与指令优先级裁决框架 Spec

## Why

当前 SillyNovel 的 ContextWeaver 在构建 system 消息时，各层风格指纹、角色卡、世界书条目按固定顺序拼接，但缺乏一个显式的"指令优先级裁决框架"来告诉 AI 当不同来源的指令发生冲突时如何取舍。同时，深度分析提取 Prompt 中的字数限制规则存在隐含上限暗示，限制了 AI 对复杂对象进行透彻分析的能力。此外，续写过程缺少一个"理念传递指导层"来引导 AI 深化原作者的核心理念而非简单延续情节。

本 spec 一次性实现三个独立功能，使 ContextWeaver 的消息构建从"平铺式注入"升级为"裁决框架包裹的层级注入"，并优化深度分析的字数限制规则。

## What Changes

### 功能一：理念传递指导层（新增）
- 在 ContextWeaver 的 `weaveContext` 函数中新增"理念传递指导"注入层
- 注入位置：第3级指令块（技术性风格指纹+结构性子风格+作者思想指纹）之后、用户输入之前
- 触发条件：当前激活风格卡中存在作者思想指纹，且至少一个字段非空
- 注入内容：固定指导文本 + 动态注入作者思想指纹的核心母题/叙事站立位置/对真相的态度

### 功能二：深度分析字数限制修改（修改）
- 修改三个深度提取 Prompt 文件（`deep-character-extract.ts`、`deep-worldbuilding-extract.ts`、`deep-style-extract.ts`）
- 保留所有字段的字数下限（"不少于XX字""至少X个/组"）
- 删除任何隐含上限或"理想长度"暗示
- 在每个 Prompt 的字段说明之后追加全局【分析深度要求】指令
- 各模块特定字段（对话示例/触发词/附加约束）增加"上限不设"说明

### 功能三：指令优先级裁决框架（新增 + 重构）
- **新增**裁决框架声明文本（固定模板），在 system 消息构建时注入
- **重构** `weaveContext` 的注入顺序，从当前的"平铺式"改为"裁决框架包裹的层级注入"
- **迁移** `customSystemPrefix` 从 `LLMService.ts` 到 `ContextWeaver.ts`（**BREAKING**）
- 新的完整注入顺序：
  1. 全局系统指令（GLOBAL_DIRECTIVE，固定）
  2. L1去AI指令（L1_DIRECTIVES，按 aiLevel）
  3. 风格角色描述（styleRole.description）
  4. 自定义系统前缀（customSystemPrefix，迁移自 LLMService，属于第1级）
  5. 裁决框架声明文本前半部分（到 L1 说明）
  6. 第1级指令块（叙事约束指纹五字段）
  7. 裁决框架 L2 说明
  8. 第2级指令块（角色卡信息 + system 位置世界书条目）
  9. 裁决框架 L3 说明
  10. 第3级指令块（技术性风格指纹 + 结构性子风格 + 作者思想指纹）
  11. 裁决框架 L4 说明 + 最高原则
  12. 理念传递指导（功能一）
  13. 用户输入及其他运行时信息（场景状态 + author_note 世界书 + P2关系 + 裁决提示 + userInput）
- 裁决框架触发条件（任一满足即注入）：叙事约束指纹存在（至少一字段非"不适用"/空）｜技术性/结构性/作者思想指纹存在（至少一字段非空）｜存在激活角色卡｜命中世界书条目｜customSystemPrefix 存在

### 设计决策与假设

1. **L1去AI指令与风格角色描述**：用户未明确提及，假设保留在全局指令之后、裁决框架之前，作为基础指令不纳入裁决框架层级体系。
2. **customSystemPrefix 物理位置**：按用户注入顺序，放在裁决框架声明文本之前单独注入。L1 指令块只包含叙事约束指纹。裁决框架声明文本中 L1 说明保留"包含：叙事约束指纹、用户自定义系统前缀"的描述（告知 AI 两者同属 L1 层级）。
3. **author_note 位置世界书**：保留在 user 消息中不变。仅 system 位置世界书移入 L2 指令块。
4. **不经过 ContextWeaver 的 LLMService 调用**（polishText/generateBranches/formatText/distill）：迁移 customSystemPrefix 后，这些调用将不再注入 customSystemPrefix。这是可接受的行为——这些任务（仿写/分支生成/格式化/蒸馏）不涉及完整续写流程，无需用户自定义前缀。

## Impact

- **Affected code**:
  - `electron-main/services/ContextWeaver.ts` — 核心重构 `weaveContext` 注入顺序，新增裁决框架构建函数、理念传递指导构建函数
  - `electron-main/services/LLMService.ts` — 删除 `customSystemPrefix` 注入逻辑（line 103-109）
  - `electron-main/prompts/deep-character-extract.ts` — 修改字数限制规则，追加全局分析深度要求
  - `electron-main/prompts/deep-worldbuilding-extract.ts` — 同上
  - `electron-main/prompts/deep-style-extract.ts` — 同上
- **Affected capabilities**:
  - 续写流程（continueWriting）— system 消息结构变化
  - 剧场模式（theater.send）— system 消息结构变化
  - 深度分析提取（distill:run）— Prompt 字数限制规则变化
  - 仿写/分支生成/格式化 — 不再注入 customSystemPrefix
- **缓存命中率影响**：注入顺序重构会改变 system 消息字节，导致现有前缀缓存失效（一次性影响，新缓存稳定后恢复）

## ADDED Requirements

### Requirement: 功能一 - 理念传递指导层

ContextWeaver SHALL 在所有指令块注入完成之后、用户输入之前，注入"理念传递指导"层，引导 AI 深化原作者核心理念。

#### Scenario: 作者思想指纹存在时注入指导层
- **WHEN** 当前激活风格卡存在作者思想指纹，且至少一个字段（核心母题/叙事站立位置/留白位置与类型/对真相的态度）非空
- **THEN** 在第3级指令块之后注入【理念传递指导】段落，包含固定指导文本和动态注入的核心设定（核心母题主题词/角色困境/核心冲突/结局模式 + 叙事站立位置距离/情感态度/叙述声音 + 对真相的态度）

#### Scenario: 作者思想指纹为空时跳过
- **WHEN** 作者思想指纹为空或所有字段均为空
- **THEN** 不注入理念传递指导层

#### Scenario: 指导层内容结构
- **THEN** 注入内容包含：标题【理念传递指导】、核心理念说明段落、动态注入的核心设定、三条任务指令（识别理念/深化理念/传递浪漫）、判断标准段落

### Requirement: 功能三 - 指令优先级裁决框架

ContextWeaver SHALL 在构建 system 消息时，在所有具体指令内容之前注入裁决框架声明文本，并按 L1→L2→L3 顺序注入各层级指令块。

#### Scenario: 触发条件满足时注入裁决框架
- **WHEN** 以下任一条件满足：叙事约束指纹存在（至少一字段非"不适用"/空）｜技术性/结构性/作者思想指纹存在（至少一字段非空）｜存在激活角色卡｜命中世界书条目｜customSystemPrefix 存在且启用
- **THEN** 注入裁决框架声明文本（固定模板），各层级指令块按 L1→L2→L3 顺序填充到对应位置

#### Scenario: 触发条件全不满足时不注入
- **WHEN** 以上条件全部不满足（无风格指纹、无角色卡、无世界书命中、无 customSystemPrefix）
- **THEN** 不注入裁决框架声明文本，system 消息仅含 GLOBAL_DIRECTIVE + L1去AI指令 + 风格角色描述

#### Scenario: 第1级指令块填充
- **THEN** L1 指令块由叙事约束指纹五字段组成（描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制），每字段以字段名为小标题后跟字段值，值"不适用"也原样注入。若叙事约束为空，标注"本层级无指令"

#### Scenario: 第2级指令块填充
- **THEN** L2 指令块由角色卡信息（姓名/别名/核心人设/隐藏人设/真实人设/对话示例/思想碎片/反应模式/情境切片/叙事风格备注）和 system 位置世界书条目（标题/内容/层级标记）组成。若无激活角色卡或命中的世界书条目，相应部分标注"本层级无指令"

#### Scenario: 第3级指令块填充
- **THEN** L3 指令块由技术性风格指纹八字段 + 结构性子风格八字段 + 作者思想指纹四字段组成，每字段以字段名为小标题后跟字段值。若当前风格卡未配置这些指纹，标注"本层级无指令"

#### Scenario: 裁决框架声明文本为固定模板
- **THEN** 声明文本内容固定不变，包含：裁决触发条件说明、被覆盖规则处理说明、L1-L4 各层级说明（含包含内容列表）、最高原则。不预设任何具体规则值

### Requirement: 功能二 - 全局分析深度要求指令

三个深度提取 Prompt SHALL 在字段说明之后追加全局【分析深度要求】指令，保留所有字数下限，取消任何隐含上限。

#### Scenario: 角色卡提取 Prompt 修改
- **THEN** 保留所有"≥XX字符"下限；删除任何"建议不超过""控制在XX以内"等上限暗示；在强制要求清单后追加【分析深度要求】全局指令；对话示例字段保留"至少3组"下限并增加"上限不设"说明

#### Scenario: 世界书提取 Prompt 修改
- **THEN** 保留所有下限；追加【分析深度要求】全局指令；触发词字段保留"至少3个"下限并增加"上限不设"说明

#### Scenario: 风格指纹提取 Prompt 修改
- **THEN** 保留所有下限；追加【分析深度要求】全局指令；附加约束字段保留"至少2条"下限并增加"上限不设"说明

## MODIFIED Requirements

### Requirement: ContextWeaver 注入顺序

当前注入顺序（平铺式）：GLOBAL_DIRECTIVE → L1去AI指令 → 风格角色描述 → 技术性风格指纹 → 结构性子风格 → 作者思想指纹 → 叙事约束指纹 → system世界书 → 角色卡 → user消息

**修改为**（裁决框架包裹的层级注入）：
1. GLOBAL_DIRECTIVE（固定）
2. L1去AI指令（按 aiLevel）
3. 风格角色描述（styleRole.description）
4. customSystemPrefix（迁移自 LLMService，属于第1级）
5. 裁决框架声明文本前半部分（到 L1 说明）— 条件注入
6. L1 指令块（叙事约束指纹五字段）
7. 裁决框架 L2 说明
8. L2 指令块（角色卡信息 + system 位置世界书条目）
9. 裁决框架 L3 说明
10. L3 指令块（技术性风格指纹 + 结构性子风格 + 作者思想指纹）
11. 裁决框架 L4 说明 + 最高原则
12. 理念传递指导（功能一）— 条件注入
13. user 消息（场景状态 + author_note 世界书 + P2关系 + 裁决提示 + userInput）

### Requirement: customSystemPrefix 注入位置

**当前**：在 `LLMService.ts` 的 `callLLM` 方法中注入，作为独立 system 消息插入到 messages 数组最前面。对所有 LLMService 调用生效（含续写/剧场/仿写/分支/格式化/蒸馏）。

**修改为**：在 `ContextWeaver.ts` 的 `weaveContext` 函数中注入，作为 system 消息的一部分（在风格角色描述之后、裁决框架声明文本之前）。仅对经过 ContextWeaver 的调用（续写/剧场）生效。

**迁移影响**：polishText/generateBranches/formatText/distill 不再注入 customSystemPrefix。这是可接受的行为差异。

### Requirement: 深度提取 Prompt 字数限制规则

**当前**：字数下限以"≥XX字符""至少X个/组"表述，部分字段存在隐含上限暗示（如"段落平均字数范围，如'80-150字/段'"）。重试机制追加"请确保XX字段满足最低字数要求"。

**修改为**：保留所有字数下限；删除所有隐含上限暗示；追加全局【分析深度要求】指令（以"分析完整透彻"为唯一停止标准）；特定字段增加"上限不设"说明。重试机制保留，同时追加"可以写得更长，直到分析透彻为止"。
