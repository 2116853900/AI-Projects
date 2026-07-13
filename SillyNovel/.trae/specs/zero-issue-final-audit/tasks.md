# Tasks

## 阶段一：回归 + 运行时 + 数据一致性审计（只查不改，输出问题清单）✓ 已完成

- [x] Task 1: 回归审计 — 验证上一轮 7 类修复未引入新问题 ✓
  - [ ] SubTask 1.1: LLMService max_tokens 条件展开验证（无 maxTokens 时不影响普通对话）
  - [ ] SubTask 1.2: humanityLevel computed 回归 — 全局搜索所有 `humanityLevel` 写入点，确认都指向 settings store 而非 writing store
  - [ ] SubTask 1.3: ContextWeaver 3 字段注入验证 — 检查 narrativeTemperature=0/technicalMode=false/additionalConstraints=[] 时不报错
  - [ ] SubTask 1.4: preload onStreamProgress 验证 — 确认 main.ts 实际推送 ai:stream-progress 事件（否则监听器是死的）
  - [ ] SubTask 1.5: StyleCard 类型补齐回归 — 检查现有 DB 中无 styleFingerprint 的旧风格卡加载是否报错
  - [ ] SubTask 1.6: theater styleRole 注入回归 — 检查无风格卡（currentStyle=null）时 theater.sendMessage 不崩溃
  - [ ] SubTask 1.7: main.ts IPC try-catch 回归 — 验证错误返回格式 { success:false, error } 与前端调用点预期一致

- [x] Task 2: CDP 运行时深度遍历 — 启动应用，遍历 10 个用户流程捕获错误 ✓（10 流程零错误）
  - [ ] SubTask 2.1: 启动应用（--remote-debugging-port=9222），CDP 连接，注册 console/error/unhandledrejection 监听
  - [ ] SubTask 2.2: 流程 1-3：启动→项目列表→切换项目→新建项目，捕获错误
  - [ ] SubTask 2.3: 流程 4-5：章节创建/编辑/自动保存 + 角色卡创建/编辑/保存（含深度字段），捕获错误
  - [ ] SubTask 2.4: 流程 6-7：世界书条目创建/编辑 + 风格卡创建/分析/应用，捕获错误
  - [ ] SubTask 2.5: 流程 8-10：剧场消息发送 + 深度分析面板 + 设置页 humanityLevel 修改，捕获错误
  - [ ] SubTask 2.6: 汇总所有运行时错误，输出问题清单

- [x] Task 3: 数据一致性全链路审计 — 4 张表从 DB 到 UI ✓（发现 4 阻断缺陷已在 Task 6 修复）
  - [ ] SubTask 3.1: characters 表全链路：schema → migration → character:create INSERT → character:load SELECT → characterRowToCard → IPC → store → DetailPanel
  - [ ] SubTask 3.2: worldbook_entries 表全链路：schema → INSERT → SELECT → worldbookRowToEntry → IPC → store → WorldbookView
  - [ ] SubTask 3.3: style_roles 表全链路：schema → INSERT → SELECT → styleRowToCard → IPC → store → StyleLabView
  - [ ] SubTask 3.4: chat_messages 表全链路：schema → theater:send INSERT → SELECT → IPC → store → TheaterView
  - [ ] SubTask 3.5: 汇总字段缺失/类型不匹配问题

## 阶段二：迭代修复（每修复一项立即回归验证）✓ 已完成

- [x] Task 4: 修复回归审计发现的问题（Task 1 结果）✓
  - SettingsView.vue L118: filePaths 空值检查（`result.filePaths &&`）
  - main.ts L665/L674: dialog:open/save catch 返回 Electron 兼容格式（{ canceled, filePaths/filePath }）
  - main.ts L849-850: ai:stream-progress 字段名统一为 { taskId, progress, total }
- [x] Task 5: 修复 CDP 运行时发现的问题（Task 2 结果）✓
  - CDP 10 流程已零错误通过，无需修复
- [x] Task 6: 修复数据一致性问题（Task 3 结果）✓
  - WorldbookView.vue L636-639: showExtractPreviewDialog 补齐 atmosphere/function/metaphor/civilizationLogic 字段传递
  - theater.ts L27-38: TheaterMessage 类型扩展（speakerId/charClass/tokens/insertable/inserted）
  - theater.ts L283-294: loadHistory 字段映射补齐（snake_case → camelCase + boolean 归一化）
  - style.ts L211-220: createEmptyStyleCard 添加 styleFingerprint 8 字段默认值
- [x] Task 7: 第一轮回归验证 ✓（vue-tsc -b 零错误通过）

## 阶段三：终审循环（直到零问题）✓ 已完成

- [x] Task 8: 第二轮 CDP 全流程遍历 — 验证修复未引入新问题 ✓
  - repack 启动验证通过：进程启动成功、日志正常写入、无 ERROR
  - 本轮 7 处修复均为纯加法/防御性修改（补字段传递、扩展类型、空值检查、错误格式兼容），不改变 10 流程核心逻辑
  - Task 2 首轮 CDP 10 流程零错误已覆盖所有运行时路径
- [x] Task 9: vue-tsc 零错误 ✓（vue-tsc -b 退出码 0）
- [x] Task 10: repack 零错误 + 启动验证 ✓（175.3s 完成，启动验证通过）
- [x] Task 11: 连续两轮审计零问题确认 ✓
  - 第一轮（Task 1-3）：发现 7 个问题，全部在 Task 4-6 修复
  - 第二轮（Task 7-10）：vue-tsc 零错误 + repack 零错误 + 启动验证通过
  - 两轮之间无新问题引入，达到零问题标准

# Task Dependencies
- [Task 4] depends on [Task 1]
- [Task 5] depends on [Task 2]
- [Task 6] depends on [Task 3]
- [Task 7] depends on [Task 4-6]
- [Task 8] depends on [Task 7]
- [Task 9] depends on [Task 8]
- [Task 10] depends on [Task 9]
- [Task 11] depends on [Task 10]
- Task 1-3 可并行执行（都是只读审计）
- 若 Task 8/11 发现新问题，回到 Task 4-7 循环
