# 全面修复排查 v3 Spec

## Why

在 `harden-sillynovel-final-round` 完成后，对代码库进行了三轮深度审计（构建与类型安全、运行时与资源管理、业务逻辑与前端 UI），发现 8 个 HIGH、11 个 MEDIUM、9 个 LOW 级问题。这些问题涉及 API Key 明文存储、蒸馏跨项目污染、类型定义与运行时数据不同步、LLM 5xx 未重试等，需系统性修复以确保生产级质量。

## What Changes

### HIGH 优先级修复
- 修复 ConfigStore `set('apiConfig', value)` 路径的 API Key 明文存储问题
- 修复蒸馏流程项目 ID 来源不一致（从 ConfigStore 读取改为 IPC 参数传入）
- 修复蒸馏结果跨项目污染窗口（在主进程返回前固化 projectId）
- 修复 WorldbookView `onAddKeyword` 中 `!` 非空断言的异步回调崩溃风险
- 修复导入大文件内存压力（流式加载或大小预检查）
- 补全 WorldbookEntry / CharacterCard / LLMConfig / fieldKey 类型定义，消除 5 处高严重度 `as any`

### MEDIUM 优先级修复
- 扩展 LLM 重试条件覆盖 5xx 服务器错误
- 修复 saveStyleCard 未处理 Promise rejection
- 修复 v-for 使用 index 作 key（3 处）
- 统一 IPC 错误返回格式（移除冗余内部 try-catch）
- 对齐 tsconfig.electron.json 严格选项（noUnusedLocals/noUnusedParameters/noFallthroughCasesInSwitch）
- 修复导入重复读取文件（缓存 meta）
- 修复 style.ts watch 首次加载冗余写入
- 修复 distill-worker-entry process.exit 前定时器未清理

### LOW 优先级修复
- 显式设置 webPreferences sandbox: true
- 为 fire-and-forget Promise 调用补充 .catch()
- 统一前端 IPC 错误处理模式（console.error + 空状态兜底 / message.error 用户可见）

## Impact
- Affected code: `electron-main/services/ConfigStore.ts`、`electron-main/main.ts`、`electron-main/services/LLMService.ts`、`electron-main/workers/distill-worker-entry.ts`、`electron-main/types/index.ts`、`src/stores/style.ts`、`src/stores/character.ts`、`src/views/WorldbookView.vue`、`src/views/characters/FieldGroup.vue`、`src/views/style-lab/ControlsWrapper.vue`、`src/components/AppStatusBar.vue`、`tsconfig.electron.json`

## ADDED Requirements

### Requirement: API Key 加密存储一致性
The system SHALL 对所有存储 API Key 的路径统一使用 safeStorage 加密，包括整对象 set 路径。

#### Scenario: 通过 settings.set('apiConfig', {...}) 设置
- **WHEN** 前端调用 `window.silly.settings.set('apiConfig', { apiKey: 'sk-xxx', ... })`
- **THEN** ConfigStore 对 apiKey 字段调用 safeStorage.encryptString 加密后存储

### Requirement: 蒸馏项目 ID 显式传参
The system SHALL 在蒸馏 IPC 调用时由前端显式传入 projectId，主进程不再从 ConfigStore 读取。

#### Scenario: 启动蒸馏
- **WHEN** 前端调用 distill:run 或 character:distill
- **THEN** IPC handler 接收 projectId 参数，executeDistill 使用该参数查询 existingRows

### Requirement: 蒸馏结果 projectId 固化
The system SHALL 在蒸馏结果返回前端前由主进程补全 projectId，前端不再从 store 读取。

#### Scenario: 蒸馏完成返回结果
- **WHEN** DistillWorker 返回蒸馏结果
- **THEN** 主进程在返回前为每个角色/世界书条目填充 projectId，前端直接使用

### Requirement: LLM 5xx 错误重试
The system SHALL 对 LLM 请求的 5xx 服务器错误触发重试，与 429 限流同等处理。

#### Scenario: DeepSeek 返回 503
- **WHEN** LLM API 返回 HTTP 503
- **THEN** LLMService 在 MAX_RETRIES 内自动重试，退避时间递增

## MODIFIED Requirements

### Requirement: 类型定义与运行时数据同步
WorldbookEntry 接口 SHALL 声明 atmosphere/narrativeFunction/metaphor/civilizationLogic/injectStats 字段；CharacterCard 接口 SHALL 声明 dialogueExamples 字段；LLMConfig 接口 SHALL 声明 maxTokens 字段；fieldKey 联合类型 SHALL 包含 'dialogueExample'。

### Requirement: WorldbookView 关键词添加安全性
onAddKeyword 的异步回调 SHALL 在访问 store.currentEntry 前重新检查 null，不使用 `!` 非空断言。
