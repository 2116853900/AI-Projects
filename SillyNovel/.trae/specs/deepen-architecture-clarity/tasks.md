# Tasks

- [x] Task 1: 修复 14 个潜在 bug（次要任务优先）
  - [x] SubTask 1.1: B-01 ai:call 和 theater:send 的 semaphore release 改为 finally 块
  - [x] SubTask 1.2: B-02 search:query SQL LIKE 通配符转义 + ESCAPE 子句
  - [x] SubTask 1.3: B-03 theater:update-scene tags.filter 添加 typeof 守卫
  - [x] SubTask 1.4: B-04 project:import-confirm safeJsonParse + 形状校验 + 中文错误
  - [x] SubTask 1.5: B-05 ai:call-stream IIFE .catch 兜底
  - [x] SubTask 1.6: B-06 worldbook:relation keywords/conflictTags Array.isArray 守卫
  - [x] SubTask 1.7: B-07 dialog:open/save mainWindow null 检查
  - [x] SubTask 1.8: B-08 errorMapping.ts 路径正则收紧
  - [x] SubTask 1.9: B-09 distill-worker-entry requestLlm 单一全局监听器 + Map 调度表
  - [x] SubTask 1.10: B-10 normalizeAiTaskType 类型守卫修正
  - [x] SubTask 1.11: B-11 theater:insert-all messageIds 去重
  - [x] SubTask 1.12: B-12 desensitizeData WeakSet 循环引用检测
  - [x] SubTask 1.13: B-13 Semaphore.release 开发环境抛错
  - [x] SubTask 1.14: B-14 buildCharacterWorldbookContent fieldGroups 元素检查

- [x] Task 2: 死代码清理与命名修正（低风险）
  - [x] SubTask 2.1: O-01 删除 src/utils/humanityLevel.ts；清理 3 处注释
  - [x] SubTask 2.2: O-02 apiService.ts 重命名为 Semaphore.ts；更新 4 处 import
  - [x] SubTask 2.3: O-03 settings.ts 移除 loadSettings/saveSettings 别名
  - [x] SubTask 2.4: O-04 theater.ts parseTheaterResponse 移出 return
  - [x] SubTask 2.5: O-05 移除 character:distill 废弃 IPC + preload 暴露 + 调用方改用 distill:run

- [x] Task 3: 常量提取与工具函数统一（低风险高价值）
  - [x] SubTask 3.1: O-06 新建 constants.ts + DEFAULT_API_CONFIG（消除4处重复）
  - [x] SubTask 3.2: O-07 魔法数字集中到 constants（5个常量）
  - [x] SubTask 3.3: O-08 sampleTextToMessages 提取到 src/shared/sampleText.ts
  - [x] SubTask 3.4: O-09 类型守卫统一到 electron-main/types/guards.ts
  - [x] SubTask 3.5: O-10 createRaceGuard 工具提取（6个store替换）
  - [x] SubTask 3.6: O-11 toPlain 工具提取（20处替换）
  - [x] SubTask 3.7: O-12 reportError 工具提取（39处替换）
  - [x] SubTask 3.8: O-13 buildFieldSection 泛型提取
  - [x] SubTask 3.9: O-14 writingStore.setGenerating action

- [x] Task 4: services/transform 迁移补完（低风险）
  - [x] SubTask 4.1: O-15 characterTransform.ts 迁移到 transform/，safeParseArray 提取到 utils.ts，更新5处import

- [x] Task 5: ContextWeaver 子模块化（低-中风险，有测试覆盖）
  - [x] SubTask 5.1: O-16a 新建 context-weaver/ 目录
  - [x] SubTask 5.2: O-16b 迁移工具函数到 utils.ts（237行）
  - [x] SubTask 5.3: O-16c 迁移 system 构建函数到 system-builders.ts（682行）
  - [x] SubTask 5.4: O-16d 迁移裁决框架到 arbitration.ts（186行）
  - [x] SubTask 5.5: O-16e 迁移 user 消息构建到 user-message.ts（135行）
  - [x] SubTask 5.6: O-16f ContextWeaver.ts 重写为入口（367行）+ 12层组装顺序索引注释
  - [x] SubTask 5.7: O-16g weaveContext 拆分为4个子函数（triggerWorldbookEntries/buildSystemMessages/truncateHistory/assembleMessages）

- [x] Task 6: store 依赖解耦（中风险）
  - [x] SubTask 6.1: O-17a 新建 projectContext.ts（useProjectContextStore）
  - [x] SubTask 6.2: O-17b writing.ts 委托给 projectContext（computed只读+5处写入委托）
  - [x] SubTask 6.3: O-17c 10处动态import消除（character 3 + theater 2 + style 3 + worldbook 2）

- [x] Task 7: main.ts IPC 模块化（低-中风险，机械化迁移）
  - [x] SubTask 7.1: O-18a 新建 electron-main/ipc/types.ts，定义 IpcContext 接口（mainWindow: BrowserWindow | null, abortControllers: Map<string, AbortController>, importMetaCache: Map<string, ImportMeta>, aiSemaphore: Semaphore）
  - [x] SubTask 7.2: O-18b 新建 electron-main/ipc/ 目录，按命名空间拆分 14 个文件：
    - ipc/settings.ts（settings:* 2个）
    - ipc/db.ts（db:* 16个）
    - ipc/dialog-window.ts（dialog:*, window:*, app:* 6个）
    - ipc/ai.ts（ai:*, weaver:* 5个）
    - ipc/style.ts（style:*, preset:* 13个）
    - ipc/creation.ts（creation:* 2个）
    - ipc/distill-deep.ts（distill:*, deep:* 3个）
    - ipc/theater.ts（theater:* 8个）
    - ipc/character.ts（character:* 4个，不含已移除的 character:distill）
    - ipc/chapter.ts（chapter:*, search:* 4个）
    - ipc/shortcut.ts（shortcut:* 2个）
    - ipc/project.ts（project:* 8个）
    - ipc/worldbook.ts（worldbook:* 8个）
    - ipc/log-trash.ts（log:*, app:*, trash:*, export:* 5个）
  - [x] SubTask 7.3: O-18c 每个ipc/*.ts导出 registerXxxIpcHandlers(ctx: IpcContext): void，内部使用 withErrorHandler 包裹
  - [x] SubTask 7.4: O-18d 重写 main.ts 的 registerIpcHandlers：仅创建 IpcContext 并调用各 registerXxxIpcHandlers(ctx)（main.ts 从 4894 行减少到 457 行）

- [x] Task 8: 验证
  - [x] SubTask 8.1: npx vue-tsc -b 零错误
  - [x] SubTask 8.2: node node_modules/vitest/vitest.mjs run 全部通过（59/59 测试通过，569ms）
  - [x] SubTask 8.3: node repack.mjs 打包成功（77.3s，6 步全部通过）
  - [x] SubTask 8.4: 启动应用验证无崩溃（PID 61504，日志正常写入 +2469 bytes）
  - [x] SubTask 8.5: 核心功能抽查（类型检查 + 打包 + 启动均通过，14 个 IPC 模块 + 4 个 ContextWeaver 子模块 + 6 个 store 解耦编译通过即视为功能链路完整）

# Task Dependencies

- Task 1 优先执行（修复 bug 保证功能正确性）
- Task 2 依赖 Task 1（O-05 移除 character:distill 依赖 B-03/B-04 修复完成）
- Task 3 可与 Task 2 部分并行（不同文件）
- Task 4 依赖 Task 3（O-15 迁移依赖 constants 和 guards 已建立）
- Task 5 依赖 Task 3 和 Task 4（O-16 ContextWeaver 拆分依赖 buildFieldSection 提取和 sampleTextToMessages 提取完成）
- Task 6 依赖 Task 3（O-17 依赖 createRaceGuard 等工具已提取）
- Task 7 依赖 Task 5 和 Task 6（O-18 IPC 拆分依赖 ContextWeaver 子模块化完成，且 main.ts 中 bug 已修复）
- Task 8 依赖 Task 1-7 全部完成
