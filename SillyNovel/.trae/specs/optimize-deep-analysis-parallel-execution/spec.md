# 深度分析并行优化实施 Spec（修正版）

## Why

**现状澄清**：DeepAnalysisPanel.vue 第 1100 行已使用 `Promise.allSettled` 并行执行 4 模式（character/worldbuilding/style/preset），并非 spec 描述的"依次串行执行"。但现有并行实现存在 4 个问题：

1. **并发上限冲突**：`distill-deep.ts` 的 `MAX_CONCURRENT_DISTILL = 3`，但 'all' 模式需要启动 4 个 Worker，第 4 个会被拒绝并报错"蒸馏任务并发数已达上限(3)"
2. **进度无法区分模式**：4 个 Worker 都推送 `distill:progress` 和 `deep:distill-progress` 事件，payload 无 `mode` 字段，前端无法区分是哪个模式的进度，导致进度条混乱
3. **失败无重试入口**：部分模式失败只显示 warning 提示，用户无法单独重试失败的模式，必须重新执行全部 4 模式
4. **取消机制单一**：单一 `abortController` 取消所有模式，无法保留已成功模式的结果（虽然当前实现已通过 `Promise.allSettled` 实现错误隔离，但 UI 未体现）

**目标**：修复上述 4 个问题，使 'all' 模式真正可用且体验良好。不增加 LLM Token 消耗，不修改 Worker 文件（R-08 约束）。

## What Changes

- **MODIFIED** `electron-main/ipc/distill-deep.ts`：`MAX_CONCURRENT_DISTILL` 从 3 提升到 4；`onProgress` 和 `onSegmentProgress` 回调在转发事件时附加 `mode` 字段
- **MODIFIED** `src/views/writer/DeepAnalysisPanel.vue`：新增 `modeProgress` 状态（4 模式独立进度）；'all' 模式渲染 4 个独立进度条；失败模式记录到 `failedModes`；失败区块显示"重试"按钮；重试逻辑复用现有 `runDistillMode` 单模式入口
- **ADDED** 进度事件 payload 增加 `mode` 字段（向后兼容，旧字段保留）

## Impact

- Affected code:
  - `electron-main/ipc/distill-deep.ts`（并发上限 + 进度回调）
  - `src/views/writer/DeepAnalysisPanel.vue`（多进度条 + 重试 UI）
- 不涉及 Worker 文件修改（`DistillWorker.ts` / `distill-worker-entry.ts` 保持不变）
- 不涉及 preload.ts 修改（事件频道不变，只增加 payload 字段）
- 不涉及数据库 schema 变更
- 非 'all' 模式（单模式提取）不受影响

## ADDED Requirements

### Requirement: 进度事件携带 mode 字段

`distill:progress` 和 `deep:distill-progress` 事件的 payload SHALL 包含 `mode` 字段，标识进度来源模式。

#### Scenario: 'all' 模式并行执行时进度区分
- **WHEN** 用户选择"全部"模式并开始深度分析
- **THEN** 4 个 Worker 并行执行，每个 Worker 推送的进度事件携带对应 `mode` 字段（'character'/'worldbuilding'/'style'/'preset'）
- **AND** 前端根据 `mode` 字段将进度路由到对应模式的独立进度条

#### Scenario: 单模式执行时向后兼容
- **WHEN** 用户选择单模式（如 'character'）执行
- **THEN** 进度事件仍携带 `mode` 字段
- **AND** 前端单模式进度条正常显示（`mode` 字段不影响现有逻辑）

### Requirement: 失败模式单独重试

'all' 模式下，部分模式失败时，前端 SHALL 在对应结果区块显示"重试"按钮，允许用户单独重新执行失败的模式。

#### Scenario: 部分模式失败后重试
- **GIVEN** 'all' 模式执行完成，character 和 style 成功，worldbuilding 和 preset 失败
- **WHEN** 用户点击 worldbuilding 区块的"重试"按钮
- **THEN** 仅重新执行 worldbuilding 模式提取
- **AND** 已成功的 character 和 style 结果保留不变
- **AND** worldbuilding 重试成功后，"重试"按钮消失，结果显示在区块中

#### Scenario: 重试期间进度独立显示
- **WHEN** 用户点击失败模式的"重试"按钮
- **THEN** 该模式的进度条重新激活并显示进度
- **AND** 其他已成功模式的进度条保持完成状态（100%）

## MODIFIED Requirements

### Requirement: 并发上限支持 4 模式并行

`distill-deep.ts` 的 `MAX_CONCURRENT_DISTILL` 从 3 提升到 4，支持 'all' 模式同时启动 character/worldbuilding/style/preset 四个 Worker。

#### Scenario: 'all' 模式启动 4 个 Worker
- **WHEN** 用户选择"全部"模式并开始深度分析
- **THEN** 4 个 Worker 同时启动，无任何一个被并发上限拒绝
- **AND** LLM 实际并发仍受 `Semaphore`（cloud=3, local=6）控制，不会超限

### Requirement: 'all' 模式多进度条展示

'all' 模式执行时，前端 SHALL 渲染 4 个独立进度条（角色/世界书/风格/预设），每个进度条显示对应模式的分段进度。

#### Scenario: 4 个进度条独立更新
- **WHEN** 'all' 模式并行执行中
- **THEN** 界面显示 4 个进度条，分别标记"角色""世界书""风格""预设"
- **AND** 每个进度条根据对应模式的 `distill:progress` 事件独立更新
- **AND** 某个模式完成后，其进度条显示 100% 并标记为"完成"

## REMOVED Requirements

### Requirement: 预分段复用

**Reason**: 分段是纯字符串切分操作，耗时 <1ms（即使 10 万字文本），4 个 Worker 各自独立分段的重复计算开销可忽略。实施预分段复用需要修改 `DistillWorker.run` 和 `distill-worker-entry.ts` 的接口（新增 `segments` 参数），改动范围大但收益微小，违反"简单优先"原则。

**Migration**: 无需迁移，保持现有每个 Worker 独立分段的逻辑不变。

### Requirement: 取消机制改为多 AbortController 数组

**Reason**: 现有单一 `abortController` + `Promise.allSettled` 已实现错误隔离（单模式失败不影响其他模式）。`abortController.abort()` 会取消所有进行中的 IPC 调用，但已完成的模式结果已写入 `characters`/`worldbookEntries`/`styleFingerprint`/`presets` 响应式变量，不会被清除。改为多 AbortController 增加复杂度但无实际收益。

**Migration**: 无需迁移，保持现有单一 `abortController` 机制。
