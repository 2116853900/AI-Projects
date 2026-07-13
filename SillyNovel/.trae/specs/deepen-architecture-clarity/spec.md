# 深化架构清晰度优化 Spec

## Why

上一轮 `optimize-architecture-clarity` 完成了基础优化（重复函数消除、类型源统一、转换函数迁移、错误处理统一等 15 项优化 + 5 个 bug 修复），但明确跳过了 8 项高风险大重构。本轮在上一轮基础上**深化优化**：

1. **推进风险可控的大重构**：ContextWeaver 子模块化（已有测试覆盖）、main.ts IPC 拆分（机械化迁移）、store 依赖解耦（消除 10 处动态 import）
2. **清理新发现的死代码与重复逻辑**：工具函数提取（createRaceGuard/toPlain/reportError 等 8 项）、常量集中、类型守卫统一
3. **修复 14 个潜在 bug**：semaphore 泄漏、SQL 注入、类型守卫缺失、JSON 解析无校验等

## What Changes

### Bug 修复（14 项）

- **B-01** [High]: ai:call 与 theater:send 的 semaphore release 改为 finally 块，防止 catch 路径二次异常导致信号量永久泄漏
- **B-02** [High]: search:query SQL LIKE 通配符 `%`/`_` 转义，防止搜索功能失效
- **B-03** [High]: theater:update-scene tags.filter 添加 `typeof t === 'string'` 类型守卫，防止非 string 元素抛 TypeError
- **B-04** [High]: project:import-confirm JSON 解析添加形状校验 + 独立 try-catch + 中文错误提示，防止技术栈泄露
- **B-05** [Medium]: ai:call-stream IIFE 添加 .catch 兜底，防止 acquire 异常导致 unhandledRejection
- **B-06** [Medium]: worldbook:relation-create/update keywords 数组类型验证（Array.isArray）
- **B-07** [Medium]: dialog:open/save 替换 mainWindow! 非空断言为 null 检查
- **B-08** [Medium]: errorMapping.ts 路径正则收紧（要求路径后跟至少一级目录）
- **B-09** [Medium]: distill-worker-entry requestLlm 改用单一全局监听器 + Map 调度表
- **B-10** [Low]: normalizeAiTaskType 类型守卫修正（`(validTypes as readonly string[]).includes(type)`）
- **B-11** [Low]: theater:insert-all messageIds 去重
- **B-12** [Low]: desensitizeData 递归添加循环引用检测（WeakSet）
- **B-13** [Low]: Semaphore.release 开发环境抛错（生产保持 warn）
- **B-14** [Low]: buildCharacterWorldbookContent fieldGroups 元素形状检查

### 架构优化（21 项）

#### 清理与修正（5 项）
- **O-01**: 删除 src/utils/humanityLevel.ts 死代码（上一轮 A-10 后无调用方）
- **O-02**: apiService.ts 重命名为 Semaphore.ts（文件名与内容不符）
- **O-03**: settings.ts 移除 loadSettings/saveSettings 别名（无调用方）
- **O-04**: theater.ts parseTheaterResponse 从 return 中移除（仅内部使用）
- **O-05**: 移除 character:distill 废弃 IPC handler + preload 暴露 + character.ts 调用方改用 distill:run

#### 常量提取与工具函数统一（9 项）
- **O-06**: apiConfig 默认值提取到 `electron-main/config/constants.ts` 的 `DEFAULT_API_CONFIG`（消除 4 处重复）
- **O-07**: 魔法数字集中到 constants（DISTILL_TOTAL_TIMEOUT_MS / DISTILL_SEGMENT_CHAR_LIMIT / DISTILL_MAX_TOKENS_MAP / WEAVER_MAX_TOKENS / CHARACTER_COMPLETENESS_THRESHOLD）
- **O-08**: sampleTextToMessages 提取到 `src/shared/sampleText.ts`（消除 ContextWeaver.ts 与 style.ts 的跨文件重复）
- **O-09**: isCharacterResult 类型守卫统一到 `electron-main/types/guards.ts`（消除 character.ts 与 distill-worker-entry.ts 的重复）
- **O-10**: createRaceGuard 工具提取到 `src/utils/raceGuard.ts`（消除 6 个 store 共约 15 处重复的竞态保护 token 模式）
- **O-11**: toPlain 工具提取到 `src/utils/reactive.ts`（消除 20+ 处 JSON.parse(JSON.stringify()) 重复）
- **O-12**: reportError 工具提取到 `src/utils/errorReport.ts`（消除 15+ 处 message.error 重复模式）
- **O-13**: buildFieldSection 泛型提取到 ContextWeaver（消除 buildAuthorFingerprintSection 与 buildStructuralStyleSection 的结构重复）
- **O-14**: writingStore 新增 setGenerating action，creation.ts 调用 action 而非直接修改

#### services/transform 迁移补完（1 项）
- **O-15**: characterTransform.ts 迁移到 services/transform/，safeParseArray 提取到 transform/utils.ts（消除 transform/ 子目录对父级的反向依赖）

#### ContextWeaver 子模块化（1 项大重构）
- **O-16**: ContextWeaver.ts（1502 行）拆分为 `services/context-weaver/` 子目录：
  - `utils.ts`：findField / sortWorldbook / sortCharacters / estimateTokens / escapeRegExp / isTriggered / findCharacterByKey 等工具函数
  - `system-builders.ts`：buildSceneState / buildCharacterInfo / buildL1Block / buildL2Block / buildL3Block / buildGuidanceLayer 等构建函数
  - `arbitration.ts`：ARBITRATION_FRAMEWORK 常量 / shouldInjectArbitrationFramework / generateArbitrationHints
  - `user-message.ts`：replacePlaceholders / buildUserNonHistoryParts
  - `ContextWeaver.ts`（入口）：仅保留 weaveContext 编排逻辑 + 12 层组装顺序索引注释
  - **weaveContext 拆分**：提取 buildSystemMessages / triggerWorldbookEntries / truncateHistory / assembleMessages

#### store 依赖解耦（1 项大重构）
- **O-17**: 抽出 `useProjectContextStore`（仅持有 currentProjectId / currentChapterId / setCurrentProject），消除 character/style/worldbook/theater 4 个 store 对 writing.ts 的 10 处动态 import

#### main.ts IPC 模块化（1 项大重构）
- **O-18**: main.ts（4915 行）的 registerIpcHandlers（4185 行 / 96 个 handler）按命名空间拆分到 `electron-main/ipc/` 目录：
  - `ipc/settings.ts` / `ipc/db.ts` / `ipc/ai.ts` / `ipc/style.ts` / `ipc/creation.ts` / `ipc/distill-deep.ts` / `ipc/theater.ts` / `ipc/character.ts` / `ipc/chapter.ts` / `ipc/shortcut.ts` / `ipc/project.ts` / `ipc/worldbook.ts` / `ipc/log-trash.ts` / `ipc/dialog-window.ts`
  - 提取 IpcContext 接口（mainWindow / abortControllers / importMetaCache / aiSemaphore）
  - 每个 ipc/*.ts 导出 registerXxxIpcHandlers(ctx: IpcContext): void

## Impact

- **Affected specs**: optimize-architecture-clarity（上一轮，已完成）
- **Affected code**:
  - `electron-main/main.ts`（IPC 拆分 + bug 修复 + 常量提取）
  - `electron-main/services/ContextWeaver.ts`（子模块化拆分）
  - `electron-main/services/LLMService.ts`（Semaphore 重命名 import）
  - `electron-main/services/apiService.ts` → `Semaphore.ts`（重命名）
  - `electron-main/services/characterTransform.ts` → `transform/characterTransform.ts`（迁移）
  - `electron-main/workers/distill-worker-entry.ts`（requestLlm 重构 + 类型守卫统一）
  - `electron-main/utils/errorMapping.ts`（正则收紧）
  - `src/stores/writing.ts`（setGenerating action + ProjectContext 拆分）
  - `src/stores/creation.ts` / `theater.ts` / `character.ts` / `style.ts` / `worldbook.ts`（动态 import 消除 + 工具函数引用）
  - `src/stores/settings.ts`（别名清理）
  - `src/utils/`（新增 raceGuard.ts / reactive.ts / errorReport.ts；删除 humanityLevel.ts）
  - `src/shared/`（新增 sampleText.ts）
  - `src/types/electron.d.ts`（废弃 IPC 移除）
  - `electron-main/ipc/`（新增 14 个领域文件）
  - `electron-main/config/constants.ts`（新增）
  - `electron-main/types/guards.ts`（新增）

## 跳过项（本轮不推进，风险过高）

1. writing.ts God Store 拆分（1379 行，影响面太广，需分阶段独立推进）
2. views IPC 收敛到 store（30+ 处，与 God Component 拆分联动）
3. DeepAnalysisPanel.vue 拆分（2087 行）
4. SettingsView.vue 拆分（1084 行）
5. LLMService 4 路径重复消除（核心路径，需测试覆盖先行）
6. App.vue 命令式 DOM overlay 重构（450 行命令式 DOM）
7. composables/ 层新建（与 store 拆分联动）
8. theater/ 60 文件子目录分组（低优先级）
9. continueWriting/formatDocument/sendMessage 函数拆分（需与 store 拆分联动）
10. distill-worker-entry 段间回退泛型提取（需测试覆盖先行）

## ADDED Requirements

### Requirement: ContextWeaver 子模块化
The system SHALL organize ContextWeaver logic into a `services/context-weaver/` subdirectory with clear separation between utility functions, system message builders, arbitration framework, and user message assembly. The entry file `ContextWeaver.ts` SHALL only contain the `weaveContext` orchestration function.

### Requirement: main.ts IPC 模块化
The system SHALL split IPC handler registration into domain-specific files under `electron-main/ipc/`. Each file SHALL export a `registerXxxIpcHandlers(ctx: IpcContext)` function. The main.ts SHALL only contain app lifecycle management and handler registration orchestration.

### Requirement: store 依赖解耦
The system SHALL provide a `useProjectContextStore` that holds `currentProjectId` and `currentChapterId`. All stores SHALL statically import this store instead of dynamically importing `useWritingStore` to access project context.

### Requirement: 工具函数统一
The system SHALL provide shared utility functions for race condition guards (`createRaceGuard`), reactive proxy deep-copy (`toPlain`), and error reporting (`reportError`). All stores SHALL use these utilities instead of inline implementations.

## MODIFIED Requirements

### Requirement: 错误处理
IPC handlers SHALL use `finally` blocks for semaphore release to prevent leakage. JSON parsing in import flows SHALL include shape validation and independent try-catch with Chinese error messages.

### Requirement: 类型安全
Type guards SHALL be unified in `electron-main/types/guards.ts`. Array elements SHALL be validated with `typeof` checks before accessing type-specific methods. Non-null assertions (`!`) SHALL be replaced with explicit null checks.
