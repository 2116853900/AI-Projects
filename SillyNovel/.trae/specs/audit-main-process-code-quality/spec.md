# SillyNovel 主进程代码质量审计 Spec

## Why

SillyNovel 主进程（electron-main）承载 96 个 IPC 处理器、12 个核心服务、2 个 Worker Thread、4 个深度提取 Prompt、数据库迁移系统和 preload 类型边界。这些模块是整个应用的基础设施层，任何类型逃逸、错误暴露、红线违规或迁移 SQL 错误都会直接影响功能正确性、用户数据安全和 LLM 产出质量。本次审计以只读方式对主进程代码执行 6 维度深度审查，产出 Critical/High/Medium/Low 分级问题清单，作为后续修复的依据。

## What Changes

- **纯只读审计，不修改任何代码**，产出分级问题清单
- 审计 6 个维度：
  - **SubTask 1.1**: main.ts 96 个 IPC 处理器（try-catch 覆盖、中文错误提示不暴露技术栈、ai:call/ai:call-stream 入参校验返回 taskId:''、日志完整性）
  - **SubTask 1.2**: 12 个 services 代码质量（ContextWeaver/LLMService/AiPolisher/DatabaseService/ConfigStore/Logger/Semaphore/EvaluateService/StyleAnalyzer/characterTransform/jsonUtils/apiService，检查 any 滥用、类型守卫、边界处理）
  - **SubTask 1.3**: 2 个 workers R-08 红线（DistillWorker.ts 和 distill-worker-entry.ts，确认无 Electron/DB/Logger 导入，类型守卫正确性）
  - **SubTask 1.4**: 4 个 prompts 与 dynamicTimeout（deep-character/worldbuilding/style/preset-extract 的 few-shot 示例与字段定义，dynamicTimeout 公式：30s + 每500字10s + 每4096 tokens 30s，本地3x，上限600s）
  - **SubTask 1.5**: MigrationService 迁移 SQL（13 个 SQL 正确性，软删除/回收站实现）
  - **SubTask 1.6**: preload.ts 与 main.ts handler 类型匹配（参数/返回值双向匹配，无 any 逃逸）

## Impact

- Affected specs: 无（本次为纯审查）
- Affected code: 无代码修改，纯只读分析
- 审查范围:
  - `electron-main/main.ts`（4714 行，96 IPC handlers）
  - `electron-main/ipc-utils.ts`（withErrorHandler）
  - `electron-main/services/*.ts`（12 个服务）
  - `electron-main/workers/*.ts`（2 个 Worker）
  - `electron-main/prompts/deep-*.ts`（4 个 Prompt 模板）
  - `electron-main/utils/dynamicTimeout.ts`
  - `electron-main/db/MigrationService.ts` + `electron-main/db/migrations/*.sql`
  - `electron/preload.ts`

## ADDED Requirements

### Requirement: IPC 处理器错误安全审计

系统 SHALL 审计 main.ts 的 96 个 IPC 处理器，确保：
1. 每个 handler 通过 withErrorHandler 包裹，统一 try-catch
2. 错误路径返回中文提示，不暴露技术栈（SQL 错误、堆栈信息）
3. ai:call/ai:call-stream 入参校验失败返回 `taskId: ''`
4. 关键操作（DB 写入、LLM 调用、文件 IO）有日志记录

#### Scenario: 错误不暴露技术栈
- **WHEN** IPC handler 捕获异常
- **THEN** 返回给渲染进程的 error 字段为中文提示
- **AND** 原始错误消息仅写入日志，不拼接进用户可见的 error 字段

#### Scenario: ai:call 入参校验返回空 taskId
- **WHEN** ai:call handler 收到无效 payload（非对象/缺 input）
- **THEN** 返回 `{ success: false, error: '...', taskId: '' }`
- **AND** taskId 为空字符串，与 preload.ts 声明的 `taskId: string` 类型匹配

### Requirement: Services 类型安全与边界审计

系统 SHALL 审计 12 个 services 的代码质量，确保：
1. 关键函数有类型守卫（isCharacterResult/isWorldbookResult/isStyleResult）
2. any 类型使用有正当理由（如 DB Row 转换、JSON 解析中间态）
3. 边界处理完整（空输入、负值、undefined、超长文本）
4. 错误处理一致（不抛裸异常，返回结构化错误）

### Requirement: Worker R-08 红线审计

系统 SHALL 审计 2 个 Worker 文件，确保：
1. distill-worker-entry.ts 不导入 Electron/DB/Logger/services
2. 仅使用 console.log/warn/error 替代 Logger
3. 类型守卫 isCharacterResult/isWorldbookResult/isStyleResult/isPresetResult 判别字段正确
4. 类型守卫对 r[0] 做 null/typeof 检查防止 TypeError

### Requirement: Prompts 与 dynamicTimeout 一致性审计

系统 SHALL 审计 4 个深度提取 Prompt 和 dynamicTimeout，确保：
1. deep-character-extract: 15 字段定义 + 白冰/罗罗 few-shot + 强制要求清单
2. deep-worldbuilding-extract: 字段定义 + few-shot 示例
3. deep-style-extract: 四层风格指纹字段 + few-shot 示例
4. deep-preset-extract: 字段定义 + few-shot 示例
5. dynamicTimeout.ts 公式符合规格：`30s + 每500字10s + 每4096 tokens 30s，本地3x，上限600s`

#### Scenario: dynamicTimeout 公式正确
- **WHEN** 调用 computeDynamicTimeout(textLength, isLocal, maxTokens)
- **THEN** 公式为 `30000 + floor(textLength/500)*10000 + floor(maxTokens/4096)*30000`
- **AND** 本地模型为基础值 3 倍
- **AND** 上限为 600000ms（600s）

### Requirement: MigrationService SQL 正确性审计

系统 SHALL 审计 MigrationService 和 5 个迁移 SQL 文件，确保：
1. 13 个迁移 SQL 语法正确
2. 软删除列（is_deleted/deleted_at）添加正确
3. 回收站查询（trash:list/trash:restore）使用 `WHERE is_deleted = 1`
4. volumes 表 INSERT 不包含 is_deleted 列（该表无此列）
5. 迁移版本号递增无冲突

### Requirement: preload.ts 与 main.ts 类型匹配审计

系统 SHALL 审计 preload.ts 暴露的 API 与 main.ts handler 的类型匹配，确保：
1. 参数类型双向匹配（preload 入参 ↔ handler 入参）
2. 返回值类型双向匹配（handler 返回 ↔ preload 返回）
3. 关键 API 无 any 逃逸（ai.call input 为 ContextWeaverInput、theater.send payload 为具体类型、distill.run result 为 DistillResult）
4. aiLevel 参数为字符串枚举 `'off'|'light'|'medium'|'heavy'`

## MODIFIED Requirements

无

## REMOVED Requirements

无

## 审计输出格式

最终产出为分级问题清单，按 Critical/High/Medium/Low 分级，每个问题包含：
- 文件路径（绝对路径）
- 行号
- 问题描述
- 建议修复方案

最后列出合规项。
