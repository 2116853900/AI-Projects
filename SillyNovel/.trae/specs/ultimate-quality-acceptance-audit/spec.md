# SillyNovel 终极质量验收：全面功能深度审查（优化版）Spec

## Why

现有审查（`final-comprehensive-audit`、`verify-final-functional-interaction`、`execute-deep-integration-audit`）已验证功能存在性、UI 交互绑定、数据隔离、监听器泄漏修复等，但**未深度验证 LLM 产出质量**——角色卡是否鲜活贴切（如白冰 corePersona 是否捕捉核心矛盾）、世界书条目是否富有洞察力、风格指纹是否精准可应用、剧场角色回复是否符合人设。本次终极审查以"严苛的用户与产品经理双重视角"，模拟真实创作流程，对 8 模块 72 项检查项执行零遗漏深度验证，产出《SillyNovel 终极质量验收报告》，作为商用发布前的最终关卡。

## What Changes

- 执行 8 模块（A-H）共 72 项检查的深度审查，**不修改任何代码**，纯验证产出报告
- 重点验证 D/E/F/G 模块的 LLM 产出质量（需有效 API Key）：
  - 模块 D（深度角色卡）：验证白冰等角色的 corePersona/hiddenPersona/realPersona/dialogueExamples/appearanceJson/secrets/sceneSlices/ambiguities/thoughtFragment/reactionPattern 是否达到创作标准
  - 模块 E（深度世界书）：验证超弦计算机/蓝浪夜总会等条目的 content/triggers/atmosphere/function/metaphor 是否富有洞察力，动态注入是否自然融入
  - 模块 F（深度风格指纹）：验证 8 字段是否精准可操作，仿写/续写是否保持风格一致
  - 模块 G（交互剧场）：验证角色回复是否符合人设，推演结果是否正确解析插入
- 每项检查必须给出明确结论（✅/❌/⚠️）并附具体证据（截图、日志片段、Store 数据、DB 查询结果）
- 发现的问题标注严重程度：P0-致命/P1-严重/P2-一般/P3-优化建议
- 最终产出 `scripts/ultimate_acceptance_report.md`

## Impact

- Affected specs:
  - `final-comprehensive-audit`（本次为其补充 LLM 产出质量维度）
  - `verify-final-functional-interaction`（本次深化 D/E/F 模块的好用验证）
  - `execute-deep-integration-audit`（本次复用其 CDP 自动化框架）
  - `fix-audit-blocking-issues`（本次验证其修复项在真实场景下的效果）
  - `fix-listener-leak-subcomponents`（本次验证 H-02 监听器泄漏已修复）
- Affected code: 无代码修改，纯审查
- 产出文件: `scripts/ultimate_acceptance_report.md`（最终验收报告）

## ADDED Requirements

### Requirement: 深度好用验证（LLM 产出质量）

对于核心创作功能（角色卡、世界书、风格指纹、剧场），SHALL 不仅验证功能存在性，更需验证 LLM 产出的内容质量是否达到创作标准。

#### Scenario: 深度角色卡质量验证

- **WHEN** 对《镜子》全文执行"深度分析-角色"
- **THEN** 白冰的 `corePersona` 必须捕捉核心矛盾（如"疲惫工程师"与"技术狂想者"并存），不能是平淡简历式
- **AND** 白冰的 `hiddenPersona` 须体现不为人知的侧面（如对敲诈的侥幸、对私生活曝光的恐惧），严禁与 corePersona 重复
- **AND** 白冰的 `dialogueExamples` 至少 3 组，回答须带技术细节和疲惫感（如"妈的"），严禁通用敷衍语句
- **AND** 白冰的 `appearanceJson` 须完整包含 7 个子字段，准确对应原文（如"皱夹克"、"大提箱"）
- **AND** 白冰的 `secrets` 至少 2 条，每条含 content/exposure/impact，应包含"看到文明消亡"和"有婚外情"

#### Scenario: 深度世界书质量验证

- **WHEN** 对《镜子》全文执行"深度分析-世界书"
- **THEN** "超弦计算机"条目准确描述其原理（终极容量、原子电路）和形态（烟盒大小、液氮浸泡）
- **AND** "蓝浪夜总会"的 `atmosphere` 描述"奢靡、颓废、欲望横流"的感官基调
- **AND** "蓝浪夜总会"的 `function` 指出"信息交换灰色地带"的叙事作用
- **AND** "蓝浪夜总会"的 `metaphor` 揭示"腐败温床"的象征意义
- **AND** 动态注入续写结果中，AI 自然融入"液氮的冷气"或"幽暗灯光"，而非生硬堆砌在开头

#### Scenario: 深度风格指纹质量验证

- **WHEN** 对《镜子》全文执行"深度分析-风格"
- **THEN** 生成的风格指纹包含全部 8 个字段
- **AND** `narrativeTemperature` 在 0-10 范围内，对于《镜子》其值应偏低（1-4）
- **AND** `technicalMode` 应为 `true`
- **AND** `sentenceRhythm`、`endingRule` 等字段应有具体、可操作的规则描述，而非空泛的"多用短句"
- **AND** 用此风格卡仿写/续写《镜子》段落，结果应体现冷硬、少修饰、对话简短有力的原风格

#### Scenario: 交互剧场角色一致性验证

- **WHEN** 在剧场选择"白冰"询问"你为什么要偷走超弦计算机？"
- **THEN** 回复必须符合白冰口吻（疲惫、自嘲、带技术细节）
- **AND** 推演模式生成的旁白叙述和多角色反应正确区分渲染
- **AND** 推演结果以 `**角色名**：内容` 的 Markdown 格式正确插入编辑器

### Requirement: 证据驱动验证

每一项检查 SHALL 给出明确结论（✅/❌/⚠️）并附具体证据。

#### Scenario: 证据类型

- **WHEN** 验证任意检查项
- **THEN** 附上至少一种证据：截图、日志片段、CDP Store 数据、DB 查询结果、代码行号
- **AND** 对于失败项，附上复现步骤

### Requirement: 最终验收报告

完成所有模块审查后，SHALL 产出 `scripts/ultimate_acceptance_report.md`。

#### Scenario: 报告结构

- **WHEN** 所有模块审查完成
- **THEN** 报告包含 5 部分：审查概览、详细审查结果、交付阻塞项清单、优化建议清单、最终发布建议
- **AND** 审查概览包含总检查项数、通过/失败/部分通过数量、整体通过率
- **AND** 最终发布建议为"可交付/有条件交付/不可交付"三者之一

## MODIFIED Requirements

无（本次为纯审查，不修改现有需求）

## REMOVED Requirements

无

## LLM 依赖说明

以下检查项需要有效 API Key 才能执行：
- **模块 C**: C-04（续写）、C-06（仿写）、C-07（分支）、C-09（占位符展开）、C-10（去AI味）
- **模块 D**: D-01~D-11（深度分析角色，核心验证项）
- **模块 E**: E-01~E-08（深度分析世界书，核心验证项）
- **模块 F**: F-01~F-07（深度分析风格，核心验证项）
- **模块 G**: G-03（询问模式）、G-04（推演模式）、G-07（对话保存为示例）

如无有效 API Key，上述项标记为"⚠️ 跳过（需 LLM）"，不计入失败项，但需在报告中明确说明。

## 与现有审查的区别

| 维度 | 现有审查 | 本次终极审查 |
|------|----------|-------------|
| 验证深度 | 功能存在性、UI 交互绑定 | LLM 产出质量、内容好用性 |
| 测试文本 | 无统一标准 | 统一使用《镜子》全文 + 黄金标准 |
| 证据要求 | 通过/失败 | ✅/❌/⚠️ + 具体证据（截图/日志/数据） |
| 角色卡验证 | CRUD + 字段存在 | corePersona 是否捕捉核心矛盾、dialogueExamples 是否鲜活 |
| 世界书验证 | CRUD + 触发词存在 | content 是否准确、atmosphere/function/metaphor 是否有洞察力 |
| 风格指纹验证 | 风格卡 CRUD | 8 字段是否精准可操作、仿写是否保持风格 |
| 剧场验证 | UI 交互 | 角色回复是否符合人设 |
| 产出物 | 审核报告 | 《终极质量验收报告》（含阻塞项清单 + 发布建议） |
