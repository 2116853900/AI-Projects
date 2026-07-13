# Tasks

- [x] Task 1: 编写并执行 D-12 持久化验证脚本 — ✅ 全部通过
  - [ ] SubTask 1.1: 通过 CDP 获取当前项目 ID（`db:project:list` 或 `writingStore.currentProjectId`）
  - [ ] SubTask 1.2: 构造测试角色卡 JSON（所有深度字段填充已知非空值）
  - [ ] SubTask 1.3: 通过 CDP 调用 `db:character:save` 保存，获取返回的 id
  - [ ] SubTask 1.4: 通过 CDP 调用 `character:load` 读取，比对 5 个字符串字段 + appearanceJson
  - [ ] SubTask 1.5: 输出立即读取比对结果
  - [ ] SubTask 1.6: 提示重启应用，等待用户确认后继续
  - [ ] SubTask 1.7: 重启后再次调用 `character:load` 读取，比对关键字段
  - [ ] SubTask 1.8: 输出最终比对结果，调用 `db:character:delete` 清理
  - **验证**: 5 个字符串字段非空且内容一致，appearanceJson 是包含 7 个子字段的对象

# Task Dependencies

- 无外部依赖，独立验证

# Parallelizable Work

- 无并行工作，单链路顺序执行

# 技术约束

- 不使用 LLM 蒸馏，手动构造数据
- 不使用 Vue reactive proxy 序列化，CDP evaluate 内部用 JSON.stringify 包裹返回
- IPC 接口：
  - 保存: `window.silly.db.character.save(character)` → `{ success, id }`
  - 读取: `window.silly.character.load(id)` → `{ success, data }`
  - 删除: `window.silly.db.character.delete(id)`
  - 项目列表: `window.silly.db.project.list()` → `[{ id, name, ... }]`
- CDP 连接: `http://localhost:9222`，`onmessage` 返回 `m.result`（非 `m`）
- 超时: 120 秒（非 LLM 操作，足够）
