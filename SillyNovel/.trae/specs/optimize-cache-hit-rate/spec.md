# 缓存命中率优化 Spec

## Why

SillyNovel 每次 LLM 调用都会重新拼接完整的 messages 数组，但当前拼接顺序和排序规则不稳定，导致 DeepSeek 前缀缓存几乎无法命中。长会话场景下输入 Token 成本高、响应延迟大。将消息结构改造成对前缀缓存友好的形状，可使缓存命中率达到 85% 以上，输入 Token 成本降至约 1/5。

**核心原理**：DeepSeek 前缀缓存依赖请求 messages 数组从开头开始的精确字节匹配。差一个字节缓存即失效。因此优化不是"加速缓存"，而是把消息构造逻辑本身改造成可被缓存的结构。

## What Changes

- **重构 ContextWeaver 消息拼接顺序**：将 messages 数组划分为三区（不可变前缀 / 半稳定区 / 只追加日志），固化排序规则
- **世界书条目排序规则变更**：从 `priority 升序 + updatedAt 降序` 改为 `priority 降序 + title 字母序升序`
- **角色卡排序规则新增**：从"未排序"改为"按 id 字母序升序"
- **system 消息内部顺序调整**：从 `全局指令 → 世界书 → 角色卡 → 风格卡 → L1指令` 改为 `全局指令 → L1指令 → 风格卡指令 → system世界书 → 角色卡`
- **LLMService 增加缓存命中率日志**：解析 API 响应 usage 字段，记录 `prompt_cache_hit_tokens` 和 `prompt_cache_miss_tokens`

## Impact

- Affected specs: 上下文编织（ContextWeaver）、LLM 调用（LLMService）
- Affected code:
  - `electron-main/services/ContextWeaver.ts` — 重构 `weaveContext` 内部拼接逻辑
  - `electron-main/services/LLMService.ts` — 在 `callAPISync` / `callAPIStream` / `callAnthropicAPI` 完成后追加缓存命中率日志

**不涉及**：任何 Vue 组件、Pinia store、CSS 样式、数据库结构、IPC 接口签名。

## ADDED Requirements

### Requirement: 三区消息架构

ContextWeaver 输出的 messages 数组 SHALL 划分为三个逻辑区域：

1. **第一区：不可变前缀** — system 消息，整个会话期间绝对不变
2. **第二区：半稳定区** — system 位置世界书条目 + 角色卡信息，内容变化时变化但排序规则固定
3. **第三区：只追加日志** — 历史 user/assistant 消息 + 当前 user 输入，只追加不修改

#### Scenario: 相同上下文连续调用续写

- **WHEN** 用户在相同项目、相同章节、相同角色配置下连续两次调用续写
- **THEN** 两次产生的 system 消息字节完全一致（可用 `Buffer.from(systemContent).equals()` 验证）

#### Scenario: 新增历史消息后调用续写

- **WHEN** 用户在前一次续写后，再次调用续写（history 新增了一轮 user/assistant）
- **THEN** system 消息保持不变，新的 user 消息追加到数组末尾，之前的所有消息（system + 历史 user/assistant）仍可命中缓存

### Requirement: system 消息拼接顺序固定

system 消息内容 SHALL 按以下顺序固定拼接（每部分之间用 `\n\n` 分隔）：

1. 全局系统指令（`GLOBAL_DIRECTIVE` 常量，固定文本）
2. L1 人性化指令（根据 `aiLevel` 从 `L1_DIRECTIVES` 选择固定文本块，选定后不变）
3. 当前激活风格卡的指令（`styleRole.description`，激活时缓存文本）
4. system 位置世界书条目（排序规则见下）
5. 激活角色卡信息（排序规则见下，格式：`【角色：{name}】{persona}\n对话示例：...\n【叙事风格】{styleNote}`）

#### Scenario: system 消息内容稳定

- **WHEN** 同一会话内多次调用 weaveContext，且世界书条目、角色卡、风格卡、aiLevel 均未变化
- **THEN** 产生的 system 消息内容字节完全一致

### Requirement: 世界书条目稳定排序

世界书条目 SHALL 使用稳定排序，比较逻辑为：
1. 先按 priority 降序（p0 最高在前 → p1 → p2 最低在后）
2. 相同 priority 时按 title 字母序升序（使用 `localeCompare`）

**禁止**使用 `Object.keys()` 或 `for...in` 遍历对象（顺序不保证）。

#### Scenario: 相同条目集排序一致

- **WHEN** 两次调用传入相同的世界书条目集合（顺序可能不同）
- **THEN** 排序后得到的条目序列完全一致

### Requirement: 角色卡稳定排序

激活角色卡 SHALL 按_character.id 字母序升序排列（使用 `localeCompare`）。

#### Scenario: 相同角色集排序一致

- **WHEN** 两次调用传入相同的角色卡集合（顺序可能不同）
- **THEN** 排序后得到的角色卡序列完全一致

### Requirement: user 消息内嵌场景与作者提醒

每条 user 消息内容 SHALL 按以下顺序拼接（每部分之间用 `\n\n` 分隔）：

1. 场景状态（如有）— 格式：`【当前场景】章节：{chapter}，地点：{location}...`
2. author_note 位置世界书条目（排序规则同 system 位置，按 priority 降序 + title 字母序升序）— 格式：`【作者提醒：{title}】{content}`
3. 用户当前输入（已处理 `{{char:XX}}` 占位符）

**注**：历史消息中的 user 消息不再重新拼接场景和 author_note，保持原始内容不变。

#### Scenario: 新轮次 user 消息追加

- **WHEN** 用户在新一轮调用中传入新的 userInput
- **THEN** 新的 user 消息追加到 messages 数组末尾，前序消息不变

### Requirement: 缓存命中率日志

LLMService 在每次 LLM 调用完成后 SHALL 解析 API 响应的 `usage` 字段，记录缓存命中率：

- 字段：`usage.prompt_cache_hit_tokens`（命中 token 数）
- 字段：`usage.prompt_cache_miss_tokens`（未命中 token 数）
- 日志格式：`缓存命中率: {rate}% (命中{hit}/{total} tokens)`
- 日志级别：INFO
- 日志模块：`ai`

#### Scenario: OpenAI 兼容响应含 usage

- **WHEN** LLM API 返回的响应体中包含 `usage.prompt_cache_hit_tokens` 字段
- **THEN** 日志记录缓存命中率

#### Scenario: 响应无 usage 字段

- **WHEN** LLM API 返回的响应体不包含 `usage` 或 `prompt_cache_hit_tokens` 字段
- **THEN** 不记录缓存命中率日志（不报错）

## MODIFIED Requirements

### Requirement: ContextWeaver 消息拼接顺序

**原实现**：
- system 顺序：全局指令 → system世界书 → 角色卡 → 风格卡描述 → L1指令
- 世界书排序：priority 升序 + updatedAt 降序
- 角色卡排序：未排序（按输入顺序）
- user 消息：场景 + author_note世界书 + history + userInput 全部拼接到一条 user 消息

**新实现**：
- system 顺序：全局指令 → L1指令 → 风格卡描述 → system世界书（新排序）→ 角色卡（新排序）
- 世界书排序：priority 降序（p0在前）+ title 字母序升序
- 角色卡排序：按 id 字母序升序
- user 消息：每条 user 消息内嵌场景 + author_note世界书 + userInput；历史消息保持原样不重新拼接

## REMOVED Requirements

### Requirement: 世界书按 updatedAt 排序

**Reason**：`updatedAt` 是时间戳，每次保存条目都会变化，破坏缓存稳定性。
**Migration**：改用 `title` 字母序作为同优先级的次级排序键，title 是用户可见的稳定标识。
