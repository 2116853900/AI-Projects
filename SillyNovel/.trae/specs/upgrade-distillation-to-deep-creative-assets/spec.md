# 深度创作资产提取器 Spec (v2 修订版)

## Why
当前蒸馏引擎仅提取表层角色信息（核心设定、外貌字符串、背景、单条秘密），无法产出专业文学分析级别的创作资产。用户需要软件能自动从小说原文中提取深度角色卡（含核心/隐藏/真实三层人设、多重秘密、情境切片、思想碎片等14个字段）、深度世界观条目（含氛围/功能/隐喻/文明逻辑等7个字段）、深度风格指纹（含叙事温度/技术模式等8个字段），并内建自我评估与迭代优化能力，使蒸馏输出深度接近专业文学分析水平，可直接用于创作。

## What Changes
- 新增**黄金标准 JSON 文件**（8个深度角色卡 + 8个深度世界观条目 + 1个深度风格指纹），基于《镜子》全文制作，作为蒸馏学习的唯一目标。8个角色覆盖全部可识别角色：白冰、首长、宋诚、陈继峰、吕文明（5核心）+ 罗罗、许雪萍、沉兵（3次要）
- 世界观8个条目修正为：超弦计算机、蓝浪夜总会、镜像时代、1207号宇宙、单程递归、恒宇电解铝基地腐败案、超弦计算机机房、三万五千年后的文明终局
- 新增**三个深度提取 System Prompt**（`deep-character-extract`、`deep-worldbuilding-extract`、`deep-style-extract`），每个嵌入字段定义 + 黄金标准 few-shot 示例
- 扩展 `CharacterCard` 接口，新增 7 个顶级字段：`alias`、`corePersona`、`hiddenPersona`、`realPersona`、`thoughtFragment`、`reactionPattern`、`appearanceJson`（结构化外貌对象）
- 扩展 `StyleFingerprint` 接口，新增 3 个字段：`narrativeTemperature`(number)、`technicalMode`(boolean)、`additionalConstraints`(string[])。风格指纹存储在 `style_roles.style_fingerprint_json` 现有 JSON 列中（005迁移已添加该列），无需新增列
- 扩展 `WorldbookEntry` 接口，新增 1 个可选字段：`civilizationLogic`(string)
- 新增数据库迁移 `006_add_deep_asset_fields.sql`，为 `characters` 表添加 7 列，为 `worldbook_entries` 表添加 1 列（`style_roles` 表无需修改，复用现有 `style_fingerprint_json` 列）
- **废弃 `character:distill` IPC**，统一使用 `distill:run`。`distill:run` 升级为"深度分析"的唯一入口，替代旧蒸馏逻辑，不再保留两套 Prompt
- 重构 `DistillWorker` 支持 3 种提取模式（character/worldbuilding/style），每种使用对应的深度 System Prompt。明确定义三种返回类型的 TypeScript 接口
- **明确 `StyleAnalyzer.analyze` 与 `deep-style-extract` Prompt 的关系**：`StyleAnalyzer.analyze` 内部使用 `deep-style-extract` Prompt 模板，两者是调用关系（StyleAnalyzer 是服务，deep-style-extract 是 Prompt 模板），不是独立模块
- 新增 `scripts/evaluate_distillation.js` 自动比对评估脚本，支持字段完整率/语义相似度/深度达标率计算 + 自动迭代优化（最多5轮）。**评估标准覆盖全部8个角色**，不仅限于核心角色
- 语义相似度改用**分词后关键词重叠率**（jieba 分词或简单字符级 N-gram），避免词重叠率对中文的高估问题
- **自动修改 Prompt 规则简化**：只做简单的规则追加（缺失字段追加强调指令、空洞字段追加深度要求），不做"调整 few-shot 示例选择"等复杂操作
- 新增**第二篇不同风格作品作为泛化测试**（`UI/迷雾山庄.txt` 已存在），评估脚本分"单篇达标"和"跨作品泛化"两个阶段
- 新增前端"深度分析"交互面板，**固定位置在写作编辑器工具栏**，支持分析范围选择（全文/选中）、进度展示、结果预览与批量导入
- **旧外貌数据不做自动迁移**：`appearance_json` 为 NULL 时，UI 直接显示旧的 fieldGroup appearance 字符串（只读提示），用户编辑后保存为新格式。避免将完整描写塞进 face 子字段导致语义错乱
- **BREAKING**：`character:distill` IPC 废弃（保留但内部转发到 `distill:run` 并打印 deprecation 警告）；`appearance` fieldGroup 字符串在新角色卡中不再写入，仅作为旧数据只读兼容

## Impact
- Affected specs:
  - `deep-style-engine-and-character-worldbook-enhancement`（本 spec 在其基础上进一步扩展深度字段与蒸馏引擎）
  - `consolidate-and-polish-ui`（角色工坊编辑面板需协调新增字段表单）
- Affected code:
  - `electron-main/types/index.ts`（接口扩展：CharacterCard +7字段, StyleFingerprint +3字段, WorldbookEntry +1字段, 新增 AppearanceDetail）
  - `electron-main/db/migrations/006_add_deep_asset_fields.sql`（新增迁移，仅 characters +7列、worldbook_entries +1列）
  - `electron-main/main.ts`（蒸馏 IPC 重构：distill:run 支持 mode 参数；character:distill 标记废弃；新增 deep:evaluate IPC；row↔card 映射扩展）
  - `electron-main/workers/DistillWorker.ts`（支持 3 种提取模式，明确定义三种返回类型接口）
  - `electron-main/workers/distill-worker-entry.ts`（根据 mode 选择解析逻辑：角色JSON数组 / 世界书JSON数组 / 风格JSON对象）
  - `electron-main/services/ContextWeaver.ts`（注入深度字段：三层人设、思想碎片、反应模式、结构化外貌）
  - `electron-main/services/StyleAnalyzer.ts`（使用 deep-style-extract Prompt 模板，扩展风格指纹提取至 8 个字段）
  - `electron-main/prompts/deep-character-extract.ts`、`deep-worldbuilding-extract.ts`、`deep-style-extract.ts`（新建 Prompt 模板）
  - `electron-main/preload.ts` + `preload.cjs`（暴露 deep:evaluate IPC）
  - `src/types/electron.d.ts`（新增 deep 命名空间类型）
  - `src/stores/character.ts`、`src/stores/worldbook.ts`、`src/stores/style.ts`（适配新字段）
  - `src/views/characters/DetailPanel.vue`、`FieldGroup.vue`（新增深度字段编辑区域）
  - `src/views/writer/DeepAnalysisPanel.vue`（深度分析面板，固定在写作编辑器工具栏）
  - `src/views/WriterView.vue`（工具栏新增深度分析入口）
  - `UI/mirror_golden_standard.json`（黄金标准 JSON，新建）
  - `UI/misty_mountain_golden_standard.json`（第二篇泛化测试黄金标准，新建，仅风格指纹+2-3角色简化版）
  - `scripts/evaluate_distillation.js`（评估脚本，新建）

## ADDED Requirements

### Requirement: 黄金标准 JSON 文件（《镜子》）
系统 SHALL 在 `UI/mirror_golden_standard.json` 中提供基于《镜子》全文制作的完整黄金标准，包含：
- **8 个深度角色卡**：白冰、首长、宋诚、陈继峰、吕文明（5核心）+ 罗罗、许雪萍、沉兵（3次要）
- **8 个深度世界观条目**：超弦计算机、蓝浪夜总会、镜像时代、1207号宇宙、单程递归、恒宇电解铝基地腐败案、超弦计算机机房、三万五千年后的文明终局
- **1 个深度风格指纹**：《镜子》风格指纹

所有字段必须符合本 spec 的字段定义，深度字段不得留空。

#### Scenario: 黄金标准字段完整性
- **WHEN** 加载 `mirror_golden_standard.json`
- **THEN** 每个角色卡必须包含全部 14 个字段（name, alias, corePersona, hiddenPersona, realPersona, dialogueExamples, narrativeStyle, appearanceJson, background, secrets, sceneSlices, ambiguities, thoughtFragment, reactionPattern）
- **AND** 每个世界书条目必须包含全部 7 个字段（title, content, triggers, atmosphere, function, metaphor, civilizationLogic 可选）
- **AND** 风格指纹必须包含全部 8 个字段（narrativeTemperature, sentenceRhythm, endingRule, dialogueStyle, blankRule, philosophyExposure, technicalMode, additionalConstraints）

#### Scenario: 角色覆盖完整性
- **WHEN** 检查黄金标准角色列表
- **THEN** 必须包含白冰、首长、宋诚、陈继峰、吕文明、罗罗、许雪萍、沉兵 8 个角色
- **AND** 5 个核心角色的深度字段（secrets/sceneSlices/ambiguities/thoughtFragment）必须完整填充
- **AND** 3 个次要角色允许简化（secrets/sceneSlices 至少 1 条，ambiguities/thoughtFragment 可为空字符串），但 name/corePersona/realPersona/dialogueExamples/background 必须填充

### Requirement: 泛化测试黄金标准（《迷雾山庄》）
系统 SHALL 在 `UI/misty_mountain_golden_standard.json` 中提供基于《迷雾山庄》的简化黄金标准，用于跨作品泛化测试。包含：
- 1 个深度风格指纹
- 2-3 个简化角色卡（仅核心字段：name/corePersona/realPersona/dialogueExamples/background）

#### Scenario: 泛化测试用途
- **WHEN** 评估脚本执行"跨作品泛化"阶段
- **THEN** 系统 SHALL 使用 `misty_mountain_golden_standard.json` 作为比对基线
- **AND** 泛化测试不要求字段完整率≥85%，仅生成报告供人工审查

### Requirement: 三个深度提取 System Prompt
系统 SHALL 定义三个独立的 System Prompt 模板，分别用于深度角色提取、深度世界观提取、深度风格提取。每个 Prompt 必须：
1. 嵌入对应字段定义作为格式说明（含类型、定义、强制要求）
2. 从黄金标准中选取最具代表性的一个示例作为 few-shot（角色：白冰；世界书：超弦计算机；风格：《镜子》风格指纹）
3. 强调所有字段必须填充，深度字段（secrets/sceneSlices/ambiguities/thoughtFragment 等）不可留空
4. 要求推测性字段（秘密、隐喻、隐藏人设）合理且深刻
5. 明确输出格式为 JSON 数组（角色/世界书）或 JSON 对象（风格）

#### Scenario: 角色 Prompt few-shot 示例
- **WHEN** 使用 `deep-character-extract` Prompt 调用 LLM
- **THEN** Prompt 中必须包含白冰完整角色卡 JSON 作为 few-shot 示例
- **AND** LLM 返回的每个角色必须包含全部 14 个字段

#### Scenario: 世界书 Prompt few-shot 示例
- **WHEN** 使用 `deep-worldbuilding-extract` Prompt 调用 LLM
- **THEN** Prompt 中必须包含超弦计算机完整条目 JSON 作为 few-shot 示例
- **AND** LLM 返回的每个条目必须包含全部 7 个字段

#### Scenario: 风格 Prompt few-shot 示例
- **WHEN** 使用 `deep-style-extract` Prompt 调用 LLM
- **THEN** Prompt 中必须包含《镜子》风格指纹完整 JSON 作为 few-shot 示例
- **AND** LLM 返回的风格指纹必须包含全部 8 个字段

### Requirement: 深度角色卡字段扩展
系统 SHALL 在 `CharacterCard` 接口中新增以下顶级字段（存储在 `characters` 表专用列中）：
- `alias: string` — 别称/昵称/头衔
- `corePersona: string` — 核心人设（含内在矛盾，≥30字符）
- `hiddenPersona: string` — 隐藏人设（≥20字符）
- `realPersona: string` — 真实人设（≥50字符）
- `thoughtFragment: string` — 思想碎片（≥30字符）
- `reactionPattern: string` — 反应模式（≥20字符）
- `appearanceJson: AppearanceDetail` — 结构化外貌对象（含 age/face/hair/clothing/shoes/accessories/posture 7个子字段）

#### Scenario: 外貌字段结构化
- **WHEN** 读取角色的 `appearance_json` 列且非 NULL
- **THEN** 系统 SHALL 解析为 `AppearanceDetail` 对象，包含 age, face, hair, clothing, shoes, accessories, posture 7 个字符串子字段

#### Scenario: 旧外貌数据兼容（不自动迁移）
- **WHEN** 读取角色的 `appearance_json` 列为 NULL（旧角色卡）
- **THEN** 系统 SHALL 返回 `appearanceJson: undefined`
- **AND** UI SHALL 显示 fieldGroup 中 fieldKey='appearance' 的 content 字符串（只读提示："旧格式外貌数据，编辑后将升级为结构化格式"）
- **AND** 用户编辑外貌并保存后，系统 SHALL 将新内容写入 `appearance_json` 列（结构化对象），旧 fieldGroup appearance 内容保留但不再用于注入

#### Scenario: 旧数据不报错
- **WHEN** 数据库中新增列为 NULL（旧角色卡）
- **THEN** 系统 SHALL 返回空字符串（字符串字段）或 undefined（appearanceJson），不报错

### Requirement: 深度风格指纹字段扩展
系统 SHALL 在 `StyleFingerprint` 接口中新增 3 个字段：
- `narrativeTemperature: number` — 叙事温度（0-10）
- `technicalMode: boolean` — 技术模式
- `additionalConstraints: string[]` — 附加约束（≥2条）

**存储说明**：风格指纹存储在 `style_roles.style_fingerprint_json` 现有 JSON 列中（005迁移已添加该列），无需新增数据库列。新增的 3 个字段直接序列化到 JSON 字符串中。

#### Scenario: 风格指纹存储
- **WHEN** 保存风格卡
- **THEN** `style_fingerprint_json` 列 SHALL 存储包含全部 8 个字段的 JSON 字符串
- **AND** 旧的 5 字段风格指纹 SHALL 自动兼容（读取时缺失的 3 字段填充默认值：narrativeTemperature=5, technicalMode=false, additionalConstraints=[]）

### Requirement: 深度世界观条目字段扩展
系统 SHALL 在 `WorldbookEntry` 接口中新增可选字段 `civilizationLogic: string`（文明逻辑）。

#### Scenario: 文明逻辑字段
- **WHEN** 世界书条目涉及非现实文明或异质文化
- **THEN** `civilization_logic` 列 SHALL 存储该文明独特的内在逻辑
- **AND** 现实世界设定（如蓝浪夜总会）该字段可为空

### Requirement: 数据库迁移 006
系统 SHALL 新增迁移文件 `006_add_deep_asset_fields.sql`，使用 ALTER TABLE 添加：
- `characters` 表：`alias TEXT`、`core_persona TEXT`、`hidden_persona TEXT`、`real_persona TEXT`、`thought_fragment TEXT`、`reaction_pattern TEXT`、`appearance_json TEXT`
- `worldbook_entries` 表：`civilization_logic TEXT`

**注意**：`style_roles` 表无需修改，复用 005 迁移已添加的 `style_fingerprint_json` 列。

#### Scenario: 迁移幂等性
- **WHEN** 迁移已执行过
- **THEN** 系统 SHALL 跳过重复执行，不报错

### Requirement: DistillWorker 多模式支持
系统 SHALL 重构 `DistillWorker` 和 `distill-worker-entry.ts`，支持 3 种提取模式。**必须明确定义三种返回类型的 TypeScript 接口**，避免类型混乱：
- `mode: 'character'` — 使用 `deep-character-extract` Prompt，解析返回 `CharacterCard[]`（角色卡 JSON 数组）
- `mode: 'worldbuilding'` — 使用 `deep-worldbuilding-extract` Prompt，解析返回 `WorldbookEntry[]`（世界书条目 JSON 数组）
- `mode: 'style'` — 使用 `deep-style-extract` Prompt，解析返回 `StyleFingerprint`（单个风格指纹 JSON 对象）

#### Scenario: 三种返回类型接口定义
- **WHEN** 定义 DistillResponse
- **THEN** SHALL 使用联合类型：`type DistillResult = CharacterCard[] | WorldbookEntry[] | StyleFingerprint`
- **AND** DistillResponse 接口为 `{ success: boolean; mode: DistillMode; result?: DistillResult; error?: string }`
- **AND** IPC handler 中使用类型守卫（`Array.isArray(result)` 区分数组与对象，`mode` 字段区分角色与世界书）

#### Scenario: 模式参数传递
- **WHEN** 调用 `distill:run` IPC
- **THEN** IPC SHALL 接受可选的 `mode` 参数（默认 `'character'`），将 mode 和对应的 systemPrompt 传递给 DistillWorker

#### Scenario: 世界书模式解析
- **WHEN** mode='worldbuilding'
- **THEN** Worker SHALL 解析 LLM 返回为世界书条目数组，每条含 title/content/triggers/atmosphere/function/metaphor/civilizationLogic

#### Scenario: 风格模式解析
- **WHEN** mode='style'
- **THEN** Worker SHALL 解析 LLM 返回为单个风格指纹对象，含全部 8 个字段

### Requirement: 自动比对评估脚本
系统 SHALL 在 `scripts/evaluate_distillation.js` 中提供自动评估脚本，执行以下操作：
1. 调用深度分析《镜子》全文，得到输出 JSON（角色+世界书+风格）
2. 加载 `mirror_golden_standard.json`
3. 逐字段比对，计算：
   - **字段完整率**：非空有效字段数 / 黄金标准总字段数
   - **语义相似度**：对核心文本字段（realPersona, thoughtFragment, corePersona 等）使用**分词后关键词重叠率**（中文分词使用简单字符级 2-gram 或 jieba，计算 Jaccard 系数），避免词重叠率对中文的高估问题
   - **深度达标率**：检查 secrets/sceneSlices/ambiguities 等数组字段非空且元素内容长度>10字符
4. 输出差异报告（缺失字段、空洞字段、相似度低于阈值的字段）
5. **自动修改 Prompt 规则简化**（仅做简单追加，不做复杂操作）：
   - 缺失字段→在对应 Prompt 末尾追加："重要：你必须为每个角色生成 {缺失字段名} 字段，参考示例中的该字段。"
   - 空洞字段（内容长度<10字符）→追加："{字段名} 必须至少 {N} 字符，包含具体细节而非笼统描述。"
   - **不调整 few-shot 示例选择**（避免复杂度，示例固定为白冰/超弦计算机/《镜子》风格）
6. 重新运行分析，迭代至多 5 轮
7. **停止条件（覆盖全部8个角色）**：5个核心角色（白冰、首长、宋诚、陈继峰、吕文明）字段完整率≥85% 且深度达标率≥80%；3个次要角色字段完整率≥60%
8. 将最终优化的 Prompt 固化为默认蒸馏 Prompt
9. **泛化测试阶段**：达标后，对《迷雾山庄》运行深度分析，生成泛化报告（不要求达标，仅供人工审查）

#### Scenario: 评估达标
- **WHEN** 5 个核心角色字段完整率≥85% 且深度达标率≥80%，且 3 个次要角色字段完整率≥60%
- **THEN** 脚本 SHALL 输出"达标"报告，保存最终 Prompt，执行泛化测试，退出码 0

#### Scenario: 评估未达标但已达 5 轮
- **WHEN** 迭代 5 轮后仍未达标
- **THEN** 脚本 SHALL 输出"未达标"报告（含最后一轮差异），保存当前最优 Prompt，退出码 1

#### Scenario: 语义相似度计算方法
- **WHEN** 计算两个中文文本字段的语义相似度
- **THEN** 系统 SHALL 使用字符级 2-gram 集合的 Jaccard 系数：`|A ∩ B| / |A ∪ B|`，其中 A/B 为两文本的 2-gram 集合
- **AND** 相似度<0.3 的字段标记为"低相似度"写入差异报告

### Requirement: deep:evaluate IPC
系统 SHALL 新增 `deep:evaluate` IPC，接收可选的 `maxRounds` 参数（默认5），执行自动比对评估脚本的核心逻辑，返回评估报告。

#### Scenario: 前端触发评估
- **WHEN** 前端调用 `window.silly.deep.evaluate(5)`
- **THEN** 系统 SHALL 执行评估流程，通过两个独立事件推送进度：
  - `deep:distill-progress`：蒸馏进度（当前分段/总分段）
  - `deep:evaluate-progress`：评估进度（当前轮次/总轮次/当前指标）
- **AND** 完成后返回 `{ success, report, finalPrompt, rounds, passed }`

### Requirement: 深度分析前端面板（固定位置）
系统 SHALL 在**写作编辑器工具栏**中新增"深度分析"入口，打开 `DeepAnalysisPanel.vue` 面板，提供：
1. 分析范围选择：全文 / 当前选中文本
2. 提取模式选择：角色 / 世界书 / 风格 / 全部
3. **进度展示分两个维度**（不混排）：
   - 蒸馏进度条：当前分段/总分段
   - 评估进度条（仅评估模式）：当前轮次/总轮次 + 当前指标数值
4. 结果预览：角色卡列表（含 name+corePersona 摘要）、世界书条目列表（含 title+atmosphere 摘要）、风格指纹（8字段）
5. 批量导入：一键将提取结果导入到当前项目的角色库/世界书/风格卡
6. 评估触发：调用 `deep:evaluate`，展示评估报告与迭代进度

#### Scenario: 全文深度分析
- **WHEN** 用户在写作编辑器工具栏点击"深度分析"，选择"全文"+"全部"模式并点击"开始深度分析"
- **THEN** 系统 SHALL 依次执行角色/世界书/风格提取，展示蒸馏进度，完成后展示结果预览
- **AND** 每个提取结果 SHALL 可单独导入或批量导入

#### Scenario: 评估结果展示
- **WHEN** 评估完成
- **THEN** 面板 SHALL 展示每个角色的字段完整率、深度达标率、差异摘要（区分核心角色与次要角色）
- **AND** 提供查看完整差异报告的入口

## MODIFIED Requirements

### Requirement: distill:run IPC（升级为深度分析唯一入口）
`distill:run` IPC SHALL 升级为"深度分析"的唯一入口，替代旧蒸馏逻辑。第二参数改为 `options?: { mode?: 'character'|'worldbuilding'|'style', selectedModel?: string }`，根据 mode 选择对应的深度 System Prompt。当 mode 未指定时默认为 'character'。**不再保留旧蒸馏 Prompt**，所有蒸馏均使用深度 Prompt。

### Requirement: character:distill IPC（废弃）
`character:distill` IPC SHALL 标记为废弃。调用时内部转发到 `distill:run`（mode='character'），并在日志中打印 deprecation 警告："character:distill 已废弃，请使用 distill:run"。保留接口仅为向后兼容，不在新代码中调用。

### Requirement: ContextWeaver 角色卡注入
ContextWeaver 在构建角色卡 system 消息时 SHALL 优先注入深度字段：
1. 若 `corePersona` 存在，替代旧的 coreSetting fieldGroup 作为角色核心描述
2. 若 `appearanceJson` 存在，展开为结构化外貌描写（"年龄：{age}；面容：{face}；发型：{hair}；衣着：{clothing}；鞋子：{shoes}；随身物品：{accessories}；体态：{posture}"）；若 `appearanceJson` 为 undefined 但 fieldGroup appearance 存在，使用旧字符串
3. 若 `thoughtFragment` 存在，作为"思想碎片：{value}"单独一行注入
4. 若 `reactionPattern` 存在，作为"反应模式：{value}"注入
5. `secrets`/`sceneSlices`/`ambiguities` 按现有逻辑（deep-style-engine spec）注入

### Requirement: StyleAnalyzer 风格指纹提取（使用 deep-style-extract Prompt）
`StyleAnalyzer.analyze` SHALL 内部使用 `deep-style-extract` Prompt 模板（从 `electron-main/prompts/deep-style-extract.ts` 导入），扩展返回的 `StyleFingerprint` 至 8 个字段。`StyleAnalyzer` 是服务层，`deep-style-extract` 是 Prompt 模板，两者是调用关系，不是独立模块。

### Requirement: 角色卡编辑面板
角色工坊编辑面板 SHALL 新增以下深度字段编辑区域：
- `alias`：单行文本输入
- `corePersona`/`hiddenPersona`/`realPersona`：三个 textarea，带字符计数
- `thoughtFragment`：textarea，带字符计数
- `reactionPattern`：textarea
- `appearanceJson`：结构化表单（7个子字段各一个输入框）；若旧数据 `appearanceJson` 为 undefined，显示旧 fieldGroup appearance 字符串为只读提示，用户点击"升级为结构化"按钮后转为可编辑表单
- 现有 `secrets`/`sceneSlices`/`ambiguities` 编辑区域保持不变

### Requirement: 世界书编辑面板
世界书条目编辑面板 SHALL 新增 `civilizationLogic` textarea 输入区域（标注"可选，仅异质文明设定填写"）。

## REMOVED Requirements

### Requirement: 旧蒸馏 Prompt（简单角色提取）
**Reason**: 深度分析升级后，旧蒸馏 Prompt 产出的表层角色信息无法满足创作需求，深度 Prompt 已包含所有旧字段并扩展。
**Migration**: `distill:run` 默认 mode='character' 时使用 `deep-character-extract` Prompt，旧 Prompt 文件可保留但不再被引用。
