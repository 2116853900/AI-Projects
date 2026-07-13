# Tasks

## 功能二：深度分析字数限制修改（独立，可先行并行）

- [x] Task 1: 修改 deep-character-extract.ts 字数限制规则
  - [x] SubTask 1.1: 审查现有字数相关表述，保留所有"≥XX字符""至少X组"下限
  - [x] SubTask 1.2: 删除任何隐含上限暗示（如"建议不超过""控制在XX以内"等表述）
  - [x] SubTask 1.3: 在强制要求清单（line 205-222）之后追加全局【分析深度要求】指令块（使用 spec 中规定的固定文本）
  - [x] SubTask 1.4: 对话示例字段（line 22, 214）保留"至少3组"下限，增加"如果角色在原文中有更多有代表性的对话，可以提取更多组，上限不设"说明
  - [x] SubTask 1.5: 验证重试机制（若存在）追加"可以写得更长，直到分析透彻为止"

- [x] Task 2: 修改 deep-worldbuilding-extract.ts 字数限制规则
  - [x] SubTask 2.1: 保留所有下限（triggers 至少3个等）
  - [x] SubTask 2.2: 删除隐含上限暗示
  - [x] SubTask 2.3: 在强制要求清单（line 101-114）之后追加全局【分析深度要求】指令块
  - [x] SubTask 2.4: 触发词字段（line 111）保留"至少3个"下限，增加"如果条目涉及的概念有更多变体或别名，可以列出更多触发词，上限不设"说明

- [x] Task 3: 修改 deep-style-extract.ts 字数限制规则
  - [x] SubTask 3.1: 保留所有下限（additionalConstraints 至少2条、主题词至少2个等）
  - [x] SubTask 3.2: 检查并删除隐含上限暗示（如 line 44"段落平均字数范围，如'80-150字/段'"属风格描述示例非限制，需确认保留；line 236"单句对白通常简短（不超过50字）"属风格特征描述非提取限制，需确认保留）
  - [x] SubTask 3.3: 在强制要求清单（line 338-354）之后追加全局【分析深度要求】指令块
  - [x] SubTask 3.4: 附加约束字段（line 347）保留"至少2条"下限，增加"如果作品有更多独特的创作规则，可以列出更多条，上限不设"说明

## 功能三：指令优先级裁决框架（核心重构）

- [x] Task 4: 在 ContextWeaver.ts 新增裁决框架声明文本常量
  - [x] SubTask 4.1: 定义 ARBITRATION_FRAMEWORK_PREAMBLE 常量（开头到 L1 说明，含"包含：叙事约束指纹、用户自定义系统前缀"）
  - [x] SubTask 4.2: 定义 ARBITRATION_FRAMEWORK_L2_HEADER 常量（L2 说明段落）
  - [x] SubTask 4.3: 定义 ARBITRATION_FRAMEWORK_L3_HEADER 常量（L3 说明段落）
  - [x] SubTask 4.4: 定义 ARBITRATION_FRAMEWORK_L4_EPILOGUE 常量（L4 说明 + 最高原则）
  - [x] SubTask 4.5: 定义全局【分析深度要求】常量（功能二共用，或各 Prompt 独立定义）

- [x] Task 5: 在 ContextWeaver.ts 新增各层级指令块构建函数
  - [x] SubTask 5.1: 新增 buildL1Block(styleRole) 函数 — 构建叙事约束指纹五字段段落（复用/调整现有 buildNarrativeConstraintSection 逻辑，改为裁决框架内嵌格式：每字段以字段名为小标题后跟字段值，值"不适用"原样注入，整体为空则返回"本层级无指令"）
  - [x] SubTask 5.2: 新增 buildL2Block(activeCharacters, worldbookEntries, scene) 函数 — 构建角色卡信息（姓名/别名/核心人设/隐藏人设/真实人设/对话示例/思想碎片/反应模式/情境切片/叙事风格备注）+ system 位置世界书条目（标题/内容/层级标记）。复用现有 buildCharacterInfo 和世界书注入逻辑，调整为裁决框架内嵌格式
  - [x] SubTask 5.3: 新增 buildL3Block(styleRole) 函数 — 构建技术性风格指纹八字段 + 结构性子风格八字段 + 作者思想指纹四字段段落（复用/调整现有 buildStructuralStyleSection、buildAuthorFingerprintSection、技术性风格指纹注入逻辑，改为裁决框架内嵌格式：每字段以字段名为小标题后跟字段值）
  - [x] SubTask 5.4: 新增 shouldInjectArbitrationFramework(input) 判断函数 — 检查触发条件（叙事约束存在/风格指纹存在/角色卡存在/世界书命中/customSystemPrefix 存在）

- [x] Task 6: 迁移 customSystemPrefix 从 LLMService.ts 到 ContextWeaver.ts
  - [x] SubTask 6.1: 在 ContextWeaver.ts 顶部导入 getConfigStore（参考 LLMService.ts 的导入方式）
  - [x] SubTask 6.2: 在 weaveContext 函数中读取 customPrefixEnabled 和 customSystemPrefix，在风格角色描述之后注入
  - [x] SubTask 6.3: 在 LLMService.ts 删除 line 103-109 的 customSystemPrefix 注入逻辑（保留 logger 导入等其他逻辑）
  - [x] SubTask 6.4: 验证 LLMService.ts 其他调用路径（callLocalAPI/callAnthropicAPI/callAPIStream/callAPISync）不受影响

- [x] Task 7: 重构 weaveContext 注入顺序，实现裁决框架包裹的层级注入
  - [x] SubTask 7.1: 保留现有 step 1-3（GLOBAL_DIRECTIVE → L1去AI指令 → 风格角色描述）
  - [x] SubTask 7.2: 新增 step 4 — customSystemPrefix 注入（迁移自 LLMService）
  - [x] SubTask 7.3: 新增 step 5-11 — 当 shouldInjectArbitrationFramework 返回 true 时，按顺序注入：ARBITRATION_FRAMEWORK_PREAMBLE → buildL1Block → ARBITRATION_FRAMEWORK_L2_HEADER → buildL2Block → ARBITRATION_FRAMEWORK_L3_HEADER → buildL3Block → ARBITRATION_FRAMEWORK_L4_EPILOGUE
  - [x] SubTask 7.4: 当 shouldInjectArbitrationFramework 返回 false 时，跳过裁决框架，但仍按 L1→L2→L3 顺序注入各层级指令块（无层级标题包裹）— 或按 spec 设计，条件全不满足时各层级均为空，实际只保留 GLOBAL_DIRECTIVE + L1去AI指令 + 风格角色描述
  - [x] SubTask 7.5: 删除旧的 step 4-9（技术性风格指纹 → 结构性子风格 → 作者思想指纹 → 叙事约束指纹 → system世界书 → 角色卡），其内容由新的 buildL1/L2/L3Block 函数替代
  - [x] SubTask 7.6: 保留 user 消息构建逻辑（场景状态 + author_note 世界书 + P2关系 + 裁决提示 + userInput）不变

## 功能一：理念传递指导层（依赖功能三完成）

- [x] Task 8: 在 ContextWeaver.ts 新增理念传递指导层构建函数和注入
  - [x] SubTask 8.1: 新增 buildGuidanceLayer(styleRole) 函数 — 当作者思想指纹至少一个字段非空时，构建【理念传递指导】段落（固定指导文本 + 动态注入核心母题/叙事站立位置/对真相的态度）；为空时返回空字符串
  - [x] SubTask 8.2: 固定指导文本使用 spec 中规定的模板（核心理念说明 + 三条任务指令 + 判断标准）
  - [x] SubTask 8.3: 动态注入部分从作者思想指纹提取：核心母题（主题词/角色困境/核心冲突/结局模式）+ 叙事站立位置（距离/情感态度/叙述声音）+ 对真相的态度（是否相信绝对真相/真相本质/角色认知模式）
  - [x] SubTask 8.4: 在 weaveContext 中，裁决框架 L4 说明 + 最高原则之后、user 消息之前，注入 buildGuidanceLayer 返回内容（非空时）

## 修复（验证中发现的问题）

- [x] Task 11: 修复 buildCharacterInfo 缺失字段
  - [x] SubTask 11.1: 在 buildCharacterInfo 函数中添加 alias（别名）字段注入
  - [x] SubTask 11.2: 在 buildCharacterInfo 函数中添加 hiddenPersona（隐藏人设）字段注入
  - [x] SubTask 11.3: 在 buildCharacterInfo 函数中添加 realPersona（真实人设）字段注入

- [x] Task 12: 修复 buildL3Block 字段格式不一致
  - [x] SubTask 12.1: 重构 buildStructuralStyleSection 使用字段名小标题格式（每个字段以字段名为标题，后跟子字段值）
  - [x] SubTask 12.2: 重构 buildAuthorFingerprintSection 使用字段名小标题格式

## 验证

- [x] Task 9: 类型检查与构建验证
  - [x] SubTask 9.1: 运行 vue-tsc 零错误
  - [x] SubTask 9.2: 运行 vite build 成功
  - [x] SubTask 9.3: 运行 vitest 全部通过（59/59）
  - [x] SubTask 9.4: check-preload-sync 通过

- [x] Task 10: 功能验证（代码审查方式）
  - [x] SubTask 10.1: 验证功能三 — 代码审查确认裁决框架声明文本常量存在，三层指令块按顺序正确填充
  - [x] SubTask 10.2: 验证功能三 — shouldInjectArbitrationFramework 五个触发条件正确，全不满足时返回 false
  - [x] SubTask 10.3: 验证功能一 — buildGuidanceLayer 在 L3 之后、user 消息之前注入
  - [x] SubTask 10.4: 验证功能二 — 三个 deep-extract Prompt 文件字数下限保留、无上限暗示、包含【分析深度要求】指令
  - [x] SubTask 10.5: 验证 customSystemPrefix 迁移 — LLMService.ts 已删除注入逻辑，ContextWeaver.ts 中正确注入且有 try-catch 防御

# Task Dependencies

- Task 1, 2, 3（功能二）独立，可与 Task 4-8 并行
- Task 4（裁决框架常量）→ Task 5（构建函数）→ Task 7（重构注入顺序）存在顺序依赖
- Task 6（customSystemPrefix 迁移）独立于 Task 4-5，但需在 Task 7 之前完成（Task 7 的 step 4 依赖 Task 6）
- Task 8（理念传递指导）依赖 Task 7（注入顺序重构完成）
- Task 9, 10（验证）依赖所有实现任务完成
