# Tasks

## 代码修复

- [x] Task 1: 修复 ai:call L3 后处理调用方式不一致
  - [x] SubTask 1.1: 在 `electron-main/main.ts` 的 `ai:call` handler 中，为 `aiPolisher.polish` 调用添加 `if (aiLevel === 'medium' || aiLevel === 'heavy')` 条件判断
  - [x] SubTask 1.2: 验证 ai:call 和 ai:call-stream 两个入口的 L3 调用逻辑一致

- [x] Task 2: 为 distill-worker-entry.ts 补充类型守卫
  - [x] SubTask 2.1: 在 `electron-main/workers/distill-worker-entry.ts` 中定义三个独立返回类型接口（CharacterDistillResponse / WorldbookDistillResponse / StyleDistillResponse）
  - [x] SubTask 2.2: 实现三个类型守卫函数（isCharacterResult / isWorldbookResult / isStyleResult）
  - [x] SubTask 2.3: 在主进程消费 DistillResult 的位置（DistillWorker.ts 或 main.ts）使用类型守卫做类型安全区分

- [x] Task 3: 为 parseStyleJson 增加 extractCompleteJsonObjects 容错重试
  - [x] SubTask 3.1: 在 `electron-main/workers/distill-worker-entry.ts` 的 `parseStyleJson` 函数中，增加第三次重试：使用 `extractCompleteJsonObjects` 提取完整 JSON 对象后重组
  - [x] SubTask 3.2: 更新错误日志为"已重试 3 次"
  - [x] SubTask 3.3: 验证与 parseCharacterJson/parseWorldbookJson 的 3 次重试逻辑一致

## 死代码清理

- [x] Task 4: 移除 ContextWeaver.ts 中的 Token 二次截断死代码
  - [x] SubTask 4.1: 删除 `electron-main/services/ContextWeaver.ts` 中 line 1269-1286 的二次截断代码块（条件 `recentHistory.length > MIN_HISTORY_ITEMS(20)` 在 `MAX_HISTORY_ITEMS=20` 约束下恒为 false）
  - [x] SubTask 4.2: 确认删除后 vue-tsc 零错误、vitest 全部通过

## 约束同步（更新 project_memory）

- [x] Task 5: 更新 project_memory 约束 1 和 14
  - [x] SubTask 5.1: 更新约束 1（ContextWeaver 消息构建顺序）为：system(全局指令→L1去AI→风格角色描述→customSystemPrefix→裁决框架→理念传递指导) → user(场景→author_note世界书→P2关系→裁决提示→用户输入) → 历史作为独立messages
  - [x] SubTask 5.2: 更新约束 14（character:distill IPC）为：标记废弃并转发到 distill:run，过渡期保留兼容旧前端

## 验证

- [x] Task 6: 类型检查与测试验证
  - [x] SubTask 6.1: vue-tsc 零错误
  - [x] SubTask 6.2: vitest 全部通过（59/59）
  - [x] SubTask 6.3: check-preload-sync 通过

# Task Dependencies

- Task 1, 2, 3, 4 互相独立，可并行
- Task 5 独立（仅更新 project_memory 文档）
- Task 6 依赖 Task 1-4 完成
