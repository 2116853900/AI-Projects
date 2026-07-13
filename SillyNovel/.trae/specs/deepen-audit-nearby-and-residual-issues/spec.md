# SillyNovel 深度核查邻近区域与遗留问题审核 Spec

## Why
上一轮 `audit-comprehensive-logic-consistency` 及其深度回归核查修复了 12 个问题，主要集中在 StyleFingerprint/emotionalResonance 字段缺失、parseStyleJson 清洗不完整、类型守卫 null 崩溃、IPC 类型残留 any 等方面。这些修复暴露了同类问题可能存在于"邻近区域"——同样的解析函数（parseCharacterJson/parseWorldbookJson）、同样的 UI computed（normalizedNarrativeConstraint 缺失）、同样的 DB 映射（styleRowToCard 5 字段无默认值）、同样的分支不对称（executeDistill style 分支）。本次审核旨在沿着已修复问题的方向继续深入排查，然后排查邻近位置，最后排查遗留项目问题。

## What Changes
- **深入排查已修复区域的同类问题**：
  - parseCharacterJson/parseWorldbookJson 是否有与 parseStyleJson 对称的字段兜底与清洗
  - DeepAnalysisPanel.vue 是否缺失 normalizedNarrativeConstraint computed
  - styleRowToCard 是否对 5 个字符串字段缺失默认值
- **排查邻近位置**：
  - ContextWeaver buildStructuralStyleSection/buildAuthorFingerprintSection 的 typeof 检查
  - executeDistill style 分支与 character/worldbuilding 分支的不对称
  - ai:analyze-writing 等 IPC handler 失败路径的字段完整性
- **排查遗留项目问题**：
  - writing.ts 的 `(r: any)` chapters 映射类型清理
  - 全项目残留 `any` 统计与清理计划
  - 其他技术债务与不一致

## Impact
- Affected specs: `audit-comprehensive-logic-consistency`（前置审核，本次在其修复基础上继续深入）
- Affected code:
  - `electron-main/workers/distill-worker-entry.ts`（parseCharacterJson/parseWorldbookJson 对称化）
  - `src/views/writer/DeepAnalysisPanel.vue`（normalizedNarrativeConstraint computed + UI 显示）
  - `electron-main/main.ts`（styleRowToCard 默认值补全、executeDistill 对称化）
  - `electron-main/services/ContextWeaver.ts`（buildStructuralStyleSection/buildAuthorFingerprintSection typeof 检查）
  - `src/stores/writing.ts`（chapters 映射类型清理）

## ADDED Requirements

### Requirement: 解析函数对称化
系统 SHALL 对 parseCharacterJson 和 parseWorldbookJson 实施与 parseStyleJson 对称的字段兜底与清洗逻辑，确保三类深度资产（角色卡/世界书/风格指纹）在 LLM 返回残缺数据时表现一致。

#### Scenario: parseCharacterJson 字段兜底
- **WHEN** LLM 返回的角色 JSON 缺失 alias/corePersona/hiddenPersona 等字段
- **THEN** parseCharacterJson 通过 normalizeCharacter 函数填充默认空字符串
- **AND** 字段完整率统计与 UI 显示保持一致

#### Scenario: parseWorldbookJson 字段兜底
- **WHEN** LLM 返回的世界书 JSON 缺失 atmosphere/function/metaphor 等字段
- **THEN** parseWorldbookJson 通过 normalizeWorldbook 函数填充默认值
- **AND** triggers 字段归一化为 keywords（保持现有逻辑）

#### Scenario: 三个解析函数清洗严格度对称
- **WHEN** 对比 parseCharacterJson/parseWorldbookJson/parseStyleJson 的清洗逻辑
- **THEN** 三者都有字段默认值兜底
- **AND** 三者都有对空字符串/"无"/"没有"的统一处理（如适用）

### Requirement: DeepAnalysisPanel 第四层 computed 补全
系统 SHALL 在 DeepAnalysisPanel.vue 中新增 normalizedNarrativeConstraint computed，对叙事约束指纹的 5 个字段做对象化兜底，并在 UI 预览区显示第四层内容，与前三层对称。

#### Scenario: 第四层预览显示
- **WHEN** 深度分析提取出 narrativeConstraint
- **THEN** 面板预览区显示"叙事约束指纹"区块
- **AND** 显示 5 个字段（描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制）
- **AND** 空值字段显示"—"

### Requirement: styleRowToCard 字段默认值补全
系统 SHALL 在 styleRowToCard 中对 StyleFingerprint 的全部 9 个字段填充默认值，确保从 DB 读取的旧数据不会出现 undefined 字段。

#### Scenario: 旧数据读取
- **WHEN** DB 中 style_fingerprint_json 缺失 sentenceRhythm 字段
- **THEN** styleRowToCard 填充默认值 ''
- **AND** ContextWeaver.buildL3Block 能正确处理（非 undefined）

### Requirement: ContextWeaver 子字段块 typeof 检查
系统 SHALL 在 buildStructuralStyleSection 和 buildAuthorFingerprintSection 中对子字段对象增加 typeof 检查，防止 LLM 返回非对象类型时静默丢失数据。

#### Scenario: 非对象子字段
- **WHEN** structuralStyle.段落模式 为字符串而非对象
- **THEN** buildStructuralStyleSection 跳过该子字段块
- **AND** 不崩溃

### Requirement: executeDistill style 分支对称化
系统 SHALL 在 executeDistill 的 style 分支中增加与 character/worldbuilding 分支对称的处理（至少补充 projectId 归一化日志），确保三个分支的代码结构对称。

#### Scenario: style 分支对称处理
- **WHEN** executeDistill 处理 style 模式结果
- **THEN** 分支结构与 character/worldbuilding 对称
- **AND** 有显式的归一化日志

### Requirement: IPC handler 失败路径字段完整性
系统 SHALL 审核所有创建 task 的 IPC handler，确保验证失败路径返回的 JSON 包含与成功路径对称的必要字段（如 taskId）。

#### Scenario: 失败路径字段对称
- **WHEN** IPC handler 验证失败提前返回
- **THEN** 返回的 JSON 包含与成功路径相同的关键字段
- **AND** 字段值为空字符串或空数组（非 undefined）

## MODIFIED Requirements

### Requirement: writing.ts 类型清理
writing.ts 的 chapters 映射 SHALL 使用具体的 DB 行类型替代 `(r: any)`，提升类型安全性。

## REMOVED Requirements
无
