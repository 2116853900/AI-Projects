# Optimize Architecture Clarity Spec

## Why

项目经过 70+ 轮审计后，bug 已基本清除，但架构中积累了大量"清晰度债务"：重复的函数定义（3 处 humanityLevelToNumber、3 处 styleRole 构造、2 处 Semaphore 实现）、类型双源（style.ts 与 electron-main/types 重复定义 4 个风格接口）、职责越界（DatabaseService 包含角色转换业务逻辑、worldbook.lastInjectionStatus 由 writing store 跨边界写入）、以及调研中发现的 5 个潜在 bug（theater:send/distill:run 错误未中文化、类型守卫失败仍 as 转换、超时上限不一致、5xx 误匹配）。本次优化旨在消除这些重复和职责混乱，让架构更清晰，同时修复次要任务中发现的 bug。

## What Changes

- **修复 5 个调研中发现的 bug**：theater:send/distill:run catch 补充 mapErrorToChinese、类型守卫失败抛错而非 as 转换、executeDistill 整体超时上限对齐、DistillWorker 5xx 检测修正
- **消除 3 处 humanityLevelToNumber 重复定义**：提取到 `src/utils/humanityLevel.ts` 公共模块
- **消除 3 处 styleRole 构造重复**：提取到 `src/utils/styleAdapter.ts` 公共函数
- **统一类型源**：删除 `src/stores/style.ts` 中重复的 4 个风格接口定义，统一从 `electron-main/types` 导入
- **统一 ApiConfig 类型定义**：删除 ConfigStore.ts 中本地定义，types/index.ts 补全缺失字段
- **types/index.ts 按领域拆分**：拆分为 8 个领域文件 + barrel re-export 保持外部 import 路径不变
- **提取 xxxToRow 转换函数**：从 main.ts 迁移到 `services/transform/` 目录下的独立文件
- **DatabaseService 职责归位**：将 convertRoleToDb/convertRoleFromDb 迁移到 transform 模块
- **统一 Semaphore 实现**：删除 Semaphore.ts，保留 apiService.ts 的显式 release 风格
- **消除 ContextWeaver userNonHistoryParts/userParts 重复**：提取公共函数
- **简化 aiLevel/humanityLevel 双参数**：IPC 层仅传 aiLevel，后端统一转换
- **清理 electron.d.ts 中的 any 类型**：替换为具体类型
- **统一错误处理策略**：消除 withErrorHandler 与 handler 内部 try-catch 的双层冗余
- **提取 distill 解析重试公共函数**：消除 4 个 mode 的重复重试控制流
- **worldbook.lastInjectionStatus 跨 store 写入修复**：通过 action 方法封装

## Impact

- Affected specs: fix-audit-v6-all-findings（消费其修复结果）、audit-full-system-v6（架构清晰度维度）
- Affected code:
  - `electron-main/main.ts`（xxxToRow 迁出、错误处理统一、超时修正）
  - `electron-main/types/index.ts`（拆分为多文件 + barrel）
  - `electron-main/services/ConfigStore.ts`（删除本地类型定义）
  - `electron-main/services/DatabaseService.ts`（convertRole 函数迁出）
  - `electron-main/services/Semaphore.ts`（删除或改为 re-export）
  - `electron-main/services/ContextWeaver.ts`（提取 buildUserNonHistoryParts）
  - `electron-main/services/LLMService.ts`（aiLevel/humanityLevel 简化）
  - `electron-main/services/apiService.ts`（保留为唯一 Semaphore 实现）
  - `electron-main/workers/DistillWorker.ts`（5xx 检测修正、错误映射统一）
  - `electron-main/workers/distill-worker-entry.ts`（解析重试函数提取）
  - `electron-main/ipc-utils.ts`（mapErrorToChinese 提取到 utils）
  - `electron-main/utils/`（新增 errorMapping.ts、humanityLevel.ts）
  - `electron-main/services/transform/`（新增 styleTransform.ts、worldbookTransform.ts、messageTransform.ts）
  - `src/stores/style.ts`（删除重复类型定义）
  - `src/stores/creation.ts`、`writing.ts`、`theater.ts`（使用公共 utils）
  - `src/stores/worldbook.ts`（新增 setLastInjectionStatus action）
  - `src/types/electron.d.ts`（any → 具体类型）
  - `src/utils/`（新增 humanityLevel.ts、styleAdapter.ts）

## ADDED Requirements

### Requirement: 分阶段优化

优化 SHALL 按 4 个优先级阶段执行，每阶段独立可验证。

#### 阶段1: Bug 修复（次要任务优先）

修复调研中发现的 5 个 bug，保证功能正确性：

- **B-01**: `theater:send` handler catch 块补充 `mapErrorToChinese` 调用（main.ts 第 3042-3047 行）
- **B-02**: `distill:run` 的 `executeDistill` catch 块补充 `mapErrorToChinese` 调用（main.ts 第 2665-2668 行）
- **B-03**: `executeDistill` 中类型守卫失败时抛错或返回错误，而非继续 `as` 强制转换（main.ts 第 2607-2661 行）
- **B-04**: `executeDistill` 整体超时上限从 7200000ms（2 小时）对齐到 project_memory 规定的 3600000ms（60 分钟）
- **B-05**: `DistillWorker.ts` 中 5xx 检测从 `rawMsg.includes('5')` 修正为正则 `/^5\d{2}$/` 或 `status >= 500 && status < 600`

#### 阶段2: 消除重复（低风险高价值）

- **A-01**: 提取 `humanityLevelToNumber` 到 `src/utils/humanityLevel.ts`，消除 creation.ts/writing.ts/theater.ts 三处重复（theater.ts 命名 `aiLevelToNumber` 统一为 `humanityLevelToNumber`）
- **A-02**: 提取 `styleRole` 构造到 `src/utils/styleAdapter.ts` 的 `toStyleRole(card, projectId)` 函数，消除 creation.ts/writing.ts/theater.ts 三处重复
- **A-03**: 删除 `src/stores/style.ts` 中重复的 `StyleCard`/`StructuralStyle`/`AuthorFingerprint`/`NarrativeConstraint` 4 个 interface，统一从 `electron-main/types` 导入
- **A-04**: 删除 `ConfigStore.ts` 中本地 `ApiConfig`/`HumanizationDefaults`/`AppConfig` 定义，types/index.ts 补全 `libraryPath`/`logPath`/`customSystemPrefix`/`customPrefixEnabled`/`humanityLevel`/`autoSaveInterval` 字段
- **A-05**: `types/index.ts` 按领域拆分为 `types/api.ts`/`types/character.ts`/`types/worldbook.ts`/`types/style.ts`/`types/ai.ts`/`types/distill.ts`/`types/creation.ts`/`types/common.ts`，通过 `types/index.ts` barrel re-export 保持外部 import 路径不变
- **A-06**: 从 main.ts 提取 10 个 xxxToRow 函数到 `services/transform/` 目录：`styleTransform.ts`（styleCardToRow/styleRowToCard/presetRowToCard）、`worldbookTransform.ts`（worldbookEntryToRow/worldbookRowToEntry/relationToRow/relationRowToRel/relationRowToObject）、`characterFieldTransform.ts`（fieldGroupToRow/fieldRowToGroup）
- **A-07**: 将 `DatabaseService.convertRoleToDb`/`convertRoleFromDb` 迁移到 `services/transform/messageTransform.ts`
- **A-08**: 删除 `Semaphore.ts`，统一使用 `apiService.ts` 的 Semaphore 实现；移除未使用的 `globalSemaphore` 单例和 main.ts 中的 `setMax` 调用
- **A-09**: 在 ContextWeaver 中提取 `buildUserNonHistoryParts` 公共函数，消除 `userNonHistoryParts` 与 `userParts` 的代码重复
- **A-10**: IPC 层仅传 `aiLevel` 字符串，后端 main.ts 统一调用 `humanityLevelToNumber(aiLevel)` 供 L2 使用；移除前端 `humanityLevel` 数值参数传递

#### 阶段3: 类型与错误处理清理（中风险）

- **A-11**: 清理 `src/types/electron.d.ts` 中的 `any` 类型：`db.character.list` → `CharacterCard[]`、`db.worldbook.list` → `WorldbookEntry[]`、`db.chapter.list/save` → 具体类型、`db.project.save/current` → 具体类型、`db.chatHistory.save` → `ChatMessage`、`style.list` → `StyleCard[]`、`style.generateFromText` → `StyleCard`、`character.distill` → `CharacterCard[]`、`deep.evaluate` → 具体类型
- **A-12**: 统一错误处理策略：theater:send 和 distill:run 的内部 try-catch 改为仅处理业务逻辑错误（如 taskId 生成），通用错误由 withErrorHandler 统一拦截；或移除 withErrorHandler 包裹由 handler 自行处理（二选一，保证一致性）
- **A-13**: 提取 `mapErrorToChinese` 到 `electron-main/utils/errorMapping.ts`，DistillWorker 与 ipc-utils 共同导入，消除 DistillWorker.ts 中的重复错误映射
- **A-14**: 在 `src/stores/worldbook.ts` 新增 `setLastInjectionStatus(count, names)` action，writing.ts 通过 action 调用而非直接赋值
- **A-15**: 提取 distill 解析重试公共函数 `parseJsonWithRetry<T>(jsonText, tryParse, isArray)`，消除 distill-worker-entry.ts 中 4 个 mode 的重复重试控制流

#### 阶段4: 验证

- `npx vue-tsc -b` 零错误
- `npx vitest run` 全部通过（现有 59 个测试）
- `node repack.mjs` 打包成功
- 启动应用验证无崩溃
- 核心功能抽查（续写/写作/仿写/剧场/排版/深度分析/蒸馏）

### Requirement: 跳过高风险大重构

以下重构风险较高，本次 SHALL NOT 执行，记录为后续优化项：

- **跳过项 1**: ContextWeaver 拆分为子模块（需测试覆盖先行，风险高）
- **跳过项 2**: writing.ts God Store 拆分（影响面太广，1444 行涉及十余种职责）
- **跳过项 3**: main.ts IPC 拆分到 ipc/ 目录（机械化但工作量大，价值相对低）
- **跳过项 4**: services/ 子目录分层（仅 import 路径变更，价值低）
- **跳过项 5**: LLMService 4 路径重复消除（涉及 LLM 调用热点，需配合测试回归）
- **跳过项 6**: theater 子目录 50+ 文件合并（UI 组件粒度调整，价值低）
- **跳过项 7**: App.vue 命令式 DOM 搜索 overlay 重构为组件（功能正确，仅模式不优）
- **跳过项 8**: tokens.css 命名双轨制合并（涉及大量 CSS 引用更新）

**Reason**: 这些重构要么风险高可能影响核心功能，要么工作量大但价值相对低。应在测试覆盖完善后渐进式进行。
**Migration**: 记录在项目文档中，作为后续优化路线图。

### Requirement: 优化后验证

优化完成后 SHALL 执行完整验证：
1. `npx vue-tsc -b` 零错误
2. `npx vitest run` 全部通过
3. `node repack.mjs` 打包成功
4. 启动应用验证无崩溃
5. 核心功能抽查（续写/写作/仿写/剧场/排版/深度分析/蒸馏）

### Requirement: 渐进式重构保证

每个优化项 SHALL 遵循以下原则：
- 每次只改一个优化项，改完即验证
- 保持现有行为完全一致，仅改善代码组织
- 不引入新功能，不删除现有功能
- 每个优化项可独立回滚
- 优先使用 IDE 自动重构（重命名、提取函数）减少人为错误

## MODIFIED Requirements

无

## REMOVED Requirements

无
