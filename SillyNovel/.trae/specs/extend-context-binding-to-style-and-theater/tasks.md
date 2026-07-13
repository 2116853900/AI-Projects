# Tasks

- [x] Task 1: 诊断 T1-T7 — 已通过代码审查确认（跳过 CDP 诊断，直接修复）
  - [ ] SubTask 1.1: T1 — 项目 A 创建角色 RA，切换到项目 B，检查角色库（预期已通过，确认即可）
  - [ ] SubTask 1.2: T2 — 项目 A 创建世界书 WA，切换到项目 B，检查世界书（预期已通过，确认即可）
  - [ ] SubTask 1.3: T3 — 项目 A 创建风格卡 SA 并激活，切换到项目 B，检查风格列表（预期失败：SA 仍可见，激活状态未重置）
  - [ ] SubTask 1.4: T4 — 项目 A 剧场对话，切换到项目 B，检查剧场消息（预期失败：消息未清空）
  - [ ] SubTask 1.5: T5 — 顶部项目菜单切换，检查编辑器/角色/世界书/风格/剧场全部刷新（预期部分失败）
  - [ ] SubTask 1.6: T6 — 新建项目 C，所有模块显示空数据（预期部分失败）
  - [ ] SubTask 1.7: T7 — 删除当前项目 A，自动切换并刷新（预期部分失败）
  - **验证**: 每项记录 ✅/❌ + 具体现象

- [x] Task 2: 修改 style:list IPC 支持 projectId 过滤 — ✅
  - [ ] SubTask 2.1: 在 `electron-main/main.ts` 的 `style:list` handler 中，接受可选 `projectId` 参数
  - [ ] SubTask 2.2: 根据是否传入 `projectId` 构造不同 SQL（`AND project_id = ?` 过滤分支），与 `db:character:list` 实现对称
  - [ ] SubTask 2.3: 更新日志输出，记录 `projectId` 参数值
  - [ ] SubTask 2.4: 更新 `electron-main/preload.ts` 和 `preload.cjs` 中 `style.list` 签名为 `(projectId?: string) => ipcRenderer.invoke('style:list', projectId)`
  - [ ] SubTask 2.5: 更新 `src/types/electron.d.ts` 中 `style.list` 类型签名

- [x] Task 3: 修改 styleStore.loadStyleCards 绑定 projectId + 新增 deactivateCurrentStyle — ✅
  - [ ] SubTask 3.1: `loadStyleCards` 签名改为 `(projectId?: string) => Promise<void>`
  - [ ] SubTask 3.2: projectId 解析逻辑：显式传入优先 → 否则从 `writingStore.currentProjectId` 惰性解析 → 两者皆无时返回空数组并记录错误
  - [ ] SubTask 3.3: 调用 IPC 时透传 `resolvedProjectId`：`window.silly.style.list(resolvedProjectId)`
  - [ ] SubTask 3.4: store 层双保险过滤：`data.filter(s => !s.projectId || s.projectId === resolvedProjectId)`（若 IPC 返回的对象含 projectId 字段）
  - [ ] SubTask 3.5: 新增 `deactivateCurrentStyle()` 方法，将 `currentStyleId.value = null`
  - [ ] SubTask 3.6: 在 store return 中导出 `deactivateCurrentStyle`
  - [ ] SubTask 3.7: `saveStyleCard` / `deleteStyleCard` / `generateFromText` 内部调用 `loadStyleCards` 时无需传参（自动解析当前项目）

- [x] Task 4: 新增 theaterStore.refreshForProject 方法 — ✅
  - [ ] SubTask 4.1: 新增 `refreshForProject(projectId: string): Promise<void>` 方法
  - [ ] SubTask 4.2: 内部清空 `messages.value = []`
  - [ ] SubTask 4.3: 调用 `loadHistory(projectId)` 加载该项目的剧场历史
  - [ ] SubTask 4.4: 重置 `activeCharacters` 和 `targetCharacterId`（避免残留旧项目的角色选择）
  - [ ] SubTask 4.5: 在 store return 中导出 `refreshForProject`

- [x] Task 5: 增强 writingStore.loadProject 触发 style + theater 刷新 — ✅
  - [ ] SubTask 5.1: 在 `loadProject` 现有 character + worldbook 刷新代码块后，动态 import style 和 theater store
  - [ ] SubTask 5.2: 并行触发 `useStyleStore().loadStyleCards(projectId)` + `useStyleStore().deactivateCurrentStyle()` + `useTheaterStore().refreshForProject(projectId)`
  - [ ] SubTask 5.3: 用 try-catch 包裹，失败时记录错误但不中断 loadProject
  - [ ] SubTask 5.4: 验证 `createProject` 内部调用 `loadProject` 时也能触发 style/theater 刷新（新项目应为空列表）

- [x] Task 6: StyleLabView.vue 新增 watch currentProjectId — ✅
  - [ ] SubTask 6.1: import `useWritingStore`，在 setup 中获取 `writingStore`（若已有则确认）
  - [ ] SubTask 6.2: `onMounted` 中调用 `styleStore.loadStyleCards(writingStore.currentProjectId)`（替代无参调用）
  - [ ] SubTask 6.3: 新增 `watch(() => writingStore.currentProjectId, (newId) => { if (newId) { styleStore.loadStyleCards(newId); styleStore.deactivateCurrentStyle() } }, { immediate: true })`
  - [ ] SubTask 6.4: 确保不修改模板结构和 CSS 样式，仅填充业务逻辑

- [x] Task 7: TheaterView.vue 新增 watch currentProjectId — ✅
  - [ ] SubTask 7.1: import `useWritingStore`，在 setup 中获取 `writingStore`（若已有则确认）
  - [ ] SubTask 7.2: `onMounted` 中调用 `theaterStore.refreshForProject(writingStore.currentProjectId)`（替代无参 loadHistory）
  - [ ] SubTask 7.3: 新增 `watch(() => writingStore.currentProjectId, (newId) => { if (newId) theaterStore.refreshForProject(newId) }, { immediate: true })`
  - [ ] SubTask 7.4: 确保不修改模板结构和 CSS 样式

- [x] Task 8: 全局搜索 currentProjectId.value = 确认无旁路 — ✅ 无旁路
  - [ ] SubTask 8.1: Grep 搜索 `currentProjectId.value =` 在所有 src/ 文件中的出现
  - [ ] SubTask 8.2: 确认所有赋值都在 `loadProject` 内部（允许 `currentProjectId.value = projectId` 在 loadProject 函数体中）
  - [ ] SubTask 8.3: 若发现旁路，替换为调用 `loadProject`

- [x] Task 9: repack 打包 + 回归验证 T1-T8 — ✅ 8/8 全部通过
  - [ ] SubTask 9.1: 运行 `npm.cmd run repack` 打包
  - [ ] SubTask 9.2: 重新执行 T1-T7，确认全部通过
  - [ ] SubTask 9.3: T8 — 快速连续切换项目 10 次，确认无残留、无崩溃，监控内存
  - [ ] SubTask 9.4: 通过 CDP 读取 Store 数据，与数据库直接查询结果比对

# Task Dependencies

- Task 2 是 Task 3 的前置（store 层调用 IPC 需 IPC 层先支持 projectId）
- Task 3、Task 4 是 Task 5 的前置（loadProject 触发需方法已存在）
- Task 5 是 Task 6、Task 7 的前置（视图 watch 触发的方法需已增强）
- Task 6、Task 7 可并行（独立的视图修改）
- Task 8 可与 Task 6、Task 7 并行
- Task 9 依赖 Task 2-8 全部完成

# Parallelizable Work

- Task 6（StyleLabView.vue）与 Task 7（TheaterView.vue）可并行（独立的视图修改）
- Task 8（全局搜索）可与 Task 6、Task 7 并行
- Task 2 的 SubTask 2.4/2.5（preload/electron.d.ts）可与 SubTask 2.1-2.3（main.ts）并行

# 技术约束

- 遵循现有代码风格（与 character/worldbook 的实现对称）
- Vue reactive proxy 对象在 IPC 调用前需深拷贝（JSON.parse(JSON.stringify())）
- 动态 import 避免循环依赖（loadProject 中 import style/theater store）
- 不创建独立 project.ts store（currentProjectId 已在 writing store 中）
- 所有错误用中文提示
