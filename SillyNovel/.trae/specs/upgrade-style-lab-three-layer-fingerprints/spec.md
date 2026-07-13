# 风格实验室三层风格指纹升级 Spec

## Why
当前风格实验室仅含 8 项技术性风格指纹（叙事温度、句式节奏等），只控制"怎么写"的表层规则。AI 续写/仿写时无法把握作品的深层创作逻辑（为什么这样写、如何组织文本），导致生成内容与原文风格存在明显差距。新增"作者思想指纹"和"结构性子风格"两层，使 AI 能从创作哲学到写作规则完整还原原文风格。

## What Changes
- 扩展 `StyleCard` 数据结构：新增 `structuralStyle`（结构性子风格）和 `authorFingerprint`（作者思想指纹）两个顶层可选字段，字段名使用中文命名
- 新增数据库迁移：`style_roles` 表增加 `structural_style_json` 和 `author_fingerprint_json` 两列（TEXT，可为 NULL，向后兼容）
- 修改 `ContextWeaver.ts`：三层风格信息按"作者思想指纹 → 结构性子风格 → 技术性风格指纹"顺序注入 system prompt
- 修改风格分析 Prompt：深度分析/风格提取时同时输出三层完整 JSON
- 修改风格实验室编辑面板：新增两个折叠式编辑区域供用户查看/修改新字段
- 修改风格卡读写逻辑：DB 行 ↔ StyleCard 转换时处理新字段的 JSON 序列化/反序列化

## Impact
- Affected specs: deep-style-engine-and-character-worldbook-enhancement（原有单层风格指纹的扩展）
- Affected code:
  - `electron-main/types/index.ts`（StyleRole 接口）
  - `src/stores/style.ts`（StyleCard 接口）
  - `electron-main/services/ContextWeaver.ts`（注入逻辑）
  - `electron-main/services/StyleAnalyzer.ts` 或深度分析 Prompt（提取逻辑）
  - `electron-main/db/migrations/`（新增迁移文件）
  - `electron-main/db/`（读写 SQL）
  - `src/views/StyleLabView.vue` 及子组件（编辑面板）

## ADDED Requirements

### Requirement: 三层风格指纹数据结构
系统 SHALL 在风格卡中支持三层风格指纹：技术性风格指纹（现有，保持不变）、结构性子风格（新增）、作者思想指纹（新增）。后两层为可选字段，旧数据为 NULL 时按空处理。

#### Scenario: 旧风格卡向后兼容
- **WHEN** 加载一个不含新字段的历史风格卡
- **THEN** `structuralStyle` 和 `authorFingerprint` 为 undefined/NULL，ContextWeaver 跳过对应层注入，仅注入技术性风格指纹

#### Scenario: 新风格卡完整三层
- **WHEN** 加载一个三层完整的风格卡
- **THEN** ContextWeaver 按"作者思想指纹 → 结构性子风格 → 技术性风格指纹"顺序注入三条 system 消息

### Requirement: 结构性子风格字段
系统 SHALL 支持以下 8 个结构性子风格字段（中文命名），每个为对象类型含若干子字段：
- `段落模式`（平均长度、长短分布、过渡方式、视觉节奏）
- `视角切换频率`（切换频率、切换粒度、切换方式、主要视角类型）
- `信息释放密度`（密度级别、信息类型分布、释放模式、重复容忍度）
- `悬念钩子位置`（安放位置、钩子类型、回收时机、钩子强度）
- `对话叙述比例`（对白占比、叙述作用、独白使用）
- `修辞手法偏好`（主要修辞、避免修辞、比喻领域）
- `时间处理方式`（主要时序、倒叙技巧、时间标记、时长处理）
- `环境描写功能`（主要功能、细节密度、感官侧重）

### Requirement: 作者思想指纹字段
系统 SHALL 支持以下 4 个作者思想指纹字段（中文命名）：
- `核心母题`（主题词、角色困境、核心冲突、结局模式）
- `叙事站立位置`（距离、情感态度、叙述声音）
- `留白位置与类型`（留白位置、留白深度、留白技巧）
- `对真相的态度`（是否相信绝对真相、真相本质、角色认知模式）

### Requirement: ContextWeaver 三层注入顺序
系统 SHALL 在 system prompt 中按固定顺序注入三层风格信息：
1. 第一层：作者思想指纹（转化为"【创作哲学指导】"段落）
2. 第二层：结构性子风格（转化为"【文本结构指导】"段落）
3. 第三层：技术性风格指纹（保持现有注入逻辑不变）

#### Scenario: 注入顺序正确
- **WHEN** 风格卡三层字段均存在，调用 weaveContext 组装 messages
- **THEN** system messages 中"【创作哲学指导】"出现在"【文本结构指导】"之前，后者出现在技术性风格指纹指令之前

#### Scenario: 部分缺失时跳过
- **WHEN** 风格卡仅含作者思想指纹但无结构性子风格
- **THEN** 仅注入第一层和第三层，不注入第二层，且不产生空消息

### Requirement: 风格分析输出三层
系统 SHALL 在风格分析（StyleAnalyzer 或深度分析风格提取）时，要求 LLM 同时输出三层完整 JSON，而非仅技术性指纹。

#### Scenario: 分析长文本生成完整三层
- **WHEN** 对一篇完整小说文本运行风格分析
- **THEN** 返回结果包含 `styleFingerprint`（技术性）、`structuralStyle`、`authorFingerprint` 三个对象，字段无遗漏

### Requirement: 风格实验室编辑面板新增折叠区
系统 SHALL 在风格实验室编辑面板新增两个折叠式编辑区域，分别用于编辑结构性子风格和作者思想指纹。用户可手动修改字段值，也可通过重新分析文本自动填充。

#### Scenario: 用户展开折叠区编辑字段
- **WHEN** 用户点击"结构性子风格"折叠标题
- **THEN** 展开显示 8 个字段的子字段输入控件，修改后保存到风格卡

## MODIFIED Requirements

### Requirement: 风格卡数据库读写
修改 `style_roles` 表的读写 SQL，新增 `structural_style_json` 和 `author_fingerprint_json` 列的读写。INSERT/UPDATE 时将对象序列化为 JSON 字符串存储；SELECT 时反序列化为对象。NULL 视为 undefined。

### Requirement: StyleCard ↔ StyleRow 转换
修改 `characterCardToRow`/`styleCardToRow` 等转换函数（含前后端），处理新字段的序列化与反序列化，确保 IPC 传输和 DB 持久化一致。

## REMOVED Requirements
无（本次为纯新增扩展，不移除任何现有功能）
