# Tasks

## 阶段一：静态契约三方对齐审核

- [x] Task 1: 审核角色卡 14 字段三方对齐
  - 读取 `electron-main/prompts/deep-character-extract.ts`，提取 Prompt 要求的全部字段名与类型
  - 读取 `electron-main/types/index.ts` 中 `CharacterCard` 接口，核对字段名/类型/必填可选
  - 读取 `electron-main/db/migrations/` 中 characters 表与 character_fields 表的列定义
  - 读取 `electron-main/main.ts` 中 `characterCardToRow` 与 `normalizeChar` 函数，核对字段映射
  - 验证：三方字段名完全一致、类型匹配、必填可选一致
  - 修复任何不一致项（如 Prompt 要求但接口缺失、接口有但 DB 无列、映射函数遗漏字段）

- [x] Task 2: 审核世界书 11 字段三方对齐（含 P0/P1/P2 三层）
  - 读取 `electron-main/prompts/deep-worldbuilding-extract.ts`，提取 11 字段（含 priority/injectPos/sceneTag/typicalBehavior）
  - 读取 `WorldbookEntry` 接口，核对 11 字段
  - 读取 `worldbook_entries` 表列定义（含 scene_tag/trigger_behaviors/typical_behavior），确认 009 迁移存在
  - 读取 `worldbookEntryToRow` / `worldbookRowToEntry`，核对 11 字段映射
  - 验证：三方对齐，空字符串与 null 的转换正确
  - 修复任何不一致项

- [x] Task 3: 审核风格指纹三层对齐
  - 读取 `electron-main/prompts/deep-style-extract.ts`，提取三层结构（styleFingerprint 8 字段 + structuralStyle 8 维度 + authorFingerprint 4 维度）
  - 读取 `StyleFingerprint` / `StructuralStyle` / `AuthorFingerprint` / `StyleDistillResult` 接口
  - 读取 `style_roles` 表列定义（style_fingerprint_json/structural_style_json/author_fingerprint_json）
  - 读取风格卡保存/读取的 IPC handler 与 store action
  - 验证：三层完整保存与读取，导入时不丢层
  - 修复任何不一致项

## 阶段二：跨层超时与并发一致性审核

- [x] Task 4: 审核四层超时协调一致
  - 读取 `LLMService.ts` 中 fetch 超时逻辑（AbortController + setTimeout），确认超时来源
  - 读取 `DistillWorker.ts` 中 handleLlmRequest 与 handleDialogueCompletionRequest 的 Promise.race 超时
  - 读取 `distill-worker-entry.ts` 中 requestLlm 与 requestDialogueCompletion 的超时
  - 读取 `main.ts` 中 executeDistill 对 apiConfig.timeout 的覆盖
  - 验证：四层超时无硬编码、无默认值泄漏、本地/云端动态切换一致
  - 修复任何残留的硬编码或默认值泄漏

- [x] Task 5: 审核并发控制一致性
  - 读取 `distill-worker-entry.ts` 中 SimpleSemaphore 的 maxConcurrency 设置
  - 读取 `LLMService.ts` 中全局信号量 globalSemaphore
  - 读取 project_memory 中关于 Semaphore max=3/2 的约束
  - 验证：Worker 内部信号量与 LLMService 全局信号量不冲突、不双重限制导致死锁
  - 修复任何冲突

## 阶段三：ContextWeaver 三层注入端到端审核

- [x] Task 6: 审核 P0 宪法层注入
  - 读取 `ContextWeaver.ts` 中 P0 注入逻辑（priority='p0' 且 injectPos='system'）
  - 验证：每轮强制携带、不依赖触发词、前缀格式 `【P0 宪法·{title}】`、包含 typicalBehavior
  - 验证：injectPos='author_note' 的 P0 条目是否也能正确注入到 user 消息
  - 修复任何不一致

- [x] Task 7: 审核 P1 场景层触发
  - 读取 `ContextWeaver.ts` 中 isTriggered 函数的 sceneTag 匹配逻辑
  - 验证：sceneTag 与 sceneLocation 的匹配规则、前缀格式 `【P1 场景·{sceneTag}】`、包含 triggerBehaviors
  - 验证：无 sceneTag 的 P1 条目不会误触发
  - 修复任何不一致

- [x] Task 8: 审核 P2 关系层检索
  - 读取 `ContextWeaver.ts` 中 P2 检索逻辑（遍历 activeCharacters 对、查询 worldbook_relations）
  - 验证：前缀格式 `【P2 关系·{A}↔{B}】`、包含 public_pattern/private_pattern/inertia_action
  - 验证：worldbook_relations 数据来源（writingStore.loadRelations）
  - 修复任何不一致

- [x] Task 9: 审核裁决链 P0 > P2 > P1
  - 读取 `ContextWeaver.ts` 中裁决提示注入逻辑
  - 验证：P0 与 P1 冲突时附加 `【P0 裁决】`、P2 与 P1 冲突时附加 `【P2 裁决】`
  - 修复任何缺失

## 阶段四：前缀注入全覆盖审核

- [x] Task 10: 审核所有 LLM 调用路径均经过 callLLM
  - 全局搜索 `fetch(` 调用，排除非 LLM 的 fetch（如更新检查）
  - 全局搜索 `callLLM` / `callAPI` / `callLocalAPI` / `callAnthropicAPI` 调用点
  - 列出全部 LLM 调用点：蒸馏/对话补全/续写/仿写/剧场/写作建议/评估
  - 验证：每个调用点均经过 `getLLMService().callLLM()` 统一入口
  - 修复任何绕过路径

## 阶段五：评估系统契约对齐审核

- [x] Task 11: 审核黄金标准与 Prompt 与 EvaluateService 三方对齐
  - 读取 `UI/mirror_golden_standard.json`，提取角色/世界书/风格的字段
  - 读取 `EvaluateService.ts` 中 CHARACTER_FIELDS/WORLDBOOK_FIELDS/STYLE_FIELDS 常量
  - 读取三个 Prompt 文件的字段要求
  - 验证：三方字段名与数量完全一致
  - 修复任何不一致

- [x] Task 12: 审核评估阈值与达标逻辑
  - 读取 `EvaluateService.ts` 中 THRESHOLD_* 常量
  - 验证：阈值与 project_memory 中的约束一致（核心≥85%、深度≥80%、次要≥60%）
  - 验证：达标判断逻辑正确（corePassed && minorPassed && wbPassed && stylePassed）
  - 修复任何不一致

## 阶段六：Worker 生命周期与错误处理审核

- [x] Task 13: 审核 DistillWorker 创建/销毁与 activeDistillWorkers 管理
  - 读取 `main.ts` 中 executeDistill 的 Worker 创建与 activeDistillWorkers.add
  - 读取 Worker 完成后的清理逻辑（activeDistillWorkers.delete）
  - 验证：异常路径也能清理、无资源泄漏
  - 修复任何泄漏

- [x] Task 14: 审核错误传播链
  - 读取 Worker entry 错误处理（try-catch + parentPort.postMessage error）
  - 读取 DistillWorker 错误监听
  - 读取 main.ts executeDistill 错误转发到前端
  - 读取前端 runDistillMode catch 分支
  - 验证：错误信息中文化、无技术栈暴露
  - 修复任何断链

- [x] Task 15: 审核取消机制
  - 读取 `distill:cancel` IPC handler
  - 读取前端 cancelAnalysis 函数
  - 验证：所有活跃 Worker 被 terminate、pendingTimers 清理、前端状态重置
  - 修复任何缺失

## 阶段七：UI 状态管理审核

- [x] Task 16: 审核进度条数据源与单调性
  - 读取 DeepAnalysisPanel.vue 中 distillProgress / stageProgress / allModeSegmentCompleted / allModeSegmentTotal
  - 读取 onDistillProgress 回调
  - 验证：total 值在分析过程中不变、current 单调递增、无倒退
  - 修复任何倒退

- [x] Task 17: 审核暂停/停止/取消语义
  - 读取 stopAnalysis / cancelAnalysis 函数
  - 验证：stopAnalysis 调用 abortController.abort()、cancelAnalysis 调用 distill:cancel IPC
  - 验证：isPaused 标记正确、部分结果保留
  - 修复任何不一致

- [x] Task 18: 审核 Vue reactive 对象 IPC 序列化
  - 全局搜索前端到后端的 IPC 调用（window.silly.*）
  - 验证：传递 reactive 对象前均经 deepCopy 或 JSON.parse(JSON.stringify())
  - 修复任何遗漏

## 阶段八：修复与验证

- [x] Task 19: 修复审核中发现的所有问题
  - 汇总 Task 1-18 中发现的所有问题
  - 按严重度排序修复
  - 每个修复后验证不引入新问题

- [x] Task 20: 构建与打包验证
  - 运行 `npm run build`，确认零错误
  - 运行 `npm run repack`，确认打包成功
  - 验证：启动应用无报错

- [x] Task 21: 镜子精选文本端到端验证
  - 用镜子精选文本执行深度分析（character/worldbuilding/style/all 四种模式）
  - 验证：无超时、无字段丢失、无进度异常
  - 执行评估，验证报告正确展示
  - 执行续写，验证 ContextWeaver 三层注入生效

# Task Dependencies

- Task 1/2/3 可并行（静态契约审核，互不依赖）
- Task 4/5 可并行（超时与并发审核，互不依赖）
- Task 6/7/8/9 可并行（ContextWeaver 四个注入点，互不依赖）
- Task 10 独立（前缀注入审核）
- Task 11/12 可并行（评估系统两个维度）
- Task 13/14/15 可并行（Worker 生命周期三个维度）
- Task 16/17/18 可并行（UI 状态三个维度）
- Task 19 依赖 Task 1-18 全部完成
- Task 20 依赖 Task 19
- Task 21 依赖 Task 20
