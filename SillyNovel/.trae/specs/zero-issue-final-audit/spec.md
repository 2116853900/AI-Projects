# 零问题终审 Spec

## Why
前一轮 `deep-exhaustive-audit` 修复了 2 P0 + 11 P1 + 30 P2 问题并通过 vue-tsc/repack，但用户反馈仍有问题。根因是：
- 修复可能引入回归（如 humanityLevel 改 computed 后，ControlsWrapper 之外的写入点未全部更新）
- 代码层审查已做 4+ 轮，但 CDP 运行时深度遍历所有功能未做透，运行时错误无法被静态分析发现
- 数据一致性全链路（DB schema → migration → INSERT/SELECT → Row 转换 → IPC → Store → UI）未系统验证，字段不匹配只在运行时暴露

## What Changes
- **回归审计**：逐项验证上一轮 7 类修复是否引入新的类型/运行时/功能问题
- **CDP 运行时深度遍历**：启动应用，遍历全部 10 个用户流程，捕获控制台错误/网络错误/未捕获异常
- **数据一致性全链路审计**：对 character/worldbook/style/chat_messages 4 张表，验证 schema → INSERT → SELECT → 转换 → IPC → Store → UI 的字段完整性
- **迭代修复**：每修复一项立即回归验证（vue-tsc + 该功能 CDP 验证），循环直到连续两轮审计零问题
- **不再做纯代码层"发现问题"审计**：前几轮已穷举，本轮以运行时验证为准

## Impact
- Affected specs: deep-exhaustive-audit（回归基础）、fix-core-workflow-and-project-binding
- Affected code: 上一轮修改的 14 个文件 + 新发现的问题文件

## ADDED Requirements

### Requirement: 回归审计
系统 SHALL 逐项验证上一轮 7 类修复未引入新问题：
1. LLMService max_tokens 添加 → 验证普通对话（无 maxTokens）不受影响
2. humanityLevel 改 computed → 验证所有 humanityLevel 写入点都指向 settings store
3. ContextWeaver 3 字段注入 → 验证空值/默认值场景不报错
4. preload onStreamProgress → 验证事件监听器正确注册/移除
5. StyleCard 类型补齐 → 验证现有风格卡加载/保存不报错
6. theater styleRole 注入 → 验证无风格卡时 theater 不崩溃
7. main.ts IPC try-catch → 验证错误返回格式与前端预期一致

#### Scenario: 回归验证通过
- **WHEN** 逐项执行上述 7 类验证
- **THEN** 无类型错误、无运行时错误、功能行为与修复前一致

### Requirement: CDP 运行时深度遍历
系统 SHALL 通过 CDP 实际运行应用，遍历以下 10 个用户流程并捕获所有控制台错误、网络错误、未捕获 Promise 异常：
1. 应用启动 → 项目列表加载
2. 切换项目 → 角色/世界书/风格卡/章节四模块刷新
3. 创建新项目 → 验证默认数据
4. 章节创建/加载/编辑/自动保存
5. 角色卡创建/编辑/保存（含深度字段）
6. 世界书条目创建/编辑/触发关键词
7. 风格卡创建/风格分析/应用
8. 剧场模式切换/消息发送（无 API Key 时验证错误提示）
9. 深度分析面板打开/范围选择
10. 设置页修改 humanityLevel/model/endpoint → 验证 writing store 同步

#### Scenario: 运行时零错误
- **WHEN** 遍历 10 个流程
- **THEN** 控制台无 error 级别日志
- **AND** 无未捕获 Promise 异常
- **AND** 所有 IPC 调用返回 success 或结构化错误

### Requirement: 数据一致性全链路审计
系统 SHALL 对 4 张核心表验证字段从 DB 到 UI 的完整链路：
- **characters 表**：schema 列 → migration → character:create INSERT → character:load SELECT → characterRowToCard → IPC → character store → DetailPanel UI
- **worldbook_entries 表**：schema → INSERT → SELECT → worldbookRowToEntry → IPC → worldbook store → WorldbookView UI
- **style_roles 表**：schema → INSERT → SELECT → styleRowToCard → IPC → style store → StyleLabView UI
- **chat_messages 表**：schema → theater:send INSERT → SELECT → IPC → theater store → TheaterView UI

#### Scenario: 字段全链路一致
- **WHEN** 对每张表执行 create → save → load → display
- **THEN** 所有字段值从 DB 到 UI 无丢失、无类型错误、无 undefined

### Requirement: 迭代修复直到零问题
对于审计发现的每个问题，修复后必须立即回归验证（vue-tsc + 该功能 CDP 验证）。循环直到连续两轮审计零问题。

#### Scenario: 零问题达成
- **WHEN** 执行完整审计循环
- **THEN** 连续两轮均无新发现问题
- **AND** vue-tsc 零错误
- **AND** repack 零错误
- **AND** CDP 10 流程遍历零 error

## MODIFIED Requirements

### Requirement: 验证方法
本轮验证以 CDP 运行时验证为最高优先级。代码层审查仅作为辅助手段，不再作为独立审计维度。静态分析能通过的代码不等于运行时正确。

## REMOVED Requirements

### Requirement: 纯代码层穷举审计
**Reason**: 前几轮已做 4+ 轮纯代码层审计，边际收益递减。本轮改为运行时驱动发现问题。
**Migration**: 发现的运行时问题再回溯到代码层修复。
