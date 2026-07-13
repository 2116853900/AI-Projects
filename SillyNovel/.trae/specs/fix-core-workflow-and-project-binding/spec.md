# 核心工作流修复与项目绑定增强 Spec

## Why

当前 SillyNovel 存在三个相互关联的严重缺陷，导致核心创作工作流不可用：
1. 深度分析产物导入全部失败（蒸馏结果无法落地为资产）
2. 角色卡创建按钮无响应（新角色存入错误项目，列表不可见）
3. 资产（角色卡、世界书、风格）不跟随编辑区顶部的文档切换

经诊断，根因是**项目上下文未贯穿创建/导入链路**：各模块的"新建"和"导入"逻辑未正确注入当前 `writingStore.currentProjectId`，部分视图的本地 projectId 状态在项目切换时未同步更新。

## What Changes

### 修复角色卡创建按钮无响应
- `CharacterWorkshop.vue` `handleNewCharacter`：将硬编码的 `projectId: 'default'` 替换为 `writingStore.currentProjectId`

### 修复世界书创建的项目绑定
- `WorldbookView.vue`：在 `watch(writingStore.currentProjectId)` 回调中同步更新本地 `currentProjectId.value`，确保 `onNewEntry` 使用最新项目 ID

### 修复风格卡创建的项目绑定
- `style.ts` `createEmptyStyleCard()`：注入 `projectId` 参数（默认取 `writingStore.currentProjectId`）
- `StyleLabView.vue` `onNewStyle`：调用 `createEmptyStyleCard()` 时传入当前项目 ID

### 修复深度分析产物导入
- `DeepAnalysisPanel.vue` `importCharacters/importWorldbook/importStyle`：强制用 `store.currentProjectId` 覆盖 payload.projectId（不再用 `||` 短路，避免蒸馏产物携带的旧值干扰）
- 导入前校验 `id`/`name` 等必填字段，缺失时自动生成
- 导入后触发对应 store 的 `loadXxx(currentProjectId)` 刷新列表

### 加固统一项目切换入口
- 确认 `writingStore.loadProject` 已显式触发四模块刷新（已在上一 spec 完成，本次仅验证）

## Impact

- Affected specs: `fix-project-context-binding`（角色+世界书绑定）、`extend-context-binding-to-style-and-theater`（风格+剧场绑定）— 本次修复补齐这两个 spec 遗漏的"创建/导入"链路
- Affected code:
  - `src/views/CharacterWorkshop.vue` — handleNewCharacter
  - `src/views/WorldbookView.vue` — watch + onNewEntry
  - `src/views/StyleLabView.vue` — onNewStyle
  - `src/stores/style.ts` — createEmptyStyleCard
  - `src/views/writer/DeepAnalysisPanel.vue` — importCharacters/importWorldbook/importStyle

## ADDED Requirements

### Requirement: 资产创建必须绑定当前项目
所有"新建"操作（角色卡、世界书条目、风格卡）SHALL 使用 `writingStore.currentProjectId` 作为新对象的 `projectId`，禁止硬编码任何默认值。

#### Scenario: 新建角色卡
- **WHEN** 用户在项目 A 中点击"新建角色"
- **THEN** 角色保存到数据库时 `project_id = 项目A的ID`，且立即出现在角色工坊列表中

#### Scenario: 新建世界书条目
- **WHEN** 用户在项目 A 中点击"新建条目"
- **THEN** 条目保存时 `project_id = 项目A的ID`，且立即出现在世界书房列表中

#### Scenario: 新建风格卡
- **WHEN** 用户在项目 A 中点击"新建风格"
- **THEN** 风格卡保存时 `project_id = 项目A的ID`，且立即出现在风格实验室列表中

### Requirement: 深度分析产物导入必须绑定当前项目
深度分析面板的"批量导入"按钮 SHALL 将所有待导入资产的 `projectId` 强制覆盖为 `writingStore.currentProjectId`，忽略蒸馏产物自身携带的 projectId 值。

#### Scenario: 导入角色卡
- **WHEN** 用户在项目 A 中执行深度分析，点击"批量导入"角色卡
- **THEN** 所有角色卡保存时 `project_id = 项目A的ID`，导入完成后角色工坊列表立即刷新显示这些角色

#### Scenario: 导入必填字段缺失时自动补全
- **WHEN** 蒸馏产物缺少 `id` 或 `name` 字段
- **THEN** 导入逻辑自动生成唯一 ID 和默认名称，不阻塞导入流程

### Requirement: 项目切换时本地 projectId 状态同步
视图组件中的本地 `currentProjectId` ref SHALL 在 `watch(writingStore.currentProjectId)` 回调中同步更新，确保后续"新建"操作使用最新项目 ID。

#### Scenario: 切换项目后新建条目
- **WHEN** 用户从项目 A 切换到项目 B，然后点击"新建条目"
- **THEN** 新条目的 `projectId = 项目B的ID`（而非项目 A 的 ID）

## MODIFIED Requirements

### Requirement: 项目上下文绑定（扩展自 fix-project-context-binding）
项目上下文绑定不仅包括数据加载（list 查询过滤），还必须贯穿数据创建（insert 注入 projectId）和数据导入（import 覆盖 projectId）链路。所有写入操作 SHALL 显式注入当前项目 ID，不依赖数据库层 normalizeProjectId 回退到默认项目。

## ADDED Requirements（架构修正）

### Requirement: 编辑区顶部为项目切换控件
编辑区顶部 EditorTabs SHALL 显示所有项目（不同文章/小说）的标签页，点击切换项目。不再显示章节标签页。

#### Scenario: 切换项目
- **WHEN** 用户在顶部标签栏点击项目 B 的标签
- **THEN** 调用 `writingStore.loadProject(projectBId)`，当前项目切换为 B，编辑器加载 B 的第一章内容，角色/世界书/风格/剧场资产全部跟随刷新

#### Scenario: 新建项目
- **WHEN** 用户点击标签栏的"+"按钮
- **THEN** 创建新项目并自动切换到该项目，标签栏出现新项目标签

#### Scenario: 关闭项目标签
- **WHEN** 用户点击项目标签的关闭按钮
- **THEN** 该项目从标签栏移除（不删除数据库记录），若关闭的是当前项目则切换到相邻项目

### Requirement: 编辑区左侧为章节切换控件
编辑区左侧 ChapterTree SHALL 在顶部显示当前项目的章节列表，点击切换章节。保留下方的 Markdown 文档大纲功能。

#### Scenario: 切换章节
- **WHEN** 用户在左侧章节列表中点击章节"第二章"
- **THEN** 调用 `writingStore.switchChapter(chapterId)`，编辑器加载该章节内容

#### Scenario: 新建章节
- **WHEN** 用户点击章节列表区域的新建按钮
- **THEN** 调用 `writingStore.createChapter(title)`，新章节出现在列表中并自动打开

## REMOVED Requirements

### Requirement: EditorTabs 章节标签页
**Reason**: 架构设计错误，顶部标签栏应为项目切换，章节切换在左侧
**Migration**: 章节切换功能移至 ChapterTree 顶部章节列表区域
