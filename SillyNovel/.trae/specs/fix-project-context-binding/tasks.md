# Tasks

- [ ] Task 1: 修改 db:character:list IPC 支持 projectId 过滤
  - [ ] SubTask 1.1: 在 `electron-main/main.ts` 的 `db:character:list` handler 中，接受可选 `projectId` 参数
  - [ ] SubTask 1.2: 根据是否传入 `projectId` 构造不同 SQL（`AND project_id = ?` 过滤分支），与 `db:worldbook:list` 实现对称
  - [ ] SubTask 1.3: 更新日志输出，记录 `projectId` 参数值
  - [ ] SubTask 1.4: 更新 `electron-main/preload.ts` 和 `preload.cjs` 中 `db.character.list` 签名为 `(projectId?: string) => ipcRenderer.invoke('db:character:list', projectId)`
  - [ ] SubTask 1.5: 更新 `src/types/electron.d.ts` 中 `db.character.list` 类型签名

- [ ] Task 2: 修改 character store 的 loadCharacters 绑定 projectId
  - [ ] SubTask 2.1: `loadCharacters` 签名改为 `(projectId?: string) => Promise<void>`
  - [ ] SubTask 2.2: projectId 解析逻辑：显式传入优先 → 否则从 `writingStore.currentProjectId` 惰性解析 → 两者皆无时返回空数组并记录错误
  - [ ] SubTask 2.3: 调用 IPC 时透传 `resolvedProjectId`：`window.silly.db.character.list(resolvedProjectId)`
  - [ ] SubTask 2.4: store 层双保险过滤：`all.filter(c => !c.projectId || c.projectId === resolvedProjectId)`
  - [ ] SubTask 2.5: `saveCharacter` / `deleteCharacter` / `importCharacter` 内部调用 `loadCharacters` 时无需传参（自动解析当前项目）

- [x] Task 3: 增强 writing store 的 loadProject 为统一项目切换入口
  - [ ] SubTask 3.1: 在 `loadProject` 现有逻辑末尾（加载章节之后），动态 import character 和 worldbook store
  - [ ] SubTask 3.2: 并行触发 `useCharacterStore().loadCharacters(projectId)` 和 `useWorldbookStore().loadEntries(projectId)`
  - [ ] SubTask 3.3: 验证 `createProject` 内部调用 `loadProject` 时也能触发角色/世界书刷新（新项目应为空列表）

- [ ] Task 4: 新增 writing store 的 deleteProject action
  - [ ] SubTask 4.1: 新增 `deleteProject(projectId: string): Promise<boolean>` 方法
  - [ ] SubTask 4.2: 调用 `window.silly.db.project.delete(projectId)` 执行软删除
  - [ ] SubTask 4.3: 若 `currentProjectId.value === projectId`，查询剩余项目列表 `window.silly.db.project.list()`
  - [ ] SubTask 4.4: 剩余项目 > 0 时调用 `loadProject(remaining[0].id)`；无剩余时调用 `createProject('新项目')`
  - [ ] SubTask 4.5: 在 store return 中导出 `deleteProject`

- [x] Task 5: CharacterWorkshop.vue 新增 watch currentProjectId
  - [ ] SubTask 5.1: import `useWritingStore`，在 setup 中获取 `writingStore`
  - [ ] SubTask 5.2: `onMounted` 中调用 `store.loadCharacters(writingStore.currentProjectId)`（替代无参调用）
  - [ ] SubTask 5.3: 新增 `watch(() => writingStore.currentProjectId, (newId) => { if (newId) store.loadCharacters(newId) })`
  - [ ] SubTask 5.4: 确保不修改模板结构和 CSS 样式，仅填充业务逻辑

- [ ] Task 6: WorldbookView.vue 新增 watch currentProjectId
  - [ ] SubTask 6.1: import `useWritingStore`，在 setup 中获取 `writingStore`
  - [ ] SubTask 6.2: `onMounted` 中保持现有 `store.loadEntries(currentProjectId.value)` 逻辑
  - [ ] SubTask 6.3: 新增 `watch(() => writingStore.currentProjectId, (newId) => { if (newId) store.loadEntries(newId) })`
  - [ ] SubTask 6.4: 确保不修改模板结构和 CSS 样式

- [x] Task 7: 最终验证（手动测试 5 个验收场景）
  - [x] SubTask 7.1: 场景1 — 项目 A/B 角色和世界书隔离验证
  - [x] SubTask 7.2: 场景2 — 写作编辑器切换到角色工坊，显示当前项目角色
  - [x] SubTask 7.3: 场景3 — 角色工坊内切换项目，立即刷新
  - [x] SubTask 7.4: 场景4 — 删除当前项目，自动切换并刷新
  - [x] SubTask 7.5: 场景5 — 新建项目，角色/世界书列表为空
  - [x] SubTask 7.6: 运行 `npm.cmd run repack` 打包验证

# Task Dependencies
- Task 2 依赖 Task 1（store 层调用 IPC 需 IPC 层先支持 projectId）
- Task 3 依赖 Task 2（loadProject 触发 loadCharacters 需 loadCharacters 已支持 projectId）
- Task 4 依赖 Task 3（deleteProject 调用 loadProject 需 loadProject 已增强）
- Task 5、Task 6 依赖 Task 2、Task 3（视图层 watch 触发的 loadCharacters/loadEntries 需已支持 projectId）
- Task 7 依赖 Task 1-6 全部完成

# Parallelizable Work
- Task 5（CharacterWorkshop.vue）与 Task 6（WorldbookView.vue）可并行（独立的视图修改）
- Task 1 的 SubTask 1.4/1.5（preload/electron.d.ts）可与 SubTask 1.1-1.3（main.ts）并行
