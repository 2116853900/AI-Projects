# 穷尽迭代式全局 Bug 审计 v4 Spec

## Why

v3 审计已完成 5 轮迭代，修复 16 个问题，第 5 轮零新问题。但用户反馈"目前一直会检查出 bug"，表明 v3 的 13 维度审计仍存在盲区：

- **v3 侧重静态结构与类型一致性**，对运行时错误恢复路径、边界条件、事务原子性等动态行为覆盖不足
- **v3 未审计 Worker 线程错误传播**：distill worker / style worker 的异常是否正确冒泡到主进程并反馈用户
- **v3 未审计 SSE 流式错误处理**：网络中断、部分 chunk、畸形 JSON 的恢复路径
- **v3 未审计数据库事务原子性**：多语句操作（如 project:import-confirm 批量插入）是否在失败时回滚
- **v3 未审计边界条件**：空项目、零角色、超长文本、空字符串输入的防御性处理
- **v3 未审计状态机一致性**：writing/theater/style 状态转换是否有非法路径
- **v3 未审计 IPC 参数校验**：所有 IPC handler 的入参是否做类型/范围校验后再使用
- **v3 未审计异步错误传播**：unhandledRejection / uncaughtException 是否被捕获并记录

本次 v4 审计目标是**在 v3 基线之上扩展 10 个新维度**，并对 v3 的 13 维度做新鲜视角复审，循环迭代直到**连续 3 轮零新问题**（比 v3 的 2 轮更严格）。

## What Changes

- **v3 13 维度新鲜视角复审**：不假设 v3 修复正确，重新逐项验证
- **新增 10 个审计维度**：
  1. 运行时错误恢复路径（IPC 失败后的状态清理）
  2. Worker 线程错误传播（distill/style worker 异常冒泡）
  3. SSE 流式错误处理（中断/部分 chunk/畸形 JSON 恢复）
  4. 数据库事务原子性（多语句操作回滚）
  5. 边界条件防御（空项目/零角色/超长文本/空字符串）
  6. 状态机一致性（writing/theater/style 状态转换合法性）
  7. IPC 参数校验（入参类型/范围校验）
  8. 异步错误传播（unhandledRejection/uncaughtException 捕获）
  9. 文件系统操作安全（路径拼接/编码/权限）
  10. 内存与资源管理（大文本编辑/历史累积/编辑器状态）
- **迭代标准加严**：连续 3 轮零新问题（v3 为 2 轮）
- **不引入新功能**：仅修复 bug，不做重构/优化/增强

## Impact

- Affected specs:
  - `exhaustive-iterative-bug-audit-v3`（本次作为基线，复审其 13 维度修复）
  - `add-narrative-constraint-fingerprint`（验证四层指纹在新维度下的健壮性）
  - `upgrade-style-lab-three-layer-fingerprints`（验证三层指纹在新维度下的健壮性）
- Affected code: 全项目 `electron-main/` + `src/` + `electron-main/workers/` + DB migrations，具体文件随审计发现而定

## ADDED Requirements

### Requirement: v3 修复新鲜视角复审

系统 SHALL 不假设 v3 的 16 个 Fix 修复正确，重新逐项验证每个 Fix 的实际代码状态是否符合 v3 spec 描述。

#### Scenario: v3 Fix 1-16 复审

- **WHEN** 逐项检查 v3 tasks.md 中记录的 16 个 Fix（Fix 1-16）
- **THEN** 每个 Fix 的代码实际状态与 v3 描述一致
- **AND** 修复未被后续操作回退或破坏
- **AND** 修复引入的代码本身无新 bug

### Requirement: 新增 10 维度穷尽审计

系统 SHALL 对全项目执行 10 个新维度的穷尽式审计，每个维度必须给出明确的"通过/不通过"结论，不通过项必须附具体证据（文件:行号 + 问题描述）。

#### Scenario: 运行时错误恢复路径

- **WHEN** 检查所有 IPC handler 在操作失败后的状态清理
- **THEN** IPC 失败时，前端 store 的 isGenerating / isLoading 状态正确重置
- **AND** IPC 失败时，部分写入的数据被回滚或标记为无效
- **AND** IPC 失败时，用户看到中文错误提示而非卡死或白屏
- **AND** IPC 失败后，用户可以重试操作而非需要重启应用

#### Scenario: Worker 线程错误传播

- **WHEN** 检查 distill worker / style worker 的异常处理
- **THEN** Worker 内部的 try-catch 捕获所有同步和异步异常
- **AND** Worker 异常通过 postMessage 错误类型消息冒泡到主进程
- **AND** 主进程收到 Worker 错误后，正确清理 Worker 线程资源
- **AND** Worker 错误反馈给用户为中文提示，不暴露技术栈
- **AND** Worker 超时（如 60 秒无响应）有兜底处理

#### Scenario: SSE 流式错误处理

- **WHEN** 检查 callStream 的 SSE 流式解析
- **THEN** 网络中断时，流式回调正确触发 onError 并清理资源
- **AND** 部分 chunk（不完整 JSON）被缓冲拼接，不直接 JSON.parse 崩溃
- **AND** 畸形 JSON 被跳过并记录日志，不中断整个流
- **AND** `[DONE]` 标记正确处理，流式正常结束
- **AND** AbortController.abort() 后，pending fetch 的回调不再触发状态更新

#### Scenario: 数据库事务原子性

- **WHEN** 检查所有多语句数据库操作（如 project:import-confirm 批量插入、character 批量更新）
- **THEN** 多语句操作使用 db.transaction() 包裹
- **AND** 任一语句失败时，整个事务回滚
- **AND** 事务失败后，数据库状态保持一致（无孤儿记录）
- **AND** 事务失败后，前端收到错误提示并可重试

#### Scenario: 边界条件防御

- **WHEN** 检查以下边界条件的处理
- **THEN** 空项目（无章节/无角色/无世界书）时 UI 不崩溃
- **AND** 零角色时续写/剧场/仿写不崩溃，给出友好提示
- **AND** 超长文本（>10000 字符）编辑器不卡顿，IPC 传递不截断
- **AND** 空字符串输入（userInput 为空）时 LLM 调用被阻止或兜底
- **AND** null/undefined 参数传入 IPC handler 时被防御性处理
- **AND** 极长历史（>100 条消息）时 ContextWeaver 截断正常工作

#### Scenario: 状态机一致性

- **WHEN** 检查 writing/theater/style store 的状态转换
- **THEN** isGenerating 为 true 时，新的续写请求被阻止或排队
- **AND** 项目切换时，所有进行中的操作被 abort
- **AND** 章节切换时，编辑器内容正确保存当前章节后加载新章节
- **AND** 风格卡切换时，深度分析进行中的请求被 abort
- **AND** 剧场场景切换时，sendMessage 进行中的请求被 abort

#### Scenario: IPC 参数校验

- **WHEN** 检查所有 IPC handler 的入参校验
- **THEN** 字符串参数做 typeof 校验后再使用
- **AND** 数字参数做 Number.isFinite 校验后再使用
- **AND** 对象参数做 null/undefined 校验后再访问属性
- **AND** 数组参数做 Array.isArray 校验后再遍历
- **AND** 枚举参数（如 role/aiLevel/mode）做白名单校验
- **AND** 校验失败时返回中文错误提示，不抛出未捕获异常

#### Scenario: 异步错误传播

- **WHEN** 检查进程级未捕获异常处理
- **THEN** main 进程注册 process.on('unhandledRejection', ...) 并记录日志
- **AND** main 进程注册 process.on('uncaughtException', ...) 并记录日志
- **AND** 渲染进程的 Promise 链无未捕获的 rejection
- **AND** async/await 调用链中，被 await 的 Promise 的 rejection 被捕获

#### Scenario: 文件系统操作安全

- **WHEN** 检查所有文件系统操作（project export/import、error report、log 写入）
- **THEN** 文件路径拼接使用 path.join() 而非字符串拼接
- **AND** 用户输入的文件名做非法字符过滤（如 ../ 、\0）
- **AND** 文件写入失败时（磁盘满/权限不足）有 try-catch 和中文提示
- **AND** 大文件读写使用流式 API 而非一次性 readFileSync/writeFileSync
- **AND** 临时文件在操作完成后被清理

#### Scenario: 内存与资源管理

- **WHEN** 检查大文本编辑、历史累积、编辑器状态管理
- **THEN** 编辑器内容超过阈值时有性能保护（如虚拟滚动/分块渲染）
- **AND** 历史消息累积超过上限时自动截断
- **AND** Worker 线程在任务完成后被 terminate
- **AND** EventSource / WebSocket 连接在不再需要时被关闭
- **AND** setInterval / setTimeout 在组件卸载时被 clearInterval / clearTimeout

### Requirement: 迭代式验证循环（加严标准）

系统 SHALL 执行迭代式验证循环，直到**连续 3 轮零新发现问题**（比 v3 的 2 轮更严格）：

#### Scenario: 迭代循环

- **WHEN** 完成一轮 23 维度审计（v3 13 维度复审 + 10 新维度）+ 跨功能交互验证
- **THEN** 修复所有发现的问题
- **AND** 运行 vue-tsc + vite build + vitest 验证零错误
- **AND** 重新执行一轮审计
- **AND** 若新轮次发现新问题，继续循环；若连续 3 轮零新问题，审计完成

#### Scenario: 回归验证

- **WHEN** 每次修复后
- **THEN** 运行 vue-tsc -b --force 验证类型
- **AND** 运行 vite build 验证构建
- **AND** 运行 vitest 验证测试
- **AND** 检查修复是否引入新的类型/运行时/功能问题
- **AND** 验证修复未破坏 v3 已修复的 16 个问题

## MODIFIED Requirements

### Requirement: 审计范围扩展（相对 v3）

[v3 的 13 维度 + 10 个新维度 = 23 维度穷尽审计]

本次审计在 v3 基础上新增：
- 运行时错误恢复路径（v3 未覆盖）
- Worker 线程错误传播（v3 未覆盖）
- SSE 流式错误处理（v3 未覆盖）
- 数据库事务原子性（v3 未覆盖）
- 边界条件防御（v3 未覆盖）
- 状态机一致性（v3 仅覆盖竞态，未覆盖状态转换合法性）
- IPC 参数校验（v3 仅覆盖 try-catch，未覆盖入参校验）
- 异步错误传播（v3 未覆盖）
- 文件系统操作安全（v3 未覆盖）
- 内存与资源管理（v3 未覆盖）

## REMOVED Requirements

无（本次为审计+修复，不删除任何现有功能）
