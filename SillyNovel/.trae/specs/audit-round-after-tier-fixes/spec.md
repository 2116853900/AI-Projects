# 滑块档位化修复后第二轮地毯式审核 Spec

## Why

上一轮 `audit-comprehensive-post-slider-tier` 完成了 13 个 Task 的修复并通过 vue-tsc + repack 验证。但从修复后的状态出发再做一次全方位排查时，发现仍存在一批系统性问题：创作控制项在模式切换后会污染其他模式、剧场模式未硬隔离创作风格指令、多个 IPC handler 缺失或类型不匹配、动态超时未全覆盖、UI 交互缺陷等。本轮旨在修复这些遗留问题，确保功能协同正确、类型安全、UI 一致。

## What Changes

### 创作模块协同修复
- `buildWeaverInput` 增加 `currentMode` 守卫：cohesionDensity/timelineControl/sceneSwitch 仅在 continue/rewrite 模式下注入；emotionalIntensity 仅在 emotionalTone !== '自动' 时注入；characterPerspective 仅在 perspectiveType 为具体视角时注入
- `refineResult` 在 rewrite 模式下临时切换 creationMode 为 'writing'，避免【仿写任务】前缀与微调指令双重冲突
- `polishText` / `generateBranches` 临时修改 currentMode 改为不修改全局状态，而是通过参数传递 creationMode，避免 UI 闪烁

### 剧场模式隔离
- `theater:send` handler 中显式置空 `tempCreationInstructions`，确保剧场模式不会注入【创作风格指令】块

### IPC 完整性与类型安全
- 实现 `character:distill` handler（转发到 distill:run），过渡期兼容旧前端
- `ai:call-stream` 成功路径返回 `{ success: true, taskId }`，与失败路径结构一致
- `theater.send` payload 类型对齐：preload.ts / electron.d.ts 补齐 8 个高级字段
- `ai.call` 的 type 参数统一为 `AiTaskType`（preload.ts / electron.d.ts）
- `theater:send` 的 `tempCreationInstructions` 类型从 any 改为 `TempCreationInstructions`

### 动态超时覆盖
- `ai:analyze-writing`、`style:analyze`、`style:generate-from-text`、`worldbook:extract-from-text` 4 个 LLM 调用点使用 `computeDynamicTimeout`

### DB 与软删除
- `db.ts` 角色关联世界书删除改用精确 ID 匹配（`id = ? OR id LIKE 'char-wb-?-_%'`），消除前缀误删风险
- `worldbook_relations` 表删除改用软删除（UPDATE is_deleted=1）
- `style.ts` / `db.ts` 消除重复的辅助函数定义，统一从 `helpers.ts` 导入

### 提示词与 ContextWeaver
- `deep-character-extract.ts` 头部注释字段数 14→15
- `deep-worldbuilding-extract.ts` 头部注释字段数 7→11
- `ContextWeaver.ts` 函数头注释 12 层→13 层
- `DistillWorker` 默认 humanityLevel 从 0.3 改为 0（与 StyleAnalyzer 一致，分析场景不应有扰动）
- `truncateHistory` 增加 system+user 超窗口时的防御性日志和截断

### UI 修复
- `StyleLabView.vue` 风格卡删除增加确认对话框 + 回收站恢复提示
- `AppRail.vue` 移除 `isDefaultBg` / `bg-secondary` 分支，统一使用 `--bg-base-default`（如未在上一轮完全清理）
- `theater.ts` 的 `THEATER_SLIDER_HINTS` 改用 `SLIDER_TIERS` 常量
- `DeepAnalysisPanel.vue` 注释 8 个字段→9 个字段
- `ControlPanel.vue` 核实并清理 `.slider-hint` 死代码（如仍存在）

### 评估逻辑
- `evaluateResult` 阈值统一为 `>= 7.5`（与冲突检测一致）
- `evaluateResult` 补充 dialogueRatio=10+场景描写、infoDensity=0+情节推进 两条评估建议

## Impact

- Affected specs: `audit-comprehensive-post-slider-tier`, `add-slider-tier-and-prompt-injection`
- Affected code:
  - `src/stores/creation.ts` — buildWeaverInput 守卫、refineResult、evaluateResult
  - `src/stores/writing.ts` — polishText/generateBranches 不修改全局 currentMode
  - `src/stores/theater.ts` — THEATER_SLIDER_HINTS 改用 SLIDER_TIERS
  - `electron-main/ipc/theater.ts` — 置空 tempCreationInstructions、payload 类型
  - `electron-main/ipc/character.ts` — 实现 character:distill 转发
  - `electron-main/ipc/ai.ts` — ai:call-stream 返回结构、analyze-writing 动态超时
  - `electron-main/ipc/style.ts` — 动态超时、消除重复辅助函数
  - `electron-main/ipc/worldbook.ts` — 动态超时
  - `electron-main/ipc/db.ts` — 精确 ID 匹配、消除重复辅助函数
  - `electron-main/preload.ts` — theater.send payload 类型、ai.call type 类型
  - `src/types/electron.d.ts` — 类型对齐
  - `electron-main/services/ContextWeaver.ts` — 注释更新、truncateHistory 防御
  - `electron-main/services/context-weaver/slider-instructions.ts` — 无功能变更
  - `electron-main/prompts/deep-character-extract.ts` — 注释更新
  - `electron-main/prompts/deep-worldbuilding-extract.ts` — 注释更新
  - `electron-main/workers/DistillWorker.ts` — humanityLevel 默认值
  - `src/views/StyleLabView.vue` — 删除确认对话框
  - `src/components/AppRail.vue` — 标题栏背景统一
  - `src/views/writer/DeepAnalysisPanel.vue` — 注释更新
  - `src/views/creation/ControlPanel.vue` — 核实 .slider-hint 清理

## ADDED Requirements

### Requirement: 创作控制项模式守卫
The system SHALL NOT inject continue/rewrite-exclusive control items (cohesionDensity, timelineControl, sceneSwitch) into LLM requests when currentMode is 'writing'. The system SHALL NOT inject emotionalIntensity when emotionalTone is '自动'. The system SHALL NOT inject characterPerspective when perspectiveType is '自动'.

#### Scenario: 用户在续写模式修改 cohesionDensity 后切回写作模式
- **WHEN** user sets cohesionDensity to 7.5 in continue mode, then switches to writing mode
- **THEN** buildWeaverInput SHALL NOT include cohesionDensity in tempCreationInstructions
- **AND** the LLM request SHALL NOT contain cohesion-related hints

#### Scenario: 用户选择情绪基调后切回自动
- **WHEN** user sets emotionalTone to '悬疑' and emotionalIntensity to 7.5, then switches emotionalTone back to '自动'
- **THEN** buildWeaverInput SHALL NOT include emotionalIntensity in tempCreationInstructions

### Requirement: 剧场模式硬隔离创作风格指令
The system SHALL NOT inject 【创作风格指令】 block in theater mode, regardless of whether tempCreationInstructions is passed.

#### Scenario: 剧场模式调用
- **WHEN** theater:send is called
- **THEN** tempCreationInstructions SHALL be set to undefined before weaveContext
- **AND** the LLM request SHALL NOT contain 【创作风格指令】 block

### Requirement: character:distill 兼容转发
The system SHALL provide character:distill IPC handler that forwards to distill:run with mode='character', maintaining backward compatibility for legacy frontend code.

#### Scenario: 旧前端调用 character.distill
- **WHEN** frontend calls window.silly.character.distill(text, selectedModel, projectId)
- **THEN** the handler SHALL forward to distill:run with mode='character'
- **AND** return the same result structure as distill:run

### Requirement: ai:call-stream 返回结构一致
The system SHALL return consistent structure for both success and failure paths of ai:call-stream.

#### Scenario: 入参校验失败
- **WHEN** ai:call-stream receives invalid input
- **THEN** return `{ success: false, error: string, taskId: '' }`

#### Scenario: 异步任务成功启动
- **WHEN** ai:call-stream successfully starts async task
- **THEN** return `{ success: true, taskId: string }`

### Requirement: 动态超时全覆盖
The system SHALL use computeDynamicTimeout for ALL LLM calls, including ai:analyze-writing, style:analyze, style:generate-from-text, worldbook:extract-from-text.

#### Scenario: 长文本风格分析
- **WHEN** user triggers style analysis on a 10000-word text
- **THEN** the timeout SHALL be computed by computeDynamicTimeout (30s + 10s/500字 + 30s/4096tokens)
- **AND** local model timeout SHALL be 3x cloud timeout

### Requirement: 风格卡删除确认
The system SHALL show a confirmation dialog before deleting a style card, with text indicating the item can be restored from recycle bin.

#### Scenario: 用户点击删除风格卡
- **WHEN** user clicks delete on a style card
- **THEN** a confirmation dialog SHALL appear with text "删除后可在设置页回收站中恢复"
- **AND** deletion SHALL only proceed after user confirmation

## MODIFIED Requirements

### Requirement: buildWeaverInput 模式感知
`buildWeaverInput` SHALL check `currentMode` before injecting mode-exclusive control items. Specifically:
- cohesionDensity, timelineControl, sceneSwitch: only inject when currentMode is 'continue' or 'rewrite'
- emotionalIntensity: only inject when emotionalTone !== '自动'
- characterPerspective: only inject when perspectiveType is not '自动'

### Requirement: refineResult 模式隔离
`refineResult` SHALL temporarily set creationMode to 'writing' during buildWeaverInput call when currentMode is 'rewrite', to avoid double instruction conflict between 【仿写任务】 prefix and 微调 instruction.

### Requirement: polishText/generateBranches 无副作用
`polishText` and `generateBranches` SHALL NOT modify global `currentMode` state. They SHALL pass the required creationMode as a parameter to buildWeaverInput instead of mutating the store.

### Requirement: 角色关联世界书精确删除
Character-associated worldbook entries SHALL be deleted by exact ID match pattern `id = ? OR id LIKE 'char-wb-?-_%'` (with hyphen separator), preventing cross-character deletion when one character ID is a prefix of another.

### Requirement: worldbook_relations 软删除
Deletion of worldbook_relations SHALL use soft delete (UPDATE is_deleted=1, deleted_at=datetime('now')) instead of hard DELETE.

### Requirement: evaluateResult 阈值统一
`evaluateResult` SHALL use `>= 7.5` for slider threshold checks, consistent with conflict detection. SHALL add evaluation suggestions for dialogueRatio=10+场景描写 and infoDensity=0+情节推进 combinations.

### Requirement: DistillWorker humanityLevel 默认值
`DistillWorker` SHALL default humanityLevel to 0 (not 0.3), consistent with StyleAnalyzer, ensuring analysis scenarios have no L2 perturbation.

### Requirement: ContextWeaver 注释准确性
`ContextWeaver.ts` function header comment SHALL reflect 13 layers (not 12), including the 【创作风格指令】 block.

### Requirement: truncateHistory 超窗口防御
`truncateHistory` SHALL log a warning when system+user tokens already exceed MAX_TOKENS, and SHALL still return the best-effort truncated history rather than silently exceeding the limit.

## REMOVED Requirements

### Requirement: 重复辅助函数定义
**Reason**: `DEFAULT_PROJECT_ID`, `diskFullError`, `ensureDefaultProject`, `normalizeProjectId` are duplicated in `style.ts` and `db.ts` despite being already exported from `helpers.ts`.
**Migration**: Replace duplicate definitions with imports from `helpers.ts`.
