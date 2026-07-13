# SillyNovel LLM 依赖项补充验证 Spec

## Why

终极质量验收（`ultimate-quality-acceptance-audit`）因 API Key 为空跳过了 36 项 LLM 依赖检查。现 API 已配置可用，需补充验证这些项的功能正确性与产出质量，以完成终极审查的完整闭环。

## What Changes

- 逐一执行 36 项 LLM 依赖检查（模块 C 6 项 / D 12 项 / E 8 项 / F 7 项 / G 3 项）
- 验证 LLM 产出质量：角色卡深度字段、世界书条目洞察力、风格指纹精准性、剧场角色一致性
- 与 `UI/mirror_golden_standard.json` 黄金标准比对，输出字段完整率与语义相似度
- 输出补充验证报告 `scripts/llm_supplement_report.md`，并更新终极验收报告

## Impact

- Affected specs: `ultimate-quality-acceptance-audit`（补充其跳过的 36 项）
- Affected code: 无代码修改，仅运行时验证
- 依赖：`release/SillyNovel/electron.exe` + CDP 9222 + `UI/镜子.txt` + `UI/mirror_golden_standard.json`

## ADDED Requirements

### Requirement: LLM 功能连通性预验证

在执行深度分析前，系统 SHALL 先通过一次简单续写确认 API 连接正常。

#### Scenario: API 连接正常
- **WHEN** 在编辑器输入开头文本并点击续写
- **THEN** 流式生成正常返回内容，无错误提示
- **AND** 日志中无 API 调用失败记录

### Requirement: 模块 C 写作编辑器 LLM 功能

系统 SHALL 验证续写、续写中断、仿写、分支生成、占位符展开、去 AI 味开关 6 项功能。

#### Scenario: C-04 续写流式生成
- **WHEN** 在《镜子》文末点击续写
- **THEN** 编辑器锁定，内容逐 token 追加
- **AND** 生成完毕后编辑器解锁，内容与《镜子》风格一致

#### Scenario: C-09 占位符展开
- **WHEN** 输入 `{{char:白冰}}` 后续写
- **THEN** 生成内容自然展开白冰出场描写
- **AND** 编辑器中不保留 `{{char:白冰}}` 字符串

### Requirement: 模块 D 深度角色卡质量

系统 SHALL 通过"深度分析-角色"生成角色卡，并与黄金标准比对。

#### Scenario: D-01 角色识别完整
- **WHEN** 对《镜子》全文执行深度分析-角色
- **THEN** 至少包含白冰、首长、宋诚、陈继峰、吕文明
- **AND** 次要角色应包含罗罗、许雪萍、沉兵中至少 2 个

#### Scenario: D-02~D-11 深度字段质量
- **WHEN** 读取白冰角色卡
- **THEN** corePersona 捕捉核心矛盾（疲惫工程师 vs 技术狂想者）
- **AND** hiddenPersona 体现不为人知侧面，严禁与 corePersona 重复
- **AND** dialogueExamples 至少 3 组，白冰带技术细节和疲惫感
- **AND** appearanceJson 完整 7 子字段，对应原文
- **AND** secrets 至少 2 条含 content/exposure/impact

### Requirement: 模块 E 深度世界书质量

系统 SHALL 通过"深度分析-世界书"生成条目，并验证动态注入。

#### Scenario: E-01 设定条目完整
- **WHEN** 对《镜子》执行深度分析-世界书
- **THEN** 至少包含超弦计算机、1207号宇宙、蓝浪夜总会、镜像纪元、第二看守所、单程递归

#### Scenario: E-07/E-08 动态注入
- **WHEN** 在含触发词的段落后续写
- **THEN** 日志确认相关条目被注入，无无关条目
- **AND** 续写内容自然融入条目元素，非生硬堆砌

### Requirement: 模块 F 深度风格指纹

系统 SHALL 通过"深度分析-风格"生成指纹，并与黄金标准比对。

#### Scenario: F-02 叙事温度合理
- **WHEN** 读取风格指纹
- **THEN** narrativeTemperature 在 0-10 范围内
- **AND** 对《镜子》应在 1-4 之间（冷峻风格）

### Requirement: 模块 G 交互剧场 LLM 功能

系统 SHALL 验证询问模式、推演模式、对话保存为示例 3 项功能。

#### Scenario: G-03 询问模式角色一致性
- **WHEN** 选择白冰询问"你为什么要偷走超弦计算机？"
- **THEN** 回复符合白冰口吻（疲惫、自嘲、带技术细节）

### Requirement: 深度分析比对报告

验证完成后 SHALL 输出与黄金标准的比对报告。

#### Scenario: 白冰角色卡比对
- **WHEN** 将生成的白冰角色卡与黄金标准比对
- **THEN** 输出字段完整率（目标 ≥85%）
- **AND** 输出语义相似度判断
- **AND** 记录主要差异

### Requirement: 最终结论

所有 LLM 依赖项验证完毕后 SHALL 给出明确判定。

#### Scenario: 可交付判定
- **WHEN** 所有 36 项验证完成
- **THEN** 给出"LLM 功能可交付 / 有条件交付 / 不可交付"判定
- **AND** 列出未通过项及修复建议

## MODIFIED Requirements

无

## REMOVED Requirements

无
