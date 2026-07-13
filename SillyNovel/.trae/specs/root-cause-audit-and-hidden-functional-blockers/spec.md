# 根因分析与隐藏功能阻碍审查 Spec

## Why
近期连续出现字号不生效、蒸馏超时、滚动条不可见等 bug，每次都是在用户报错后才被发现。这些 bug 表面看是各自独立的问题，但深层有共同根因：开发过程中缺乏对"配置值是否合理"、"第三方库行为是否如预期"、"默认状态是否可用"的系统性验证。如果只修复表面 bug 而不排查同类隐藏缺陷，类似问题会反复出现。本次审查旨在：1）分析这些 bug 产生的根因；2）全面排查所有"表面看没问题但实际会阻碍功能运行"的隐藏设计缺陷，特别但不限于超时配置。

## What Changes
- **根因分析**：分析近期 bug 产生的开发流程根因，识别哪些环节缺失了验证导致 bug 漏入
- **超时设计全面审查（重点）**：不仅审核超时值是否动态计算，更要审核超时层级关系是否正确（渲染进程兜底 > 主进程动态 > Worker 分段 > LLMService AbortSignal）、超时触发后的错误处理是否友好（用户看到什么提示）、超时是否可重试、超时单位是否一致（ms vs s）
- **隐藏功能阻碍审查**：排查所有"表面看没问题但实际会阻碍功能运行"的设计缺陷，包括：配置默认值不合理（如默认关闭关键功能）、错误处理吞错导致用户无感知、异步操作无竞态保护导致状态错乱、CSS 变量未定义导致样式失效、IPC 参数可选但实际必需导致 undefined 传入
- **配置合理性审查**：排查所有用户可配置项的默认值是否合理（如默认超时、默认并发数、默认 maxTokens、默认 humanityLevel 等），是否存在默认值导致功能不可用的情况
- **错误链路完整性审查**：排查所有 LLM 调用失败时的错误链路（Worker → 主进程 → IPC → 渲染进程 → UI 提示），确认用户能看到有意义的错误信息而非静默失败

## Impact
- Affected specs: `audit-common-pattern-issues-from-recent-bugs`（前置，已修复四类共性问题）、`competition-level-final-audit`（比赛级审核）、`fix-font-format-deepanalysis-bugs`（字号/排版/深度分析修复）
- Affected code: 全项目（electron-main/ + src/），重点：
  - 所有超时相关代码（main.ts / LLMService.ts / dynamicTimeout.ts / preload.ts / Worker 文件）
  - 所有 LLM 调用链路（蒸馏/续写/仿写/排版/对话补全/剧场/深度分析）
  - 所有错误处理路径（try-catch / .catch / Promise.allSettled）
  - 所有配置默认值（settings store / apiConfig / getConfigStore）
  - 所有 IPC handler 的参数校验

## ADDED Requirements

### Requirement: 超时层级关系必须正确
系统 SHALL 确保所有 LLM 调用链路的超时层级关系正确：渲染进程兜底超时 > 主进程整体超时 > Worker/分段超时 > LLMService AbortSignal 超时。低层超时必须先于高层超时触发，避免高层超时先触发导致低层资源未释放。

#### Scenario: 蒸馏链路超时层级
- **WHEN** 用户执行蒸馏任务
- **THEN** LLMService AbortSignal 超时（单次 fetch） < Worker 分段超时（单段 LLM 调用） < 主进程整体超时（整个蒸馏任务） < 渲染进程兜底超时（防御主进程无响应）
- **AND** 每层超时触发后有对应的资源清理（fetch abort / Worker terminate / timer clear）

#### Scenario: 续写链路超时层级
- **WHEN** 用户执行续写
- **THEN** LLMService AbortSignal 超时 < 主进程 ai:call-stream 动态超时 < 渲染进程 SAFETY_TIMEOUT_MS 兜底
- **AND** 超时后流式监听器被正确移除

### Requirement: 超时触发后用户可见友好提示
系统 SHALL 确保所有超时触发后用户能看到有意义的中文提示，不出现静默失败或技术堆栈暴露。超时提示应包含：操作名称、超时时长、建议操作（如"请缩短文本后重试"或"请检查网络连接"）。

#### Scenario: 蒸馏超时用户提示
- **WHEN** 蒸馏任务超时
- **THEN** 前端显示"深度分析超时，请缩短文本或稍后重试"提示
- **AND** 不出现静默失败或英文错误堆栈

#### Scenario: 续写超时用户提示
- **WHEN** 续写 LLM 调用超时
- **THEN** 前端显示"续写超时，请稍后重试"提示
- **AND** 编辑器恢复可编辑状态（解除 isGenerating 锁定）

### Requirement: 配置默认值不得阻碍功能可用
系统 SHALL 确保所有用户可配置项的默认值不会导致核心功能不可用。包括：默认超时足够宽泛、默认并发数合理、默认 maxTokens 足够生成有意义内容、默认 humanityLevel/aiLevel 不会关闭关键功能。

#### Scenario: 新用户首次使用
- **WHEN** 新用户安装应用后首次使用各项功能（续写/蒸馏/仿写/排版/剧场）
- **THEN** 所有功能在默认配置下可用
- **AND** 不出现因默认超时过短、默认 maxTokens 过小、默认并发数过高导致的功能失败

### Requirement: 错误链路完整不吞错
系统 SHALL 确保所有 LLM 调用失败时错误信息能完整传递到 UI，不出现中间环节吞错导致用户无感知。Promise.allSettled 的 rejected 结果必须被收集并提示，try-catch 的 catch 块必须有 message.error 或等价提示。

#### Scenario: 蒸馏部分失败
- **WHEN** 深度分析 'all' 模式下部分模式（如角色）失败
- **THEN** 前端显示"角色提取失败：[原因]"警告提示
- **AND** 其他成功的模式结果仍可用

#### Scenario: 续写流式错误
- **WHEN** 续写流式调用中途出错
- **THEN** 前端显示错误提示
- **AND** isGenerating 恢复为 false，编辑器可编辑

## MODIFIED Requirements
无

## REMOVED Requirements
无
