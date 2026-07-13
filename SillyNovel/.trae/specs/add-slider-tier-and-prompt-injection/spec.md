# 滑块档位化与提示词注入 Spec

## Why

创作模块的 6 个滑块（叙事节奏/情绪强度/信息释放密度/对话与叙述比例/衔接紧密度/情节转折强度）当前为 0-10 连续整数，语义模糊且后端只注入数值（如"叙事节奏：5/10"）而非可执行的 LLM 指令。需要将连续值改造为 5 档离散选择，每个档位携带三层数据（档位标签/用户说明词/LLM 提示词），让用户直观选择、LLM 精确理解。

## What Changes

- 6 个滑块改造为 5 档离散选择，吸附值固定为 `0 / 2.5 / 5 / 7.5 / 10`
- 前端每个滑块组件新增：档位标签栏（5 个标签水平排列，当前档位高亮）+ 用户说明词（10px 灰色小字，实时显示当前档位说明）
- 滑块支持点击档位标签快速跳转
- 衔接紧密度滑块的显示条件从仅 `continue` 模式扩展为 `continue` 和 `rewrite` 模式
- 后端新建 `slider-instructions.ts`，根据滑块数值映射到对应档位的 LLM 提示词
- 在 `buildSystemMessages` 末尾注入独立的【创作风格指令】块
- **BREAKING**：`cohesionDensity` 默认值从 `8` 改为 `5`（档位3：紧密·默认衔接，与文档"默认档位"一致）
- **BREAKING**：从 `buildTempInstructions` 中移除 6 个滑块的数值注入（如"叙事节奏：5/10"），改为在 System 消息末尾注入 LLM 提示词块，避免信息冗余
- 修正冲突检测规则：`plotTwistIntensity >= 8` 调整为 `plotTwistIntensity >= 7.5`（档位4及以上触发，因为档位4吸附值为 7.5）

## Impact

- Affected code:
  - `src/views/creation/ControlPanel.vue`（6 个滑块 UI 改造）
  - `src/stores/creation.ts`（`cohesionDensity` 默认值 8→5）
  - `src/utils/sliderTiers.ts`（新建，前端档位工具函数）
  - `src/data/sliderTiers.ts`（新建，6×5 档位三层数据）
  - `electron-main/services/context-weaver/slider-instructions.ts`（新建，后端档位→LLM 提示词映射）
  - `electron-main/services/context-weaver/system-builders.ts`（从 `buildTempInstructions` 移除 6 个滑块数值注入）
  - `electron-main/services/ContextWeaver.ts`（在 `buildSystemMessages` 末尾注入【创作风格指令】块）
  - `electron-main/types/creation.ts`（`TempCreationInstructions` 字段注释更新，数值范围 0-10 改为档位值 0/2.5/5/7.5/10）

## ADDED Requirements

### Requirement: 滑块档位化 UI

系统 SHALL 将 6 个创作滑块改造为 5 档离散选择，每个档位包含三层数据（档位标签、用户说明词、LLM 提示词）。

#### Scenario: 拖动滑块自动吸附
- **WHEN** 用户拖动滑块到任意位置后松开
- **THEN** 滑块值自动吸附到最近的档位值（0 / 2.5 / 5 / 7.5 / 10），档位标签栏高亮对应档位，用户说明词实时更新为该档位的说明文本

#### Scenario: 点击档位标签快速跳转
- **WHEN** 用户点击档位标签栏中的某个档位标签
- **THEN** 滑块值跳转到该档位的吸附值，标签高亮，说明词更新

#### Scenario: 衔接紧密度条件显示
- **WHEN** 创作模式为 `writing`
- **THEN** 衔接紧密度滑块及其所有 UI 元素隐藏
- **WHEN** 创作模式为 `continue` 或 `rewrite`
- **THEN** 衔接紧密度滑块显示

### Requirement: 用户说明词显示

系统 SHALL 在每个滑块的档位标签栏正下方显示当前选中档位的完整用户说明词。

#### Scenario: 说明词实时更新
- **WHEN** 滑块值变化（拖动或点击档位标签）
- **THEN** 说明词文本立即更新为当前档位的说明文本，字体为 10px（`var(--body-xs-font-size)`），颜色为 `var(--text-tertiary)`，行高 1.5，最大宽度与滑块轨道等宽

### Requirement: 后端 LLM 提示词注入

系统 SHALL 在 ContextWeaver 的 System 消息末尾注入独立的【创作风格指令】块，内容为当前各滑块档位对应的精简 LLM 提示词。

#### Scenario: 滑块有值时注入
- **WHEN** `tempCreationInstructions` 中任一滑块字段（narrativePace/emotionalIntensity/infoDensity/dialogueRatio/cohesionDensity/plotTwistIntensity）不为 undefined
- **THEN** System 消息末尾追加 `【创作风格指令】\n{各档位提示词换行拼接}` 块

#### Scenario: 所有滑块无值时跳过
- **WHEN** `tempCreationInstructions` 为 undefined 或所有滑块字段均为 undefined
- **THEN** 不注入【创作风格指令】块

## MODIFIED Requirements

### Requirement: buildTempInstructions 滑块注入

`buildTempInstructions` 中 6 个滑块字段（narrativePace/emotionalIntensity/infoDensity/dialogueRatio/cohesionDensity/plotTwistIntensity）的数值注入（如"- 叙事节奏：5/10"）SHALL 被移除，改为由独立的【创作风格指令】块在 System 消息末尾注入。其他非滑块字段（wordCount/perspective/emotionalTone/plotDirection/characterIntentions 等）的注入逻辑保持不变。

### Requirement: cohesionDensity 默认值

`cohesionDensity` 默认值 SHALL 从 `8` 改为 `5`（档位3：紧密·默认衔接），与文档"适合大多数续写场景的默认档位"描述一致。`isControlModified('cohesionDensity')` 的判断基准同步从 `!== 8` 改为 `!== 5`。

### Requirement: 冲突检测规则调整

冲突检测规则2（`plotTwistIntensity >= 8 && emotionalTone === '舒缓'`）SHALL 调整为 `plotTwistIntensity >= 7.5`（档位4吸附值及以上触发），因为档位4的吸附值为 7.5，原 `>= 8` 条件在吸附后只有档位5（值10）才满足，过于严格。

## REMOVED Requirements

### Requirement: 旧版 SLIDER_HINTS 文本映射

**Reason**: 被新的档位三层数据（档位标签/用户说明词/LLM 提示词）替代，旧版 6 段连续文本映射不再需要。
**Migration**: `ControlPanel.vue` 中的 `SLIDER_HINTS` 常量和 `getSliderHint` 函数删除，由 `src/data/sliderTiers.ts` 提供档位数据驱动 UI。
