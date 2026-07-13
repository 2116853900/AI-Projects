# 4 万字文章解析健壮性审核 Spec

## Why
用户需要确认现有深度分析机制在解析 4 万字文章时是否稳定。经审核发现：单段 JSON 解析失败会导致整篇分析失败（全盘丢弃）、style 模式进度条显示误导（total 显示全部分段数但只处理首段）、'all' 模式并行时进度条在 LLM 调用期间卡住（只看 completedModes）、对话补全 15s 超时对本地模型过短。

## 4 万字场景参数
- 云端模型：maxLen=24000 → 2 段，并发 6，每段 30-60s，预估总耗时 60-120s（character + 对话补全）
- 本地模型：maxLen=6000 → 7 段，并发 10，每段 60s（本地较慢），预估总耗时 50-100s
- LLM 请求超时 ≥120s：4 万字 2 段（云端）/ 7 段（本地），每段生成 8192 tokens 约 30-60s，不会误超时 ✓

## What Changes
- 修复单段 JSON 解析失败导致整篇分析失败的缺陷（容错聚合：跳过失败段，保留成功段）
- 修复 style 模式 segmentTotal 进度误导（total 应反映实际处理段数）
- 修复 'all' 模式并行时进度条卡住（聚合 3 个 Worker 的分段进度）
- 修复对话补全超时对本地模型过短（本地模型提升至 45s）

## Impact
- Affected specs: audit-deep-analysis-speed-quality-progress（上一个 spec 的延伸验证）
- Affected code:
  - electron-main/workers/distill-worker-entry.ts（容错聚合、segmentTotal 修正、对话补全超时）
  - src/views/writer/DeepAnalysisPanel.vue（'all' 模式聚合分段进度）

## ADDED Requirements

### Requirement: 单段解析失败容错聚合
The system SHALL 在多段解析时，单段 JSON 解析失败不阻断整篇分析，跳过失败段并保留成功段的结果。

#### Scenario: 4 万字云端 2 段，第 2 段解析失败
- **WHEN** 4 万字文章分为 2 段，第 1 段解析成功提取 3 个角色，第 2 段 LLM 返回畸形 JSON 解析失败
- **THEN** 系统保留第 1 段的 3 个角色结果，标记第 2 段失败并 console.warn，返回 success=true（部分结果）而非 success=false（全盘丢弃）
- **AND** 若所有段均解析失败，才返回 success=false 并提示"所有段落解析均失败"

#### Scenario: 4 万字本地 7 段，中间段失败
- **WHEN** 7 段中第 3、5 段解析失败，其余 5 段成功
- **THEN** 系统聚合 5 段成功结果，跳过 2 段失败，返回 success=true

### Requirement: 对话补全超时区分本地/云端
The system SHALL 对话补全超时根据模型提供者动态设置：云端 15s，本地 45s。

#### Scenario: 本地模型对话补全
- **WHEN** modelProvider='local'，角色对话不足 2 组，发起对话补全请求
- **THEN** 超时设置为 45 秒（本地模型推理较慢，15s 几乎必然超时）
- **AND** 超时后保留空值，不阻断蒸馏流程

## MODIFIED Requirements

### Requirement: style 模式分段进度准确性
style 模式仅处理首段（segments.slice(0,1)），segmentTotal SHALL 反映实际处理段数（1），而非全部分段数（segments.length）。

#### Scenario: 4 万字云端 style 模式
- **WHEN** 4 万字分为 2 段，style 模式仅处理首段
- **THEN** segment-progress 推送 `current=1, total=1`，进度条显示 1/1（100%）
- **AND** 不显示 1/2 误导用户以为还有 1 段要处理

#### Scenario: 4 万字本地 style 模式首段失败回退
- **WHEN** 7 段中首段解析失败，回退处理第 2 段成功
- **THEN** segment-progress 依次推送 `current=1, total=2` → `current=2, total=2`（total 动态更新为已处理段数）

### Requirement: 'all' 模式并行进度展示
'all' 模式并行 3 个 Worker 时，进度条 SHALL 聚合 3 个 Worker 的分段进度，而非仅看 completedModes。

#### Scenario: 4 万字云端 'all' 模式
- **WHEN** 'all' 模式并行 3 个 Worker（character 2 段 / worldbuilding 2 段 / style 1 段），共 5 个分段任务
- **THEN** 进度条显示"已完成分段数 / 总分段数"（如 3/5），随每个 segment-progress 更新
- **AND** 某模式完成时 completedModes 递增，显示"已完成模式数 / 3"
- **AND** 两个维度同时展示：分段级细粒度 + 模式级粗粒度

#### Scenario: 'all' 模式某模式失败
- **WHEN** character 模式失败（rejected），worldbuilding 和 style 成功
- **THEN** completedModes 计入 2 个成功模式，进度条显示 2/3
- **AND** 不因单模式失败导致整体判定失败
