# 深度风格引擎与角色/世界书增强 Spec

## Why
当前软件的"去 AI 味"功能（L1 指令注入、L2 参数扰动、L3 后处理）是通用性优化，无法捕捉特定作者（如刘慈欣）的句式节奏、结尾方式、对白风格与留白哲学。角色卡与世界书也停留在表面信息提取，缺乏人物矛盾性、情境切片、氛围/功能/隐喻等文学深度。需要从"让文本看起来不像 AI 写的"升级为"让文本看起来像这个特定作者写的"，并从"提取信息"升级为"提取文学深度"。

## What Changes
- 新增"风格指纹"数据结构与独立分析 API 调用，从参考文本自动提取 5 个维度的风格特征
- 风格卡（StyleRole）扩展 `styleFingerprint` 字段，风格实验室新增"分析风格"按钮
- ContextWeaver 在 system 消息中注入风格指纹转化来的精准指令
- 角色卡扩展 `secrets`（多重秘密）、`sceneSlices`（情境切片）、`ambiguities`（不确定性）三个字段
- 蒸馏系统 Prompt 增加对多重秘密、情境切片、不确定性的提取指令
- 世界书条目扩展 `atmosphere`、`function`、`metaphor` 三个可选字段
- 世界书提取系统 Prompt 增加对氛围、功能、隐喻的提取指令
- 数据库新增迁移文件，使用 ALTER TABLE 为现有表添加新字段（向后兼容）
- 角色工坊与世界书编辑面板新增对应表单区域
- **BREAKING**：`CharacterCard` 接口新增可选字段（向后兼容，不破坏旧数据）

## Impact
- Affected specs: consolidate-and-polish-ui（角色工坊编辑面板已修改，需协调）
- Affected code:
  - `electron-main/types/index.ts`（接口扩展）
  - `electron-main/services/ContextWeaver.ts`（注入逻辑）
  - `electron-main/main.ts`（蒸馏/世界书提取/风格分析 IPC）
  - `electron-main/db/migrations/005_add_deep_style_fields.sql`（新增迁移）
  `electron-main/services/StyleAnalyzer.ts`（新增）
  - `src/views/characters/DetailPanel.vue`、`FieldGroup.vue`（编辑面板）
  - `src/views/worldbook/`（编辑面板）
  - `src/views/StyleLabView.vue`（分析风格按钮）
  - `src/stores/character.ts`、`src/stores/worldbook.ts`、`src/stores/style.ts`
  - `electron-main/preload.ts`、`src/types/electron.d.ts`（新 IPC 暴露）

## ADDED Requirements

### Requirement: 风格指纹数据结构
系统 SHALL 定义 `StyleFingerprint` 接口，包含 5 个字符串字段：`sentenceRhythm`（句式节奏）、`endingRule`（结尾规则）、`dialogueStyle`（对白风格）、`blankRule`（留白规则）、`philosophyExposure`（哲学暴露规则）。

#### Scenario: 风格指纹字段为空时的回退
- **WHEN** 风格卡的 `styleFingerprint` 为空或所有字段为空字符串
- **THEN** ContextWeaver SHALL 回退到现有 L1 通用人性化指令，不注入风格指纹指令

### Requirement: 风格分析 API
系统 SHALL 提供独立的 `style:analyze` IPC，接收文本输入，调用 LLM 以文学评论家身份分析文本，返回结构化的 `StyleFingerprint` JSON。

#### Scenario: 成功分析
- **WHEN** 用户点击"分析风格"按钮并提供非空文本
- **THEN** 系统 SHALL 调用 LLM，解析返回的 JSON，自动填充到当前风格卡的 `styleFingerprint` 字段

#### Scenario: LLM 返回非 JSON
- **WHEN** LLM 返回无法解析的文本
- **THEN** 系统 SHALL 返回失败，向用户显示中文错误"AI 返回的风格分析结果无法解析，请重试"

### Requirement: 风格指纹注入
系统 SHALL 在 ContextWeaver 的 system 消息中，于风格卡描述之后、世界书条目之前，注入风格指纹转化来的精准指令。转化规则：
- `sentenceRhythm` → "句式节奏要求：{value}"
- `endingRule` → "结尾要求：{value}"
- `dialogueStyle` → "对白风格要求：{value}"
- `blankRule` → "留白要求：{value}"
- `philosophyExposure` → "哲学表达要求：{value}"

#### Scenario: 注入位置
- **WHEN** 风格卡存在 `styleFingerprint` 且至少一个字段非空
- **THEN** system 消息顺序为：全局指令 → L1 指令 → 风格卡描述 → **风格指纹精准指令** → system 世界书 → 角色卡

### Requirement: 角色卡多重秘密
系统 SHALL 将角色的 `secret` 扩展为 `secrets: Array<{content, exposure, impact}>`，其中 exposure 取值 'hidden' | 'hinted' | 'revealed'。

#### Scenario: 旧数据兼容
- **WHEN** 数据库中 `secrets_json` 为 NULL
- **THEN** 系统 SHALL 返回空数组 `[]`，不报错

### Requirement: 角色卡情境切片
系统 SHALL 在角色卡中新增 `sceneSlices: Array<{trigger, behavior, language}>` 字段，捕捉角色在不同情境下的状态差异。

### Requirement: 角色卡不确定性
系统 SHALL 在角色卡中新增 `ambiguities: string[]` 字段，记录角色不应被简单定义的部分。

### Requirement: 角色卡编织器集成
ContextWeaver 在构建角色卡信息时 SHALL：
1. 将 `sceneSlices` 中与当前场景匹配的切片优先注入
2. 将 `secrets` 按暴露程度分级注入（revealed 全部注入，hinted 仅暗示性注入，hidden 不注入内容但提示存在）
3. 将 `ambiguities` 作为角色描述的补充说明注入

### Requirement: 世界书深度字段
系统 SHALL 在 `WorldbookEntry` 中新增可选字段 `atmosphere`、`function`、`metaphor`。

#### Scenario: 注入格式
- **WHEN** 世界书条目被触发并注入到 system 消息
- **THEN** 注入格式调整为："设定：[title]\n内容：[content]\n氛围：[atmosphere]\n叙事功能：[function]"
- **AND** `metaphor` 字段 SHALL NOT 注入 LLM 上下文，仅在世界书管理界面展示

### Requirement: 数据库迁移
系统 SHALL 新增迁移文件 `005_add_deep_style_fields.sql`，使用 ALTER TABLE 添加：
- `characters` 表：`secrets_json TEXT`、`scene_slices_json TEXT`、`ambiguities_json TEXT`
- `worldbook_entries` 表：`atmosphere TEXT`、`function TEXT`、`metaphor TEXT`
- `style_roles` 表：`style_fingerprint_json TEXT`

#### Scenario: 迁移幂等性
- **WHEN** 迁移已执行过
- **THEN** 系统 SHALL 跳过重复执行，不报错

### Requirement: 蒸馏 Prompt 增强
蒸馏系统 Prompt SHALL 增加对多重秘密、情境切片、不确定性的提取指令，并要求 LLM 返回 `secrets`、`sceneSlices`、`ambiguities` 字段。

### Requirement: 世界书提取 Prompt 增强
世界书提取系统 Prompt SHALL 增加对氛围、功能、隐喻的提取指令，并要求 LLM 返回 `atmosphere`、`function`、`metaphor` 字段。

## MODIFIED Requirements

### Requirement: 风格卡编辑面板
风格实验室 SHALL 在现有风格卡编辑区域增加"风格指纹"展示与手动编辑区域，包含 5 个 textarea 输入框，对应 5 个维度。新增"分析风格"按钮，点击后调用 `style:analyze` IPC。

### Requirement: 角色卡编辑面板
角色工坊编辑面板 SHALL 为 `secrets`、`sceneSlices`、`ambiguities` 字段增加对应的表单区域：
- `secrets`：动态列表，每行包含内容输入框、暴露程度下拉菜单、影响范围输入框
- `sceneSlices`：动态列表，每行包含触发情境、行为特征、语言特征三个输入框
- `ambiguities`：动态文本列表

### Requirement: 世界书编辑面板
世界书条目编辑面板 SHALL 新增氛围、功能、隐喻三个 textarea 输入区域。从文本提取设定时，自动填充这些字段。
