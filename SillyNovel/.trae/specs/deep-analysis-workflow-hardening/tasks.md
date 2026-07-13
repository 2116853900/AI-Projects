# Tasks

## 阶段零：环境与基准准备

- [x] Task 0: 环境与基准准备
  - 确认 `UI/镜子精选文本.txt`（或 `UI/镜子.txt`）存在且可读
  - 确认 `UI/mirror_golden_standard.json` 存在且 JSON 合法
  - 备份当前数据库：复制 `%USERPROFILE%\AppData\Roaming\SillyNovel\sillynovel.db` 到 `sillynovel-backup-YYYYMMDD-HHmmss.db`
  - 确认本地 LLM 与云端 API 配置可用（DeepSeek 或其他兼容端点）
  - 验证：备份文件存在、test 文本可读、API 配置可用

## 阶段一：静态契约三方对齐 + LLM 输出 3 次随机抽查

- [x] Task 1: 角色卡契约三方对齐 + 3 次抽查
  - 读取 `electron-main/prompts/deep-character-extract.ts`，列出 Prompt 要求的全部 14 字段
  - 对照 `electron-main/types/index.ts` 中的 `CharacterCard` 接口
  - 对照数据库 `characters` 表与 `character_fields` 表的列定义
  - 对照 `characterCardToRow`/`normalizeChar` 函数
  - **特别注意**：检查 `formOfAddress`、`thoughtFragment`、`reactionPattern` 等字段是否在三方都已就位
  - 修复所有不一致项
  - 验证：三方字段名完全一致、类型匹配

- [x] Task 2: 世界书契约三方对齐 + 3 次抽查
  - 读取 `deep-worldbuilding-extract.ts`，列出 11 字段（含 priority/injectPos/sceneTag/triggerBehaviors/typicalBehavior）
  - 对照 `WorldbookEntry` 接口
  - 对照 `worldbook_entries` 表结构（含 scene_tag/trigger_behaviors/typical_behavior 列）
  - 修复不一致项
  - 验证：三方对齐，空字符串与 null 的转换正确

- [x] Task 3: 风格指纹三层契约 + 3 次抽查
  - 读取 `deep-style-extract.ts`，确认三层结构（styleFingerprint 8 + structuralStyle 8 + authorFingerprint 4）
  - 对照 `StyleFingerprint`/`StructuralStyle`/`AuthorFingerprint`/`StyleDistillResult` 接口
  - 对照 `style_roles` 表（style_fingerprint_json/structural_style_json/author_fingerprint_json 列）
  - 修复不一致项
  - 验证：三层完整保存与读取，导入时不丢层

- [x] Task 4: LLM 输出 3 次随机抽查与容错增强
  - 对镜子精选文本运行 3 次角色提取，统计字段完整率
  - 对镜子精选文本运行 3 次世界书提取，验证每次含 P0/P1/P2 三层
  - 对镜子精选文本运行 3 次风格提取，验证三层完整
  - 若任一次缺失必填字段，在 `distill-worker-entry.ts` 增加重试机制或字段补全逻辑
  - **抽查失败后的 Prompt 强化重试**：若 3 次角色提取字段完整率均 < 85%，在 `distill-worker-entry.ts` 增加 Prompt 强化重试（Prompt 末尾追加"请确保返回所有必填字段，特别是 dialogueExamples 和 appearance"），记录 WARN 日志；强化重试后仍不达标则保留最优结果但不视为通过
  - 世界书与风格模式同样适用强化重试逻辑
  - 验证：3 次结果字段完整率均 ≥ 85%（角色）/ ≥ 90%（世界书 P0/P1/P2）/ ≥ 80%（风格三层）

## 阶段二：跨层动态超时协调

- [x] Task 5: 实现动态超时公式
  - 在 `electron-main/services/LLMService.ts` 或共享 utils 中新增 `computeDynamicTimeout(textLength: number, isLocal: boolean): number` 函数
  - 公式：`baseTimeoutMs = 30000 + Math.floor(textLength / 500) * 10000`，本地 `* 2`
  - 验证：函数纯函数、单元测试覆盖 500/3000/4000 字三种长度

- [x] Task 6: 四层超时改造为动态值
  - 改造 `LLMService.ts` fetch AbortController 超时为 `apiConfig.timeout`
  - 改造 `DistillWorker.ts` handleLlmRequest Promise.race 超时为 `apiConfig.timeout`
  - 改造 `DistillWorker.ts` handleDialogueCompletionRequest 超时为动态值
  - 改造 `distill-worker-entry.ts` requestLlm 超时为动态值
  - 改造 `distill-worker-entry.ts` requestDialogueCompletion 超时为动态值
  - 改造 `main.ts` executeDistill：计算 `apiConfig.timeout = computeDynamicTimeout(textLength, isLocal)` 后覆盖
  - 移除所有硬编码超时值（15s、30s、45s、120s）
  - 验证：四层调用使用同一动态值，500 字文本超时 40s（云端）/80s（本地）

- [x] Task 7: 段落级动态超时验证
  - 验证每段超时按该段实际长度计算，而非全文长度
  - **分段级超时示例验证**：全文 3000 字、分为 3 段，每段约 1000 字 → 每段超时 50000ms（云端）/ 100000ms（本地），而非全文超时 90000ms / 180000ms；若某段 5000 字 → 该段超时 130000ms（云端）
  - 用极短文本（500字）和较长文本（3000字）分别测试
  - 确认各层超时同步变化，且任一层不会先于其他层不合理超时
  - 验证：日志中可见每段超时值，且与公式计算结果一致

## 阶段三：ContextWeaver 三层注入 + 裁决链冲突场景实测

- [x] Task 8: 构造冲突测试数据
  - 创建 P0 条目："任何人不得说谎"（priority='p0'、injectPos='system'、typicalBehavior='说真话，必要时沉默'）
  - 创建 P1 条目："腐败的医院"（priority='p1'、sceneTag='腐败的医院'、triggerBehaviors=['对病人隐瞒病情','收红包']）
  - 创建 P2 关系：医生 ↔ 病人（病人是医生的父亲），public_pattern='医生拒绝收红包'
  - 导入到当前项目
  - 验证：数据正确写入 worldbook_entries 和 worldbook_relations 表

- [x] Task 9: P0 覆盖 P1 冲突场景实测
  - 续写一段发生在"腐败的医院"的医生与病人对话
  - 抓取发送给 LLM 的完整 messages
  - 验证：system 消息含 `【P0 宪法·{标题}】` 前缀及 typicalBehavior
  - 验证：user 消息含 `【P1 场景·腐败的医院】` 前缀及 triggerBehaviors
  - 验证：messages 中含 `【P0 裁决】` 提示（P0 与 P1 冲突时）
  - 验证：AI 回复中医生选择"不说谎但回避"或"在恐惧中说谎"等符合 P0 裁决的行为
  - 若未注入或未裁决，排查 ContextWeaver 过滤与触发逻辑

- [x] Task 10: P2 覆盖 P1 冲突场景实测
  - 续写一段医生与病人的对话（P2 关系存在）
  - 验证：messages 中含 `【P2 关系·医生↔病人】` 前缀及 public_pattern/private_pattern
  - 验证：messages 中含 `【P2 裁决】` 提示（P2 与 P1 冲突时）
  - 验证：AI 回复中医生自动取消红包行为
  - 若未注入或未裁决，排查 ContextWeaver P2 检索逻辑

- [x] Task 10b: 无冲突时不注入裁决提示（负面验证）
  - 构造无冲突场景：P0 条目"能量守恒"，P1 场景"咖啡馆"无特殊规则
  - 续写一段在咖啡馆的对话
  - 验证：messages 中不含任何"裁决"提示
  - 验证：仅注入 `【P0 宪法·能量守恒】` 和 `【P1 场景·咖啡馆】` 标准前缀
  - 若误注入裁决提示，排查 ContextWeaver 冲突检测逻辑

## 阶段四：前缀注入全覆盖

- [x] Task 11: 审查所有 LLM 调用路径均经过 callLLM
  - 全局搜索 `fetch(` 调用，排除非 LLM 的 fetch（如更新检查）
  - 全局搜索 `callLLM`/`callAPI`/`callLocalAPI`/`callAnthropicAPI` 调用点
  - 列出全部 LLM 调用点：蒸馏/对话补全/续写/仿写/分支/剧场推演/AI 写作建议/深度评估
  - 验证：每个调用点均经过 `getLLMService().callLLM()` 统一入口
  - 修复任何绕过路径

- [x] Task 12: 自定义前缀注入实测
  - 开启自定义前缀，填入一段独特文本（如 `[TEST-PREFIX-2026]`）
  - 分别触发蒸馏、续写、剧场推演
  - 抓取网络请求中 system 消息的第一条
  - 验证：均包含 `[TEST-PREFIX-2026]` 前缀
  - 修复任何遗漏

## 阶段五：评估系统完整性

- [x] Task 13: 黄金标准 JSON 同步三层 + P0/P1/P2
  - 读取 `UI/mirror_golden_standard.json`
  - 验证：8 条世界书条目均含 priority/injectPos/sceneTag/typicalBehavior
  - 验证：风格部分含 styleFingerprint（8）+ structuralStyle（8）+ authorFingerprint（4）= 20 字段
  - 修复任何缺失字段
  - **同步后运行一次完整评估验证**：对同一文本的蒸馏结果运行评估，确认字段完整率计算正确，所有字段被正确匹配和评分；若完整率骤降 20%+，立即停止并修复 EvaluateService 常量

- [x] Task 14: EvaluateService 字段常量对齐
  - 读取 `EvaluateService.ts` 中 CHARACTER_FIELDS/WORLDBOOK_FIELDS/STYLE_FIELDS/STRUCTURAL_STYLE_KEYS/AUTHOR_FINGERPRINT_KEYS
  - 与黄金标准 JSON 字段对比
  - 与三个 Prompt 文件的字段要求对比
  - 验证：三方字段名与数量完全一致
  - 修复任何不一致

- [x] Task 15: 评估阈值与达标逻辑
  - 读取 THRESHOLD_* 常量
  - 验证：阈值与 project_memory 约束一致（核心≥85%/深度≥80%/次要≥60%）
  - 验证：达标判断逻辑正确（corePassed && minorPassed && wbPassed && stylePassed）
  - 运行一次评估，检查是否因字段不匹配导致得分异常
  - 修复任何不一致

## 阶段六：Worker 生命周期与错误处理

- [x] Task 16: 错误传播链验证
  - 模拟 Worker 内部异常（如 LLM 返回非法 JSON）
  - 验证：前端收到中文错误提示
  - 验证：`activeDistillWorkers` 移除了该 Worker
  - 验证：主进程日志记录完整错误栈
  - 修复任何断链

- [x] Task 17: 取消机制与生命周期压力测试
  - 在深度分析进行中点击"取消"
  - 验证：所有 Worker 被 terminate、定时器清除、前端状态重置
  - 连续发起 3 次分析并立即取消
  - 验证：第 3 次取消后 `activeDistillWorkers.size === 0`
  - 验证：进程数回到取消前基线
  - 验证：第 4 次能正常启动新 Worker
  - 修复任何泄漏

## 阶段七：UI 状态准确性

- [x] Task 18: 进度条数据源与单调性
  - 读取 DeepAnalysisPanel.vue 中 distillProgress/stageProgress/allModeSegmentCompleted/allModeSegmentTotal
  - 执行一次多分段分析，监控 total 和 current 值
  - 验证：total 在整个分析过程中保持不变
  - 验证：current 单调递增、无倒退
  - 验证：style 模式下无倒退现象
  - 修复任何倒退

- [x] Task 19: 序列化安全
  - 全局搜索前端到后端的 IPC 调用（window.silly.*）
  - 验证：传递 reactive 对象前均经 deepCopy 或 JSON.parse(JSON.stringify())
  - 测试：蒸馏完成后将预览角色卡传递给后端保存，验证不丢失数据
  - 修复任何遗漏

## 阶段八：核心闭环回归测试

- [x] Task 20: 完整用户流程回归测试
  - 新建项目 → 粘贴镜子精选文本
  - 执行深度分析（character/worldbuilding/style/all 全模式）
  - 验证：无超时、无字段丢失、无进度异常
  - 将分析结果全部导入 → 保存项目
  - 使用激活的风格卡续写一段
  - 验证：P0/P1/P2 注入有效
  - 导出项目为 .sillynovel → 关闭项目 → 重新导入 .sillynovel
  - 验证：所有导入数据完整保留
  - **覆盖已有项目导入场景**：选择"覆盖已有项目"导入，确认旧数据（角色卡、世界书、风格卡、章节、worldbook_relations、character_fields）被完整替换且无残留，软删除记录被清理
  - 在编辑器修改字体/字号 → 关闭窗口
  - 验证：未保存提示正确触发
  - 重启应用 → 验证字体/字号设置保持
  - 修复任何回归

## 阶段九：最终交付

- [x] Task 21: 构建与测试验证
  - 运行 `npm run build`，确认零错误
  - 运行 `npm test`，确认所有测试通过
  - 运行 `npm run repack`，确认打包成功
  - 验证：启动应用无报错

- [x] Task 22: 生成审核修复报告
  - 汇总所有发现的跨层不一致项及修复方式
  - 列出各模块的超时配置（动态值公式与示例）
  - 附上三层注入验证结果日志片段
  - 附上回归测试通过证明
  - 输出报告到 spec 目录或指定位置

# Task Dependencies

- Task 0 独立（环境准备，最先执行）
- Task 1/2/3 可并行（静态契约审核）
- Task 4 依赖 Task 1/2/3（抽查需契约对齐后进行）
- Task 5 独立（动态超时函数实现）
- Task 6 依赖 Task 5（改造四层使用动态值）
- Task 7 依赖 Task 6（验证动态超时）
- Task 8 独立（构造测试数据）
- Task 9/10/10b 依赖 Task 8（冲突场景实测需测试数据）
- Task 11 独立（前缀注入审核）
- Task 12 依赖 Task 11（实测需审核通过）
- Task 13/14/15 可并行（评估系统三个维度）
- Task 16/17 可并行（Worker 生命周期两个维度）
- Task 18/19 可并行（UI 状态两个维度）
- Task 20 依赖 Task 4/7/9/10/10b/12/15/17/19（核心闭环需所有前置通过）
- Task 21 依赖 Task 20（构建验证需回归通过）
- Task 22 依赖 Task 21（报告需构建验证通过）
