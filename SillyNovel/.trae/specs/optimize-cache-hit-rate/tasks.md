# Tasks

- [x] Task 1: 修改世界书条目排序规则
  - [x] SubTask 1.1: 修改 `ContextWeaver.ts` 的 `sortWorldbook` 函数，将比较逻辑从 `priority 升序 + updatedAt 降序` 改为 `priority 降序（p0在前）+ title 字母序升序`
  - [x] SubTask 1.2: 验证排序稳定性：相同条目集（顺序不同）排序后序列一致

- [x] Task 2: 新增角色卡稳定排序
  - [x] SubTask 2.1: 在 `ContextWeaver.ts` 中新增 `sortCharacters` 函数，按 `character.id` 字母序升序（`localeCompare`）
  - [x] SubTask 2.2: 在 `weaveContext` 中对 `safeActiveCharacters` 调用 `sortCharacters` 后再拼接角色卡信息

- [x] Task 3: 调整 system 消息拼接顺序
  - [x] SubTask 3.1: 修改 `weaveContext` 中 `systemParts` 的 push 顺序，从 `全局指令 → system世界书 → 角色卡 → 风格卡描述 → L1指令` 改为 `全局指令 → L1指令 → 风格卡描述 → system世界书 → 角色卡`
  - [x] SubTask 3.2: 验证新顺序下 system 消息内容稳定（相同输入产生相同字节）

- [x] Task 4: 重构 user 消息拼接逻辑
  - [x] SubTask 4.1: 修改 `weaveContext` 中最终 user 消息的拼接，将场景状态格式改为 `【当前场景】章节：{chapter}，地点：{location}，在场角色：{characters}，模式：{mode}`
  - [x] SubTask 4.2: 修改 author_note 世界书条目的拼接格式为 `【作者提醒：{title}】{content}`
  - [x] SubTask 4.3: 移除将 history 拼接到 user 消息内部的逻辑，改为将 history 消息作为独立 messages 数组元素追加
  - [x] SubTask 4.4: 拼接最终 messages 数组：system 消息 → 历史消息（原样追加）→ 当前 user 消息

- [x] Task 5: 增加缓存命中率日志
  - [x] SubTask 5.1: 在 `LLMService.ts` 新增 `logCacheHitRate` 私有方法，解析 `usage.prompt_cache_hit_tokens` 和 `usage.prompt_cache_miss_tokens`，计算命中率并记录 INFO 日志
  - [x] SubTask 5.2: 修改 `callAPISync` 方法，在 `data.choices` 解析后调用 `logCacheHitRate(data.usage)`
  - [x] SubTask 5.3: 修改 `callAPIStream` 方法，在 `[DONE]` 事件前解析最后一个含 `usage` 的 SSE 事件并调用 `logCacheHitRate`
  - [x] SubTask 5.4: 修改 `callAnthropicAPI` 非流式分支，在 `data.content` 解析后调用 `logCacheHitRate(data.usage)`

- [ ] Task 6: 构建验证与回归测试
  - [x] SubTask 6.1: 运行 `npm run build`（vue-tsc + vite build）确认零错误
  - [x] SubTask 6.2: 运行 `npm run repack` 重新打包
  - [ ] SubTask 6.3: 启动应用，连续两次调用续写，检查日志中 system 消息是否字节一致
  - [ ] SubTask 6.4: 连续 5 轮续写后检查日志中缓存命中率 ≥ 85%
  - [ ] SubTask 6.5: 重新执行三轮工作流回归测试（40 步），确认功能行为一致

# Task Dependencies

- Task 1, Task 2 可并行
- Task 3 依赖 Task 1, Task 2（排序规则需先就位）
- Task 4 依赖 Task 1（author_note 排序规则）
- Task 5 独立于 Task 1-4，可并行
- Task 6 依赖 Task 1-5 全部完成
