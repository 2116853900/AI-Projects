# Checklist

## IPC 层（db:character:list 支持 projectId）
- [x] `db:character:list` IPC handler 接受可选 `projectId` 参数
- [x] 传入 `projectId` 时 SQL 为 `SELECT * FROM characters WHERE is_deleted = 0 AND project_id = ? ORDER BY updated_at DESC`
- [x] 未传入 `projectId` 时保持全量查询（向后兼容）
- [x] 日志输出记录 `projectId` 参数值
- [x] `preload.ts` 中 `db.character.list` 签名为 `(projectId?: string) => ipcRenderer.invoke('db:character:list', projectId)`
- [x] `preload.cjs` 中 `db.character.list` 签名同步更新
- [x] `electron.d.ts` 中 `db.character.list` 类型签名同步更新

## character store（loadCharacters 绑定 projectId）
- [x] `loadCharacters` 签名为 `(projectId?: string) => Promise<void>`
- [x] projectId 解析逻辑：显式传入 > writingStore.currentProjectId > 空数组（绝不加载全量）
- [x] 无 projectId 时 `console.error` 记录错误并返回空数组
- [x] 调用 IPC 时透传 `resolvedProjectId`
- [x] store 层双保险过滤：`all.filter(c => !c.projectId || c.projectId === resolvedProjectId)`
- [x] `saveCharacter` / `deleteCharacter` / `importCharacter` 内部调用 `loadCharacters()` 仍可工作（自动解析当前项目）

## writing store（loadProject 统一入口）
- [x] `loadProject` 在加载章节后，并行触发 `characterStore.loadCharacters(projectId)` 和 `worldbookStore.loadEntries(projectId)`
- [x] 动态 import character/worldbook store 避免循环依赖
- [x] `createProject` 内部调用 `loadProject` 时角色/世界书也刷新（新项目应为空列表）
- [x] 新增 `deleteProject(projectId)` action
- [x] `deleteProject` 删除当前项目时自动切换到剩余项目第一个
- [x] `deleteProject` 无剩余项目时自动创建"新项目"并切换
- [x] `deleteProject` 删除非当前项目时不触发切换
- [x] store return 中导出 `deleteProject`

## 视图层（watch currentProjectId）
- [x] `CharacterWorkshop.vue` import `useWritingStore` 并获取 `writingStore`
- [x] `CharacterWorkshop.vue` `onMounted` 调用 `store.loadCharacters(writingStore.currentProjectId)`
- [x] `CharacterWorkshop.vue` 新增 `watch(() => writingStore.currentProjectId, (newId) => { if (newId) store.loadCharacters(newId) })`
- [x] `CharacterWorkshop.vue` 未修改模板结构和 CSS 样式
- [x] `WorldbookView.vue` import `useWritingStore` 并获取 `writingStore`
- [x] `WorldbookView.vue` 新增 `watch(() => writingStore.currentProjectId, (newId) => { if (newId) store.loadEntries(newId) })`
- [x] `WorldbookView.vue` 未修改模板结构和 CSS 样式

## 最终验证（5 个验收场景）
- [x] 场景1：项目 A/B 角色和世界书严格隔离（切换后列表只显示当前项目的数据）
- [x] 场景2：从写作编辑器切换到角色工坊，显示当前项目角色（无需手动刷新）
- [x] 场景3：角色工坊内切换项目，角色列表立即刷新
- [x] 场景4：删除当前项目，自动切换到剩余项目，三类数据全部刷新
- [x] 场景5：新建项目，角色/世界书列表为空（不显示其他项目残留数据）
- [x] `npm.cmd run repack` 打包成功，应用启动无报错
