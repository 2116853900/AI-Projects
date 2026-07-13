# SillyNovel 业务逻辑与前端 UI 审计 Spec

## Why

SillyNovel 已完成多轮加固（harden-sillynovel-final-round / comprehensive-bug-audit-v2 等），均通过 vue-tsc / npm test / repack 验证。但前期审计维度偏向代码层与运行时错误捕获，**对业务逻辑正确性与前端 UI 隐患的深度审计不足**。本次以"业务正确性 + UI 健壮性"双重视角，对 6 个核心领域执行一次纯研究型审计，输出结构化问题清单与严重程度评级，作为后续修复优先级判断的依据。

**本次审计为研究任务，不修改任何代码。**

## What Changes

- **维度 1：项目上下文绑定审计** — 检查 `src/stores/` 下 writing/theater/character/worldbook/style 五个 store 在 `currentProjectId` 变化时是否正确响应、是否数据隔离、是否有全局状态泄漏
- **维度 2：LLM 调用链路完整性** — 审计 `LLMService.ts` 的 callLLM/SSE 解析/重试/超时/截断检测，覆盖 OpenAI 兼容 + Anthropic + 本地 Ollama 三种 provider 的 edge case
- **维度 3：蒸馏（Distill）流程** — 审计 `DistillWorker.ts` 与 `distill-worker-entry.ts`，覆盖 Worker 异常退出、项目 ID 校验、部分结果写入、取消语义
- **维度 4：前端 UI 问题** — 检查 v-if/v-show 混用、v-for 缺 key、watch immediate/deep 误用、computed 副作用、props 类型校验、`!` 非空断言安全性
- **维度 5：导入导出功能** — 审计 `main.ts` 中 project:export / project:import / project:import-confirm，覆盖重复 ID、完整性校验、大文件内存
- **维度 6：错误处理一致性** — 检查 IPC handler 错误返回格式、前端 IPC 错误处理模式、withErrorHandler 覆盖范围

## Impact

- Affected specs: 无（本次为纯审计，不修改任何 spec 或代码）
- Affected code（仅作审查对象，不修改）:
  - `src/stores/{writing,theater,character,worldbook,style,settings}.ts`
  - `electron-main/services/LLMService.ts`
  - `electron-main/workers/{DistillWorker,distill-worker-entry}.ts`
  - `electron-main/main.ts`（导入导出 + IPC 注册部分）
  - `electron-main/ipc-utils.ts`
  - `src/views/**/*.vue` 与 `src/components/*.vue`
- 产出文件：本审计报告内嵌在最终回复中（不创建额外的 .md 文件，遵循"NEVER proactively create documentation files"原则）

## ADDED Requirements

### Requirement: 六维度独立审计

系统 SHALL 对以下 6 个维度独立审计，每个维度输出一份问题清单：

1. **项目上下文绑定** — writing/theater/character/worldbook/style 五个 store 是否在 currentProjectId 变化时正确刷新与隔离
2. **LLM 调用链路** — callLLM 入口分发、SSE 解析、JSON 容错、超时处理、重试逻辑、截断检测
3. **蒸馏流程** — Worker 生命周期管理、项目 ID 校验、部分结果写入风险、取消语义
4. **前端 UI** — v-if/v-show、v-for key、watch immediate/deep、computed 副作用、props 类型校验、`!` 断言
5. **导入导出** — 重复 ID 处理、完整性校验、大文件内存压力、事务化回滚
6. **错误处理一致性** — IPC handler 返回格式、前端处理模式、withErrorHandler 覆盖率

#### Scenario: 项目切换数据隔离验证

- **WHEN** 用户从项目 A 切换到项目 B
- **THEN** writing/theater/character/worldbook/style 五个 store 应立即清空项目 A 的状态
- **AND** 在途的续写/蒸馏/剧场请求应被中止，旧结果不污染项目 B
- **AND** 全局 settings 不应被项目切换影响（设计如此）

#### Scenario: LLM 调用 edge case 覆盖

- **WHEN** 审计 LLMService
- **THEN** 覆盖 SSE 解析的空 chunk / [DONE] / JSON 解析失败 / 网络中断
- **AND** 覆盖 OpenAI 与 Anthropic 的重试逻辑对称性
- **AND** 覆盖截断检测的双分支（finish_reason=length / stop_reason=max_tokens）
- **AND** 覆盖超时与取消（AbortSignal.timeout + AbortSignal.any）

#### Scenario: 蒸馏 Worker 安全性验证

- **WHEN** 蒸馏过程中 Worker 异常退出或被取消
- **THEN** 主进程应通过 exit/error 事件拒绝 pending Promise
- **AND** 不应将部分结果写入 DB
- **AND** 单例 activeDistillWorker 防止并发蒸馏

#### Scenario: 前端 UI 隐患发现

- **WHEN** 审计 Vue 组件
- **THEN** 列出所有 v-for 缺 key 或用 index 作 key 的位置
- **AND** 列出所有 watch 的 immediate/deep 使用情况及合理性
- **AND** 列出所有 computed 中修改 state 的副作用
- **AND** 列出所有 `!` 非空断言使用并评估安全性

#### Scenario: 导入导出健壮性验证

- **WHEN** 审计 project:import / project:export
- **THEN** 检查导入时必需文件清单校验
- **AND** 检查 overwrite/new 两种策略的事务化与回滚
- **AND** 检查大文件读入内存的内存压力风险
- **AND** 检查孤立关系的处理（character_relations 引用不存在的 character）

#### Scenario: 错误处理一致性验证

- **WHEN** 审计 IPC handler 与前端错误处理
- **THEN** 列出 withErrorHandler 返回格式与内部 try-catch 返回格式的不一致
- **AND** 列出前端 IPC 错误处理的三种模式（console.error / message.error / throw）的分布
- **AND** 验证 withErrorHandler 是否覆盖全部 ipcMain.handle/on

### Requirement: 严重程度评级标准

每个问题 SHALL 标注以下四种严重程度之一：

- **CRITICAL** — 数据丢失、安全漏洞、崩溃、功能完全不可用
- **HIGH** — 功能错误、数据污染、并发竞态、用户体验严重受损
- **MEDIUM** — 边界 case 处理不当、错误提示不友好、可维护性差
- **LOW** — 代码风格、注释缺失、性能微小损耗、可读性优化

### Requirement: 审计证据规范

每个审计发现 SHALL 包含：

- 具体文件路径（绝对路径或相对项目根的路径）
- 具体行号或行号范围
- 问题描述（清晰说明问题本质）
- 严重程度（CRITICAL/HIGH/MEDIUM/LOW）
- 修复建议（如适用，简短指向修复方向，不写具体代码）

**禁止**：凭记忆或推测的判断、无具体位置的空泛描述。

### Requirement: 最终审计报告格式

审计结果 SHALL 汇总为一份完整报告，内嵌在最终回复中（不创建 .md 文件），格式如下：

```
# SillyNovel 业务逻辑与前端 UI 审计报告

## 审计概要
- 审计日期：2026-07-09
- 审计范围：6 维度
- 总体结论：[通过 / 有条件通过 / 不通过]
- 问题统计：CRITICAL X / HIGH Y / MEDIUM Z / LOW W

## 一、项目上下文绑定问题清单
（按严重程度排序，每个问题含路径+行号+描述+评级+建议）

## 二、LLM 调用链路问题清单
...

## 三、蒸馏流程问题清单
...

## 四、前端 UI 问题清单
...

## 五、导入导出问题清单
...

## 六、错误处理一致性问题清单
...

## 七、综合结论与修复优先级建议
（按 CRITICAL→HIGH→MEDIUM→LOW 顺序列出建议修复路径）
```

## MODIFIED Requirements

无（本次为纯审计，不修改任何现有需求）

## REMOVED Requirements

无

## 与现有审计的区别

| 维度 | 现有审计（final-comprehensive-audit / deep-exhaustive-audit 等） | 本次审计 |
|------|----------|-------------|
| 审计焦点 | 功能完整性、运行时错误、监听器泄漏 | 业务逻辑正确性 + UI 隐患 |
| 6 维度 | 分散在多个 spec 中 | 集中在一份报告中独立分析 |
| LLM 调用链路 | 仅验证流程存在 | 深入 SSE/重试/截断/超时 edge case |
| 蒸馏流程 | 仅验证 Worker 退出处理 | 增加项目 ID 校验、部分结果写入、取消语义 |
| 前端 UI | 仅检查监听器泄漏 | 增加 v-if/v-show/key/watch/computed/`!` 全面检查 |
| 导入导出 | 仅 e2e 测试 | 增加大文件内存、孤立关系、事务化分析 |
| 错误处理 | 仅检查 withErrorHandler 覆盖率 | 增加前端 IPC 错误处理模式一致性分析 |
| 产出 | 修改代码 + 报告 | 仅报告，不修改代码 |
