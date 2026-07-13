# 深度分析速度/质量/进度审核 Spec

## Why
深度分析功能是 SillyNovel 的核心创作辅助能力，近期经过多次升级（动态分段、三层风格指纹、停止按钮等）。需要系统性审核：速度是否已充分优化、是否影响创作质量、进度条是否准确、还有哪些速度优化空间，并修复发现的问题。

## What Changes
- 修复 LLM 请求超时过短（30s）导致深度分析频繁超时的问题
- 修复三层风格指纹在 style 蒸馏路径被丢弃的问题（parseStyleJson 只取 styleFingerprint）
- 修复进度条在 LLM 调用阶段卡住不更新（缺少分段级进度推送）
- 优化 'all' 模式串行执行为并行，缩短 3 倍耗时
- 优化 style 模式提前退出（首段成功解析后跳过剩余段）
- 提升 Worker 并发上限以匹配 LLMService 的云端 6 / 本地 10
- 预估面板补充对话补全耗时估算
- 'all' 模式整体进度显示（3 个模式各自进度归一化到 0-100%）

## Impact
- Affected specs: upgrade-style-lab-three-layer-fingerprints、editor-enhancements-and-system-optimizations
- Affected code:
  - `electron-main/workers/distill-worker-entry.ts` — 超时、并发、分段进度、style 提前退出、三层指纹保留
  - `electron-main/main.ts` — apiConfig.timeout 默认值调整
  - `electron-main/workers/DistillWorker.ts` — 转发分段进度
  - `src/views/writer/DeepAnalysisPanel.vue` — 预估计算、进度显示

## ADDED Requirements

### Requirement: LLM 请求超时适配深度分析场景
系统 SHALL 在深度分析场景使用足够的 LLM 请求超时（至少 120 秒），避免因 LLM 生成 8192 tokens 耗时较长导致误超时。

#### Scenario: 长文本生成不超时
- **WHEN** 深度分析调用 LLM 生成 8192 tokens 的角色 JSON，耗时 45 秒
- **THEN** Worker 不会因超时终止请求，正常等待主进程回传结果

### Requirement: 三层风格指纹在蒸馏路径完整保留
系统 SHALL 在 style 模式蒸馏时完整保留 LLM 返回的三层风格数据（styleFingerprint + structuralStyle + authorFingerprint），不丢弃任何一层。

#### Scenario: 风格分析返回三层 JSON
- **WHEN** LLM 返回 `{ "styleFingerprint": {...}, "structuralStyle": {...}, "authorFingerprint": {...} }`
- **THEN** 蒸馏结果包含全部三层数据，用户可在深度分析面板看到完整的风格指纹

### Requirement: 分段级进度推送
系统 SHALL 在每个分段 LLM 调用完成时推送进度，使进度条在 LLM 调用阶段持续更新，不出现长时间卡住。

#### Scenario: 3 段文本分析进度
- **WHEN** 云端模式分析 72000 字文本（分 3 段），每段 LLM 调用约 30 秒
- **THEN** 进度条在第 1 段完成后显示 1/3，第 2 段完成后显示 2/3，第 3 段完成后显示 3/3，用户能感知进展

### Requirement: 'all' 模式并行执行
系统 SHALL 在 'all' 模式下并行执行 character/worldbuilding/style 三种提取，而非串行，以缩短总耗时。

#### Scenario: all 模式并行加速
- **WHEN** 用户选择 'all' 模式分析文本，单模式耗时约 30 秒
- **THEN** 总耗时约 30-40 秒（并行 + 少量调度开销），而非 90 秒（串行 3×30）

### Requirement: style 模式提前退出
系统 SHALL 在 style 模式下，当首个分段成功解析出风格指纹后，取消剩余分段的 LLM 调用，避免浪费。

#### Scenario: 多段文本风格提取
- **WHEN** 文本分 3 段，style 模式第 1 段 LLM 返回有效风格 JSON
- **THEN** 跳过第 2、3 段的 LLM 调用，直接返回第 1 段的风格结果

## MODIFIED Requirements

### Requirement: 深度分析预估准确
预估面板的耗时和 Token 消耗 SHALL 包含对话补全的额外开销（每角色约 15 秒），并区分云端/本地模型的单段耗时差异。

### Requirement: Worker 并发上限匹配 LLMService
Worker 的 SimpleSemaphore 上限 SHALL 与 LLMService 的信号量一致（云端 6、本地 10），而非固定使用 apiConfig.maxConcurrency=3。

## 审核范围

### 速度优化现状
- `electron-main/workers/distill-worker-entry.ts` — segmentText 分段策略、SimpleSemaphore 并发控制、requestLlm 超时、'all' 模式串行执行
- `electron-main/main.ts` — apiConfig.timeout 默认值（30000ms）
- `electron-main/services/LLMService.ts` — cloudSemaphore/localSemaphore 上限
- `electron-main/services/ConfigStore.ts` — maxConcurrency 默认值

### 创作质量影响
- `electron-main/workers/distill-worker-entry.ts` — parseStyleJson 仅取 styleFingerprint 丢弃 structuralStyle/authorFingerprint
- `electron-main/workers/distill-worker-entry.ts` — style 模式取末段结果（可能丢失前段更丰富的数据）
- `electron-main/workers/distill-worker-entry.ts` — 角色去重仅按精确 name 匹配
- `electron-main/workers/DistillWorker.ts` — 对话补全 15 秒超时

### 进度条准确性
- `electron-main/workers/distill-worker-entry.ts` — sendProgress 仅在阶段开始/结束推送，缺少分段级进度
- `electron-main/workers/DistillWorker.ts` — onProgress 转发逻辑
- `src/views/writer/DeepAnalysisPanel.vue` — distillProgress.current/total 从未更新、stageProgress 百分比跳变、'all' 模式无整体进度
- `src/views/writer/DeepAnalysisPanel.vue` — 预估面板未计入对话补全耗时

### 速度优化空间
- 'all' 模式串行 → 并行
- style 模式全量处理 → 提前退出
- Worker 并发 3 → 匹配 LLMService（6/10）
- LLM 请求超时 30s → 120s
- 分段级进度推送（非速度优化，但改善感知速度）
