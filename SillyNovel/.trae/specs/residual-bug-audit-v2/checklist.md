# Checklist

## 阶段一：conflictTags 端到端数据流

- [x] worldbookRowToEntry 正确通过 safeParseArray 解析 conflict_tags
- [x] relationRowToObject 正确通过 safeParseArray 解析 conflict_tags
- [x] hasConflict 对 undefined 返回 false
- [x] hasConflict 对空数组返回 false
- [x] WorldbookEntry.conflictTags 为可选字段（conflictTags?: string[]）
- [x] WorldbookRelation.conflictTags 为可选字段
- [x] worldbook UPSERT 含 conflict_tags 列与 @conflict_tags 命名参数
- [x] relation INSERT/UPDATE 含 conflict_tags 列

## 阶段二：worldbook_relations 导入边界场景

- [x] overwrite 策略下 DELETE WHERE project_id = ? 使用 targetProjectId
- [x] new 策略下 char_a_id/char_b_id 无映射时 continue 跳过
- [x] worldbook_relations.json 缺失时默认 '[]' 不报错
- [x] JSON.parse 失败时有容错处理
- [x] 导入循环在事务内执行

## 阶段三：动态超时函数边界值

- [x] computeDynamicTimeout(0, false) === 30000
- [x] computeDynamicTimeout(-100, false) === 30000（修复后）
- [x] computeDynamicTimeout(500000, false) 不溢出
- [x] computeDynamicTimeout(500, true) === 80000（本地翻倍）
- [x] 添加了 Math.max(0, textLength) 防御负值

## 阶段四：Prompt 强化重试段索引对齐

- [x] llmTexts 与 segmentsToProcess 长度一致（或访问前有守卫）
- [x] character 模式 segmentsToProcess[idx] 不会 undefined
- [x] worldbook 模式 segmentsToProcess[idx] 不会 undefined
- [x] style 模式 segmentsToProcess[idx] 不会 undefined
- [x] 重试失败时 catch 分支保留原始结果

## 阶段五：project:delete 级联清理

- [x] project:delete 清理 worldbook_relations（硬删除）
- [x] project:delete 清理 character_fields（硬删除）
- [x] project:delete 清理 character_relations（硬删除）
- [x] project:delete 清理 chat_messages（硬删除）
- [x] project:delete 清理 volumes（硬删除）
- [x] project:delete 软删除 characters（is_deleted = 1）
- [x] project:delete 软删除 worldbook_entries（is_deleted = 1）
- [x] project:delete 软删除 chapters（is_deleted = 1）
- [x] project:delete 软删除 style_cards（is_deleted = 1）

## 阶段六：generateArbitrationHints 双重调用一致性

- [x] generateArbitrationHints 为纯函数（无副作用）
- [x] line 925 和 line 991 传入参数相同
- [x] 两次调用返回值相同

## 阶段七：未覆盖功能区快速扫描

- [x] settings:get/settings:set ConfigStore 读写一致
- [x] chapter:load/chapter:save/chapter:close 无空指针
- [x] branch:create/branch:switch 数据隔离正确
- [x] theater:send/theater:insert 消息流正确

## 阶段八：构建与测试

- [x] npm run build 零错误通过
- [x] npm test 所有测试通过（38/38 通过）
- [x] npm run repack 打包成功（启动验证 OK，耗时 170.8s）
