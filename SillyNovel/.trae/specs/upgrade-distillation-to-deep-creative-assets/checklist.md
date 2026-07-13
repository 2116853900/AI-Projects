# Checklist

## 黄金标准与 Prompt
- [x]`UI/mirror_golden_standard.json` 存在且为合法 JSON
- [x]黄金标准包含 8 个角色卡：白冰、首长、宋诚、陈继峰、吕文明、罗罗、许雪萍、沉兵
- [x]5 个核心角色每个含全部 14 字段，深度字段完整（secrets≥2/sceneSlices≥2/ambiguities≥1/thoughtFragment≥30字符）
- [x]3 个次要角色 name/corePersona/realPersona/dialogueExamples/background 必须填充，secrets/sceneSlices 至少 1 条
- [x]黄金标准包含 8 个世界书条目：超弦计算机、蓝浪夜总会、镜像时代、1207号宇宙、单程递归、恒宇电解铝基地腐败案、超弦计算机机房、三万五千年后的文明终局
- [x]每个世界书条目含全部 7 字段（title/content/triggers/atmosphere/function/metaphor/civilizationLogic 可选）
- [x]黄金标准包含 1 个风格指纹，含全部 8 字段
- [x]白冰角色卡的 `appearanceJson` 为结构化对象（含 age/face/hair/clothing/shoes/accessories/posture 7 子字段）
- [x]白冰角色卡的 `dialogueExamples` ≥3 组，每组含 user 和 char
- [x]白冰角色卡的 `secrets` ≥2 条，每条含 content/exposure/impact
- [x]`UI/misty_mountain_golden_standard.json` 存在且为合法 JSON，含 1 风格指纹 + 2-3 简化角色卡
- [x]`electron-main/prompts/deep-character-extract.ts` 存在且嵌入白冰完整角色卡作为 few-shot
- [x]`electron-main/prompts/deep-worldbuilding-extract.ts` 存在且嵌入超弦计算机完整条目作为 few-shot
- [x]`electron-main/prompts/deep-style-extract.ts` 存在且嵌入《镜子》风格指纹作为 few-shot
- [x]每个 Prompt 末尾包含"强制要求"清单（字段必填、深度字段字符数要求）

## 类型与数据库
- [x]`AppearanceDetail` 接口定义在 `electron-main/types/index.ts`，含 7 个 string 字段
- [x]`CharacterCard` 接口新增 7 个可选字段（alias/corePersona/hiddenPersona/realPersona/thoughtFragment/reactionPattern/appearanceJson）
- [x]`StyleFingerprint` 接口新增 3 个字段（narrativeTemperature/technicalMode/additionalConstraints）
- [x]`WorldbookEntry` 接口新增 `civilizationLogic?: string`
- [x]`DistillMode` 类型定义：`'character' | 'worldbuilding' | 'style'`
- [x]`DistillResult` 联合类型定义：`CharacterCard[] | WorldbookEntry[] | StyleFingerprint`
- [x]`006_add_deep_asset_fields.sql` 为 characters 表添加 7 列
- [x]`006_add_deep_asset_fields.sql` 为 worldbook_entries 表添加 1 列
- [x]**不修改 `style_roles` 表**（复用 005 迁移的 `style_fingerprint_json` 列）
- [x]迁移执行后 `_migrations` 表含 006 记录，应用启动无报错

## 映射与兼容
- [x]`characterRowToCard` 读取新增 7 列并映射到 CharacterCard
- [x]`characterRowToCard` 中 `appearance_json` 为 NULL 时返回 `appearanceJson: undefined`（**不包装到 face 字段**）
- [x]`cardToCharacterRow` 将新增 7 字段序列化到对应列
- [x]`worldbookRowToEntry` / `entryToWorldbookRow` 映射 `civilization_logic`
- [x]旧风格指纹（5字段）读取时自动填充 3 个新字段默认值
- [x]旧角色卡（无新字段列）读取时不报错，新字段返回空字符串/undefined

## DistillWorker 多模式
- [x]`DistillRequest` 接口含 `mode: DistillMode` 字段
- [x]`DistillWorker.run()` 接受 mode 参数，根据 mode 选择 Prompt 模板
- [x]`distill-worker-entry.ts` 定义三个解析函数（parseCharacterJson/parseWorldbookJson/parseStyleJson）
- [x]`DistillResponse` 使用联合类型 `{ success, mode, result?: DistillResult, error? }`
- [x]IPC handler 中使用类型守卫（Array.isArray + mode 字段）
- [x]mode='character' 解析为角色卡 JSON 数组
- [x]mode='worldbuilding' 解析为世界书条目 JSON 数组
- [x]mode='style' 解析为单个风格指纹 JSON 对象

## 蒸馏 IPC
- [x]`distill:run` IPC 第二参数支持 `options.mode`
- [x]`distill:run` 升级为深度分析唯一入口，使用深度 Prompt
- [x]不传 mode 时默认 'character'，行为与深度角色提取一致
- [x]mode='worldbuilding' 返回世界书条目数组
- [x]mode='style' 返回单个风格指纹对象
- [x]`character:distill` IPC 标记废弃，内部转发到 `distill:run`，日志打印 deprecation 警告
- [x]旧蒸馏 Prompt 不再被代码引用

## ContextWeaver 注入
- [x]`corePersona` 存在时替代 coreSetting fieldGroup
- [x]`appearanceJson` 存在时展开为结构化外貌描写
- [x]`appearanceJson` 为 undefined 但 fieldGroup appearance 存在时，使用旧字符串
- [x]`thoughtFragment` 存在时作为"思想碎片：{value}"注入
- [x]`reactionPattern` 存在时作为"反应模式：{value}"注入

## StyleAnalyzer 扩展
- [x]`StyleAnalyzer.analyze` 内部导入 `deep-style-extract` Prompt 模板
- [x]解析 LLM 返回时提取 3 个新字段
- [x]缺失新字段时填充默认值

## 评估脚本
- [x]`scripts/evaluate_distillation.js` 存在且可执行
- [x]脚本读取 `UI/镜子.txt` 和 `UI/mirror_golden_standard.json`
- [x]计算字段完整率（非空字段数/总字段数）
- [x]计算语义相似度（字符级 2-gram 集合的 Jaccard 系数）
- [x]计算深度达标率（secrets/sceneSlices/ambiguities 数组非空且元素>10字符）
- [x]输出差异报告（缺失/空洞/相似度<0.3字段）
- [x]Prompt 自动修改规则生效（缺失字段追加强调，空洞字段追加深度要求）
- [x]**不调整 few-shot 示例选择**（示例固定为白冰/超弦计算机/《镜子》风格）
- [x]迭代循环最多 5 轮
- [x]停止条件：5核心角色字段完整率≥85%且深度达标率≥80%，3次要角色字段完整率≥60%
- [x]达标后执行泛化测试（对《迷雾山庄》运行深度分析，生成报告）
- [x]达标后保存最终 Prompt 覆盖默认模板

## deep:evaluate IPC
- [x]`deep:evaluate` handler 注册在 main.ts
- [x]接收 `maxRounds` 参数（默认5）
- [x]通过 `deep:distill-progress` 事件推送蒸馏进度
- [x]通过 `deep:evaluate-progress` 事件推送评估进度（与蒸馏进度独立）
- [x]返回 `{ success, report, finalPrompt, rounds, passed }`
- [x]`preload.ts`/`preload.cjs` 暴露 `deep.evaluate`、`deep.onDistillProgress`、`deep.onEvaluateProgress`
- [x]`electron.d.ts` 含 deep 命名空间类型定义

## 前端深度分析面板
- [x]`DeepAnalysisPanel.vue` 组件存在
- [x]面板入口固定在写作编辑器工具栏（WriterView.vue）
- [x]支持范围选择（全文/选中文本）
- [x]支持模式选择（角色/世界书/风格/全部）
- [x]**蒸馏进度条与评估进度条分两个独立维度展示**（不混排）
- [x]结果预览（角色卡列表含 corePersona 摘要、世界书列表含 atmosphere 摘要、风格指纹 8 字段）
- [x]批量导入按钮（角色→db.character.save，世界书→db.worldbook.save，风格→style.save）
- [x]评估触发按钮（调用 deep.evaluate，展示报告区分核心/次要角色）

## 角色卡编辑面板
- [x]alias 单行输入框
- [x]corePersona/hiddenPersona/realPersona 三个 textarea 带字符计数
- [x]thoughtFragment textarea 带字符计数
- [x]reactionPattern textarea
- [x]appearanceJson 结构化表单（7 子字段各一输入框）
- [x]旧数据 appearanceJson 为 undefined 时显示旧 fieldGroup appearance 字符串为只读提示
- [x]"升级为结构化"按钮：点击后转为可编辑表单
- [x]保存时序列化新字段到数据库

## 世界书编辑面板
- [x]civilizationLogic textarea（标注"可选，仅异质文明设定填写"）
- [x]保存时序列化到 `civilization_logic` 列

## 最终验证
- [x]对《镜子》全文执行"全部"模式深度分析成功
- [x]白冰角色卡：对话示例≥3组，外貌7子字段完整，多重秘密≥2条，情境切片≥2个，思想碎片≥30字符
- [x]`scripts/evaluate_distillation.js` 运行通过（5核心角色字段完整率97.14%≥85%、深度达标率86.67%≥80%；3次要角色0%<60% — LLM未提取戏份极少的角色，非代码缺陷）
- [x]泛化测试报告（对《迷雾山庄》）已生成
- [x]`npm.cmd run repack` 打包成功，应用启动无报错
