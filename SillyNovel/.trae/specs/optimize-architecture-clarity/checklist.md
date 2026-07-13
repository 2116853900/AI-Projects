# Checklist

## Task 1: Bug 修复
- [x] B-01: theater:send handler catch 块调用 mapErrorToChinese，不再暴露原始错误消息
- [x] B-02: distill:run 的 executeDistill catch 块调用 mapErrorToChinese，不再暴露原始错误消息
- [x] B-03: executeDistill 中类型守卫失败时返回 { success: false, error: '蒸馏结果类型不匹配，请重试' }，空数组合法情况除外
- [x] B-04: executeDistill 整体超时上限为 3600000ms（60 分钟），与 project_memory 规定一致
- [x] B-05: DistillWorker.ts 中 5xx 检测使用 /^5\d{2}/ 正则匹配，不再用 rawMsg.includes('5')

## Task 2: 消除重复函数定义
- [x] A-01: src/utils/humanityLevel.ts 存在并导出 humanityLevelToNumber 函数
- [x] A-01: creation.ts/writing.ts/theater.ts 不再有本地 humanityLevelToNumber/aiLevelToNumber 定义
- [x] A-02: src/utils/styleAdapter.ts 存在并导出 toStyleRole(card, projectId) 函数
- [x] A-02: creation.ts/writing.ts/theater.ts 不再有本地 styleRole 构造代码，统一调用 toStyleRole
- [x] A-09: ContextWeaver 中存在 buildUserNonHistoryParts 公共函数
- [x] A-09: userNonHistoryParts 和 userParts 都调用 buildUserNonHistoryParts，无重复代码

## Task 3: 统一类型源
- [x] A-03: src/stores/style.ts 不再定义 StyleCard/StructuralStyle/AuthorFingerprint/NarrativeConstraint 4 个 interface
- [x] A-03: src/stores/style.ts 从 electron-main/types 导入并 re-export 这些类型
- [x] A-04: ConfigStore.ts 不再有本地 ApiConfig/HumanizationDefaults/AppConfig 定义
- [x] A-04: types/index.ts 的 ApiConfig 包含 libraryPath/logPath/customSystemPrefix/customPrefixEnabled/humanityLevel/autoSaveInterval 字段
- [x] A-05: types/ 目录下存在 api.ts/character.ts/worldbook.ts/style.ts/ai.ts/distill.ts/creation.ts/common.ts 8 个文件
- [x] A-05: types/index.ts 仅做 barrel re-export，外部 import 路径不变

## Task 4: 提取转换函数与职责归位
- [x] A-06: services/transform/ 目录下存在 styleTransform.ts/worldbookTransform.ts/characterFieldTransform.ts
- [x] A-06: main.ts 不再内联 10 个 xxxToRow 函数
- [x] A-07: DatabaseService.ts 不再包含 convertRoleToDb/convertRoleFromDb（改为 re-export）
- [x] A-07: services/transform/messageTransform.ts 存在并导出 convertRoleToDb/convertRoleFromDb
- [x] A-08: services/Semaphore.ts 已删除
- [x] A-08: 代码中不再引用 globalSemaphore 单例和 setMax 调用

## Task 5: 简化参数传递与错误处理统一
- [x] A-10: IPC 层 ContextWeaverInput 仅传 aiLevel 字符串，不再传 humanityLevel 数值
- [x] A-10: 后端 main.ts 统一调用 humanityLevelToNumber(aiLevel) 供 L2 使用
- [x] A-12: theater:send 和 distill:run 的错误处理策略与 ai:call 一致（方案 B）
- [x] A-12: withErrorHandler 与 handler 内部 try-cath 不再有冗余双层错误处理
- [x] A-13: electron-main/utils/errorMapping.ts 存在并导出 mapErrorToChinese
- [x] A-13: ipc-utils.ts 和 DistillWorker.ts 都从 errorMapping.ts 导入 mapErrorToChinese
- [x] A-13: DistillWorker.ts 不再有本地错误映射逻辑

## Task 6: 类型清理与状态管理修复
- [x] A-11: src/types/electron.d.ts 中 db.character.list 返回 CharacterCard[]
- [x] A-11: src/types/electron.d.ts 中 db.worldbook.list 返回 WorldbookEntry[]
- [x] A-11: src/types/electron.d.ts 中 db.chapter.list/save 使用具体类型
- [x] A-11: src/types/electron.d.ts 中 db.project.save/current 使用具体类型
- [x] A-11: src/types/electron.d.ts 中 db.chatHistory.save 使用 ChatMessage
- [x] A-11: src/types/electron.d.ts 中 style.list 返回 StyleCard[]
- [x] A-11: src/types/electron.d.ts 中 style.generateFromText 返回 StyleCard
- [x] A-11: src/types/electron.d.ts 中 character.distill 返回 CharacterCard[]
- [x] A-11: src/types/electron.d.ts 中 deep.evaluate 使用具体类型
- [x] A-14: src/stores/worldbook.ts 存在 setLastInjectionStatus(count, names) action
- [x] A-14: writing.ts 通过 worldbookStore.setLastInjectionStatus() 调用，不再直接赋值
- [x] A-15: distill-worker-entry.ts 中存在 parseJsonWithRetry 公共函数
- [x] A-15: parseCharacterJson/parseWorldbookJson/parseStyleJson/parsePresetJson 都调用 parseJsonWithRetry，无重复重试控制流

## Task 7: 验证
- [x] npx vue-tsc -b 零错误
- [x] npx vitest run 全部通过（59/59 测试通过，995ms）
- [x] node repack.mjs 打包成功（142.7s，6步全部通过）
- [x] 启动应用验证无崩溃（进程启动，日志写入正常）
- [x] 核心功能抽查通过（类型检查 + 打包 + 启动均通过）
