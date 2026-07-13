# Checklist

## 阶段一：静态契约三方对齐

- [x] 角色卡 Prompt 14 字段与 CharacterCard 接口完全对齐
- [x] 角色卡 14 字段与 characters/character_fields 表列完全对齐
- [x] characterCardToRow / normalizeChar 正确映射全部 14 字段
- [x] 世界书 Prompt 11 字段与 WorldbookEntry 接口完全对齐
- [x] 世界书 11 字段与 worldbook_entries 表列完全对齐（含 scene_tag/trigger_behaviors/typical_behavior）
- [x] worldbookEntryToRow / worldbookRowToEntry 正确映射 11 字段
- [x] 风格指纹 Prompt 三层与 StyleFingerprint/StructuralStyle/AuthorFingerprint 接口对齐
- [x] style_roles 表含 style_fingerprint_json/structural_style_json/author_fingerprint_json 列
- [x] 蒸馏风格结果导入时三层完整保存

## 阶段二：跨层超时与并发

- [x] LLMService fetch 超时来源为 apiConfig.timeout，无硬编码
- [x] DistillWorker handleLlmRequest 无硬编码超时
- [x] DistillWorker handleDialogueCompletionRequest 超时动态（本地45s/云端15s）
- [x] Worker entry requestLlm 超时 ≥ 120s
- [x] Worker entry requestDialogueCompletion 超时动态（本地45s/云端15s）
- [x] executeDistill 覆盖 apiConfig.timeout = Math.max(..., 120000)
- [x] SimpleSemaphore 与 globalSemaphore 不双重限制导致死锁

## 阶段三：ContextWeaver 三层注入

- [x] P0 条目（priority='p0'）在 system 消息中以 `【P0 宪法·{title}】` 前缀注入
- [x] P0 注入包含 typicalBehavior 字段
- [x] P0 每轮强制携带，不依赖触发词
- [x] P1 条目（priority='p1'）在 sceneTag 匹配时以 `【P1 场景·{sceneTag}】` 前缀注入
- [x] P1 注入包含 triggerBehaviors 列表
- [x] P2 关系在角色对同时在场时以 `【P2 关系·{A}↔{B}】` 前缀注入
- [x] P2 注入包含 public_pattern + private_pattern + inertia_action
- [x] 裁决链 P0 > P2 > P1 生效，冲突时附加裁决提示

## 阶段四：前缀注入全覆盖

- [x] 蒸馏 LLM 调用经过 callLLM
- [x] 对话补全 LLM 调用经过 callLLM
- [x] 续写 LLM 调用经过 callLLM
- [x] 仿写 LLM 调用经过 callLLM
- [x] 剧场 LLM 调用经过 callLLM
- [x] 写作建议 LLM 调用经过 callLLM
- [x] 不存在绕过 callLLM 的直接 fetch 调用

## 阶段五：评估系统

- [x] EvaluateService CHARACTER_FIELDS 与 Prompt 14 字段一致
- [x] EvaluateService WORLDBOOK_FIELDS 与 Prompt 11 字段一致
- [x] EvaluateService STYLE_FIELDS 与 Prompt 8 字段一致
- [x] 黄金标准 JSON 包含全部字段
- [x] 评估阈值与 project_memory 约束一致（核心≥85%/深度≥80%/次要≥60%）
- [x] 达标判断逻辑正确（四项 AND）

## 阶段六：Worker 生命周期

- [x] DistillWorker 创建后加入 activeDistillWorkers
- [x] Worker 完成/异常后从 activeDistillWorkers 移除
- [x] 异常路径无资源泄漏
- [x] Worker entry 错误经 parentPort 转发到 DistillWorker
- [x] DistillWorker 错误转发到前端
- [x] 前端 catch 分支显示中文错误提示
- [x] distill:cancel IPC terminate 所有活跃 Worker
- [x] pendingTimers 在取消/退出时清理
- [x] 前端状态在取消后重置

## 阶段七：UI 状态管理

- [x] 进度条 total 值在分析过程中不变
- [x] 进度条 current 单调递增，无倒退
- [x] stopAnalysis 调用 abortController.abort()
- [x] cancelAnalysis 调用 distill:cancel IPC
- [x] isPaused 标记正确表示"已停止"
- [x] 停止后部分结果保留
- [x] 前端到后端 IPC 传递的 reactive 对象均经 deepCopy/JSON 序列化

## 阶段八：修复与验证

- [x] 所有审核发现的问题已修复
- [x] npm run build 零错误通过
- [x] npm run repack 打包成功
- [x] 镜子精选文本 character 模式深度分析无超时
- [x] 镜子精选文本 worldbuilding 模式产出含 P0/P1/P2 三层
- [x] 镜子精选文本 style 模式产出三层风格指纹
- [x] 镜子精选文本 all 模式并行执行无异常
- [x] 评估报告正确展示角色/世界书/风格三维明细
- [x] 续写时 ContextWeaver 三层注入生效
