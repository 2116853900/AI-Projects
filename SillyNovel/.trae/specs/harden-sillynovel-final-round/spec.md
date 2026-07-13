# SillyNovel 最终加固轮 Spec

## Why

前一轮 `fix-comprehensive-audit-v2-findings` 修复了 144 个审核问题（12 严重 + 25 高危 + 关键中危），构建/测试/打包全部通过。但修复过程中暴露了若干系统性短板：preload 双文件无同步保障、IPC 错误处理中间件覆盖率仅 13%、核心业务逻辑无单元测试、日志无轮转清理、部分 LLM 调用路径的并发控制与取消机制未经验证。本规格针对这 12 项后续加固方向进行系统性收尾，确保产品达到发布级稳定性。

## What Changes

### 一、架构加固
- 新增 preload.cjs ↔ preload.ts 构建时同步校验脚本（diff 失败则 build 报错）
- 验证 tsconfig.electron.json 已真正接入 vue-tsc -b 构建链路（已在前轮完成，本轮仅验证）
- 审计全部 LLM 调用路径（蒸馏 Worker / 续写 / 仿写 / 深度分析 / 剧场推演 / AI 写作建议）是否均经过 globalSemaphore，修复绕过路径

### 二、数据完整性
- 全局搜索 `DELETE FROM`，审计所有删除操作是否使用软删除（is_deleted 表）或合理的硬删除（无 is_deleted 表），修复违规硬删除
- 编写导入导出端到端自动化测试脚本：导出项目 → 清库 → 重新导入 → 逐表比对字段一致性

### 三、长期运行稳定性
- Logger 新增日志文件自动清理策略（保留最近 7 天或总大小上限 50MB，超出自动删除最旧文件）
- 审计应用退出流程中 db.close() 调用完整性，修复 WAL 残留锁文件风险
- 审计项目切换时是否中止在途请求（蒸馏 / 深度分析 / 续写），修复未中止的竞态路径

### 四、用户体验
- 将剩余 74 个 IPC handler 迁移至 withErrorHandler 中间件，统一 `{ success, error?, code? }` 返回格式
- 蒸馏过程增加分段进度反馈（角色提取阶段 / 世界书提取阶段 / 风格提取阶段），避免用户误认为卡死

### 五、可维护性
- 为 ContextWeaver.weaveContext、Semaphore.acquire/release、LLMService.callLLM、AiPolisher.polish 补充单元测试
- 全局扫描未使用的 Vue 组件、工具函数、npm 依赖，清理确认的死代码

## Impact

- Affected specs: `fix-comprehensive-audit-v2-findings`（前轮修复的代码将被审计验证）
- Affected code:
  - `package.json`（新增 preload-sync 检查脚本、日志清理无新依赖）
  - `electron-main/preload.cjs` + `preload.ts`（同步校验目标）
  - `electron-main/main.ts`（IPC handler 迁移、退出流程审计、LLM 路径审计）
  - `electron-main/services/Logger.ts`（日志轮转清理）
  - `electron-main/services/DatabaseService.ts`（退出 close 审计）
  - `electron-main/workers/DistillWorker.ts`（进度反馈、中止机制）
  - `electron-main/ipc-utils.ts`（withErrorHandler 可能增强）
  - `src/stores/*.ts`（项目切换中止请求）
  - `src/__tests__/`（新增测试文件）
  - `scripts/`（新增 e2e 导入导出测试脚本）

## ADDED Requirements

### Requirement: Preload 同步校验

系统 SHALL 在构建时校验 `preload.cjs` 与 `preload.ts` 的 API 表面一致性，发现不一致时构建失败并输出差异。

#### Scenario: preload.ts 新增方法未同步到 .cjs
- **WHEN** 开发者在 preload.ts 新增 `foo: () => ipcRenderer.invoke('foo')` 但未在 preload.cjs 添加
- **THEN** `npm run build` 失败，输出 "preload.cjs 缺少方法: foo"

#### Scenario: 两文件一致
- **WHEN** preload.cjs 与 preload.ts 暴露相同方法集
- **THEN** 构建通过

### Requirement: 日志自动清理

系统 SHALL 在 Logger 初始化时及每次写入后检查日志目录大小，超过阈值时自动删除最旧的日志文件。

#### Scenario: 日志目录超过 50MB
- **WHEN** 日志目录总大小超过 50MB
- **THEN** 自动删除最旧的日志文件直到总大小降至 50MB 以下

#### Scenario: 日志文件超过 7 天
- **WHEN** 某日志文件最后修改时间距当前超过 7 天
- **THEN** 在下次清理检查时删除该文件

### Requirement: 蒸馏进度反馈

系统 SHALL 在蒸馏过程中向渲染进程推送分段进度事件，包含当前阶段名称和百分比。

#### Scenario: 蒸馏角色提取阶段
- **WHEN** 蒸馏进入角色提取阶段
- **THEN** 渲染进程收到 `distill:progress` 事件，payload 含 `{ stage: 'characters', percent: 33, message: '正在提取角色...' }`

### Requirement: IPC 错误处理标准化

系统 SHALL 所有 ipcMain.handle / ipcMain.on 处理器通过 withErrorHandler 中间件包裹，统一返回 `{ success: boolean, error?: string, code?: string, data?: any }`。

#### Scenario: handler 抛出异常
- **WHEN** 任意 IPC handler 抛出未捕获异常
- **THEN** 渲染进程收到 `{ success: false, error: '中文错误提示', code: 'ERROR_CODE' }`

## MODIFIED Requirements

### Requirement: 项目切换请求中止

项目切换时系统 SHALL 中止当前项目的所有在途 LLM 请求（蒸馏 / 深度分析 / 续写 / 仿写 / 剧场），避免旧项目结果污染新项目状态。

#### Scenario: 蒸馏进行中切换项目
- **WHEN** 用户在蒸馏进行中切换到另一项目
- **THEN** 当前蒸馏的 AbortController 被 abort，UI 显示"已取消"，新项目状态不被旧结果污染

### Requirement: 应用退出资源释放

应用退出时系统 SHALL 关闭所有数据库连接（db.close()），刷新 WAL 文件，确保下次启动无残留锁。

#### Scenario: 正常退出
- **WHEN** 用户关闭应用窗口
- **THEN** DatabaseService.close() 被调用，WAL/checkpoint 落盘，进程退出

#### Scenario: 异常退出后重启
- **WHEN** 应用上次因崩溃退出，WAL 文件残留
- **THEN** 下次启动时 DatabaseService 检测并恢复 WAL，正常打开数据库

## REMOVED Requirements

### Requirement: 死代码与未使用依赖
**Reason**: 减少代码库体积和维护负担
**Migration**: 扫描确认后删除，不影响功能
