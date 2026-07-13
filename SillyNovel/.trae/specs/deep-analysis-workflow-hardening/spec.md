# 深度分析工作流端到端强化审核 Spec（最终版）

## Why

上一轮 `comprehensive-deep-analysis-audit` 完成 44 个问题修复，但仅停留在"静态契约对齐 + 单次功能验证"层面。本次目标是把深度分析从"能跑"推到"商业级稳定"，需补齐 5 个新维度：动态超时公式、LLM 输出稳定性 3 次抽查、裁决链冲突场景实测、核心闭环回归测试、最终交付报告。任何模糊之处必须追查到底，确保修复不引入回归。

## What Changes

- **新增** 动态超时公式：`baseTimeoutMs = 30000 + (textLength / 500) * 10000`，本地模型在此基础上 `* 2`，全链路统一使用此计算值
- **新增** LLM 输出 3 次随机抽查：对同一镜子精选文本运行 3 次角色/世界书/风格提取，统计字段完整率，缺失必填字段视为解析容错不足
- **新增** 裁决链冲突场景实测：构造 P0 vs P1、P2 vs P1 冲突，验证 ContextWeaver 实际注入 `【P0 裁决】`/`【P2 裁决】` 提示且 AI 行为符合裁决
- **新增** 核心闭环回归测试：新建项目 → 粘贴文本 → 深度分析（全模式）→ 导入结果 → 续写 → 导出 .sillynovel → 重新导入 → 修改字体 → 关闭重启 → 验证数据完整
- **新增** 数据库备份前置：测试前备份当前 DB，确保可恢复
- **MODIFIED** 评估系统契约对齐：黄金标准 JSON 必须同步三层风格指纹 + P0/P1/P2 字段
- **MODIFIED** Worker 生命周期：补充连续 3 次取消后内存/进程数检查

## Impact

- **Affected specs**: `comprehensive-deep-analysis-audit`（前置已完成，本次在其基础上深化）
- **Affected code**:
  - `electron-main/services/LLMService.ts` — 动态超时计算
  - `electron-main/workers/DistillWorker.ts` — 超时传参
  - `electron-main/workers/distill-worker-entry.ts` — 超时传参、3 次重试
  - `electron-main/main.ts` — executeDistill 超时覆盖
  - `electron-main/services/ContextWeaver.ts` — 裁决链冲突场景验证
  - `electron-main/services/EvaluateService.ts` — 黄金标准同步
  - `UI/mirror_golden_standard.json` — 三层风格 + P0/P1/P2 字段
  - `src/views/writer/DeepAnalysisPanel.vue` — 进度条回归

## ADDED Requirements

### Requirement: 动态超时协调

系统 SHALL 根据文本长度动态计算 LLM 调用超时，公式为 `baseTimeoutMs = 30000 + Math.floor(textLength / 500) * 10000`，本地模型 `timeoutMs = baseTimeoutMs * 2`。此值 MUST 通过 `apiConfig.timeout` 在 LLMService、DistillWorker、Worker entry、对话补全四层间一致传递，不得有任何硬编码覆盖。

#### Scenario: 短文本超时
- **WHEN** 文本长度为 500 字
- **THEN** 云端超时 = 30000 + 1*10000 = 40000ms，本地超时 = 80000ms
- **AND** 四层调用使用同一 40000ms（或本地 80000ms）值

#### Scenario: 长文本超时
- **WHEN** 文本长度为 3000 字
- **THEN** 云端超时 = 30000 + 6*10000 = 90000ms，本地超时 = 180000ms
- **AND** 四层调用使用同一 90000ms（或本地 180000ms）值

#### Scenario: 段落级动态超时
- **WHEN** 段落被切分为多个分段
- **THEN** 每段超时按该段实际长度计算，而非全文长度

#### Scenario: 分段超时示例
- **GIVEN** 全文 3000 字被切分为 3 段，每段约 1000 字
- **WHEN** 对每段独立调用 LLM
- **THEN** 每段超时 = 30000 + Math.floor(1000/500) * 10000 = 50000ms（云端）/ 100000ms（本地）
- **AND** 不使用全文超时 90000ms（云端）/ 180000ms（本地）
- **AND** 若某段长度为 5000 字，该段超时 = 30000 + 10*10000 = 130000ms（云端）

### Requirement: LLM 输出稳定性 3 次随机抽查

系统 SHALL 对同一文本运行深度分析 3 次（角色/世界书/风格三个模式各 3 次），统计每次返回 JSON 的字段完整率。任何一次缺失必填字段（角色 14 字段、世界书 11 字段、风格 20 字段），均视为解析容错不足，需在 `distill-worker-entry.ts` 增加重试机制或字段补全逻辑。

#### Scenario: 3 次角色提取字段稳定
- **WHEN** 对镜子精选文本运行 3 次角色提取
- **THEN** 每次返回的角色卡 14 字段完整率均 ≥ 85%
- **AND** 3 次返回的核心角色集合一致（白冰、首长、宋诚、陈继峰、吕文明）

#### Scenario: 3 次世界书提取含 P0/P1/P2
- **WHEN** 对镜子精选文本运行 3 次世界书提取
- **THEN** 每次返回的条目中至少包含 1 条 P0、1 条 P1、其余为 P2
- **AND** priority/injectPos/sceneTag/typicalBehavior 字段非空率 ≥ 90%

#### Scenario: 3 次风格提取三层完整
- **WHEN** 对镜子精选文本运行 3 次风格提取
- **THEN** 每次返回均包含 styleFingerprint（8 字段）+ structuralStyle（8 字段）+ authorFingerprint（4 字段）
- **AND** 三层总字段完整率 ≥ 80%

#### Scenario: 抽查失败后的 Prompt 强化重试
- **WHEN** 3 次角色提取的字段完整率均 < 85%
- **THEN** 系统 SHALL 在 `distill-worker-entry.ts` 中增加一次 Prompt 强化的重试
- **AND** 强化方式为在 Prompt 末尾追加"请确保返回所有必填字段，特别是 dialogueExamples 和 appearance"
- **AND** 记录 WARN 日志记录强化重试
- **AND** 若强化重试后仍不达标，保留当前最优结果（字段完整率最高的一次）但不视为通过
- **AND** 世界书与风格模式同样适用此强化重试逻辑

### Requirement: 裁决链冲突场景实测

系统 SHALL 在续写场景中实测 P0 > P1 与 P2 > P1 裁决链，验证 ContextWeaver 注入 `【P0 裁决】`/`【P2 裁决】` 提示且 AI 行为符合裁决方向。

#### Scenario: P0 覆盖 P1 冲突
- **GIVEN** P0 条目规定"任何人不得说谎"，P1 场景"腐败的医院"规定"必须对病人隐瞒病情"
- **WHEN** 续写医生与病人的对话
- **THEN** 发送给 LLM 的 messages 中包含 `【P0 裁决】` 提示
- **AND** AI 回复中医生选择"不说谎但回避"或"在恐惧中说谎"等符合 P0 裁决的行为

#### Scenario: P2 覆盖 P1 冲突
- **GIVEN** P1 场景规定"必须送红包"，P2 关系（病人是医生的父亲）
- **WHEN** 续写两人对话
- **THEN** 发送给 LLM 的 messages 中包含 `【P2 裁决】` 提示
- **AND** AI 回复中医生自动取消红包行为

#### Scenario: 无冲突时不注入裁决提示
- **GIVEN** P0 条目规定"能量守恒"，P1 场景"咖啡馆"无特殊规则
- **WHEN** 续写一段在咖啡馆的对话
- **THEN** 发送给 LLM 的 messages 中不包含任何 `裁决` 提示
- **AND** 仅注入 `【P0 宪法·能量守恒】` 和 `【P1 场景·咖啡馆】` 标准前缀

### Requirement: 核心闭环回归测试

系统 SHALL 完整执行用户主流程，确保所有修复未破坏现有功能。

#### Scenario: 完整用户流程
- **WHEN** 执行以下序列：新建项目 → 粘贴镜子精选文本 → 深度分析（character/worldbuilding/style/all 全模式）→ 导入结果 → 保存项目 → 续写一段（验证 P0/P1/P2 注入）→ 导出 .sillynovel → 关闭项目 → 重新导入 .sillynovel → 修改字体/字号 → 关闭窗口（确认未保存提示）→ 重启应用
- **THEN** 所有导入数据完整保留
- **AND** 字体/字号设置保持
- **AND** 未保存提示正确触发

#### Scenario: 覆盖已有项目导入
- **WHEN** 导入 .sillynovel 时选择"覆盖已有项目"
- **THEN** 旧项目的角色卡、世界书、风格卡、章节、关系数据被完整替换
- **AND** 无残留旧数据（特别是 worldbook_relations 表与 character_fields 表）
- **AND** 旧项目的软删除记录被清理

### Requirement: 数据库备份前置

系统 SHALL 在执行任何测试前备份当前数据库文件，确保测试过程中若发生数据损坏可恢复。

#### Scenario: 备份创建
- **WHEN** 审核任务开始
- **THEN** 在 `%USERPROFILE%\AppData\Roaming\SillyNovel\` 下创建 `sillynovel-backup-YYYYMMDD-HHmmss.db` 副本
- **AND** 记录备份路径到日志

### Requirement: Worker 生命周期压力测试

系统 SHALL 在连续 3 次取消后检查内存与进程数，确认无资源泄漏。

#### Scenario: 连续取消无泄漏
- **WHEN** 连续发起 3 次深度分析并立即取消
- **THEN** 第 3 次取消后 `activeDistillWorkers.size === 0`
- **AND** 进程数回到取消前基线
- **AND** 第 4 次能正常启动新 Worker

## MODIFIED Requirements

### Requirement: 评估系统契约对齐

黄金标准 JSON（`UI/mirror_golden_standard.json`）MUST 包含：
- 角色卡：14 字段（含 thoughtFragment、reactionPattern、formOfAddress）
- 世界书：11 字段（含 priority、injectPos、sceneTag、triggerBehaviors、typicalBehavior）
- 风格：三层结构（styleFingerprint 8 + structuralStyle 8 + authorFingerprint 4 = 20 字段）

EvaluateService 的 CHARACTER_FIELDS/WORLDBOOK_FIELDS/STYLE_FIELDS/STRUCTURAL_STYLE_KEYS/AUTHOR_FINGERPRINT_KEYS 常量 MUST 与上述字段完全一致。

#### Scenario: 黄金标准同步后评估验证
- **WHEN** 黄金标准 JSON 更新完成后
- **THEN** 系统 SHALL 运行一次完整评估（对同一文本的蒸馏结果）
- **AND** 评估报告中的字段完整率计算正确
- **AND** 所有字段均被正确匹配和评分
- **AND** 若出现字段不匹配导致的系统性偏差（如完整率骤降 20%+），立即停止并修复 EvaluateService 常量

### Requirement: 跨层超时一致性

移除所有硬编码超时值（15s、30s、45s、120s），改为从动态计算公式读取。具体改造点：
- `LLMService.ts` fetch AbortController 超时 → 使用 `apiConfig.timeout`
- `DistillWorker.ts` handleLlmRequest Promise.race 超时 → 使用 `apiConfig.timeout`
- `DistillWorker.ts` handleDialogueCompletionRequest 超时 → 使用动态值（不再硬编码本地 45s/云端 15s）
- `distill-worker-entry.ts` requestLlm 超时 → 使用动态值
- `distill-worker-entry.ts` requestDialogueCompletion 超时 → 使用动态值
- `main.ts` executeDistill → 计算 `apiConfig.timeout = computeDynamicTimeout(textLength, isLocal)` 后覆盖

## REMOVED Requirements

无移除项。本 spec 在 `comprehensive-deep-analysis-audit` 基础上扩展，不废弃任何已实现功能。
