# Tasks

## 阶段一：角色卡群体定位

- [x] Task 1: 类型定义与应用层白名单更新
  - [x] SubTask 1.1: `electron-main/types/index.ts` Role 类型新增 `'group'`
  - [x] SubTask 1.2: `electron-main/main.ts` 4处 validRoles 数组追加 `'group'`（第651/2463/3195/4316行）

- [x] Task 2: 蒸馏 prompt 支持群体角色
  - [x] SubTask 2.1: `deep-character-extract.ts` role 字段描述新增 `'group'` 取值说明
  - [x] SubTask 2.2: 强制要求已将 `'group'` 纳入角色分类
  - [x] SubTask 2.3: few-shot 示例已追加群体角色说明

- [x] Task 3: UI 组件支持群体角色显示与编辑
  - [x] SubTask 3.1: DetailPanel.vue roleLabel + CSS + 编辑模式 role 下拉选择 + handleSave payload
  - [x] SubTask 3.2: CharacterCard.vue roleLabel + CSS + 头像背景色
  - [x] SubTask 3.3: CharacterWorkshop.vue Role 类型 + handleSave payload
  - [x] SubTask 3.4: RelationshipGraphSection.vue + CharacterGrid.vue Role 类型同步（额外发现并修复）

## 阶段二：剧场世界书自动匹配

- [x] Task 4: 剧场 store 实现世界书自动匹配
  - [x] SubTask 4.1: theater.ts sendMessage 中 `worldbookEntries: []` 替换为关键词匹配逻辑
  - [x] SubTask 4.2: 复用 writing.ts 的关键词匹配方式
  - [x] SubTask 4.3: god 模式匹配范围包含 userInput + 场景上下文（location + recentEvents）

## 阶段三：剧场 god 模式 prompt 增强

- [x] Task 5: ContextWeaver god 模式场景指令增强
  - [x] SubTask 5.1: buildSceneState 函数 god 模式追加专用推演指令
  - [x] SubTask 5.2: 确认 activeCharacters 已正确注入角色信息

## 阶段四：左侧抽屉图标按钮功能独立化

- [x] Task 6: TheaterView 左侧抽屉图标按钮功能独立
  - [x] SubTask 6.1: 三个 DrawerIconBtn 的 @click 各自绑定独立函数
  - [x] SubTask 6.2: 新增 expandDrawerWithSection 函数 + activeDrawerSection ref
  - [x] SubTask 6.3: 抽屉内容根据 activeDrawerSection 自动滚动到对应表单

## 阶段五：回归验证

- [x] Task 7: 编译与测试回归
  - [x] SubTask 7.1: vue-tsc (tsconfig.electron.json) 零错误 — exit code 0
  - [x] SubTask 7.2: vue-tsc (tsconfig.app.json) 零错误 — exit code 0
  - [x] SubTask 7.3: vitest 全部通过 — 59 tests passed (8 files)
  - [x] SubTask 7.4: check-preload-sync 通过

- [x] Task 8: 打包与启动验证
  - [x] SubTask 8.1: repack 打包成功零错误 — 总耗时 166.6s
  - [x] SubTask 8.2: 启动验证通过 — 进程正常启动、日志正常写入

# Task Dependencies
- Task 1-3 可并行执行（角色卡群体定位：类型/prompt/UI）
- Task 4 独立执行（剧场世界书匹配）
- Task 5 独立执行（god 模式 prompt 增强）
- Task 6 独立执行（左侧抽屉按钮）
- Task 1-6 之间无依赖，可全部并行
- Task 7-8 依赖 Task 1-6 全部完成
