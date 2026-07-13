# Tasks

- [x] Task 1: 审核 4 万字文章解析场景的超时、速率、bug
  - [x] SubTask 1.1: 计算 4 万字在云端（2 段）/本地（7 段）的分段数与耗时
  - [x] SubTask 1.2: 审核 LLM 请求超时（≥120s）是否适配 4 万字场景
  - [x] SubTask 1.3: 审核单段解析失败时的错误传播路径
  - [x] SubTask 1.4: 审核 style 模式 segmentTotal 与实际处理段数的一致性
  - [x] SubTask 1.5: 审核 'all' 模式并行时的进度条更新逻辑
  - [x] SubTask 1.6: 审核对话补全 15s 超时对本地模型的适配性

- [x] Task 2: 修复单段解析失败导致整篇分析失败
  - [x] SubTask 2.1: distill-worker-entry.ts character 模式解析循环改为容错聚合
    - 用 try-catch 包裹单段 parseCharacterJson，失败段 console.warn 并跳过
    - 若 all.length === 0 抛出"所有段落角色解析均失败"
  - [x] SubTask 2.2: worldbuilding 模式解析循环改为容错聚合（同 character 逻辑）
  - [x] SubTask 2.3: 验证 style 模式已有容错（已 try-catch 单段，无需修改）

- [x] Task 3: 修复 style 模式 segmentTotal 进度误导
  - [x] SubTask 3.1: segmentTotal 改为 segmentsToProcess.length；回退循环 total 改为 i+1

- [x] Task 4: 修复 'all' 模式并行进度卡住
  - [x] SubTask 4.1: DeepAnalysisPanel.vue 新增 allModeSegmentCompleted/allModeSegmentTotal ref，监听 segment-progress 累加，双维度进度条展示
  - [x] SubTask 4.2: 'all' 模式启动时计算总分段数（segCount*2+1）

- [x] Task 5: 修复对话补全超时对本地模型过短
  - [x] SubTask 5.1: requestDialogueCompletion 超时根据 modelProvider 动态设置（本地 45000 / 云端 15000）

- [x] Task 6: 构建验证与 repack
  - [x] SubTask 6.1: npm run build 零错误（exit 0）
  - [x] SubTask 6.2: npm run repack 打包验证（148.4s 通过，启动验证 OK）

# Task Dependencies
- Task 2/3/5 相互独立，可并行
- Task 4 独立
- Task 6 依赖 Task 2-5 完成
