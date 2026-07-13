# 风格实验室·叙事约束指纹 Spec

## Why
当前风格实验室的三层风格指纹（技术性、结构性、作者思想）只描述"写什么"和"怎么写"，缺少"不写什么、什么时候停"的克制维度。这导致 AI 续写倾向于填满所有叙事空间（堆砌心理描写、装饰性技术细节、情感总结句、宁静意象结尾），无法还原作家真正的克制美学。新增"叙事约束指纹"作为第四维，与前三维地位平等，共同构成作家风格的完整画像，并提供生成后的"风格检测"工具验证约束是否被违反。

## What Changes
- **数据结构**：在 `StyleCard` / `StyleRole` 接口新增顶层可选字段 `narrativeConstraint`（中文键对象，5 个 string 子字段：描写精度边界、情感呈现禁区、信息释放节制、对话沉默规则、高潮收束克制）
- **DB 迁移**：`style_roles` 表新增 `narrative_constraint_json` 列（TEXT，可为 NULL，向后兼容）；新增迁移文件 `011_add_narrative_constraint_fingerprint.sql`
- **DB 读写**：`styleCardToRow` / `styleRowToCard` 处理新列的 JSON 序列化/反序列化；所有 `INSERT INTO style_roles` 语句扩展列清单与 ON CONFLICT 更新子句
- **类型透传**：`electron-main/types/index.ts` 新增 `NarrativeConstraint` 接口；`StyleRole` 新增 `narrativeConstraintJson?: string`；`StyleCard` 新增 `narrativeConstraint?: NarrativeConstraint`
- **前端类型**：`src/stores/style.ts` 同步新增 `NarrativeConstraint` 接口与 `narrativeConstraint` 字段；`analyzeStyle` 写入第四层
- **深度分析 Prompt**：`electron-main/prompts/deep-style-extract.ts` 在末尾追加第五维度提取指令（5 个中文键字段）；输出 JSON 顶层新增 `narrativeConstraint` 对象；强制要求清单与黄金标准示例同步扩展
- **ContextWeaver 注入**：新增 `getNarrativeConstraint()` / `buildNarrativeConstraintSection()` 辅助函数；在作者思想指纹→结构性子风格→技术性风格指纹之后、system 世界书之前注入"【叙事约束·你必须严格遵守的克制边界】"段落；五字段全为"不适用"或空时跳过
- **风格卡编辑面板**：新建 `src/views/style-lab/NarrativeConstraintEditor.vue`（参考 `AuthorFingerprintEditor.vue` 折叠区模式），在 `StyleLabView.vue` 的 `<AuthorFingerprintEditor />` 之后引入；5 个多行 textarea，每个带占位符定义与示例；防抖 600ms 自动保存
- **生成后风格检测工具**：写作编辑器工具栏新增"风格检测"按钮；新建 `src/views/writer/StyleCheckPanel.vue` 右侧面板；新建 `src/services/styleChecker.ts` 动态规则生成器（解析 narrativeConstraint 自然语言→正则提取关键词/数字→生成 8 类检测项）；编辑器内 4 色高亮（蓝/红/黄/橙）；右侧问题列表支持点击跳转、修改、忽略、一键忽略全部
- **检测规则映射**（8 项）：
  1. 描写精度边界 → "心理描写被完全避免/刻意避免/禁止"关键词 → 情感词侵入检测（内省动词：感到/意识到/觉得/心中/涌起/内心/似乎/仿佛）
  2. 描写精度边界 → "日常动作朴素/禁止精确修饰/概括性语言"关键词 → 装饰性技术描写检测（日常动词周围出现分贝/频率/角度/秒数/赫兹/度）
  3. 情感呈现禁区 → "情感渲染被禁止/禁止直接描写情感/从不直接描写"关键词 → 情感直抒检测（愤怒/悲伤/恐惧/喜悦/绝望/痛苦）
  4. 情感呈现禁区 → "只能通过生理反应/外部行为/简短对白"关键词 → 情感呈现方式检测（无生理反应伴随的纯情感描述）
  5. 对话沉默规则 → "单句对白简短/不超过 X 字"关键词+数字提取 → 对白长度检测（默认阈值 50 字）
  6. 对话沉默规则 → "至少一次沉默/常有沉默/频繁沉默"关键词 → 对话无沉默检测（连续 >5 轮无沉默/动作插入）
  7. 高潮收束克制 → "避免情感总结/道德升华/禁止总结句"关键词 → 结尾总结句检测（从此/最终/这意味着/终于/永远/再也/一切）
  8. 高潮收束克制 → "避免宁静意象/禁止夕阳/星空/钟声"关键词 → 结尾宁静意象检测（夕阳/星空/钟声/晚风/夜色/晨曦）

## Impact
- **Affected specs**:
  - `upgrade-style-lab-three-layer-fingerprints`（三层扩展为四层，注入顺序新增第四位）
  - `deep-style-engine-and-character-worldbook-enhancement`（深度分析输出对象新增 narrativeConstraint）
- **Affected code**:
  - `electron-main/types/index.ts`（NarrativeConstraint 接口、StyleRole / StyleCard 字段）
  - `electron-main/services/ContextWeaver.ts`（getNarrativeConstraint / buildNarrativeConstraintSection / 注入位）
  - `electron-main/services/StyleAnalyzer.ts`（解析 LLM 返回的 narrativeConstraint）
  - `electron-main/prompts/deep-style-extract.ts`（追加第五维度指令 + 强制要求 + 黄金标准示例 + 输出格式 schema）
  - `electron-main/db/migrations/011_add_narrative_constraint_fingerprint.sql`（新增）
  - `electron-main/main.ts`（styleCardToRow / styleRowToCard / 4 处 INSERT INTO style_roles / 项目复制 SQL）
  - `src/stores/style.ts`（NarrativeConstraint 接口、StyleCard 字段、analyzeStyle 写入第四层）
  - `src/views/StyleLabView.vue`（引入 NarrativeConstraintEditor）
  - `src/views/style-lab/NarrativeConstraintEditor.vue`（新增）
  - `src/views/writer/FloatingToolbar.vue`（新增"风格检测"按钮）
  - `src/views/writer/StyleCheckPanel.vue`（新增，右侧问题面板）
  - `src/services/styleChecker.ts`（新增，动态规则生成与扫描）
  - `src/views/WriterView.vue`（接入 StyleCheckPanel 与高亮渲染）
  - `electron-main/preload.ts` / `preload.cjs`（若新增 IPC，需暴露；本 spec 默认检测器纯前端实现，不新增 IPC）

## ADDED Requirements

### Requirement: 叙事约束指纹数据结构
系统 SHALL 在风格卡中支持第四层风格指纹 `narrativeConstraint`，与技术性风格指纹、结构性子风格、作者思想指纹地位平等，描述作家"不写什么、什么时候停"的克制模式。该字段为可选对象，包含 5 个 string 子字段（中文键）：`描写精度边界`、`情感呈现禁区`、`信息释放节制`、`对话沉默规则`、`高潮收束克制`。每个字段值为一段完整的、可操作的写作规则描述；文本未体现某维度时填写"不适用"；新建风格卡默认为空字符串。

#### Scenario: 旧风格卡向后兼容
- **WHEN** 加载一个不含 `narrative_constraint_json` 列数据的历史风格卡
- **THEN** `narrativeConstraint` 为 undefined，ContextWeaver 跳过叙事约束块注入，不影响原有三层指纹行为

#### Scenario: 新风格卡完整四层
- **WHEN** 加载一个四层完整的风格卡且 `narrativeConstraint` 五字段非全"不适用"/空
- **THEN** ContextWeaver 按固定顺序注入四层：作者思想指纹 → 结构性子风格 → 技术性风格指纹 → 叙事约束指纹

#### Scenario: 五字段全为"不适用"时跳过注入
- **WHEN** 风格卡的 `narrativeConstraint` 五个子字段全部为"不适用"或空字符串
- **THEN** ContextWeaver 不注入叙事约束块，不产生空消息

### Requirement: 数据库迁移与持久化
系统 SHALL 通过迁移文件 `011_add_narrative_constraint_fingerprint.sql` 为 `style_roles` 表新增 `narrative_constraint_json` TEXT 列（NULL 兼容旧数据）。`styleCardToRow` 序列化对象为 JSON 字符串存储（空值存 NULL），`styleRowToCard` 反序列化 JSON 字符串为对象（NULL/解析失败返回 undefined）。所有 `INSERT INTO style_roles` SQL 语句（含项目复制路径）同步扩展列清单与 ON CONFLICT 更新子句。

#### Scenario: 保存含叙事约束的风格卡
- **WHEN** 用户保存一个含 `narrativeConstraint` 对象的风格卡
- **THEN** `narrative_constraint_json` 列存储对应 JSON 字符串，重新加载后字段值完整保留

#### Scenario: 保存空叙事约束的风格卡
- **WHEN** 用户保存一个 `narrativeConstraint` 为 undefined 的风格卡
- **THEN** `narrative_constraint_json` 列存储 NULL，重新加载后 `narrativeConstraint` 为 undefined

### Requirement: 深度分析提取叙事约束
系统 SHALL 在深度分析风格提取的系统提示词末尾追加第五维度提取指令，要求 LLM 分析文本的"叙事约束特征"（不写什么/什么时候停/如何留白），从描写精度边界、情感呈现禁区、信息释放节制、对话沉默规则、高潮收束克制 5 个维度输出 JSON 对象。LLM 返回结果中 `narrativeConstraint` 顶层对象经 `StyleAnalyzer` 解析后写入风格卡。提取结果中空字符串或明显无效值（"无"、"没有"）统一替换为"不适用"。

#### Scenario: 深度分析输出四层完整指纹
- **WHEN** 对一篇完整小说文本运行深度分析
- **THEN** 返回结果包含 `styleFingerprint`、`structuralStyle`、`authorFingerprint`、`narrativeConstraint` 四个对象，`narrativeConstraint` 含 5 个中文字段且均为有效规则描述或"不适用"

#### Scenario: LLM 返回空值规范化
- **WHEN** LLM 对某字段返回空字符串或"无"/"没有"
- **THEN** 该字段被规范化为"不适用"

### Requirement: ContextWeaver 叙事约束注入
系统 SHALL 在 ContextWeaver 构建 system 消息时，于技术性风格指纹注入之后、system 位置世界书条目之前，注入叙事约束块。注入文本以"【叙事约束·你必须严格遵守的克制边界】"开头，正文包含说明段 + 5 个字段的 `- 字段名：值` 列表，并以"如果某项规则标注'不适用'，则忽略该项，按常规方式处理。"结尾。注入触发条件：`narrativeConstraint` 存在且五字段非全部为"不适用"/空。

#### Scenario: 注入位置正确
- **WHEN** 风格卡四层指纹均存在且叙事约束非全空，调用 weaveContext 组装 messages
- **THEN** system 消息中"【作者风格指纹】"（技术性）之后出现"【叙事约束·你必须严格遵守的克制边界】"，其后才是 P0 宪法层世界书条目

#### Scenario: 部分字段为"不适用"
- **WHEN** `narrativeConstraint` 的 5 个字段中 2 个为"不适用"，3 个为有效规则
- **THEN** 注入块仍生成，5 个字段全部列出，"不适用"字段原样显示并由结尾说明指示忽略

### Requirement: 风格卡编辑面板叙事约束折叠区
系统 SHALL 在风格实验室风格卡编辑面板的"作者思想指纹"折叠区之后，新增"叙事约束指纹（克制与留白规则）"折叠区。展开内容为 5 个多行文本输入框（从上到下：描写精度边界、情感呈现禁区、信息释放节制、对话沉默规则、高潮收束克制），每个输入框附占位符显示字段定义与简短示例。深度分析结果自动填充；用户手动修改后防抖 600ms 调用 `saveStyleCard` 持久化。UI 风格与 `AuthorFingerprintEditor.vue` / `StructuralStyleEditor.vue` 完全一致（使用 design tokens、`v-auto-resize` 指令、`<details>` 折叠、`grid-template-rows: auto 0fr/1fr` 动画）。

#### Scenario: 用户展开折叠区编辑字段
- **WHEN** 用户点击"叙事约束指纹（克制与留白规则）"折叠标题
- **THEN** 展开显示 5 个 textarea，修改后 600ms 内自动保存到 DB

#### Scenario: 新建风格卡默认空值
- **WHEN** 用户新建一张风格卡
- **THEN** 5 个字段均为空字符串，textarea 显示占位符

### Requirement: 生成后风格检测工具
系统 SHALL 在写作编辑器工具栏提供"风格检测"按钮。点击后检测器读取当前激活风格卡的 `narrativeConstraint`，动态解析各字段自然语言描述中的关键词与数字，生成检测规则扫描编辑器内容，违规部分高亮标记，右侧面板显示问题列表。检测规则全部从 `narrativeConstraint` 动态生成，不硬编码；字段为"不适用"或空时对应检测项不生成；阈值（如对白长度上限）优先从描述中提取的数字读取，无法提取时使用合理默认值。

#### Scenario: 检测装饰性技术描写
- **WHEN** `描写精度边界` 描述包含"日常动作禁止精确修饰"且编辑器文本中"走/拿/放/坐/站/喝/敲"等日常动词周围出现"分贝/频率/角度/秒数/赫兹/度"等物理量
- **THEN** 该片段被蓝色高亮，右侧面板显示"装饰性技术描写"问题项，含位置、违反规则与修改建议

#### Scenario: 检测情感直抒
- **WHEN** `情感呈现禁区` 描述包含"情感渲染被禁止"且文本出现"愤怒/悲伤/恐惧/喜悦/绝望/痛苦"等直接情感词
- **THEN** 该片段被红色高亮，右侧面板显示"情感直抒"问题项

#### Scenario: 检测对白过长
- **WHEN** `对话沉默规则` 描述包含"单句对白不超过 50 字"且编辑器中某单句对白长度超过 50 字
- **THEN** 该对白被黄色高亮，右侧面板显示"对白过长"问题项，含实际长度与阈值

#### Scenario: 检测结尾总结句
- **WHEN** `高潮收束克制` 描述包含"避免情感总结"且结尾段落出现"从此/最终/这意味着/终于/永远/再也/一切"等总结性词汇
- **THEN** 该片段被橙色高亮，右侧面板显示"结尾总结句"问题项

#### Scenario: 字段为"不适用"时跳过对应检测
- **WHEN** `描写精度边界` 字段为"不适用"或空
- **THEN** 不生成"情感词侵入检测"与"装饰性技术描写检测"两项

#### Scenario: 用户操作问题项
- **WHEN** 用户点击右侧面板某问题项
- **THEN** 编辑器自动滚动到对应位置；用户可点击"修改"进入编辑模式、"忽略"清除该项高亮、"一键忽略全部"清除所有高亮

#### Scenario: 正常文本不误报
- **WHEN** 对《镜子》原文（符合约束）运行检测器
- **THEN** 不产生高亮，右侧面板为空或显示"未发现问题"

## MODIFIED Requirements

### Requirement: ContextWeaver system 消息注入顺序
ContextWeaver 构建 system 消息的固定顺序变更为：
1. 全局系统指令（GLOBAL_DIRECTIVE）
2. L1 去 AI 指令（按 aiLevel）
3. 风格角色描述
4. 作者思想指纹（【创作哲学指导】）
5. 结构性子风格（【文本结构指导】）
6. 技术性风格指纹（【作者风格指纹】）
7. **叙事约束指纹（【叙事约束·你必须严格遵守的克制边界】）** ← 新增
8. P0 宪法层 / P1 / P2 system 位置世界书条目
9. 角色卡信息

### Requirement: 深度分析输出 schema
`DEEP_STYLE_EXTRACT_PROMPT` 输出 JSON 顶层由 3 个对象扩展为 4 个：`styleFingerprint`、`structuralStyle`、`authorFingerprint`、`narrativeConstraint`。强制要求清单新增：`narrativeConstraint` 的 5 个字段全部必填，字段值必须为具体可操作的规则描述或"不适用"，不可为空字符串。黄金标准示例（刘慈欣《镜子》）同步追加 `narrativeConstraint` 对象，体现"心理描写被完全避免""日常动作禁止精确修饰""情感渲染被完全禁止""单句对白不超过 50 字""避免情感总结和道德升华"等核心特征。

### Requirement: StyleCard 接口（前端）
`src/stores/style.ts` 的 `StyleCard` 接口新增 `narrativeConstraint?: NarrativeConstraint` 顶层可选字段；`analyzeStyle` action 在写入三层指纹后同步写入第四层 `result.narrativeConstraint`。

### Requirement: 项目复制 SQL
`main.ts` 中项目复制路径的 `INSERT INTO style_roles` 语句同步扩展 `narrative_constraint_json` 列的复制。

## REMOVED Requirements
无（本次为纯新增扩展，不移除任何现有功能）
