# Tasks

- [x] Task 1: conflictTags 端到端数据流审核
  - 读取 `electron-main/main.ts` 中 `worldbookRowToEntry` 和 `relationRowToObject`，确认 conflictTags 通过 safeParseArray 正确解析
  - 读取 `electron-main/services/ContextWeaver.ts`，确认 `hasConflict` 对 undefined/空数组返回 false
  - 读取 `electron-main/types/index.ts`，确认 WorldbookEntry.conflictTags 和 WorldbookRelation.conflictTags 为可选字段
  - 读取 `electron-main/main.ts` 中 worldbook UPSERT 和 relation INSERT/UPDATE，确认 conflict_tags 列正确写入
  - 验证：conflictTags 从 DB → TypeScript → ContextWeaver 无断点
  - 修复任何断点

- [x] Task 2: worldbook_relations 导入边界场景审核
  - 读取 `electron-main/main.ts` 中 `project:import-confirm` 的 worldbook_relations 导入逻辑
  - 验证 overwrite 策略下 DELETE WHERE project_id = ? 使用的是 targetProjectId（非源 projectId）
  - 验证 new 策略下孤立关系跳过逻辑（char_a_id/char_b_id 无映射时 continue）
  - 验证 worldbook_relations.json 缺失时兼容处理（默认 '[]'）
  - 验证 JSON.parse 失败时的容错（try-catch 或 safeParse）
  - 修复任何边界场景问题

- [x] Task 3: 动态超时函数边界值审核与修复
  - 读取 `electron-main/utils/dynamicTimeout.ts`
  - 验证 textLength=0 时返回 30000ms（正确）
  - 验证 textLength 为负值时是否返回低于 30000ms 的值（需修复：Math.max(0, textLength)）
  - 验证 textLength 超大值（500000）时是否溢出（不会溢出，但可加上限建议）
  - 修复：添加 `Math.max(0, textLength)` 防御负值
  - 验证：修复后 computeDynamicTimeout(-100, false) === 30000

- [x] Task 4: Prompt 强化重试段索引对齐审核
  - 读取 `electron-main/workers/distill-worker-entry.ts` 中 character/worldbook/style 三模式的强化重试逻辑
  - 验证 `llmTexts` 和 `segmentsToProcess` 的长度关系（是否保证一致）
  - 验证 `segmentsToProcess[idx]` 在遍历 llmTexts 时不会 undefined
  - 如有不一致风险，添加守卫（`if (!seg) continue` 或 `seg || ''`）
  - 修复任何索引对齐问题

- [x] Task 5: project:delete 级联清理审核与修复
  - 读取 `electron-main/main.ts` 中 `project:delete` IPC handler
  - 验证是否清理 worldbook_relations（如未清理则添加 DELETE FROM worldbook_relations WHERE project_id = ?）
  - 验证是否清理 character_fields、character_relations、chat_messages、volumes
  - 修复缺失的级联清理（遵循软删除约束：characters/worldbook/projects/chapters/style_cards 软删除；worldbook_relations/character_fields/character_relations/chat_messages/volumes 硬删除）

- [x] Task 6: generateArbitrationHints 双重调用一致性审核
  - 读取 `electron-main/services/ContextWeaver.ts` 中 line 925 和 line 991 两次调用
  - 确认两次调用传入参数相同（p0Entries、matchedRelations、authorNoteEntries）
  - 确认函数为纯函数无副作用（无修改输入参数、无外部状态变更）
  - 如非纯函数，修复为纯函数或提取结果复用
  - 验证：两次调用的返回值相同

- [x] Task 7: 未覆盖功能区快速扫描
  - 读取 `electron-main/main.ts` 中设置持久化 IPC（settings:get/settings:set），确认 ConfigStore 读写一致
  - 读取章节管理 IPC（chapter:load/chapter:save/chapter:close），确认无空指针或类型不匹配
  - 读取分支管理 IPC（branch:create/branch:switch），确认数据隔离正确
  - 读取剧场模式 IPC（theater:send/theater:insert），确认消息流正确
  - 记录并修复发现的明显 bug

- [x] Task 8: 构建与测试验证
  - 运行 `npm run build`，确认零错误
  - 运行 `npm test`，确认所有测试通过
  - 运行 `npm run repack`，确认打包成功

# Task Dependencies
- Task 1-7 可并行（审核不同功能区，互不依赖）
- Task 8 依赖 Task 1-7 全部完成
