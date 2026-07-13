# 项目上下文绑定修复 Spec

## Why

当前 SillyNovel 存在基础性架构缺陷：角色卡列表与世界书条目列表不会随当前激活项目切换而自动刷新。具体表现为：
- `character` store 的 `loadCharacters()` 不接受 `projectId` 参数，IPC `db:character:list` 也执行全量查询（`SELECT * FROM characters WHERE is_deleted = 0`，无 project_id 过滤），导致用户在项目 A 中能看到项目 B 的角色。
- `writing` store 的 `loadProject()` 只刷新章节列表，不触发角色/世界书重新加载。
- 视图层（`CharacterWorkshop.vue` / `WorldbookView.vue`）在 `onMounted` 时加载一次数据，但不 `watch` `currentProjectId`，切换项目后视图不刷新。
- 删除当前项目时无自动切换逻辑，可能导致视图残留已删除项目的数据。

这造成严重的数据混乱，用户在任何项目下都会看到全部角色和世界书，违背项目隔离原则。

## What Changes

- **增强 `writing` store 的 `loadProject()` 为统一项目切换入口**：在现有加载章节逻辑后，并行触发 `characterStore.loadCharacters(projectId)` 和 `worldbookStore.loadEntries(projectId)`，确保切换项目时三类数据同步刷新。
- **修改 `character` store 的 `loadCharacters(projectId?)`**：新增可选 `projectId` 参数（未传入时从 `writingStore.currentProjectId` 惰性解析，无值时返回空数组），调用 IPC 时透传 `projectId`，并在 store 层做双保险过滤。
- **修改 IPC `db:character:list`**：接受可选 `projectId` 参数，传入时 SQL 增加 `AND project_id = ?` 过滤（与 `db:worldbook:list` 的实现保持一致）。
- **视图层 `watch currentProjectId`**：`CharacterWorkshop.vue` 和 `WorldbookView.vue` 在 `onMounted` 基础上新增 `watch(() => writingStore.currentProjectId, ...)`，项目切换时自动重新加载对应数据。
- **项目删除时自动切换**：删除项目后，若被删除的是当前项目，自动切换到剩余项目列表中的第一个；无剩余项目时自动创建新空白项目并切换。
- **项目恢复时刷新列表**：恢复项目后仅刷新项目列表，不强制切换（与用户预期一致）。
- **不创建独立 `project.ts` store**：`currentProjectId` 已在 `writing` store 中，`loadProject`/`createProject` 也已存在，创建新 store 会增加跨 store 依赖复杂度。采用最小改动方案，在现有 `writing` store 中增强 `loadProject` 成为统一入口。

## Impact

- Affected specs:
  - `bind-ui-functionality`（本 spec 修复其角色/世界书项目隔离的不完整实现）
  - `deep-style-engine-and-character-worldbook-enhancement`（世界书 store 已有 projectId 参数，本 spec 补齐角色 store 的对称实现）
- Affected code:
  - `src/stores/writing.ts`（`loadProject` 增强：并行触发角色/世界书刷新；新增 `deleteProject` action 含自动切换逻辑）
  - `src/stores/character.ts`（`loadCharacters` 新增 `projectId` 参数，IPC 透传，store 层双保险过滤）
  - `src/views/CharacterWorkshop.vue`（`onMounted` 传当前 projectId；新增 `watch currentProjectId` 触发重新加载）
  - `src/views/WorldbookView.vue`（新增 `watch currentProjectId` 触发重新加载）
  - `electron-main/main.ts`（`db:character:list` IPC 接受可选 `projectId`，SQL 增加过滤分支）
  - `electron-main/preload.ts` + `preload.cjs`（`db.character.list` 签名增加可选 `projectId` 参数）
  - `src/types/electron.d.ts`（`db.character.list` 类型签名增加可选 `projectId`）

## ADDED Requirements

### Requirement: 统一项目切换入口

`writing` store 的 `loadProject(projectId)` SHALL 作为项目切换的唯一统一入口。在现有"更新 currentProjectId + 加载章节"逻辑完成后，SHALL 并行触发角色和世界书的重新加载：

```typescript
async function loadProject(projectId: string): Promise<boolean> {
  // ... 现有逻辑：project.switch IPC + 更新 currentProjectId + 加载章节 ...

  // 并行触发角色和世界书刷新（通过动态 import 避免循环依赖）
  const [{ useCharacterStore }, { useWorldbookStore }] = await Promise.all([
    import('@/stores/character'),
    import('@/stores/worldbook'),
  ])
  await Promise.all([
    useCharacterStore().loadCharacters(projectId),
    useWorldbookStore().loadEntries(projectId),
  ])
  return true
}
```

所有会改变当前项目的操作（切换、新建、删除后自动切换）SHALL 统一通过 `loadProject` 执行，禁止其他代码直接修改 `currentProjectId`。

#### Scenario: 切换项目时三类数据同步刷新
- **WHEN** 调用 `writingStore.loadProject(projectId)`
- **THEN** `currentProjectId` 更新为 `projectId`
- **AND** `chapters` 列表刷新为该项目的章节
- **AND** `characterStore.characters` 刷新为该项目的角色
- **AND** `worldbookStore.entries` 刷新为该项目的世界书条目

### Requirement: 项目删除时自动切换

`writing` store SHALL 新增 `deleteProject(projectId)` action。删除项目后，若被删除的是当前项目，SHALL 自动切换到剩余项目中的第一个；无剩余项目时 SHALL 自动创建新空白项目并切换：

```typescript
async function deleteProject(projectId: string): Promise<boolean> {
  await window.silly.db.project.delete(projectId)
  if (currentProjectId.value === projectId) {
    const remaining = await window.silly.db.project.list()
    if (remaining.length > 0) {
      await loadProject(remaining[0].id)
    } else {
      await createProject('新项目')
    }
  }
  return true
}
```

#### Scenario: 删除当前项目自动切换
- **WHEN** 调用 `deleteProject(currentProjectId)` 且数据库中存在其他未删除项目
- **THEN** 当前项目切换到剩余项目列表的第一个
- **AND** 角色/世界书/章节全部刷新为新项目的数据

#### Scenario: 删除最后一个项目自动创建
- **WHEN** 调用 `deleteProject(currentProjectId)` 且数据库中无其他未删除项目
- **THEN** 系统自动创建一个名为"新项目"的空白项目并切换
- **AND** 角色/世界书列表为空，不显示已删除项目的残留数据

#### Scenario: 删除非当前项目不切换
- **WHEN** 调用 `deleteProject(otherProjectId)` 且 `otherProjectId !== currentProjectId`
- **THEN** 不触发项目切换，当前视图保持不变

## MODIFIED Requirements

### Requirement: character store 的 loadCharacters 绑定 projectId

`character` store 的 `loadCharacters(projectId?)` SHALL 新增可选 `projectId` 参数。解析规则（与世界书 store 的 `loadEntries` 保持一致）：
1. 显式传入 `projectId` 时优先使用
2. 未传入时从 `writingStore.currentProjectId` 惰性解析
3. 两者皆无时返回空数组，绝不加载全量数据

```typescript
async function loadCharacters(projectId?: string) {
  let resolvedProjectId = projectId
  if (!resolvedProjectId) {
    const { useWritingStore } = await import('@/stores/writing')
    resolvedProjectId = useWritingStore().currentProjectId || undefined
  }
  if (!resolvedProjectId) {
    console.error('[CharacterStore] loadCharacters 缺失 projectId，跳过加载')
    characters.value = []
    return
  }
  const all = await window.silly.db.character.list(resolvedProjectId)
  // 双保险：IPC 层已过滤，store 层再次过滤防止边界问题
  characters.value = all.filter(c => !c.projectId || c.projectId === resolvedProjectId)
  if (characters.value.length > 0 && !currentCharacterId.value) {
    currentCharacterId.value = characters.value[0].id
  }
}
```

#### Scenario: 无 projectId 时不加载全量
- **WHEN** 调用 `loadCharacters()` 且 `writingStore.currentProjectId` 为空
- **THEN** `characters` 设为空数组，不调用 IPC，日志记录错误

#### Scenario: projectId 过滤生效
- **WHEN** 调用 `loadCharacters('proj-A')`
- **THEN** IPC 传入 `projectId='proj-A'`
- **AND** 返回的角色列表仅包含 `projectId === 'proj-A'` 的角色

### Requirement: db:character:list IPC 支持 projectId 过滤

`db:character:list` IPC SHALL 接受可选 `projectId` 参数。传入时 SQL 增加 `AND project_id = ?` 过滤；未传入时保持全量查询（向后兼容）：

```typescript
ipcMain.handle('db:character:list', async (_event, projectId?: string) => {
  const sql = projectId
    ? 'SELECT * FROM characters WHERE is_deleted = 0 AND project_id = ? ORDER BY updated_at DESC'
    : 'SELECT * FROM characters WHERE is_deleted = 0 ORDER BY updated_at DESC'
  const rows = projectId
    ? db.query<any>(sql, [projectId])
    : db.query<any>(sql)
  // ... 现有 row → card 映射逻辑 ...
})
```

实现方式与 `db:worldbook:list` 完全对称。

### Requirement: 视图层 watch currentProjectId 自动刷新

`CharacterWorkshop.vue` 和 `WorldbookView.vue` SHALL 在 `onMounted` 基础上新增 `watch(() => writingStore.currentProjectId, ...)`，当当前项目 ID 变化时自动重新加载对应数据：

```typescript
// CharacterWorkshop.vue
import { useWritingStore } from '@/stores/writing'
const writingStore = useWritingStore()

onMounted(() => {
  store.loadCharacters(writingStore.currentProjectId)
})

watch(() => writingStore.currentProjectId, (newId) => {
  if (newId) store.loadCharacters(newId)
})
```

`WorldbookView.vue` 同样新增 `watch`，逻辑与 `CharacterWorkshop.vue` 对称。

#### Scenario: 从写作编辑器切换到角色工坊
- **WHEN** 用户在写作编辑器中切换到项目 A，然后点击侧边栏进入角色工坊
- **THEN** 角色工坊 `onMounted` 触发 `loadCharacters(currentProjectId)`，显示项目 A 的角色

#### Scenario: 在角色工坊内切换项目
- **WHEN** 用户在角色工坊页面内通过项目切换下拉菜单切换到项目 B
- **THEN** `currentProjectId` 变化触发 `watch`，立即调用 `loadCharacters('proj-B')`，角色列表刷新为项目 B 的角色

### Requirement: preload 暴露 character.list 的 projectId 参数

`preload.ts` 和 `preload.cjs` 中 `db.character.list` SHALL 更新签名为 `(projectId?: string) => ipcRenderer.invoke('db:character:list', projectId)`。`electron.d.ts` 中对应类型签名同步更新。

#### Scenario: 向后兼容
- **WHEN** 旧代码调用 `window.silly.db.character.list()`（不传参数）
- **THEN** 行为与修改前一致，返回全量角色列表（不报错）

## REMOVED Requirements

### Requirement: 直接修改 currentProjectId 的代码
**Reason**: 直接修改 `currentProjectId` 会绕过统一的项目切换入口，导致角色/世界书不刷新。
**Migration**: 所有直接赋值 `currentProjectId.value = xxx` 的代码替换为调用 `loadProject(xxx)`。
