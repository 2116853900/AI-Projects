# 自定义系统前缀注入 Spec

## Why

用户需要一个标准的 prompt 工程能力：在设置中预设一段文本，该文本作为第一条 system 消息注入到所有 LLM 请求中，置于风格卡、角色卡、世界书等指令之前。此功能类似 SillyTavern 的自定义系统提示、OpenAI Playground 的 system message 编辑，是 AI 写作工具的通用配置项。默认关闭、内容为空，前缀完全由用户自行输入。

## What Changes

- ConfigStore 新增 `customSystemPrefix`（string，默认空）和 `customPrefixEnabled`（boolean，默认 false）两个字段
- LLMService.callLLM 作为单一注入点，在调用前检查配置并注入前缀
- SettingsView.vue 新增"自定义系统前缀"配置区域（textarea + switch + 保存）
- 前端 settings store 新增两个字段，通过现有 `settings.get/set` IPC 读写

## Impact

- Affected specs: 无（新独立功能）
- Affected code:
  - `electron-main/services/ConfigStore.ts`（新增字段默认值）
  - `electron-main/services/LLMService.ts`（callLLM 注入逻辑）
  - `src/views/SettingsView.vue`（UI 控件）
  - `src/stores/settings.ts`（前端状态，如存在；否则在 SettingsView 内 ref 管理）

## ADDED Requirements

### Requirement: 自定义系统前缀配置

系统 SHALL 在设置页提供"自定义系统前缀"配置区域，包含一个多行文本输入框和一个启用开关，用户可输入任意文本并选择是否启用。

#### Scenario: 默认状态
- **WHEN** 用户首次打开设置页
- **THEN** 自定义系统前缀文本框为空，开关为关闭状态

#### Scenario: 保存配置
- **WHEN** 用户输入前缀文本并点击保存
- **THEN** 配置持久化到 electron-store，刷新页面后配置仍然存在

### Requirement: 前缀注入

系统 SHALL 在每次调用 LLM 时，如果 `customPrefixEnabled` 为 true 且 `customSystemPrefix` 非空，将该文本作为第一条 system 消息插入到 messages 数组最前面。

#### Scenario: 开启状态下续写
- **WHEN** 用户开启前缀功能并输入文本，然后执行续写
- **THEN** 发送给 LLM 的 messages 数组中，第一条为 `{ role: 'system', content: 用户输入的文本 }`，位于所有其他 system 消息之前

#### Scenario: 关闭状态下续写
- **WHEN** 用户关闭前缀功能（或文本为空），然后执行续写
- **THEN** 发送给 LLM 的 messages 数组中不包含自定义前缀

#### Scenario: 所有调用路径覆盖
- **WHEN** 用户在续写、仿写、分支、蒸馏、深度分析、剧场推演、AI 写作建议任一路径中触发 LLM 调用
- **THEN** 前缀注入均生效（因在 LLMService.callLLM 单一入口注入）

## MODIFIED Requirements

### Requirement: LLMService.callLLM 消息处理

LLMService.callLLM 在构建请求前 SHALL 检查 ConfigStore 中的 customPrefixEnabled 和 customSystemPrefix，若启用且非空，在 messages 数组头部插入 `{ role: 'system', content: customSystemPrefix }`。

#### Scenario: 注入前缀
- **WHEN** callLLM 被调用且 customPrefixEnabled=true 且 customSystemPrefix 非空
- **THEN** messages 数组头部被插入前缀 system 消息，随后才发送给 LLM API

#### Scenario: 不注入前缀
- **WHEN** callLLM 被调用但 customPrefixEnabled=false 或 customSystemPrefix 为空
- **THEN** messages 数组保持原样，不注入前缀
