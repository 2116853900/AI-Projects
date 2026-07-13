# 地毯式全面 Bug 审核 Spec

## Why
上一轮 fix-audit-findings 修复了 22 个已知问题，但项目累计 30000+ 行源码、历经多轮迭代，可能存在未被覆盖的回归 bug、逻辑缺陷、资源泄漏、类型不一致等问题。用户要求"全面从头审核，地毯式无死角覆盖"，需对所有源码模块进行系统性审查。

## What Changes
- 对全部源码模块执行地毯式 bug 审核（只读审查，不改代码）
- 覆盖 10 个审核维度：功能正确性、类型安全、IPC 一致性、错误处理、资源泄漏、竞态条件、安全性、性能、设计一致性、边界条件
- 按模块分区并行审核，输出结构化问题清单（含文件、行号、严重度、复现路径、修复建议）
- 重点关注大型文件和最近修改区域：main.ts(~4588行)、LLMService.ts(~1172行)、DeepAnalysisPanel.vue(~1294行)、DetailPanel.vue(~1201行)、writing.ts(~934行)、App.vue(~735行)
- 验证 Ollama 本地模型集成的完整性和正确性

## Impact
- Affected specs: fix-audit-findings（上一轮修复，需验证无回归）
- Affected code: 全部源码（electron-main/ + src/）
- 审核产出：问题清单 → 后续修复 spec 的输入

## ADDED Requirements

### Requirement: 全模块覆盖审核
系统 SHALL 对所有源码文件执行 bug 审核，无遗漏模块。

#### Scenario: 模块覆盖完整
- **WHEN** 审核完成
- **THEN** 以下模块全部审查完毕：主进程核心、服务层、Worker、DB、Stores、顶层视图、writer/characters/style-lab/theater/worldbook 子目录、components、App.vue、配置文件

### Requirement: 多维度审查
系统 SHALL 从 10 个维度审查每个文件。

#### Scenario: 维度覆盖完整
- **WHEN** 审查单个文件
- **THEN** 检查功能正确性、类型安全、IPC 一致性、错误处理、资源泄漏、竞态条件、安全性、性能、设计一致性、边界条件

### Requirement: 问题分级
审核发现 SHALL 按严重度分级。

#### Scenario: 严重度分类
- **WHEN** 发现问题
- **THEN** 标注为 🔴严重（阻断/崩溃/数据丢失）、🟠高危（功能错误/体验严重受损）、🟡中危（边界问题/体验瑕疵）、🔵低危（代码质量/潜在风险）

### Requirement: Ollama 集成验证
系统 SHALL 验证本地 LLM 集成的完整性。

#### Scenario: 本地模型链路完整
- **WHEN** 审查 LLMService.ts 的 callLocalAPI
- **THEN** 验证 modelProvider 切换逻辑、请求构造、响应解析、错误处理、并发控制、与云端路径的一致性

## MODIFIED Requirements
（无）

## REMOVED Requirements
（无）
