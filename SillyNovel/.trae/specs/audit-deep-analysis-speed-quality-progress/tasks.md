# Tasks

- [x] Task 1: 审核深度分析速度优化现状
  - [x] SubTask 1.1: 审核 distill-worker-entry.ts 的 segmentText 分段策略、SimpleSemaphore 并发控制、requestLlm 超时设置
  - [x] SubTask 1.2: 审核 main.ts 的 apiConfig.timeout 默认值（30000ms）是否适配深度分析场景
  - [x] SubTask 1.3: 审核 LLMService.ts 的 cloudSemaphore/localSemaphore 上限与 Worker 的 SimpleSemaphore 是否匹配
  - [x] SubTask 1.4: 审核 'all' 模式串行执行 character/worldbuilding/style 的耗时影响

- [x] Task 2: 审核深度分析对创作质量的影响
  - [x] SubTask 2.1: 审核 parseStyleJson 是否完整保留三层风格指纹（styleFingerprint + structuralStyle + authorFingerprint）
  - [x] SubTask 2.2: 审核 style 模式取末段结果的策略是否丢失前段更丰富的风格数据
  - [x] SubTask 2.3: 审核角色去重策略（精确 name 匹配）是否导致跨段同名变体被重复保留
  - [x] SubTask 2.4: 审核对话补全 15 秒超时是否过短导致角色缺少对话示例

- [x] Task 3: 审核进度条准确性
  - [x] SubTask 3.1: 审核分段级进度推送是否缺失（distillProgress.current/total 是否在 LLM 调用期间更新）
  - [x] SubTask 3.2: 审核 stageProgress 百分比是否在 LLM 调用阶段卡住（10% → 30% 之间无更新）
  - [x] SubTask 3.3: 审核 'all' 模式是否有整体进度指示（3 个模式各自的进度是否归一化）
  - [x] SubTask 3.4: 审核预估面板是否计入对话补全耗时

- [x] Task 4: 修复审核发现的问题
  - [x] SubTask 4.1: 修复 LLM 请求超时过短
    - distill-worker-entry.ts 的 requestLlm 超时从 apiConfig.timeout（30s）改为 max(apiConfig.timeout, 120000)，确保深度分析场景至少 120 秒
  - [x] SubTask 4.2: 修复三层风格指纹在 style 蒸馏路径被丢弃
    - parseStyleJson 返回完整三层对象（当 LLM 返回三层结构时），而非仅提取 styleFingerprint
    - 调整 DistillResult 类型使 style 模式可返回三层结构（新增 StyleDistillResult 接口）
    - DeepAnalysisPanel.vue 的风格指纹结果区展示三层数据（结构层/作者层 keys 展示 + 导入时透传完整三层）
  - [x] SubTask 4.3: 修复进度条在 LLM 调用阶段卡住
    - distill-worker-entry.ts 在每个分段 LLM 调用完成后推送分段级进度（current/total）
    - DistillWorker.ts 转发分段进度到渲染进程（onSegmentProgress 回调 + segment-progress 消息分支）
    - DeepAnalysisPanel.vue 的 distillProgress 在 LLM 调用期间持续更新
  - [x] SubTask 4.4: 优化 'all' 模式并行执行
    - DeepAnalysisPanel.vue 将三种模式从串行改为并行（Promise.allSettled）
    - main.ts 支持多 Worker 并行（activeDistillWorkers Set 替代单实例）
    - 进度归一化：completedModes 跟踪已完成模式数，allModeProgressText 显示整体进度
  - [x] SubTask 4.5: 优化 style 模式提前退出
    - distill-worker-entry.ts 在 style 模式下，仅处理首段（segments.slice(0, 1)），首段解析失败才回退后续段
  - [x] SubTask 4.6: 提升 Worker 并发上限
    - distill-worker-entry.ts 的 SimpleSemaphore 上限根据 modelProvider 动态设置（cloud=6, local=10），与 LLMService 匹配
  - [x] SubTask 4.7: 预估面板补充对话补全耗时
    - DeepAnalysisPanel.vue 的 estimateTimeText 计入对话补全预估（character 模式下每角色约 15 秒），estimateTokens 计入对话补全 token

- [x] Task 5: 构建验证与 repack
  - [x] SubTask 5.1: npm run build 零错误（修复 3 个 TS 错误后通过：normalizedStructuralStyle/normalizedAuthorFingerprint 未使用 → 添加模板展示；DistillWorker segment-progress 类型转换 → unknown 中转）
  - [x] SubTask 5.2: npm run repack 打包验证（295.8s 通过，启动验证 OK）

# Task Dependencies
- Task 4 依赖 Task 1/2/3 审核结果
- Task 5 依赖 Task 4 修复完成
- Task 1/2/3 可并行
