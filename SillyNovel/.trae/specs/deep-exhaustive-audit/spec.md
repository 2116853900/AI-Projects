# 深度穷举式审计 Spec

## Why
前一轮审计发现 5 个 P0 + 9 个 P1 + 18 个 P2 问题，用户对问题数量感到震惊，要求"彻查所有问题"。前一轮审计仍存在盲区：
- 未验证 LLM 工作流链路（续写/润色/分支/剧场推演）的端到端正确性
- 未检查去 AI 味引擎（L1 指令注入/L2 参数扰动/L3 AiPolisher 后处理）实现完整性
- 未验证缓存命中率优化（三区架构/稳定排序/命中率日志）
- 未检查 ContextWeaver 消息组装顺序是否符合规范
- 未验证 SSE 流式响应（ai:stream-chunk/done/progress/error）事件流完整性
- 未检查 TypeScript 类型定义的运行时一致性（接口与实际数据结构是否匹配）
- 未覆盖 P2 问题的实际修复（前一轮只修了 P0 和关键 P1）
- 未通过 CDP 实际运行时验证修复效果

## What Changes
- 对全部 6 个维度（IPC/视图/DB/Store/LLM 工作流/类型一致性）进行穷举式审计
- 修复所有 P2 级遗留问题（前一轮跳过的 13 个）
- 新增 LLM 工作流链路审计（续写/润色/分支/剧场推演/蒸馏）
- 新增去 AI 味引擎审计（L1/L2/L3 三层）
- 新增 ContextWeaver 审计（消息组装顺序/占位符替换/token 截断）
- 新增 SSE 流式响应审计（事件流完整性 4 个事件）
- 新增类型一致性审计（接口定义与运行时数据结构）
- 通过 CDP 实际运行时验证所有修复

## Impact
- Affected specs: final-comprehensive-audit, fix-core-workflow-and-project-binding
- Affected code: electron-main/main.ts, electron-main/workers/, src/stores/, src/views/, src/types/, electron-main/ContextWeaver*, electron-main/AiPolisher*

## ADDED Requirements

### Requirement: LLM 工作流链路审计
系统 SHALL 验证以下 LLM 调用链路的端到端正确性：
- 续写（continueWriting）：编辑器内容 → ContextWeaver → LLM → 流式返回 → editorContent 更新
- 仿写（polishText）：选中文本 → LLM → 仿写结果 → 对比面板
- 分支（generateBranches）：当前内容 → LLM → 分支列表
- 剧场推演（theater:send）：消息 → ContextWeaver → LLM → 推演响应解析
- 蒸馏（distill:run）：文本分段 → Worker → LLM → JSON 解析 → 结果返回

#### Scenario: 续写链路完整
- **WHEN** 用户点击续写
- **THEN** ContextWeaver 按规范顺序组装消息（system: global → worldbook → character；user: scene → author_note → history → input）
- **AND** LLM 通过 SSE 流式返回
- **AND** ai:stream-chunk/done 事件正确触发
- **AND** 完成后 editorContent 更新且 {{char:XX}} 占位符被清除

### Requirement: 去 AI 味引擎审计
系统 SHALL 验证 L1/L2/L3 三层去 AI 味实现的完整性：
- L1 指令注入：根据 humanityLevel 向 system 消息注入去 AI 味指令
- L2 参数扰动：temperature/frequency_penalty/presence_penalty 按 humanityLevel 基准 ± 0.05 扰动
- L3 AiPolisher 后处理：当 humanityLevel 为 medium/heavy 时，在流式完成后调用 aiPolisher.polish

#### Scenario: L3 后处理正确触发
- **WHEN** humanityLevel 为 'medium' 或 'heavy'
- **AND** ai:call-stream 流式完成
- **THEN** 调用 aiPolisher.polish 对结果进行后处理
- **AND** 保留 originalText 用于 UI undo

### Requirement: ContextWeaver 审计
系统 SHALL 验证 ContextWeaver 消息组装符合规范：
- system 消息顺序：global instructions → system worldbook → character card
- user 消息顺序：scene → author_note worldbook → history → user input
- 占位符 {{char:XX}} 使用正则 /\{\{char:(.+?)\}\}/g 替换
- 当 totalTokens > 32000 时，截断历史保留最新 10 轮
- 返回 { messages: ChatMessage[]; triggeredEntries; estimatedTokens }

### Requirement: SSE 流式响应审计
系统 SHALL 验证 ai:stream-chunk/done/progress/error 四个事件的完整性：
- ai:stream-chunk：每个文本片段推送
- ai:stream-done：流式完成
- ai:stream-progress：进度更新（preload 需暴露 onStreamProgress）
- ai:stream-error：错误推送

### Requirement: 类型一致性审计
系统 SHALL 验证 TypeScript 接口定义与运行时数据结构一致：
- CharacterCard 接口字段与 characterRowToCard 返回值匹配
- WorldbookEntry 接口字段与 worldbookRowToEntry 返回值匹配
- StyleCard 接口字段与 styleRowToCard 返回值匹配
- ChatMessage.role 值与 DB schema 一致（system/user/assistant 或 system/author/character/god）
- AiTaskType 枚举值统一（continue/polish/branch vs continue-write/rewrite/ask-character）

### Requirement: P2 遗留问题修复
系统 SHALL 修复前一轮跳过的 13 个 P2 问题：
- theater:send 保存 chat_messages 字段不完整
- saveCharacter 重建子表硬删除一致性
- 6 个 IPC handler 无 try-catch
- character/worldbook/style store 新方法未深拷贝参数
- worldbook.exportWorldbook 未解析 projectId
- character.importCharacter 未设置 projectId
- writing.ts 未导出 currentTaskId
- store 错误处理不一致（7 处）

## MODIFIED Requirements

### Requirement: 运行时验证
所有修复 MUST 通过 CDP 实际运行时验证，不能仅依赖代码层审查和编译通过。

#### Scenario: 运行时验证通过
- **WHEN** 修复完成并通过 repack
- **THEN** 启动应用并通过 CDP 执行端到端验证
- **AND** 确认功能正常运行无控制台错误
