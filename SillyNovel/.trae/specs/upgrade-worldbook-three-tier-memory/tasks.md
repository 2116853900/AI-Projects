# Tasks

- [x] Task 1: 数据库迁移 — 三级架构字段 + 关系表
  - [x] SubTask 1.1: 创建 009_worldbook_three_tier.sql 迁移文件
  - [x] SubTask 1.2: 更新 worldbookEntryToRow / worldbookRowToEntry 读写新字段
  - [x] SubTask 1.3: 更新 db:worldbook:save INSERT SQL 新增三字段
  - [x] SubTask 1.4: 新增 worldbook:relation-list/create/update/delete IPC + relationRowToObject

- [x] Task 2: 类型定义扩展
  - [x] SubTask 2.1: WorldbookEntry 接口新增 sceneTag / triggerBehaviors / typicalBehavior
  - [x] SubTask 2.2: 新增 WorldbookRelation 接口
  - [x] SubTask 2.3: ContextWeaverInput 新增 worldbookRelations 字段

- [x] Task 3: ContextWeaver 三层裁决链 + P2 触发性检索
  - [x] SubTask 3.1: P0 注入增强 — typicalBehavior 注入 system,使用【P0 宪法】前缀
  - [x] SubTask 3.2: P1 注入增强 — sceneTag + triggerBehaviors 注入 author_note,使用【P1 场景】前缀
  - [x] SubTask 3.3: P1 场景标签自动触发 — isTriggered 增加 sceneTag 匹配
  - [x] SubTask 3.4: P2 触发性检索 — 角色同框时检索关系连线注入
  - [x] SubTask 3.5: 三层裁决链 — P0 覆盖 P1 / P2 覆盖 P1 附加裁决提示

- [x] Task 4: IPC + Store + Preload
  - [x] SubTask 4.1: main.ts 新增 4 个关系网络 IPC handler
  - [x] SubTask 4.2: preload.ts + preload.cjs 暴露 relationList/createRelation/updateRelation/deleteRelation
  - [x] SubTask 4.3: src/types/electron.d.ts 新增类型声明
  - [x] SubTask 4.4: worldbook store 新增 relations ref + 4 个 actions

- [x] Task 5: 前端 UI — P0/P1/P2 三级分区 + 编辑器
  - [x] SubTask 5.1: 左侧树 P2 分区显示关系连线列表（A ↔ B 标签）
  - [x] SubTask 5.2: P1 场景标签输入框 + 触发行为列表编辑器
  - [x] SubTask 5.3: P0 典型行为文本框
  - [x] SubTask 5.4: P2 关系编辑器（角色 A/B 下拉 + 公私互动模式 + 惯性动作）
  - [x] SubTask 5.5: 从 characterStore 读取角色列表供下拉选择

- [x] Task 6: 续写流程集成
  - [x] SubTask 6.1: continueWriting 加载 worldbookRelations 并传递给 ContextWeaver
  - [x] SubTask 6.2: scene.presentCharacters 已存在,无需修改

- [x] Task 7: 构建验证与 repack
  - [x] SubTask 7.1: npm run build 零错误（exit 0）
  - [x] SubTask 7.2: npm run repack 打包验证（121.9s 通过,启动验证 OK）

# Task Dependencies
- Task 1（数据库）→ Task 2（类型）→ Task 3（ContextWeaver）/ Task 4（IPC）
- Task 4（IPC/Store）→ Task 5（前端 UI）
- Task 3 + Task 6 可并行（都依赖 Task 1/2）
- Task 7 依赖 Task 1-6 全部完成
