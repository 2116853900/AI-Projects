# Tasks

- [x] Task 1: SubTask 1.1 - 审计 main.ts 96 个 IPC 处理器
  - [x] 检查每个 IPC 处理器是否通过 withErrorHandler 包裹 try-catch
  - [x] 检查错误路径是否返回中文提示，不暴露技术栈
  - [x] 检查 ai:call/ai:call-stream 入参校验失败是否返回 taskId: ''
  - [x] 检查日志记录完整性
- [x] Task 2: SubTask 1.2 - 审计 12 个 services 代码质量
  - [x] ContextWeaver/LLMService/AiPolisher/DatabaseService/ConfigStore/Logger/Semaphore/apiService/jsonUtils/characterTransform/EvaluateService/StyleAnalyzer
  - [x] 检查 any 滥用、类型守卫、边界处理
- [x] Task 3: SubTask 1.3 - 审计 2 个 workers R-08 红线
  - [x] DistillWorker.ts 和 distill-worker-entry.ts
  - [x] 确认无 Electron/DB/Logger 导入
  - [x] 检查类型守卫正确性
- [x] Task 4: SubTask 1.4 - 审计 4 个 prompts 与 dynamicTimeout
  - [x] deep-character-extract.ts（15 字段 + 白冰/罗罗 few-shot + 强制要求清单）
  - [x] deep-worldbuilding-extract.ts（11 字段 + P0/P1/P2 三层 few-shot 示例）
  - [x] deep-style-extract.ts（四层风格指纹 26 字段 + 《镜子》few-shot 示例）
  - [x] deep-preset-extract.ts（3 字段 + 12 控制项，无 few-shot 示例）
  - [x] dynamicTimeout.ts 公式审计（已发现 Critical 级别公式不符）
- [x] Task 5: SubTask 1.5 - 审计 MigrationService 迁移 SQL
  - [x] MigrationService.ts（事务化执行 + _migrations 跟踪）
  - [x] 13 个迁移 SQL 文件全部审计
  - [x] 软删除/回收站实现（trash:list/trash:restore 使用 WHERE is_deleted = 1）
- [x] Task 6: SubTask 1.6 - 审计 preload.ts 与 main.ts handler 类型匹配
  - [x] 读取 preload.ts 暴露的 API（714 行）
  - [x] 对比 main.ts handler 参数/返回值类型
  - [x] 检查 any 逃逸
- [x] Task 7: 汇总输出审计报告
  - [x] 按 Critical/High/Medium/Low 分级列出所有问题
  - [x] 每个问题包含文件路径、行号、问题描述、建议修复方案
  - [x] 列出合规项

# Task Dependencies
- [Task 7] 依赖 [Task 4] [Task 5] [Task 6] 全部完成
- [Task 4] [Task 5] [Task 6] 可并行执行（无依赖关系）
