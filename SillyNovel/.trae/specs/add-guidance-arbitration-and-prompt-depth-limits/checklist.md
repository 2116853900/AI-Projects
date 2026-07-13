# Checklist

## 功能一：理念传递指导层

- [x] buildGuidanceLayer 函数存在于 ContextWeaver.ts
- [x] buildGuidanceLayer 当作者思想指纹为空或全字段空时返回空字符串
- [x] buildGuidanceLayer 当作者思想指纹至少一字段非空时返回【理念传递指导】段落
- [x] 注入内容包含标题【理念传递指导】
- [x] 注入内容包含核心理念说明段落（"你正在续写的作品，承载着原作者的核心理念..."）
- [x] 注入内容包含动态注入的核心设定（核心母题/叙事站立位置/对真相的态度）
- [x] 注入内容包含三条任务指令（识别理念/深化理念/传递浪漫）
- [x] 注入内容包含判断标准段落（"如果读者读完续写后..."）
- [x] 理念传递指导层注入位置在 L3 指令块之后、user 消息之前
- [x] 理念传递指导层在裁决框架 L4 说明 + 最高原则之后

## 功能二：深度分析字数限制修改

### deep-character-extract.ts
- [x] 所有"≥XX字符"下限保留（corePersona ≥30, hiddenPersona ≥20, realPersona ≥50, thoughtFragment ≥30, reactionPattern ≥20）
- [x] dialogueExamples 保留"至少3组"下限
- [x] dialogueExamples 增加"上限不设"说明
- [x] 无"建议不超过""控制在XX以内"等上限暗示表述
- [x] 在强制要求清单后追加【分析深度要求】全局指令
- [x] 【分析深度要求】指令包含角色卡/世界书/风格指纹三种判断标准
- [x] 【分析深度要求】指令明确"字段没有字数上限"
- [x] 【分析深度要求】指令明确"以分析完整透彻为唯一停止标准"

### deep-worldbuilding-extract.ts
- [x] 所有下限保留（triggers 至少3个等）
- [x] triggers 保留"至少3个"下限
- [x] triggers 增加"上限不设"说明
- [x] 无上限暗示表述
- [x] 追加【分析深度要求】全局指令

### deep-style-extract.ts
- [x] 所有下限保留（additionalConstraints 至少2条、主题词至少2个等）
- [x] additionalConstraints 保留"至少2条"下限
- [x] additionalConstraints 增加"上限不设"说明
- [x] line 44"段落平均字数范围，如'80-150字/段'"确认为风格描述示例（非提取限制），保留不动
- [x] line 236"单句对白通常简短（不超过50字）"确认为风格特征描述（非提取限制），保留不动
- [x] 追加【分析深度要求】全局指令

## 功能三：指令优先级裁决框架

### 裁决框架声明文本
- [x] ARBITRATION_FRAMEWORK_PREAMBLE 常量存在，内容为固定模板（开头到 L1 说明）
- [x] ARBITRATION_FRAMEWORK_L2_HEADER 常量存在（L2 说明段落）
- [x] ARBITRATION_FRAMEWORK_L3_HEADER 常量存在（L3 说明段落）
- [x] ARBITRATION_FRAMEWORK_L4_EPILOGUE 常量存在（L4 说明 + 最高原则）
- [x] 声明文本包含"裁决触发条件"说明
- [x] 声明文本包含"被覆盖规则的处理"说明
- [x] L1 说明包含"叙事约束指纹、用户自定义系统前缀"
- [x] L2 说明包含"角色卡、世界书条目"及角色卡叙事风格备注/情境切片的特殊说明
- [x] L3 说明包含"技术性风格指纹、结构性子风格、作者思想指纹"及禁止性规则优先说明
- [x] L4 说明包含"默认生成规则"
- [x] 声明文本包含"最高原则"（不确定时选择不写，但不在每次描写前自我审查）
- [x] 声明文本不预设任何具体规则值

### 各层级指令块构建函数
- [x] buildL1Block 函数存在，构建叙事约束指纹五字段（每字段以字段名为小标题后跟字段值）
- [x] buildL1Block 叙事约束为空时返回"本层级无指令"
- [x] buildL1Block 值"不适用"原样注入
- [x] buildL2Block 函数存在，构建角色卡信息（含姓名/别名/核心人设/隐藏人设/真实人设/对话示例/思想碎片/反应模式/情境切片/叙事风格备注）
- [x] buildL2Block 构建 system 位置世界书条目（标题/内容/层级标记）
- [x] buildL2Block 无激活角色卡或无世界书命中时相应部分标注"本层级无指令"
- [x] buildL3Block 函数存在，构建技术性风格指纹八字段 + 结构性子风格八字段 + 作者思想指纹四字段
- [x] buildL3Block 每字段以字段名为小标题后跟字段值
- [x] buildL3Block 风格卡未配置指纹时标注"本层级无指令"
- [x] shouldInjectArbitrationFramework 函数存在，检查五个触发条件

### customSystemPrefix 迁移
- [x] ContextWeaver.ts 导入 getConfigStore
- [x] weaveContext 中读取 customPrefixEnabled 和 customSystemPrefix
- [x] customSystemPrefix 在风格角色描述之后、裁决框架声明文本之前注入
- [x] customSystemPrefix 仅当 prefixEnabled && prefixText 非空时注入
- [x] customSystemPrefix 有 try-catch 防御性处理（测试环境 ConfigStore 未初始化时降级）
- [x] LLMService.ts line 103-109 的 customSystemPrefix 注入逻辑已删除
- [x] LLMService.ts 其他调用路径不受影响

### weaveContext 注入顺序重构
- [x] step 1: GLOBAL_DIRECTIVE 保留
- [x] step 2: L1去AI指令（L1_DIRECTIVES[safeAiLevel]）保留
- [x] step 3: 风格角色描述（styleRole.description）保留
- [x] step 4: customSystemPrefix 新增注入
- [x] step 5-11: 裁决框架包裹的 L1→L2→L3 注入（条件触发）
- [x] step 12: 理念传递指导层注入（条件触发）
- [x] step 13: user 消息构建保留（场景状态 + author_note 世界书 + P2关系 + 裁决提示 + userInput）
- [x] 旧的 step 4-9（技术性风格指纹 → 结构性子风格 → 作者思想指纹 → 叙事约束指纹 → system世界书 → 角色卡）已删除/替代
- [x] author_note 位置世界书仍保留在 user 消息中
- [x] P2 关系网络仍保留在 user 消息中
- [x] 三层裁决链提示（generateArbitrationHints）仍保留在 user 消息中
- [x] Token 估算与截断逻辑不受影响

### 触发条件验证
- [x] 叙事约束指纹存在（至少一字段非"不适用"/空）时注入裁决框架
- [x] 技术/结构/作者思想指纹存在（至少一字段非空）时注入裁决框架
- [x] 存在激活角色卡时注入裁决框架
- [x] 命中世界书条目时注入裁决框架
- [x] customSystemPrefix 存在且启用时注入裁决框架
- [x] 以上条件全不满足时不注入裁决框架

## 类型与构建验证

- [x] vue-tsc 零错误
- [x] vite build 成功
- [x] vitest 全部通过（59/59）
- [x] check-preload-sync 通过

## 回归验证（代码审查方式）

- [x] 续写流程（continueWriting）正常工作，system 消息包含裁决框架（代码审查：weaveContext 注入顺序正确）
- [x] 剧场模式（theater.send）正常工作，system 消息包含裁决框架（代码审查：同走 ContextWeaver）
- [x] 仿写（polishText）正常工作，不再注入 customSystemPrefix（代码审查：LLMService 已删除注入逻辑）
- [x] 分支生成（generateBranches）正常工作（代码审查：无相关改动）
- [x] 格式化（formatText）正常工作（代码审查：无相关改动）
- [x] 深度分析提取（distill:run）正常工作，Prompt 包含【分析深度要求】（代码审查：三个 Prompt 文件已追加）
- [x] 空项目/空角色卡时不崩溃（代码审查：try-catch 防御 + shouldInjectArbitrationFramework 条件判断）
- [x] 无风格指纹的风格卡不注入裁决框架（代码审查：shouldInjectArbitrationFramework 返回 false）
- [x] Token 截断逻辑正常工作（代码审查：截断逻辑未改动，59/59 测试通过）

## project_memory 硬约束合规

- [x] ContextWeaver 处理顺序：system (全局指令→裁决框架→L1→L2→L3→理念传递指导) → user (场景→author_note 世界书→历史→用户输入)
- [x] 所有 LLM 请求仍由主进程代理
- [x] 所有 IPC handler 含 try-catch 和日志（本次改动未新增 IPC handler）
- [x] 错误显示中文提示
- [x] Worker 文件不含 Electron/DB/Logger 导入（本次改动未涉及 Worker 文件）
- [x] ContextWeaverOutput 返回 { messages, triggeredEntries, estimatedTokens }
- [x] totalTokens > 32000 截断保留最新 10 轮
- [x] {{char:XX}} 占位符替换使用 regex /\{\{char:(.+?)\}\}/g
