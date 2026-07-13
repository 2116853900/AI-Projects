# 创作功能模块 Spec

## Why
SillyNovel 目前缺少一个统一的"从设定到文本"的创作入口。用户完成角色卡、世界书、风格指纹的提取后，需要在编辑器中手动触发续写，无法进行从零开始的写作或外部文本仿写。新增独立的"创作"顶层模块，统一承载写作、续写、仿写三个子功能，并提供 19 个高阶创作控制项体系，让用户能够精细控制生成内容的叙事节奏、情绪基调、剧情走向等维度。

## What Changes
- 新增顶层"创作"模块，与角色工坊/世界书房/风格实验室平级，作为左侧导航栏新入口
- 新增 CreationView.vue 视图，顶部三标签页（写作/续写/仿写），共享高阶创作控制项体系
- 新增创作 store（src/stores/creation.ts），实现三个子功能的 ContextWeaverInput 构建与 IPC 调用
- 扩展 ContextWeaverInput 接口：新增必选参数 `creationMode: 'writing' | 'continue' | 'rewrite'` 和临时指令字段
- 扩展 ContextWeaver.buildL2Block 签名：新增临时创作指令注入位置（L2 指令块）
- 扩展 ContextWeaver.buildL1Block：新增禁止元素列表注入位置（L1 指令块，叙事约束指纹临时补充）
- 扩展 ContextWeaver.weaveContext：处理 creationMode 参数，区分三种模式的用户输入来源
- 新增 AppRail 导航入口"创作"（位于写作编辑器之后、角色工坊之前）
- 新增 /creation 路由
- 19 个高阶创作控制项 UI 组件，分基础配置（默认展开）+ 高级配置（折叠面板"更多创作选项"）
- 控制项按模式显示/隐藏规则（衔接紧密度/时间线控制/场景切换仅在续写模式显示）
- 临时指令生命周期：仅当次请求生效，不持久化

## Impact
- Affected specs: 续写/仿写功能（writing.ts continueWriting/polishText 的逻辑将作为创作 store 的参考，但不会被修改）
- Affected code:
  - `src/components/AppRail.vue` — mainItems 数组新增"创作"入口
  - `src/router/index.ts` — 新增 /creation 路由
  - `src/views/CreationView.vue` — 新建主视图
  - `src/views/creation/` — 新建子组件目录（ControlPanel.vue / WritingPanel.vue / ContinuePanel.vue / RewritePanel.vue / AdvancedConfig.vue）
  - `src/stores/creation.ts` — 新建创作 store
  - `electron-main/types/index.ts` — ContextWeaverInput 新增 creationMode + 临时指令字段；AiTaskType 新增 'create' 取值
  - `electron-main/services/ContextWeaver.ts` — buildL1Block/buildL2Block/weaveContext 扩展
  - `src/types/electron.d.ts` — IPC 类型同步
  - `src/preload.ts` — 如需新增 IPC 则同步（预计复用 ai:call/ai:call-stream）

## ADDED Requirements

### Requirement: 顶层"创作"模块导航入口
系统 SHALL 在左侧导航栏（AppRail.vue）新增"创作"入口，位于"写作编辑器"之后、"角色工坊"之前，图标风格与现有入口一致。点击该入口主内容区切换至创作界面（/creation 路由）。

#### Scenario: 用户点击导航入口
- **WHEN** 用户点击左侧导航栏"创作"入口
- **THEN** 主内容区切换至 CreationView.vue，URL 变为 /creation，顶部显示"写作/续写/仿写"三标签页

### Requirement: 三标签页切换
系统 SHALL 在创作界面顶部提供三个标签页，从左至右依次为"写作"、"续写"、"仿写"。切换标签页时下方的配置面板和核心输入区域相应切换。三标签页共享同一套高阶创作控制项体系，但每个模式下部分控制项显示或隐藏。

#### Scenario: 切换标签页
- **WHEN** 用户从"写作"标签页切换到"续写"标签页
- **THEN** 核心输入区消失（续写无独立输入区），"衔接紧密度/时间线控制/场景切换"控制项出现，其余控制项保留

### Requirement: 写作子功能（从无到有）
系统 SHALL 提供写作子功能：用户提供创作指令，AI 基于当前项目已激活的全部角色卡、世界书条目和风格指纹（技术性/结构性/思想指纹/叙事约束指纹），从零开始生成符合设定与风格的原创文本。编辑器已有内容不被读取，不作为上下文。生成结果流式输出到编辑器光标位置。

#### Scenario: 写作模式生成
- **WHEN** 用户在写作模式输入创作指令并点击"生成"按钮
- **THEN** 系统收集当前项目已激活的角色卡/世界书/风格卡，通过 ContextWeaver 构建消息（creationMode='writing'），流式输出到编辑器光标位置，编辑器原有内容未被读取

#### Scenario: 写作指令为空
- **WHEN** 用户未输入创作指令即点击"生成"按钮
- **THEN** 提示"请输入创作指令"，不发起 LLM 调用

### Requirement: 续写子功能（从有到更多）
系统 SHALL 提供续写子功能：系统读取编辑器光标位置之前的文本作为上下文，结合全部创作资产，生成与已有内容风格一致、情节连贯的后续文本。所有 19 个高阶创作控制项在续写模式下全部显示。生成过程中编辑器锁定，生成完成后解锁。

#### Scenario: 续写模式生成
- **WHEN** 用户在续写模式点击"续写"按钮
- **THEN** 系统读取编辑器光标前文本，通过 ContextWeaver 构建消息（creationMode='continue'），内容从光标处开始追加，生成期间编辑器锁定

### Requirement: 仿写子功能（从彼到此）
系统 SHALL 提供仿写子功能：用户提供一段外部文本，AI 在保留其核心信息和情节结构前提下，用当前项目的角色、世界观和风格进行全面改写。编辑器已有内容不被参考。用户输入部分由待仿写文本和系统自动生成的风格转换指令共同组成。生成结果流式输出到编辑器光标位置。

#### Scenario: 仿写模式生成
- **WHEN** 用户在仿写模式粘贴外部文本并点击"仿写"按钮
- **THEN** 系统收集全部创作资产，ContextWeaver 构建消息（creationMode='rewrite'），用户输入由待仿写文本+风格转换指令组成，生成改写后的文本流式输出到编辑器光标位置

#### Scenario: 仿写文本为空
- **WHEN** 用户未粘贴待仿写文本即点击"仿写"按钮
- **THEN** 提示"请粘贴待仿写的文本"，不发起 LLM 调用

### Requirement: 19 个高阶创作控制项体系
系统 SHALL 提供 19 个高阶创作控制项，分为基础配置（默认展开）和高级配置（折叠面板"更多创作选项"）两层。每个控制项有明确默认值（"自动"或滑块中点）。用户手动修改后该项以高亮边框标记。面板顶部提供"重置全部"按钮，恢复默认状态。

**基础配置**：字数目标、叙事节奏(0-10,默认5)、角色主视角(自动)、情绪基调(自动)、信息释放密度(0-10,默认5)、对话与叙述比例(0-10,默认5)
**高级配置**：剧情走向选择、情节转折强度(0-10,默认5)、角色行为意图(动态生成)、角色关系动态、悬念设置位置、伏笔埋设、段落长度偏好、自由创作指令、禁止元素列表、引用指定设定
**续写专属**：衔接紧密度(0-10,默认8)、时间线控制、场景切换

#### Scenario: 控制项分模式适用
- **WHEN** 用户处于写作/仿写模式
- **THEN** "衔接紧密度/时间线控制/场景切换"三项隐藏，其余 16 项显示
- **WHEN** 用户处于续写模式
- **THEN** 全部 19 项控制项显示

#### Scenario: 修改控制项高亮标记
- **WHEN** 用户将"叙事节奏"从默认 5 调整为 7
- **THEN** 该控制项以高亮边框标记，表示已激活手动模式

#### Scenario: 重置全部
- **WHEN** 用户点击"重置全部"按钮
- **THEN** 所有控制项恢复默认状态，高亮边框消失

### Requirement: ContextWeaver 新增 creationMode 参数
ContextWeaver SHALL 新增必选参数 `creationMode: 'writing' | 'continue' | 'rewrite'`，对应写作、续写、仿写三种模式。不同模式的用户输入来源不同：
- writing 模式：用户输入为创作指令；自由创作指令作为最高优先级用户意图注入
- continue 模式：用户输入为编辑器光标前的文本上下文
- rewrite 模式：用户输入由待仿写文本+系统风格转换指令组成

#### Scenario: creationMode 传递
- **WHEN** 创作 store 调用 ContextWeaver
- **THEN** ContextWeaverInput 必须包含 creationMode 字段，ContextWeaver 根据该字段区分用户输入来源处理逻辑

### Requirement: 临时指令注入 L2 指令块
用户配置的所有高阶创作控制项 SHALL 作为临时指令注入到裁决框架第 2 级指令块（L2 block）中。注入格式为"【本次创作临时指令】"列表，每项仅当用户手动设置（非默认自动状态）时才注入。自由创作指令单独注入，置于 L2 指令块最前方，标注"用户特别指令·必须遵守"。

#### Scenario: 临时指令注入
- **WHEN** 用户设置了叙事节奏=7、情绪基调=悬疑、剧情走向=对话展开
- **THEN** L2 指令块中注入【本次创作临时指令】列表，包含这三项；未修改的控制项（如信息释放密度=5默认）不注入

#### Scenario: 自由创作指令注入
- **WHEN** 用户在高级配置填写了"自由创作指令"
- **THEN** 该指令作为"用户特别指令·必须遵守"注入 L2 指令块最前方，优先级高于其他临时指令

### Requirement: 禁止元素列表注入 L1 指令块
禁止元素列表 SHALL 注入到第 1 级指令块（L1 block）中，作为叙事约束指纹的临时补充约束，格式为"【临时补充约束】本次创作中禁止以下内容：..."。

#### Scenario: 禁止元素注入
- **WHEN** 用户在禁止元素列表添加了"不要出现新角色"、"不要提到超弦计算机"
- **THEN** L1 指令块末尾注入"【临时补充约束】本次创作中禁止以下内容：不要出现新角色、不要提到超弦计算机"

### Requirement: 引用指定设定强制注入
被勾选的世界书条目 SHALL 无论触发词是否命中，都被强制加入世界书命中列表，随正常世界书条目一同注入到 L2 指令块。

#### Scenario: 引用设定强制注入
- **WHEN** 用户在"引用指定设定"复选框列表中勾选了某世界书条目
- **THEN** 该条目强制进入 worldbookEntries 列表，无论其 keywords 是否匹配用户输入

### Requirement: 临时指令生命周期
所有临时指令 SHALL 仅在当前这一次创作请求中生效，不持久化到风格卡、角色卡或任何项目配置中。下一次创作时面板恢复默认状态，不保留前次临时设置。

#### Scenario: 临时指令不持久化
- **WHEN** 用户完成一次创作后再次打开创作界面
- **THEN** 所有控制项恢复默认状态，前次临时设置不保留

### Requirement: 与现有系统协同
本次改动 SHALL NOT 修改角色卡、世界书、风格指纹的提取与存储逻辑。叙事约束指纹、裁决框架、理念传递指导的核心结构不受影响。风格卡中的全部风格指纹和叙事约束指纹在三个创作模式中完整生效，用户的高阶控制项只是在此基础上进行临时调整，不会永久覆盖任何设定。现有的 writing.ts continueWriting/polishText 逻辑不被修改，创作 store 独立实现。

## MODIFIED Requirements

### Requirement: ContextWeaverInput 接口
ContextWeaverInput 接口新增以下字段：
- `creationMode: 'writing' | 'continue' | 'rewrite'`（必选）
- `tempCreationInstructions?: TempCreationInstructions`（可选，临时创作控制项）
- `freeCreationInstruction?: string`（可选，自由创作指令）
- `forbiddenElements?: string[]`（可选，禁止元素列表）
- `forcedWorldbookEntryIds?: string[]`（可选，强制引用的世界书条目 ID 列表）

### Requirement: ContextWeaver.buildL2Block 签名
buildL2Block 签名扩展：新增可选参数 `tempInstructions?: string`，用于注入【本次创作临时指令】+ 自由创作指令。临时指令注入位置在角色卡和世界书条目之后。

### Requirement: ContextWeaver.buildL1Block 签名
buildL1Block 签名扩展：新增可选参数 `forbiddenElements?: string[]`，用于注入【临时补充约束】。注入位置在叙事约束指纹五字段之后。
