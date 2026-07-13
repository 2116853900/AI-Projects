# 修复深度分析预设输出和续写上下文 Spec

## Why
1. 深度分析点击"分析预设"无输出内容：Worker Thread 端 `distill-worker-entry.ts` 的 mode 分派中 `preset` 没有独立解析分支，走到了 `else`（style 路径），调用 `parseStyleJson()` 把预设 JSON 数组错误解析为 StyleFingerprint 对象，导致返回结果类型不匹配，`isPresetResult` 守卫失败。
2. 进度条不对：preset 走错解析路径后，进度事件推送可能与实际段数不同步。
3. 续写上下文当前强制读取编辑器全文，用户无法手动编辑上下文。

## What Changes
- **BUGFIX**: Worker Thread 端 `distill-worker-entry.ts` 新增 `mode === 'preset'` 独立解析分支，调用 `parsePresetJson`（新建函数）解析预设 JSON 数组
- **BUGFIX**: 修复 preset 模式进度推送逻辑，确保 `distill.onProgress` 事件正确推送段数信息
- **CHANGE**: ContinuePanel.vue 续写上下文从只读编辑器预览改为用户可编辑的 textarea
- **CHANGE**: creation.ts `generateContinue()` 改为接收可选的 `customContext` 参数

## Impact
- Affected specs: 无
- Affected code: `electron-main/workers/distill-worker-entry.ts`, `src/views/creation/ContinuePanel.vue`, `src/stores/creation.ts`

## ADDED Requirements

### Requirement: Preset 模式独立解析分支
系统 SHALL 在 Worker Thread 端为 `mode === 'preset'` 提供独立的 JSON 解析分支，解析结果为 `PresetCard[]`。

#### Scenario: Preset 分析成功返回
- **WHEN** 用户选择"分析预设"并确认开始
- **THEN** Worker Thread 需有专有的 `parsePresetJson` 解析 LLM 返回的预设 JSON 数组 `[{name, description, controlItems}, ...]`
- **AND** 解析结果需与 `isPresetResult` 类型守卫要求一致（数组、元素含 `name` 和 `controlItems`、不含 `title`）

### Requirement: Preset 模式进度推送
系统 SHALL 在 preset 模式下通过 `distill.onProgress` 事件正确推送分段进度。

#### Scenario: Preset 进度条正常显示
- **WHEN** preset 分析执行中
- **THEN** 前端 `distillProgress` ref 能收到正确的 `total` 和 `current` 值
- **AND** 进度条 `v-if="distillProgress.total > 0"` 能正常渲染

## MODIFIED Requirements

### Requirement: 续写上下文用户可编辑
系统 SHALL 将续写上下文从只读编辑器预览改为用户可编辑的 textarea 控件。

#### Scenario: 用户编辑续写上下文
- **WHEN** 用户打开续写面板
- **THEN** 续写上下文区域显示为可编辑的 textarea（初始值同步编辑器当前内容）
- **AND** 用户可自由编辑上下文文本
- **AND** 字数统计实时反映当前 textarea 中的内容

#### Scenario: 续写使用用户编辑的上下文
- **WHEN** 用户点击"重新续写"
- **THEN** `generateContinue()` 使用 textarea 中用户编辑后的文本作为 userInput（而非编辑器原文）
- **AND** 生成结果追加到编辑器末尾（行为不变）
