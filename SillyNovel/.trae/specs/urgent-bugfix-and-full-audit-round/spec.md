# 紧急 Bug 修复 + 全面功能审查 Spec

## Why

用户报告 3 个紧急 Bug（导出项目总字数显示 0、角色卡重命名/编辑失效、导入导出不同步），并要求修复 Medium/Low 级别问题及再次全面审查。经 7 个子代理深度审查，发现这些问题根因集中在：死字段读取、computed 映射丢失主键、UI 组件未导入、导入导出数据丢失、写作编辑器创作闭环断裂、store action 无 UI 入口等。这些问题直接阻断核心创作流程，必须修复。

## What Changes

### P0/Critical（7 项 — 紧急 Bug 修复）

- **修复导出项目字数显示 0**：`project:stats` handler 改为实时聚合 `SUM(chapters.word_count)`，不再读取死字段 `projects.word_count`
- **修复角色卡 selectedFieldGroups 丢失 id/fieldKey**：`CharacterWorkshop.vue` 的 computed 映射保留 `id` 和 `fieldKey`，避免保存时 UNIQUE 约束冲突导致事务回滚
- **修复 handleNewCharacter 不创建默认字段组**：改用 `store.createCharacter`（通过 IPC 创建 7 个默认字段组），而非 `store.saveCharacter` 保存空 fieldGroups
- **修复 WritingPanel 缺少 OutputArea 导入**：补全 `import OutputArea from './OutputArea.vue'`
- **修复导入时 creation_draft_json 丢失**：导入 projects 的 INSERT 列表补全 `creation_draft_json` 字段
- **修复 presets 表未导出/导入**：导出时查询 presets 表写入 meta，导入时遍历写入 DB
- **修复回收站恢复项目时 volumes 硬删除**：`project:delete` 改为软删除 volumes（`UPDATE ... SET is_deleted = 1`），与其他子表策略一致

### High（10 项 — 重要功能修复）

- **修复 DetailPanel FieldGroupData 接口缺少 id/fieldKey**：接口补全 `id?: string` 和 `fieldKey?: string`
- **修复 handleEdit 不进入编辑模式**：`handleEdit` 设置 `currentCharacterId` 后触发 DetailPanel 编辑模式
- **实现 writing.ts continueWriting 函数**：在 writing store 添加 `continueWriting(cursorContext?)` 函数，调用 `ai:call-stream` 续写并追加到 editorContent
- **在 FloatingToolbar 添加续写/分支生成按钮**：补全写作编辑器工具栏的续写和分支生成入口
- **修复 WriterView 引导文案与实际功能不符**：更新引导提示为实际可用功能
- **为 generateFromText 添加 UI 入口**：在 StyleLabView 添加"从文本生成风格卡"按钮
- **为 extractFromText 添加 UI 入口**：在 WorldbookView 添加"AI 提取条目"按钮
- **修复 ControlsWrapper 滑块硬编码值未绑定 store**：滑块 `:model-value` 绑定 store 状态
- **移除硬编码开发者路径**：`project:export` 默认目录改用 `app.getPath('documents')` + `SillyNovel/储存`
- **修复 app.whenReady 无 .catch**：添加 `.catch()` 捕获初始化失败

### Medium/Low（约 13 项 — 改进项）

- **emotionalResonance 字段无 UI 编辑入口**：StyleLabView 添加第 8 字段编辑器
- **ControlsWrapper toggle ref 覆盖 store**：toggle 初始值从 store 读取
- **WorldbookView 导出未使用 IPC 后端**：改用 `worldbook:export` IPC
- **ContinuePanel 续写上下文不自动加载**：挂载时自动填充编辑器内容
- **theater:clear-history 硬删除**：改为软删除
- **编辑器字体设置 UI 缺失/白名单死代码**：移除 settings 白名单中的死代码条目
- **updated_at 被 Date.now() 覆盖**：导入时保留原始 updated_at
- **worldbook_relations 软删除策略不一致**：统一为软删除
- **导出非事务性**：导出查询包裹在只读事务中
- **character_relations 无 UI 编辑入口**：在 CharacterWorkshop 添加关系编辑面板
- **搜索框使用脆弱的 DOM CustomEvent**：改用 store 通信
- **CharacterToolbar Ctrl+N 快捷键虚假承诺**：移除或实现快捷键
- **DistillStrip.vue / RelationshipGraphSection.vue 死代码清理**：评估并清理

## Impact

- **Affected specs**: audit-gap-coverage-round（上一轮已完成，本轮在其基础上继续修复）
- **Affected code**:
  - `electron-main/ipc/project.ts` — project:stats 实时聚合、导入补全 creation_draft_json/presets、volumes 软删除、默认路径修复
  - `electron-main/ipc/db.ts` — db:chapter:save 同步更新 projects.word_count（可选，与 project:stats 实时聚合二选一）
  - `electron-main/ipc/theater.ts` — clear-history 软删除
  - `electron-main/main.ts` — app.whenReady 添加 .catch
  - `src/views/CharacterWorkshop.vue` — selectedFieldGroups 映射修复、handleNewCharacter 改用 createCharacter、handleEdit 进入编辑模式
  - `src/views/characters/DetailPanel.vue` — FieldGroupData 接口补全 id/fieldKey
  - `src/views/creation/WritingPanel.vue` — 补全 OutputArea 导入
  - `src/stores/writing.ts` — 实现 continueWriting 函数
  - `src/views/writer/FloatingToolbar.vue` — 添加续写/分支生成按钮
  - `src/views/WriterView.vue` — 更新引导文案
  - `src/views/StyleLabView.vue` — 添加 generateFromText UI 入口 + emotionalResonance 编辑器
  - `src/views/WorldbookView.vue` — 添加 extractFromText UI 入口 + 改用 IPC 导出
  - `src/views/style-lab/ControlsWrapper.vue` — 滑块/toggle 绑定 store
  - `src/views/creation/ContinuePanel.vue` — 自动加载编辑器内容

## ADDED Requirements

### Requirement: 项目字数实时聚合

The system SHALL 在 `project:stats` 中通过 `SELECT COALESCE(SUM(c.word_count), 0) FROM chapters c JOIN volumes v ON c.volume_id = v.id WHERE v.project_id = ? AND c.is_deleted = 0` 实时聚合项目总字数，不再依赖死字段 `projects.word_count`。

#### Scenario: 导出预览显示正确字数

- **WHEN** 用户在设置页点击"导出项目"
- **THEN** 导出预览模态框显示的字数为该项目所有未删除章节的字数总和

#### Scenario: 空项目显示 0 字

- **WHEN** 项目无章节或所有章节已删除
- **THEN** 字数显示为 0

### Requirement: 角色卡字段组主键保留

The system SHALL 在 `CharacterWorkshop.vue` 的 `selectedFieldGroups` computed 中保留 `id` 和 `fieldKey` 字段，确保保存时能正确匹配原字段组，避免 UNIQUE 约束冲突。

#### Scenario: 编辑角色卡叙事风格/秘密等内容

- **WHEN** 用户在 DetailPanel 编辑角色卡字段组内容并保存
- **THEN** 保存成功，字段组内容更新到 DB，无事务回滚

### Requirement: 新建角色创建默认字段组

The system SHALL 在 `handleNewCharacter` 中调用 `store.createCharacter`（通过 `character:create` IPC 创建 7 个默认字段组），而非保存空 fieldGroups。

#### Scenario: 新建角色

- **WHEN** 用户点击"新建角色"按钮
- **THEN** 新角色拥有 7 个默认字段组（coreSetting/appearance/background/personality/secret/narrativeStyle/relationship）

### Requirement: 导入导出数据完整性

The system SHALL 在项目导入时保留 `creation_draft_json` 和 `presets` 表数据，确保项目移植后创作草稿和预设方案不丢失。

#### Scenario: 导出后导入项目

- **WHEN** 用户导出项目 A，然后导入到项目 B
- **THEN** 项目 B 的创作草稿、预设方案、角色、世界书、章节等数据完整保留

### Requirement: 回收站恢复项目章节完整

The system SHALL 在 `project:delete` 中软删除 volumes（`UPDATE ... SET is_deleted = 1`），确保回收站恢复项目时章节能完整恢复。

#### Scenario: 删除项目后恢复

- **WHEN** 用户删除项目 A，然后在回收站恢复
- **THEN** 项目 A 的 volumes、chapters、characters 等数据完整恢复

### Requirement: 写作编辑器续写闭环

The system SHALL 在 writing store 实现 `continueWriting(cursorContext?)` 函数，并在 FloatingToolbar 提供续写按钮入口，形成"编辑器 → 续写 → 追加到编辑器"的完整闭环。

#### Scenario: 在写作编辑器续写

- **WHEN** 用户在写作编辑器点击工具栏"续写"按钮
- **THEN** AI 基于当前编辑器内容续写，生成结果追加到 editorContent

## MODIFIED Requirements

### Requirement: 角色卡编辑模式

`handleEdit` 不仅要设置 `currentCharacterId`，还要触发 DetailPanel 进入编辑模式，让用户能立即编辑角色卡内容。

### Requirement: 导入时间戳保留

导入时 `updated_at` 保留原始值，不被 `Date.now()` 覆盖，确保项目移植后修改时间可追溯。

## REMOVED Requirements

### Requirement: 硬编码开发者路径

**Reason**: `project:export` 中硬编码 `C:\Users\heor\Documents\AI\SillyNovel\储存` 仅适用于开发者机器，其他用户无此路径
**Migration**: 改用 `app.getPath('documents')` + `SillyNovel/储存`，跨用户通用
