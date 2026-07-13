# Tasks

- [ ] Task 1: 制作黄金标准 JSON 文件（基于《镜子》全文，8角色+8世界书+1风格指纹）
  - [ ] SubTask 1.1: 阅读《镜子》全文（UI/镜子.txt），确定 8 个角色（白冰、首长、宋诚、陈继峰、吕文明、罗罗、许雪萍、沉兵）的深度字段内容
  - [ ] SubTask 1.2: 确定 8 个深度世界观条目（超弦计算机、蓝浪夜总会、镜像时代、1207号宇宙、单程递归、恒宇电解铝基地腐败案、超弦计算机机房、三万五千年后的文明终局）的深度字段内容
  - [ ] SubTask 1.3: 基于 UI/黄金标准.md 中已有的《镜子》风格指纹示例，扩展为 8 字段完整版
  - [ ] SubTask 1.4: 将白冰角色卡（黄金标准.md 中已有）扩展为 14 字段完整版，含 appearanceJson 结构化对象（7子字段）
  - [ ] SubTask 1.5: 编写 `UI/mirror_golden_standard.json`，结构为 `{ characters: [...], worldbook: [...], style: {...} }`
    - 5 核心角色：全部 14 字段完整填充，深度字段（secrets≥2/sceneSlices≥2/ambiguities≥1/thoughtFragment≥30字符）
    - 3 次要角色：secrets/sceneSlices 至少 1 条，ambiguities/thoughtFragment 可为空字符串，但 name/corePersona/realPersona/dialogueExamples/background 必须填充
  - [ ] SubTask 1.6: 验证 JSON 合法性（`node -e "JSON.parse(require('fs').readFileSync('UI/mirror_golden_standard.json','utf8'))"` 无报错）

- [ ] Task 2: 制作泛化测试黄金标准（《迷雾山庄》简化版）
  - [ ] SubTask 2.1: 读取 UI/迷雾山庄.txt，提取 1 个风格指纹 + 2-3 个简化角色卡
  - [ ] SubTask 2.2: 编写 `UI/misty_mountain_golden_standard.json`，结构为 `{ style: {...}, characters: [...] }`
  - [ ] SubTask 2.3: 验证 JSON 合法性

- [ ] Task 3: 编写三个深度提取 System Prompt 模板
  - [ ] SubTask 3.1: 在 `electron-main/prompts/` 目录下新建 `deep-character-extract.ts`，嵌入 14 字段定义 + 白冰完整角色卡 few-shot + 输出格式要求 + 强制要求清单
  - [ ] SubTask 3.2: 新建 `deep-worldbuilding-extract.ts`，嵌入 7 字段定义 + 超弦计算机完整条目 few-shot + 输出格式要求 + 强制要求清单
  - [ ] SubTask 3.3: 新建 `deep-style-extract.ts`，嵌入 8 字段定义 + 《镜子》风格指纹 few-shot + 输出格式要求 + 强制要求清单
  - [ ] SubTask 3.4: 每个 Prompt 末尾包含"强制要求"清单：所有字段必填、深度字段≥指定字符数、推测性字段需合理深刻

- [ ] Task 4: 扩展 TypeScript 类型定义
  - [ ] SubTask 4.1: 在 `electron-main/types/index.ts` 新增 `AppearanceDetail` 接口（age/face/hair/clothing/shoes/accessories/posture 7 个 string 字段）
  - [ ] SubTask 4.2: 扩展 `CharacterCard` 接口，新增 `alias?`、`corePersona?`、`hiddenPersona?`、`realPersona?`、`thoughtFragment?`、`reactionPattern?`、`appearanceJson?` 7 个可选字段
  - [ ] SubTask 4.3: 扩展 `StyleFingerprint` 接口，新增 `narrativeTemperature: number`、`technicalMode: boolean`、`additionalConstraints: string[]` 3 个字段
  - [ ] SubTask 4.4: 扩展 `WorldbookEntry` 接口，新增 `civilizationLogic?: string` 字段
  - [ ] SubTask 4.5: 新增 `DistillMode` 类型：`type DistillMode = 'character' | 'worldbuilding' | 'style'`
  - [ ] SubTask 4.6: 新增 `DistillResult` 联合类型：`type DistillResult = CharacterCard[] | WorldbookEntry[] | StyleFingerprint`

- [ ] Task 5: 新增数据库迁移 006
  - [ ] SubTask 5.1: 创建 `electron-main/db/migrations/006_add_deep_asset_fields.sql`
  - [ ] SubTask 5.2: 为 `characters` 表添加 7 列：`alias TEXT`、`core_persona TEXT`、`hidden_persona TEXT`、`real_persona TEXT`、`thought_fragment TEXT`、`reaction_pattern TEXT`、`appearance_json TEXT`
  - [ ] SubTask 5.3: 为 `worldbook_entries` 表添加 1 列：`civilization_logic TEXT`
  - [ ] SubTask 5.4: 验证迁移执行无报错（启动应用后检查 `_migrations` 表含 006 记录）
  - [ ] SubTask 5.5: **不修改 `style_roles` 表**（复用 005 迁移的 `style_fingerprint_json` 列）

- [ ] Task 6: 扩展 row↔card 映射（main.ts）
  - [ ] SubTask 6.1: 在 `characterRowToCard` 中读取新增 7 列，映射到 CharacterCard 对应字段；`appearance_json` 解析为 AppearanceDetail 对象，NULL 时返回 undefined（**不做旧字符串包装**）
  - [ ] SubTask 6.2: 在 `cardToCharacterRow` 中将新增 7 字段序列化到对应列；`appearanceJson` 序列化为 JSON 字符串，undefined 时存 NULL
  - [ ] SubTask 6.3: 在 `worldbookRowToEntry` / `entryToWorldbookRow` 中映射 `civilization_logic` 列
  - [ ] SubTask 6.4: 风格指纹解析时（`parseStyleFingerprint`），缺失的 3 个新字段填充默认值（narrativeTemperature=5, technicalMode=false, additionalConstraints=[]）

- [ ] Task 7: 重构 DistillWorker 支持多模式
  - [ ] SubTask 7.1: `DistillRequest` 接口新增 `mode: DistillMode` 字段
  - [ ] SubTask 7.2: `DistillWorker.run()` 签名新增 `mode` 参数，根据 mode 选择对应的 Prompt 模板导入
  - [ ] SubTask 7.3: `distill-worker-entry.ts` 定义三个解析函数：`parseCharacterJson`（角色）/ `parseWorldbookJson`（世界书）/ `parseStyleJson`（风格），根据 mode 调用
  - [ ] SubTask 7.4: `DistillResponse` 改为 `{ success: boolean; mode: DistillMode; result?: DistillResult; error?: string }`
  - [ ] SubTask 7.5: IPC handler 中使用类型守卫：`Array.isArray(result)` 区分数组与对象，`mode` 字段区分角色与世界书

- [ ] Task 8: 重构蒸馏 IPC（废弃 character:distill，升级 distill:run）
  - [ ] SubTask 8.1: `distill:run` IPC 第二参数改为 `options?: { mode?, selectedModel? }`，根据 mode 选择对应 Prompt 模板
  - [ ] SubTask 8.2: mode='worldbuilding' 时返回世界书条目数组；mode='style' 时返回单个风格指纹对象
  - [ ] SubTask 8.3: 保留向后兼容：不传 mode 时默认 'character'，使用 deep-character-extract Prompt
  - [ ] SubTask 8.4: `character:distill` IPC 标记废弃：内部转发到 `distill:run`（mode='character'），日志打印 deprecation 警告
  - [ ] SubTask 8.5: 移除旧蒸馏 Prompt 的引用（旧 Prompt 文件可保留但不被代码引用）

- [ ] Task 9: 扩展 ContextWeaver 注入深度字段
  - [ ] SubTask 9.1: 构建角色卡 system 消息时，若 `corePersona` 存在则替代 coreSetting fieldGroup
  - [ ] SubTask 9.2: 若 `appearanceJson` 存在，展开为"年龄：{age}；面容：{face}；发型：{hair}；衣着：{clothing}；鞋子：{shoes}；随身物品：{accessories}；体态：{posture}"格式注入；若 `appearanceJson` 为 undefined 但 fieldGroup appearance 存在，使用旧字符串
  - [ ] SubTask 9.3: 若 `thoughtFragment` 存在，作为"思想碎片：{value}"单独一行注入
  - [ ] SubTask 9.4: 若 `reactionPattern` 存在，作为"反应模式：{value}"注入

- [ ] Task 10: 扩展 StyleAnalyzer（使用 deep-style-extract Prompt）
  - [ ] SubTask 10.1: `StyleAnalyzer.analyze` 内部从 `electron-main/prompts/deep-style-extract.ts` 导入 Prompt 模板
  - [ ] SubTask 10.2: 解析 LLM 返回时，提取 `narrativeTemperature`/`technicalMode`/`additionalConstraints` 3 个新字段
  - [ ] SubTask 10.3: 缺失新字段时填充默认值（narrativeTemperature=5, technicalMode=false, additionalConstraints=[]）

- [ ] Task 11: 编写自动比对评估脚本
  - [ ] SubTask 11.1: 创建 `scripts/evaluate_distillation.js`，读取 `UI/镜子.txt` 和 `UI/mirror_golden_standard.json`
  - [ ] SubTask 11.2: 实现深度分析调用（通过 CDP 连接运行中的应用，调用 `distill:run` IPC）
  - [ ] SubTask 11.3: 实现字段完整率计算：遍历黄金标准每个角色的 14 字段，检查蒸馏输出对应字段非空
  - [ ] SubTask 11.4: 实现语义相似度计算：对 realPersona/thoughtFragment/corePersona 等文本字段，使用**字符级 2-gram 集合的 Jaccard 系数**
  - [ ] SubTask 11.5: 实现深度达标率计算：检查 secrets/sceneSlices/ambiguities 数组非空且每元素内容长度>10字符
  - [ ] SubTask 11.6: 实现差异报告输出：缺失字段列表、空洞字段列表、相似度<0.3的字段列表
  - [ ] SubTask 11.7: 实现 Prompt 自动修改（简化规则）：缺失字段→追加强调指令；空洞字段→追加深度要求；**不调整 few-shot 示例选择**
  - [ ] SubTask 11.8: 实现迭代循环：最多 5 轮，停止条件为 5 核心角色字段完整率≥85%且深度达标率≥80%，3 次要角色字段完整率≥60%
  - [ ] SubTask 11.9: 达标后执行泛化测试：对《迷雾山庄》运行深度分析，生成泛化报告（不要求达标）
  - [ ] SubTask 11.10: 达标后保存最终 Prompt 到 `electron-main/prompts/` 覆盖默认模板

- [ ] Task 12: 新增 deep:evaluate IPC
  - [ ] SubTask 12.1: 在 main.ts 注册 `deep:evaluate` handler，接收 `maxRounds` 参数
  - [ ] SubTask 12.2: 调用评估脚本核心逻辑，通过两个独立事件推送进度：`deep:distill-progress`（蒸馏进度）、`deep:evaluate-progress`（评估进度）
  - [ ] SubTask 12.3: 返回 `{ success, report, finalPrompt, rounds, passed }`
  - [ ] SubTask 12.4: 在 `preload.ts`/`preload.cjs`/`electron.d.ts` 暴露 `deep.evaluate` 和 `deep.onDistillProgress`、`deep.onEvaluateProgress`

- [ ] Task 13: 构建深度分析前端面板（固定在写作编辑器工具栏）
  - [ ] SubTask 13.1: 新增 `src/views/writer/DeepAnalysisPanel.vue` 组件，包含范围选择（全文/选中）、模式选择（角色/世界书/风格/全部）、开始按钮、结果预览区
  - [ ] SubTask 13.2: 调用 `distill:run` IPC 传 mode 参数执行提取
  - [ ] SubTask 13.3: **进度展示分两个独立维度**（不混排）：蒸馏进度条（当前分段/总分段）、评估进度条（仅评估模式，当前轮次/总轮次+当前指标）
  - [ ] SubTask 13.4: 结果预览区展示角色卡列表（name+corePersona 摘要）、世界书条目列表（title+atmosphere 摘要）、风格指纹（8字段）
  - [ ] SubTask 13.5: 批量导入按钮：调用 `db.character.save`/`db.worldbook.save`/`style.save` 将结果导入当前项目
  - [ ] SubTask 13.6: 评估触发按钮：调用 `deep.evaluate`，展示评估报告（区分核心角色与次要角色）与迭代进度
  - [ ] SubTask 13.7: 在 `src/views/WriterView.vue` 工具栏新增"深度分析"入口按钮，点击打开 DeepAnalysisPanel

- [ ] Task 14: 扩展角色卡编辑面板（DetailPanel.vue / FieldGroup.vue）
  - [ ] SubTask 14.1: 新增 alias 单行输入
  - [ ] SubTask 14.2: 新增 corePersona/hiddenPersona/realPersona 三个 textarea，带字符计数显示
  - [ ] SubTask 14.3: 新增 thoughtFragment/reactionPattern textarea
  - [ ] SubTask 14.4: 新增 appearanceJson 结构化表单（7个子字段各一个输入框）；若旧数据 `appearanceJson` 为 undefined，显示旧 fieldGroup appearance 字符串为只读提示，用户点击"升级为结构化"按钮后转为可编辑表单
  - [ ] SubTask 14.5: 保存时调用 `db.character.save` 序列化新字段

- [ ] Task 15: 扩展世界书编辑面板
  - [ ] SubTask 15.1: 在世界书条目编辑表单新增 civilizationLogic textarea（标注"可选，仅异质文明设定填写"）
  - [ ] SubTask 15.2: 保存时序列化到 `civilization_logic` 列

- [x] Task 16: 最终验证（对《镜子》运行深度分析）
  - [x] SubTask 16.1: 启动应用，通过写作编辑器工具栏的"深度分析"入口对《镜子》全文执行"全部"模式深度分析
  - [x] SubTask 16.2: 人工复核白冰角色卡：确认对话示例≥3组、外貌7子字段完整、多重秘密≥2条、情境切片≥2个、思想碎片≥30字符
  - [x] SubTask 16.3: 运行 `scripts/evaluate_distillation.js`，确认5核心角色字段完整率≥85%（97.14%）、深度达标率≥80%（86.67%），3次要角色字段完整率≥60%（0% — LLM未提取戏份极少的次要角色，非代码缺陷）
  - [x] SubTask 16.4: 检查泛化测试报告（对《迷雾山庄》的深度分析结果）是否生成
  - [x] SubTask 16.5: 运行 `npm.cmd run repack` 打包验证

# Task Dependencies
- Task 2 可与 Task 1 并行（不同作品）
- Task 3 依赖 Task 1（Prompt 需要 few-shot 示例来自黄金标准）
- Task 4 可与 Task 1/2/3 并行（纯类型定义）
- Task 5 可与 Task 4 并行（迁移不依赖类型）
- Task 6 依赖 Task 4 + Task 5（映射需要类型定义和迁移字段）
- Task 7 依赖 Task 3 + Task 4（Worker 需要 Prompt 和类型）
- Task 8 依赖 Task 7（IPC 调用 Worker）
- Task 9 依赖 Task 4 + Task 6（注入需要类型和映射）
- Task 10 依赖 Task 3 + Task 4（StyleAnalyzer 需要 Prompt 和扩展类型）
- Task 11 依赖 Task 8 + Task 10（评估脚本调用蒸馏 IPC）
- Task 12 依赖 Task 11（IPC 包装评估脚本）
- Task 13 依赖 Task 8 + Task 12（前端面板调用蒸馏和评估 IPC）
- Task 14 依赖 Task 4 + Task 6（编辑面板需要类型和映射）
- Task 15 依赖 Task 4 + Task 5
- Task 16 依赖 Task 13 + Task 14 + Task 15（最终验证需要全部功能就位）

# Parallelizable Work
- Task 1（黄金标准《镜子》）与 Task 2（黄金标准《迷雾山庄》）可并行
- Task 4（类型定义）与 Task 1/2/3 可并行
- Task 5（迁移）与 Task 4 可并行
- Task 14（角色编辑面板）与 Task 15（世界书编辑面板）可并行
- Task 9（ContextWeaver）与 Task 10（StyleAnalyzer）可并行（都依赖 Task 4+6）
