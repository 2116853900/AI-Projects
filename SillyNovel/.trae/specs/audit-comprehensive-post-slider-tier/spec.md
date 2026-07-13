# 滑块档位化修复后全面排查与修复 Spec

## Why

今天完成了"滑块档位化与提示词注入"功能开发 + 6 项提示词传递 bug 修复 + 旧版续写删除。全面排查发现 cohesionDensity 默认值变更后部分判断条件未同步、PRESETS 预设值未档位化、剧场模式误注入创作风格指令、前后端档位常量重复定义等问题，需要系统性修复以确保功能协同正确。

## What Changes

### 高严重度（功能正确性）
- **修复 cohesionDensity 判断条件**：`creation.ts:276` 和 `theater.ts:336` 的 `!== 8` 改为 `!== 5`，避免默认值总被错误注入
- **PRESETS 预设值档位化**：`creation.ts:55-61` 的 5 个内置预设数值字段更新为合法档位值（0/2.5/5/7.5/10）
- **深度分析提取提示词更新**：`deep-preset-extract.ts` 提示词从"0-10整数"改为"档位值 0/2.5/5/7.5/10"
- **AiTaskType 'create' 注册**：`ai.ts:57` 的 validTypes 追加 'create'，新增 migration 扩展 DB CHECK 约束

### 中严重度（一致性与合理性）
- **evaluateResult 阈值档位化**：`creation.ts:542,544` 的 `>= 8` 改为 `>= 7.5`，与冲突检测一致
- **applyPreset 添加 snapToTier**：`creation.ts:439-455` 对 6 个滑块字段调用 snapToTier
- **loadDraft 添加 snapToTier**：`creation.ts:646-679` 加载草稿后对滑块值吸附
- **TheaterView.vue 死代码修复**：`TheaterView.vue:965` 的 `v === 8` 改为基于 getTierIndex 查 SLIDER_TIERS
- **剧场模式过滤创作滑块**：`theater.ts:319-338` 移除 6 个创作滑块字段的复制，避免剧场误注入【创作风格指令】块
- **truncateHistory 保留 10 轮**：`ContextWeaver.ts:206` 的 minKeep 从 10 改为 20（10 轮 = 20 条消息）
- **前后端档位常量共享**：将 `src/data/sliderTiers.ts` 和 `src/utils/sliderTiers.ts` 移到 `src/shared/`，后端直接 import，删除 `slider-instructions.ts` 中重复的 TIER_VALUES/getTierIndex/30 条 *_HINTS
- **WorldbookView 删除提示文案**：`WorldbookView.vue:878` 的"此操作不可撤销"改为"删除后可在设置页回收站中恢复"
- **AppRail 标题栏背景色统一**：AppRail 始终使用 `var(--bg-base-default)`，移除 isDefaultBg 条件分支
- **system-builders.ts 类型逃逸修复**：`as any` 改为精确类型
- **theater.ts 类型修复**：`Record<string, any>` 改为 `TempCreationInstructions`

### 低严重度（代码质量）
- **删除死代码**：`creation.ts:85` 的 preGenerationContent、`ControlPanel.vue:785-790` 的 .slider-hint CSS
- **tier-label 交互优化**：添加 `user-select: none`、`tabindex="0"`、`role="button"`、`@keydown.enter`
- **formatChunk type 语义修正**：`writing.ts:1028` 的 `type: 'rewrite'` 改为 `type: 'generate'`

## Impact

- Affected specs: add-slider-tier-and-prompt-injection, add-creation-module, add-creation-draft-persistence-and-bugfix
- Affected code:
  - `src/stores/creation.ts` — 默认值判断、PRESETS、applyPreset、loadDraft、evaluateResult
  - `src/stores/theater.ts` — 移除创作滑块复制、类型修复
  - `src/stores/writing.ts` — formatChunk type 修正
  - `src/views/creation/ControlPanel.vue` — 死代码删除、可访问性
  - `src/views/TheaterView.vue` — cohesionDensity 标签映射修复
  - `src/views/WorldbookView.vue` — 删除提示文案
  - `src/components/AppRail.vue` — 背景色统一
  - `electron-main/services/ContextWeaver.ts` — truncateHistory 修复
  - `electron-main/services/context-weaver/system-builders.ts` — 类型逃逸修复
  - `electron-main/services/context-weaver/slider-instructions.ts` — 改为 import shared
  - `electron-main/ipc/ai.ts` — validTypes 追加 'create'
  - `electron-main/prompts/deep-preset-extract.ts` — 提示词档位化
  - `electron-main/db/migrations/` — 新增 migration 扩展 CHECK 约束
  - `src/shared/sliderTiers.ts`（新）、`src/shared/sliderTiers-utils.ts`（新）— 共享档位数据

## ADDED Requirements

### Requirement: 档位值一致性保障
系统 SHALL 确保所有滑块数值字段在进入 controlItems 前经过 snapToTier 吸附，包括预设应用、草稿加载、用户拖动三个入口。

#### Scenario: 应用内置预设
- **WHEN** 用户点击预设"快节奏情节推进"
- **THEN** 6 个滑块值均为合法档位值（如 narrativePace=7.5），档位标签栏对应档位高亮

#### Scenario: 加载旧草稿
- **WHEN** 系统加载档位化前保存的草稿（含 narrativePace=8）
- **THEN** 加载后 narrativePace 被吸附为 7.5 或 10，档位标签栏正确高亮

### Requirement: 剧场模式与创作模式隔离
系统 SHALL 确保剧场模式不注入创作模块的【创作风格指令】块，剧场模式仅注入剧场专属指令。

#### Scenario: 剧场模式调用 LLM
- **WHEN** 用户在剧场页面发送消息
- **THEN** System 消息包含剧场推演指令，不包含【创作风格指令】块

### Requirement: AiTaskType 完整注册
系统 SHALL 确保所有 AiTaskType 枚举值在 IPC handler 和 DB CHECK 约束中注册，避免任务类型被错误映射。

#### Scenario: 创作模块发起 LLM 调用
- **WHEN** creation store 发起 `type: 'create'` 的 LLM 调用
- **THEN** ai_tasks 表记录 type='create'，不触发"未知类型"警告

## MODIFIED Requirements

### Requirement: 滑块档位化提示词注入
**修改前**：6 个滑块的数值通过 buildTempInstructions 注入 L2 临时指令，cohesionDensity 默认值 8。
**修改后**：6 个滑块的档位提示词通过 buildSliderInstruction 注入独立【创作风格指令】块，cohesionDensity 默认值 5。所有判断条件统一使用 `!== 5`，PRESETS 预设值均为合法档位值。

### Requirement: 历史消息截断
**修改前**：totalTokens > 32000 时保留最新 10 条消息。
**修改后**：totalTokens > 32000 时保留最新 10 轮（20 条消息），确保对话轮完整。

## REMOVED Requirements

### Requirement: 前后端档位常量重复定义
**Reason**: 后端 slider-instructions.ts 完整复制了前端的 TIER_VALUES/getTierIndex/30 条 *_HINTS，维护风险高。
**Migration**: 将档位数据移到 src/shared/ 共享目录，前后端统一 import。
