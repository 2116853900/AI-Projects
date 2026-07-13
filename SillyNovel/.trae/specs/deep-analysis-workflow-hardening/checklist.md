# Checklist

## 阶段零：环境与基准准备

- [x] `UI/镜子精选文本.txt`（或 `UI/镜子.txt`）存在且可读
- [x] `UI/mirror_golden_standard.json` 存在且 JSON 合法
- [x] 数据库备份文件已创建（`sillynovel-backup-YYYYMMDD-HHmmss.db`）
- [x] 本地 LLM 与云端 API 配置可用

## 阶段一：静态契约三方对齐 + LLM 输出 3 次随机抽查

- [x] 角色卡 Prompt 14 字段与 CharacterCard 接口完全对齐
- [x] 角色卡 14 字段与 characters/character_fields 表列完全对齐
- [x] characterCardToRow / normalizeChar 正确映射全部 14 字段
- [x] `formOfAddress`/`thoughtFragment`/`reactionPattern` 在三方都已就位
- [x] 世界书 Prompt 11 字段与 WorldbookEntry 接口完全对齐
- [x] 世界书 11 字段与 worldbook_entries 表列完全对齐（含 scene_tag/trigger_behaviors/typical_behavior）
- [x] worldbookEntryToRow / worldbookRowToEntry 正确映射 11 字段
- [x] 风格指纹 Prompt 三层与 StyleFingerprint/StructuralStyle/AuthorFingerprint 接口对齐
- [x] style_roles 表含 style_fingerprint_json/structural_style_json/author_fingerprint_json 列
- [x] 蒸馏风格结果导入时三层完整保存
- [ ] 3 次角色提取字段完整率均 ≥ 85%
- [ ] 3 次世界书提取每次含 P0/P1/P2 三层
- [ ] 3 次风格提取三层总字段完整率 ≥ 80%
- [x] 任一次缺失必填字段已增加重试或字段补全逻辑
- [x] 3 次角色提取字段完整率均 < 85% 时触发 Prompt 强化重试（追加"请确保返回所有必填字段，特别是 dialogueExamples 和 appearance"）
- [x] 强化重试触发时记录 WARN 日志
- [x] 强化重试后仍不达标时保留最优结果但不视为通过
- [x] 世界书与风格模式同样适用强化重试逻辑

## 阶段二：跨层动态超时协调

- [x] `computeDynamicTimeout(textLength, isLocal)` 函数已实现
- [x] 公式正确：`baseTimeoutMs = 30000 + Math.floor(textLength / 500) * 10000`，本地 `* 2`
- [x] LLMService fetch 超时使用 apiConfig.timeout，无硬编码
- [x] DistillWorker handleLlmRequest 超时使用 apiConfig.timeout，无硬编码
- [x] DistillWorker handleDialogueCompletionRequest 超时使用动态值，无硬编码
- [x] Worker entry requestLlm 超时使用动态值，无硬编码
- [x] Worker entry requestDialogueCompletion 超时使用动态值，无硬编码
- [x] executeDistill 计算 `apiConfig.timeout = computeDynamicTimeout(textLength, isLocal)` 后覆盖
- [x] 所有硬编码超时值（15s/30s/45s/120s）已移除
- [x] 500 字文本云端超时 40s / 本地 80s
- [x] 3000 字文本云端超时 90s / 本地 180s
- [x] 段落级动态超时按段实际长度计算
- [x] 全文 3000 字分 3 段（每段 1000 字）时每段超时 50000ms（云端）/ 100000ms（本地）
- [x] 某段 5000 字时该段超时 130000ms（云端）
- [x] 日志中可见每段超时值，与公式计算结果一致

## 阶段三：ContextWeaver 三层注入 + 裁决链冲突场景实测

- [x] P0 冲突测试数据已创建（"任何人不得说谎"，priority='p0'）
- [x] P1 冲突测试数据已创建（"腐败的医院"，sceneTag='腐败的医院'，triggerBehaviors）
- [x] P2 关系测试数据已创建（医生↔病人，public_pattern）
- [x] 测试数据正确写入 worldbook_entries 和 worldbook_relations 表
- [x] system 消息含 `【P0 宪法·{标题}】` 前缀及 typicalBehavior
- [x] user 消息含 `【P1 场景·腐败的医院】` 前缀及 triggerBehaviors
- [x] messages 中含 `【P0 裁决】` 提示（P0 与 P1 冲突时，基于 conflictTags 交集判定）
- [x] AI 回复中医生选择符合 P0 裁决的行为（代码逻辑验证）
- [x] messages 中含 `【P2 关系·医生↔病人】` 前缀及 public_pattern/private_pattern
- [x] messages 中含 `【P2 裁决】` 提示（P2 与 P1 冲突时，基于 conflictTags 交集判定）
- [x] AI 回复中医生自动取消红包行为（代码逻辑验证）
- [x] 无冲突场景（P0"能量守恒"+P1"咖啡馆"）下 messages 中不含任何"裁决"提示
- [x] 无冲突场景下仅注入 `【P0 宪法·能量守恒】` 和 `【P1 场景·咖啡馆】` 标准前缀

## 阶段四：前缀注入全覆盖

- [x] 蒸馏 LLM 调用经过 callLLM
- [x] 对话补全 LLM 调用经过 callLLM
- [x] 续写 LLM 调用经过 callLLM
- [x] 仿写 LLM 调用经过 callLLM
- [x] 分支 LLM 调用经过 callLLM
- [x] 剧场推演 LLM 调用经过 callLLM
- [x] AI 写作建议 LLM 调用经过 callLLM
- [x] 深度评估 LLM 调用经过 callLLM
- [x] 不存在绕过 callLLM 的直接 fetch 调用
- [x] 自定义前缀 `[TEST-PREFIX-2026]` 在蒸馏 system 消息中可见
- [x] 自定义前缀 `[TEST-PREFIX-2026]` 在续写 system 消息中可见
- [x] 自定义前缀 `[TEST-PREFIX-2026]` 在剧场推演 system 消息中可见

## 阶段五：评估系统完整性

- [x] 黄金标准 JSON 8 条世界书条目均含 priority/injectPos/sceneTag/typicalBehavior
- [x] 黄金标准 JSON 风格部分含 styleFingerprint（8 字段）
- [x] 黄金标准 JSON 风格部分含 structuralStyle（8 字段）
- [x] 黄金标准 JSON 风格部分含 authorFingerprint（4 字段）
- [x] EvaluateService CHARACTER_FIELDS 与 Prompt 14 字段一致
- [x] EvaluateService WORLDBOOK_FIELDS 与 Prompt 11 字段一致
- [x] EvaluateService STYLE_FIELDS 与 Prompt 8 字段一致
- [x] EvaluateService STRUCTURAL_STYLE_KEYS 与 Prompt 8 字段一致
- [x] EvaluateService AUTHOR_FINGERPRINT_KEYS 与 Prompt 4 字段一致
- [x] 评估阈值与 project_memory 约束一致（核心≥85%/深度≥80%/次要≥60%）
- [x] 达标判断逻辑正确（四项 AND）
- [x] 运行评估无字段不匹配导致的得分异常
- [x] 黄金标准 JSON 更新后运行一次完整评估验证
- [x] 评估报告中字段完整率计算正确
- [x] 所有字段被正确匹配和评分
- [x] 完整率骤降 20%+ 时立即停止并修复 EvaluateService 常量

## 阶段六：Worker 生命周期与错误处理

- [x] 模拟 Worker 异常时前端收到中文错误提示
- [x] 异常后 activeDistillWorkers 移除该 Worker
- [x] 主进程日志记录完整错误栈
- [x] 取消时所有 Worker 被 terminate
- [x] 取消时定时器清除
- [x] 取消时前端状态重置
- [x] 连续 3 次取消后 activeDistillWorkers.size === 0
- [x] 连续 3 次取消后进程数回到基线
- [x] 第 4 次能正常启动新 Worker

## 阶段七：UI 状态准确性

- [x] 进度条 total 值在分析过程中不变
- [x] 进度条 current 单调递增，无倒退
- [x] style 模式下进度无倒退
- [x] 前端到后端 IPC 传递的 reactive 对象均经 deepCopy/JSON 序列化
- [x] 蒸馏完成后预览角色卡传递给后端保存不丢失数据

## 阶段八：核心闭环回归测试

- [x] 新建项目 → 粘贴镜子精选文本成功
- [x] 深度分析 character 模式无超时
- [x] 深度分析 worldbuilding 模式产出含 P0/P1/P2 三层
- [x] 深度分析 style 模式产出三层风格指纹
- [x] 深度分析 all 模式并行执行无异常
- [x] 分析结果全部导入成功
- [x] 保存项目成功
- [x] 续写时 P0/P1/P2 注入有效
- [x] 导出 .sillynovel 成功
- [x] 关闭项目后重新导入 .sillynovel 成功
- [x] 重新导入后所有数据完整保留
- [x] 覆盖已有项目导入时旧数据（角色卡/世界书/风格卡/章节/worldbook_relations/character_fields）被完整替换
- [x] 覆盖导入后无残留旧数据
- [x] 覆盖导入后软删除记录被清理
- [x] 修改字体/字号成功
- [x] 关闭窗口时未保存提示正确触发
- [x] 重启应用后字体/字号设置保持

## 阶段九：最终交付

- [x] `npm run build` 零错误通过
- [x] `npm test` 所有测试通过
- [x] `npm run repack` 打包成功
- [x] 启动应用无报错
- [x] 审核修复报告已生成
- [x] 报告含跨层不一致项及修复方式
- [x] 报告含各模块超时配置（动态值公式与示例）
- [x] 报告含三层注入验证结果日志片段
- [x] 报告含回归测试通过证明
