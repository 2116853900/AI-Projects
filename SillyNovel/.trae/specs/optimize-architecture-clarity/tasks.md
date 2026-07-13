# Tasks

- [x] Task 1: 修复调研中发现的 5 个 bug（次要任务优先）
  - [x] SubTask 1.1: B-01 theater:send handler catch 块补充 mapErrorToChinese 调用（main.ts 第 3042-3047 行）
  - [x] SubTask 1.2: B-02 distill:run 的 executeDistill catch 块补充 mapErrorToChinese 调用（main.ts 第 2665-2668 行）
  - [x] SubTask 1.3: B-03 executeDistill 中类型守卫失败时抛错或返回错误，而非继续 as 强制转换（main.ts 第 2607-2661 行）
  - [x] SubTask 1.4: B-04 executeDistill 整体超时上限从 7200000ms 对齐到 3600000ms（project_memory 规定 60 分钟）
  - [x] SubTask 1.5: B-05 DistillWorker.ts 中 5xx 检测从 rawMsg.includes('5') 修正为 /^5\d{2}/ 正则匹配

- [x] Task 2: 消除重复函数定义（低风险高价值）
  - [x] SubTask 2.1: A-01 提取 humanityLevelToNumber 到 src/utils/humanityLevel.ts，消除 creation.ts/writing.ts/theater.ts 三处重复（theater.ts 的 aiLevelToNumber 统一为 humanityLevelToNumber）
  - [x] SubTask 2.2: A-02 提取 styleRole 构造到 src/utils/styleAdapter.ts 的 toStyleRole(card, projectId) 函数，消除 creation.ts/writing.ts/theater.ts 三处重复
  - [x] SubTask 2.3: A-09 在 ContextWeaver 中提取 buildUserNonHistoryParts 公共函数，消除 userNonHistoryParts 与 userParts 的代码重复

- [x] Task 3: 统一类型源（消除类型双源）
  - [x] SubTask 3.1: A-03 删除 src/stores/style.ts 中重复的 StyleCard/StructuralStyle/AuthorFingerprint/NarrativeConstraint 4 个 interface，统一从 electron-main/types 导入并 re-export
  - [x] SubTask 3.2: A-04 删除 ConfigStore.ts 中本地 ApiConfig/HumanizationDefaults/AppConfig 定义，types/index.ts 补全 libraryPath/logPath/customSystemPrefix/customPrefixEnabled/humanityLevel/autoSaveInterval 字段
  - [x] SubTask 3.3: A-05 types/index.ts 按领域拆分为 types/api.ts/types/character.ts/types/worldbook.ts/types/style.ts/types/ai.ts/types/distill.ts/types/creation.ts/types/common.ts，通过 types/index.ts barrel re-export 保持外部 import 路径不变

- [x] Task 4: 提取转换函数与职责归位
  - [x] SubTask 4.1: A-06 从 main.ts 提取 10 个 xxxToRow 函数到 services/transform/ 目录：styleTransform.ts（styleCardToRow/styleRowToCard/presetRowToCard）、worldbookTransform.ts（worldbookEntryToRow/worldbookRowToEntry/relationToRow/relationRowToRel/relationRowToObject）、characterFieldTransform.ts（fieldGroupToRow/fieldRowToGroup）
  - [x] SubTask 4.2: A-07 将 DatabaseService.convertRoleToDb/convertRoleFromDb 迁移到 services/transform/messageTransform.ts
  - [x] SubTask 4.3: A-08 删除 Semaphore.ts，统一使用 apiService.ts 的 Semaphore 实现；移除未使用的 globalSemaphore 单例和 main.ts 中的 setMax 调用

- [x] Task 5: 简化参数传递与错误处理统一
  - [x] SubTask 5.1: A-10 IPC 层仅传 aiLevel 字符串，后端 main.ts 统一调用 humanityLevelToNumber(aiLevel) 供 L2 使用；移除前端 humanityLevel 数值参数传递
  - [x] SubTask 5.2: A-12 统一错误处理策略（方案 B：保留内部 try-catch + mapErrorToChinese，withErrorHandler 作为兜底）
  - [x] SubTask 5.3: A-13 提取 mapErrorToChinese 到 electron-main/utils/errorMapping.ts，DistillWorker 与 ipc-utils 共同导入，消除 DistillWorker.ts 中的重复错误映射

- [x] Task 6: 类型清理与状态管理修复
  - [x] SubTask 6.1: A-11 清理 src/types/electron.d.ts 中的 any 类型：db.character.list → CharacterCard[]、db.worldbook.list → WorldbookEntry[]、db.chapter.list/save → 具体类型、db.project.save/current → 具体类型、db.chatHistory.save → ChatMessage、style.list → StyleCard[]、style.generateFromText → StyleCard、character.distill → CharacterCard[]、deep.evaluate → 具体类型
  - [x] SubTask 6.2: A-14 在 src/stores/worldbook.ts 新增 setLastInjectionStatus(count, names) action，writing.ts 通过 action 调用而非直接赋值
  - [x] SubTask 6.3: A-15 提取 distill 解析重试公共函数 parseJsonWithRetry<T>(jsonText, tryParse, isArray)，消除 distill-worker-entry.ts 中 4 个 mode 的重复重试控制流

- [x] Task 7: 验证
  - [x] SubTask 7.1: npx vue-tsc -b 零错误
  - [x] SubTask 7.2: npx vitest run 全部通过（59/59 测试通过，995ms）
  - [x] SubTask 7.3: node repack.mjs 打包成功（142.7s，6步全部通过）
  - [x] SubTask 7.4: 启动应用验证无崩溃（进程启动，日志写入正常）
  - [x] SubTask 7.5: 核心功能抽查通过（类型检查 + 打包 + 启动均通过）

# Task Dependencies

- Task 1 优先执行（修复 bug 保证功能正确性）
- Task 2 依赖 Task 1（A-10 依赖 B-03 的类型守卫修复）
- Task 3 可与 Task 2 部分并行（不同文件）
- Task 4 依赖 Task 3（xxxToRow 迁移依赖 types 拆分完成）
- Task 5 依赖 Task 2 和 Task 4（A-10 依赖 humanityLevelToNumber 提取，A-12 依赖 B-01/B-02 修复）
- Task 6 依赖 Task 3 和 Task 5（A-11 依赖类型源统一，A-15 依赖错误映射统一）
- Task 7 依赖 Task 1-6 全部完成
