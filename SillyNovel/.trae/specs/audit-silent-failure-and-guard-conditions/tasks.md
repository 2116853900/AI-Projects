# Tasks

- [ ] Task 1: 扫描 1.1 - if-return 前置条件静默失败扫描
  - [ ] SubTask 1.1: 扫描 electron-main/ipc/*.ts 中 catch 块内 return [] / return null / return undefined 且无前端通知的点位
  - [ ] SubTask 1.2: 扫描 electron-main/ipc/*.ts 中前置条件 return 伪装成功的点位（如 dialog-window.ts 返回 { canceled: true }）
  - [ ] SubTask 1.3: 扫描 src/stores/*.ts 中 if (...) return 前置条件且无错误提示的点位
  - [ ] SubTask 1.4: 汇总静默失败问题清单（SILENT-XXXX 编号、severity、file、line、模式类型、问题描述、应有行为、风险等级）

- [ ] Task 2: 扫描 1.2 - try...catch 块扫描
  - [ ] SubTask 2.1: 扫描 electron-main/ipc/*.ts 和 electron-main/services/*.ts 中 catch 块只有 logger 无前端通知的点位
  - [ ] SubTask 2.2: 扫描所有 .ts/.vue 文件中 catch 块将原始错误返回前端的点位
  - [ ] SubTask 2.3: 扫描所有 .ts/.vue 文件中缺少 finally 释放资源（Semaphore/文件流/Worker）的点位
  - [ ] SubTask 2.4: 扫描所有 .ts/.vue 文件中 JSON.parse 是否有 try-catch 包裹
  - [ ] SubTask 2.5: 补充静默失败问题清单

- [ ] Task 3: 扫描 1.3 - IPC 调用前端处理扫描
  - [ ] SubTask 3.1: 搜索 src/**/*.vue 和 src/**/*.ts（排除 stores）中所有 window.silly.* 调用
  - [ ] SubTask 3.2: 检查每个调用是否处理 result.success === false
  - [ ] SubTask 3.3: 检查失败时是否显示错误提示（message.error/dialog.error）
  - [ ] SubTask 3.4: 检查是否有 .then() 无 .catch() 的悬挂 Promise
  - [ ] SubTask 3.5: 补充静默失败问题清单

- [ ] Task 4: 扫描 1.4 - 文件/路径/权限/配置校验扫描
  - [ ] SubTask 4.1: 扫描 electron-main/ipc/helpers.ts 中 isPathSafe 路径遍历防护是否完整
  - [ ] SubTask 4.2: 扫描 electron-main/ipc/settings.ts 中 SETTINGS_WRITE_WHITELIST 配置写入白名单是否严格
  - [ ] SubTask 4.3: 扫描 electron-main/services/ConfigStore.ts 中原子写入和加密失败是否有用户反馈
  - [ ] SubTask 4.4: 扫描 electron-main/ipc/project.ts 中导入/导出文件校验是否有用户反馈
  - [ ] SubTask 4.5: 补充静默失败问题清单

- [ ] Task 5: 扫描 2.1 - 搜索所有状态变量
  - [ ] SubTask 5.1: 搜索 src/stores/*.ts 中所有 is* 状态变量（isGenerating/isEditing/isFormatting/isDistilling/isLoading/isSaving/isImporting/isExporting 等）
  - [ ] SubTask 5.2: 搜索 src/**/*.vue 中所有 is* 状态变量
  - [ ] SubTask 5.3: 记录每个状态变量的定义位置（文件:行）

- [ ] Task 6: 扫描 2.2 - 构建守卫条件影响范围图
  - [ ] SubTask 6.1: 为每个状态变量搜索所有引用位置
  - [ ] SubTask 6.2: 识别每个状态变量作为守卫条件阻断的操作（if (isXxx.value) return）
  - [ ] SubTask 6.3: 汇总影响范围图（状态变量名、定义位置、被阻断的操作清单）

- [ ] Task 7: 扫描 2.3 - 逐一评估误伤
  - [ ] SubTask 7.1: 评估每个阻断是否为"应该阻断"（合理的重入保护）
  - [ ] SubTask 7.2: 评估每个阻断是否为"误伤"（阻止了正常操作）
  - [ ] SubTask 7.3: 评估每个阻断是否为"需评估"（边界情况需进一步判断）
  - [ ] SubTask 7.4: 特别检查 DetailPanel.vue enterEdit 守卫是否彻底（所有退出路径重置 isEditing）
  - [ ] SubTask 7.5: 特别检查 DetailPanel.vue watch 同步是否彻底（角色切换时清理编辑状态）

- [ ] Task 8: 整合产出最终 Markdown 审查报告
  - [ ] SubTask 8.1: 整理第一部分"静默失败问题清单"表格（SILENT-XXXX 编号）
  - [ ] SubTask 8.2: 整理第二部分"守卫条件影响范围图"（每个状态变量的影响范围与误伤评估）
  - [ ] SubTask 8.3: 整理第三部分"发现的问题清单"（每个问题 16 字段：id/severity/file/line/dimension/role/title/story_impact/current_behavior/expected_behavior/trigger/impact/fix_suggested/is_regression/introduced_by/previous_id）

# Task Dependencies
- Task 2, 3, 4 可与 Task 1 并行执行
- Task 5 必须先于 Task 6, 7 完成
- Task 6 必须先于 Task 7 完成
- Task 8 依赖 Task 1-7 全部完成
