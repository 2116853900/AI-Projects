# 群体角色卡与剧场上帝指令修复 Spec

## Why
当前角色卡仅支持三种定位（主角/配角/反派），无法表达小说中常见的"群体人物"（如班里的女学生群体、街头的围观群众等）。这类群体有自己的说话风格、办事特征、集体反应模式，需要作为独立角色卡类型参与创作上下文。

同时，剧场模式的"上帝指令"（推演模式 god）输入后响应质量差：世界书条目始终传空数组（`worldbookEntries: []`，TODO 未实现），导致 LLM 缺少世界观背景；左侧抽屉三个图标按钮点击后都只是展开抽屉（同一个 `expandDrawer` 函数），没有各自独立功能入口。

## What Changes
- **角色卡新增 `'group'` 定位**：在 `Role` 类型中新增 `'group'` 枚举值，中文标签"群体"，配套 UI 样式（role-chip 配色）、蒸馏 prompt 描述、应用层白名单
- **角色卡详情面板新增 role 编辑控件**：编辑模式下提供下拉选择（主角/配角/反派/群体），当前 UI 完全没有 role 编辑入口
- **蒸馏 prompt 支持群体角色提取**：DEEP_CHARACTER_EXTRACT_PROMPT 中新增 `'group'` 取值说明，让 LLM 能识别并提取群体角色
- **剧场世界书自动匹配**：复用续写链路的关键词匹配逻辑，god 模式下自动根据用户输入文本匹配世界书条目并注入上下文
- **剧场 god 模式 prompt 增强**：ContextWeaver 中对 god 模式添加专用场景指令，引导 LLM 以旁白+多角色对话格式推演剧情
- **左侧抽屉图标按钮功能独立化**：三个 DrawerIconBtn 分别绑定独立功能（场景设定展开/交互模式展开/保存对话执行），而非统一调用 expandDrawer

## Impact
- Affected specs: `root-cause-audit-and-hidden-functional-blockers`（前置，超时修复已完成）、`extend-context-binding-to-style-and-theater`（剧场上下文绑定）
- Affected code:
  - `electron-main/types/index.ts` — Role 类型定义
  - `electron-main/main.ts` — 3处 validRoles 白名单、theater:send handler
  - `electron-main/prompts/deep-character-extract.ts` — 蒸馏 prompt
  - `electron-main/services/ContextWeaver.ts` — god 模式场景指令
  - `src/views/characters/DetailPanel.vue` — role 编辑控件 + roleLabel + CSS
  - `src/views/characters/CharacterCard.vue` — roleLabel + CSS
  - `src/views/CharacterWorkshop.vue` — 新建角色 role 默认值
  - `src/stores/theater.ts` — 世界书自动匹配逻辑
  - `src/views/TheaterView.vue` — 左侧抽屉图标按钮功能独立化

## ADDED Requirements

### Requirement: 角色卡支持群体定位
系统 SHALL 支持角色卡 `role` 字段取值为 `'group'`（群体），表示一组具有共同特征的集体角色（如"班里的女学生""街头围观群众"）。群体角色卡与个体角色卡字段结构相同，但其人设描述应体现群体特征而非个体特征。

#### Scenario: 创建群体角色卡
- **WHEN** 用户在角色工坊创建新角色，或在详情面板编辑角色
- **THEN** 可以在定位下拉中选择"群体"
- **AND** 角色卡保存后 `role` 字段为 `'group'`
- **AND** 角色卡列表中以"群体"标签显示，配色与主角/配角/反派区分

#### Scenario: 蒸馏提取群体角色
- **WHEN** 深度分析从小说文本中提取角色
- **THEN** LLM 能识别文本中的群体角色（如"一群女学生""围观的路人"）
- **AND** 提取的角色卡 `role` 字段为 `'group'`

### Requirement: 剧场上帝指令自动匹配世界书
系统 SHALL 在剧场模式下（尤其是 god 模式）自动根据用户输入文本匹配世界书条目并注入 LLM 上下文，复用续写链路的关键词匹配逻辑。

#### Scenario: 上帝指令触发世界书
- **WHEN** 用户在剧场 god 模式输入指令（如"白冰走进教室，女学生们议论纷纷"）
- **THEN** 系统根据输入文本关键词匹配世界书条目（如"教室""女学生"等关键词）
- **AND** 匹配到的世界书条目通过 ContextWeaver 注入 LLM 上下文
- **AND** LLM 推演结果包含世界观背景信息

### Requirement: 剧场 god 模式有效推演
系统 SHALL 在剧场 god 模式下提供有效的 LLM 推演响应，让选中的角色卡参与剧情推演，使用当前激活的风格卡控制文风。

#### Scenario: 上帝指令推演剧情
- **WHEN** 用户在 god 模式输入指令并已选择至少1个角色卡
- **THEN** LLM 以"旁白：..."和"角色名：..."格式返回推演结果
- **AND** 推演结果中出现的角色与选中的角色卡一致
- **AND** 推演文风受当前激活的风格卡控制
- **AND** 世界书条目为推演提供世界观背景

### Requirement: 左侧抽屉图标按钮功能独立
系统 SHALL 让剧场视图左侧抽屉的三个图标按钮各自绑定独立功能入口，而非统一调用 expandDrawer。

#### Scenario: 点击图标按钮
- **WHEN** 用户点击左侧"场景设定"图标
- **THEN** 抽屉展开并自动聚焦到场景设定表单
- **WHEN** 用户点击左侧"交互模式"图标
- **THEN** 抽屉展开并自动聚焦到交互模式切换
- **WHEN** 用户点击左侧"保存对话"图标
- **THEN** 抽屉展开并自动聚焦到保存对话表单

## MODIFIED Requirements
无

## REMOVED Requirements
无
