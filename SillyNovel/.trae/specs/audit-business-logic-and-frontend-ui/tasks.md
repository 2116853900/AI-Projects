# Tasks

## 阶段一：补充证据收集

- [x] Task 1: 收集前端 UI 隐患证据
  - [x] SubTask 1.1: grep `v-show=` 列出所有使用，对比 `v-if=` 检查混用情况
  - [x] SubTask 1.2: grep `v-for=` 列出所有使用，逐一检查 `:key` 是否存在及是否使用 index 作 key
  - [x] SubTask 1.3: grep `watch\(.*deep:\s*true` 与 `watch\(.*immediate:\s*true` 列出全部使用位置
  - [x] SubTask 1.4: grep `[a-zA-Z_]\!\.` 列出所有 `!` 非空断言使用并评估安全性
  - [x] SubTask 1.5: grep `computed\(\{[^}]*set:` 列出所有 computed setter，检查是否修改 store state

## 阶段二：六维度独立审计

- [x] Task 2: 项目上下文绑定审计
  - [x] SubTask 2.1: 审计 writing.ts 在 currentProjectId 变化时的 abortInFlightRequests / loadProject / 重置状态
  - [x] SubTask 2.2: 审计 theater.ts 的 refreshForProject / sendMessage token / loadHistory reqId
  - [x] SubTask 2.3: 审计 character.ts 的 loadCharacters 竞态保护 / saveDistillResults projectId 补全
  - [x] SubTask 2.4: 审计 worldbook.ts 的 loadEntries projectId 强制要求
  - [x] SubTask 2.5: 审计 style.ts 的 watch(currentStyleId) 副作用与首次加载写入风险
  - [x] SubTask 2.6: 审计 settings.ts 是否被项目切换影响（设计上应全局）

- [x] Task 3: LLM 调用链路完整性审计
  - [x] SubTask 3.1: 审计 callLLM 入口分发到 callLocalAPI / callAnthropicAPI / callAPISync / callAPIStream
  - [x] SubTask 3.2: 审计 SSE 解析的 `data:` 前缀、`[DONE]` 标记、空 chunk、JSON.parse try-catch
  - [x] SubTask 3.3: 审计重试逻辑：429 重试 3 次、TypeError 网络错误仅 fullText.length === 0 时重试
  - [x] SubTask 3.4: 审计超时处理：AbortSignal.timeout + AbortSignal.any
  - [x] SubTask 3.5: 审计截断检测：OpenAI finish_reason=length vs Anthropic stop_reason=max_tokens
  - [x] SubTask 3.6: 审计 OpenAI vs Anthropic 重试逻辑对称性
  - [x] SubTask 3.7: 审计 callAPIStream 中 fullText 作用域与外层 catch 引用

- [x] Task 4: 蒸馏（Distill）流程审计
  - [x] SubTask 4.1: 审计 DistillWorker.ts 的 exit/error/message 事件处理
  - [x] SubTask 4.2: 审计 activeDistillWorker 单例防并发
  - [x] SubTask 4.3: 审计 executeDistill 从 lastOpenedProjectId 读取 vs 前端 currentProjectId 一致性
  - [x] SubTask 4.4: 审计蒸馏结果写入路径（前端 saveDistillResults 而非主进程直接写 DB）
  - [x] SubTask 4.5: 审计 distill-worker-entry.ts 中 process.exit 与 pending 监听器清理
  - [x] SubTask 4.6: 审计 distill:cancel IPC 与 Worker terminate 语义

- [x] Task 5: 前端 UI 问题审计
  - [x] SubTask 5.1: 检查 v-if/v-show 混用情况
  - [x] SubTask 5.2: 检查 v-for 缺 key 或使用 index 作 key 的位置
  - [x] SubTask 5.3: 检查 watch immediate/deep 使用合理性
  - [x] SubTask 5.4: 检查 computed setter 副作用
  - [x] SubTask 5.5: 检查 props 默认值与类型校验
  - [x] SubTask 5.6: 检查 `!` 非空断言安全性

- [x] Task 6: 导入导出功能审计
  - [x] SubTask 6.1: 审计 project:export 文件清单与数据完整性
  - [x] SubTask 6.2: 审计 project:import 必需文件校验与可选文件兼容
  - [x] SubTask 6.3: 审计 project:import-confirm 的 overwrite/new 两种策略
  - [x] SubTask 6.4: 审计大文件读入内存的内存压力风险
  - [x] SubTask 6.5: 审计孤立 character_relations 的处理
  - [x] SubTask 6.6: 审计事务化导入与回滚

- [x] Task 7: 错误处理一致性审计
  - [x] SubTask 7.1: 审计 withErrorHandler 返回格式 `{ success, error, code }` vs 内部 try-catch 返回格式 `{ success, error }`
  - [x] SubTask 7.2: 审计前端 IPC 错误处理三种模式（console.error / message.error / throw）分布
  - [x] SubTask 7.3: 验证 withErrorHandler 是否覆盖全部 ipcMain.handle/on
  - [x] SubTask 7.4: 审计 logger 中 API Key 过滤与日志截断

## 阶段三：报告输出

- [x] Task 8: 编写最终结构化审计报告
  - [x] SubTask 8.1: 汇总六维度问题清单，按 CRITICAL/HIGH/MEDIUM/LOW 排序
  - [x] SubTask 8.2: 输出综合结论与修复优先级建议
  - [x] SubTask 8.3: 在最终回复中内嵌完整报告（不创建 .md 文件）

# Task Dependencies

- Task 1 → Task 5（前端 UI 审计依赖证据收集）
- Task 2/3/4/6/7 可并行（独立审计维度）
- Task 8 依赖 Task 1-7 全部完成
