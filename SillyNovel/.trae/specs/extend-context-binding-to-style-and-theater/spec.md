# 项目上下文绑定扩展至风格实验室与交互剧场 Spec

## Why

之前 `fix-project-context-binding` spec 已完成角色卡与世界书的项目上下文绑定修复，但**风格实验室**和**交互剧场**两个模块仍未跟随项目切换刷新。这导致：
- 在项目 A 中创建/激活的风格卡，切换到项目 B 后仍可见，激活状态未重置。
- 在项目 A 中的剧场对话，切换到项目 B 后历史消息未清空，未加载项目 B 的历史。
- `writingStore.loadProject()` 是统一入口但只触发了 character + worldbook 刷新，遗漏了 style + theater。

基础设施已具备：`style_roles.project_id` 列已存在，`db:chat-history:list`/`db:chat-history:clear` IPC 已支持 projectId 过滤。只需补齐 IPC 层的 `style:list`、Store 层的 `loadStyleCards(projectId)`/`refreshForProject(projectId)`、`loadProject` 的触发、以及视图层的 watch。

## What Changes

- **修改 `style:list` IPC**：接受可选 `projectId` 参数，SQL 增加 `AND project_id = ?` 过滤分支（与 `db:character:list` 实现对称）。
- **修改 `styleStore.loadStyleCards(projectId?)`**：新增可选 `projectId` 参数，解析规则与 `loadCharacters` 一致（显式传入 → writingStore.currentProjectId 惰性解析 → 空数组）。
- **新增 `styleStore.deactivateCurrentStyle()`**：清空 `currentStyleId`，用于项目切换时重置激活状态。
- **新增 `theaterStore.refreshForProject(projectId)`**：清空当前消息列表，调用 `loadHistory(projectId)`。
- **增强 `writingStore.loadProject()`**：在现有 character + worldbook 刷新后，新增并行触发 `styleStore.loadStyleCards(projectId)` + `styleStore.deactivateCurrentStyle()` + `theaterStore.refreshForProject(projectId)`。
- **`StyleLabView.vue` 新增 `watch(() => writingStore.currentProjectId, ...)`**：`{ immediate: true }`，触发 `styleStore.loadStyleCards(newId)`。
- **`TheaterView.vue` 新增 `watch(() => writingStore.currentProjectId, ...)`**：`{ immediate: true }`，触发 `theaterStore.refreshForProject(newId)`。
- **更新 preload + electron.d.ts**：`style.list` 签名增加可选 `projectId` 参数。
- **全局搜索 `currentProjectId.value =`**：确认无旁路绕过 `loadProject`。

## Impact

- Affected specs:
  - `fix-project-context-binding`（本 spec 是其扩展，覆盖剩余两个模块）
  - `bind-ui-functionality`
- Affected code:
  - `electron-main/main.ts`（`style:list` IPC 增加 projectId 过滤分支）
  - `electron-main/preload.ts` + `preload.cjs`（`style.list` 签名）
  - `src/types/electron.d.ts`（`style.list` 类型签名）
  - `src/stores/style.ts`（`loadStyleCards(projectId?)` + `deactivateCurrentStyle()`）
  - `src/stores/theater.ts`（`refreshForProject(projectId)`）
  - `src/stores/writing.ts`（`loadProject` 增加 style + theater 触发）
  - `src/views/StyleLabView.vue`（watch currentProjectId）
  - `src/views/TheaterView.vue`（watch currentProjectId）

## ADDED Requirements

### Requirement: style:list IPC 支持 projectId 过滤

`style:list` IPC SHALL 接受可选 `projectId` 参数。传入时 SQL 增加 `AND project_id = ?` 过滤；未传入时保持全量查询（向后兼容）。

#### Scenario: 传入 projectId 时只返回该项目的风格卡

- **WHEN** 调用 `style:list` 传入 `projectId='proj-A'`
- **THEN** 返回的 SQL 查询包含 `WHERE is_deleted = 0 AND project_id = 'proj-A'`
- **AND** 仅返回项目 A 的风格卡

#### Scenario: 不传 projectId 时向后兼容

- **WHEN** 调用 `style:list` 不传参数
- **THEN** 行为与修改前一致，返回全量风格卡（不报错）

### Requirement: styleStore.loadStyleCards 绑定 projectId

`styleStore.loadStyleCards(projectId?)` SHALL 新增可选 `projectId` 参数。解析规则与 `characterStore.loadCharacters` 一致：
1. 显式传入时优先使用
2. 未传入时从 `writingStore.currentProjectId` 惰性解析
3. 两者皆无时返回空数组，绝不加载全量数据

#### Scenario: 无 projectId 时不加载全量

- **WHEN** 调用 `loadStyleCards()` 且 `writingStore.currentProjectId` 为空
- **THEN** `styleCards` 设为空数组，不调用 IPC

### Requirement: styleStore.deactivateCurrentStyle

`styleStore` SHALL 新增 `deactivateCurrentStyle()` 方法，将 `currentStyleId` 置为 `null`，用于项目切换时重置激活状态。

#### Scenario: 项目切换时重置激活风格

- **WHEN** `loadProject` 触发 `deactivateCurrentStyle()`
- **THEN** `currentStyleId` 变为 `null`
- **AND** `currentStyle` 计算属性返回 `null`

### Requirement: theaterStore.refreshForProject

`theaterStore` SHALL 新增 `refreshForProject(projectId)` 方法，负责清空当前消息列表并加载该项目的剧场历史。

#### Scenario: 项目切换时刷新剧场

- **WHEN** `loadProject` 触发 `refreshForProject('proj-B')`
- **THEN** `messages` 清空
- **AND** 调用 `loadHistory('proj-B')` 加载项目 B 的历史

### Requirement: loadProject 增强 — 触发 style + theater 刷新

`writingStore.loadProject(projectId)` SHALL 在现有 character + worldbook 刷新后，**并行**触发：
- `styleStore.loadStyleCards(projectId)`
- `styleStore.deactivateCurrentStyle()`
- `theaterStore.refreshForProject(projectId)`

#### Scenario: 切换项目时四类数据全部刷新

- **WHEN** 调用 `writingStore.loadProject('proj-B')`
- **THEN** `currentProjectId` 更新为 `'proj-B'`
- **AND** 章节列表刷新
- **AND** `characterStore.characters` 刷新为项目 B 的角色
- **AND** `worldbookStore.entries` 刷新为项目 B 的世界书
- **AND** `styleStore.styleCards` 刷新为项目 B 的风格卡
- **AND** `styleStore.currentStyleId` 重置为 `null`
- **AND** `theaterStore.messages` 刷新为项目 B 的历史（或空）

### Requirement: 视图层 watch currentProjectId

`StyleLabView.vue` 和 `TheaterView.vue` SHALL 新增 `watch(() => writingStore.currentProjectId, (newId) => { ... }, { immediate: true })`。

#### Scenario: 在风格实验室页面内切换项目

- **WHEN** 用户在风格实验室页面通过顶部项目菜单切换到项目 B
- **THEN** `currentProjectId` 变化触发 `watch`
- **AND** 调用 `styleStore.loadStyleCards('proj-B')`
- **AND** 风格列表刷新为项目 B 的风格卡

#### Scenario: 在交互剧场页面内切换项目

- **WHEN** 用户在剧场页面切换到项目 B
- **THEN** `currentProjectId` 变化触发 `watch`
- **AND** 调用 `theaterStore.refreshForProject('proj-B')`
- **AND** 消息列表清空并加载项目 B 的历史

## MODIFIED Requirements

### Requirement: preload 暴露 style.list 的 projectId 参数

`preload.ts` 和 `preload.cjs` 中 `style.list` SHALL 更新签名为 `(projectId?: string) => ipcRenderer.invoke('style:list', projectId)`。`electron.d.ts` 中对应类型签名同步更新。

### Requirement: loadProject 统一入口完整性

`loadProject` 是项目切换的唯一统一入口。所有会改变当前项目的操作（切换、新建、删除后自动切换）SHALL 通过 `loadProject` 执行。禁止其他代码直接修改 `currentProjectId.value`。

## REMOVED Requirements

无。本 spec 是纯增量扩展，不删除任何已有功能。
