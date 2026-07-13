# 次要角色提取修复 Spec

## Why

深度分析角色提取目前只能提取主要角色，次要角色（如《镜子》中的罗罗、许雪萍、沉兵）被 LLM 跳过。根因有三：(1) Prompt 只有一个主角 few-shot 示例且要求全部 14 字段必填，次要角色因信息不足无法满足严格字符下限；(2) 完整率检查函数对所有角色统一要求 14 字段，次要角色的空字段拉低完整率触发重试，进一步让 LLM 聚焦主角；(3) 黄金标准中次要角色 hiddenPersona/thoughtFragment/ambiguities 本就为空，但 Prompt 和检查逻辑未反映这一差异。需要让提取器能区分主要/次要角色并应用差异化字段要求。

## What Changes

- 修改 `deep-character-extract.ts` Prompt：新增 `role` 字段（第 15 字段，取值 protagonist/supporting/antagonist），新增一个次要角色简化 few-shot 示例（罗罗），按 role 区分必填字段与字符下限
- 修改 `distill-worker-entry.ts`：`CHARACTER_REQUIRED_FIELDS` 拆分为主要角色必填字段集与次要角色必填字段集；`checkCharacterFieldCompleteness` 根据 `role` 字段应用不同必填集
- 修改 `distill-worker-entry.ts`：蒸馏结果归一化时为缺少 `role` 的角色默认填充 `'supporting'`
- 修改 `main.ts`：`executeDistill` 中 character 模式结果补充 `role` 默认值兜底（防御 LLM 未输出 role）

## Impact

- Affected specs: `upgrade-distillation-to-deep-creative-assets`（本 spec 修订其角色提取 Prompt 与完整率检查逻辑）
- Affected code:
  - `electron-main/prompts/deep-character-extract.ts`（Prompt 模板：新增 role 字段 + 次要角色 few-shot + 差异化要求）
  - `electron-main/workers/distill-worker-entry.ts`（完整率检查函数 + 归一化逻辑）
  - `electron-main/main.ts`（executeDistill 角色结果 role 兜底）

## ADDED Requirements

### Requirement: 角色卡 role 字段提取

系统 SHALL 在深度角色提取 Prompt 中新增第 15 个字段 `role`，取值为 `'protagonist' | 'supporting' | 'antagonist'`，让 LLM 自行判断每个角色的重要度分类。

#### Scenario: 主角识别
- **WHEN** 文本中存在贯穿全书、驱动核心剧情的角色
- **THEN** LLM SHALL 输出 `role: "protagonist"`

#### Scenario: 次要角色识别
- **WHEN** 文本中存在戏份较少但对剧情有关键推动作用的角色（如仅出现 1-3 次但引发重大事件）
- **THEN** LLM SHALL 输出 `role: "supporting"`

#### Scenario: 反派识别
- **WHEN** 文本中存在与主角形成核心对抗的角色
- **THEN** LLM SHALL 输出 `role: "antagonist"`

### Requirement: 次要角色简化 few-shot 示例

系统 SHALL 在 Prompt 中新增一个次要角色 few-shot 示例（罗罗），展示次要角色如何以简化字段通过要求：hiddenPersona/thoughtFragment/ambiguities 可为空字符串或空数组，但 name/corePersona/realPersona/dialogueExamples/background 必须填充。

#### Scenario: 次要角色示例展示
- **WHEN** LLM 读取 Prompt 的 few-shot 部分
- **THEN** SHALL 看到两个示例：白冰（主角，全字段）+ 罗罗（次要角色，简化字段）
- **AND** 示例明确标注哪些字段在次要角色情况下可留空

### Requirement: 差异化字段要求

系统 SHALL 在 Prompt 的强制要求清单中按 role 区分字段要求：

- **主要角色（protagonist/antagonist）**：全部 15 字段必填，深度字段字符下限不变（corePersona ≥30, hiddenPersona ≥20, realPersona ≥50, thoughtFragment ≥30, reactionPattern ≥20）
- **次要角色（supporting）**：以下字段必填且非空：name, role, alias, corePersona, realPersona, dialogueExamples(≥1组), narrativeStyle, appearanceJson(7子字段), background, secrets(≥1条), sceneSlices(≥1条), reactionPattern；以下字段允许为空字符串或空数组：hiddenPersona, thoughtFragment, ambiguities

#### Scenario: 次要角色字段放宽
- **WHEN** LLM 提取一个戏份较少的次要角色
- **THEN** hiddenPersona 可为空字符串 ""
- **AND** thoughtFragment 可为空字符串 ""
- **AND** ambiguities 可为空数组 []
- **AND** 其他字段仍必须填充

### Requirement: 完整率检查差异化

系统 SHALL 修改 `checkCharacterFieldCompleteness` 函数，根据角色的 `role` 字段应用不同必填字段集：

- 主要角色（protagonist/antagonist）：检查全部 14 个深度字段（不含 role 本身）
- 次要角色（supporting）：仅检查 11 个必填字段（name, alias, corePersona, realPersona, dialogueExamples, narrativeStyle, appearanceJson, background, secrets, sceneSlices, reactionPattern），hiddenPersona/thoughtFragment/ambiguities 不计入

#### Scenario: 次要角色完整率计算
- **WHEN** 一个 supporting 角色有 hiddenPersona="" 且 thoughtFragment="" 且 ambiguities=[]
- **THEN** 完整率检查 SHALL 不因此扣分
- **AND** 该角色完整率仅基于 11 个必填字段计算

#### Scenario: 主要角色完整率计算
- **WHEN** 一个 protagonist 角色有 hiddenPersona=""
- **THEN** 完整率检查 SHALL 计为缺失字段
- **AND** 完整率 = 已填字段数 / 14

### Requirement: role 字段默认值兜底

系统 SHALL 在蒸馏结果归一化和主进程保存前，为缺少 `role` 字段的角色默认填充 `'supporting'`。

#### Scenario: LLM 未输出 role
- **WHEN** LLM 返回的角色 JSON 不含 role 字段
- **THEN** 系统 SHALL 将 role 设为 'supporting'
- **AND** 后续完整率检查按次要角色标准计算

#### Scenario: LLM 输出非法 role 值
- **WHEN** LLM 返回的角色 JSON 的 role 值不在 'protagonist'|'supporting'|'antagonist' 范围内
- **THEN** 系统 SHALL 将 role 修正为 'supporting'

## MODIFIED Requirements

### Requirement: deep-character-extract Prompt 强制要求清单

原要求清单第 1 条"所有 14 个字段必须填充"SHALL 修改为"按 role 区分字段要求：主要角色（protagonist/antagonist）全部 15 字段必填；次要角色（supporting）11 字段必填，hiddenPersona/thoughtFragment/ambiguities 可空"。原第 9 条"角色覆盖"SHALL 增强为"必须提取文本中所有有名字或被明确指代的角色，包括仅出现 1-2 次但对剧情有关键推动作用的次要角色。宁可多提取不可遗漏。"

### Requirement: checkCharacterFieldCompleteness 函数

原函数对所有角色统一检查 14 字段 SHALL 修改为按 role 分组检查：主要角色检查 14 字段，次要角色检查 11 字段。CHARACTER_REQUIRED_FIELDS 常量 SHALL 拆分为 CHARACTER_MAIN_REQUIRED_FIELDS（14 字段）和 CHARACTER_SECONDARY_REQUIRED_FIELDS（11 字段）。

## REMOVED Requirements

无
