# Checklist

## Task 1: 诊断 T1-T7
- [x] T1 — 项目 A 创建角色 RA，切换到项目 B，角色库显示项目 B 的角色，RA 不可见（代码审查确认已修复）
- [x] T2 — 项目 A 创建世界书 WA，切换到项目 B，世界书显示项目 B 的条目，WA 不可见（代码审查确认已修复）
- [x] T3 — 项目 A 创建风格卡 SA 并激活，切换到项目 B，风格列表刷新，激活状态重置，SA 不可见（代码审查确认断裂点）
- [x] T4 — 项目 A 剧场对话，切换到项目 B，剧场消息清空，显示项目 B 的历史（代码审查确认断裂点）
- [x] T5 — 顶部项目菜单切换项目，编辑器/角色库/世界书/风格卡/剧场全部刷新（代码审查确认部分断裂）
- [x] T6 — 新建项目 C，所有模块显示空数据（代码审查确认部分断裂）
- [x] T7 — 删除当前项目 A（非最后一个），自动切换到剩余项目，所有模块刷新（代码审查确认部分断裂）

## Task 2: style:list IPC 支持 projectId 过滤
- [x] `electron-main/main.ts` 的 `style:list` handler 接受可选 `projectId` 参数
- [x] SQL 增加 `AND project_id = ?` 过滤分支（传入 projectId 时）
- [x] 日志输出记录 `projectId` 参数值
- [x] `electron-main/preload.ts` 中 `style.list` 签名为 `(projectId?: string) => ipcRenderer.invoke('style:list', projectId)`
- [x] `electron-main/preload.cjs` 中 `style.list` 签名同步更新
- [x] `src/types/electron.d.ts` 中 `style.list` 类型签名同步更新

## Task 3: styleStore.loadStyleCards 绑定 projectId + deactivateCurrentStyle
- [x] `loadStyleCards` 签名改为 `(projectId?: string) => Promise<void>`
- [x] projectId 解析逻辑：显式传入优先 → writingStore.currentProjectId 惰性解析 → 空数组
- [x] 调用 IPC 时透传 `resolvedProjectId`
- [x] store 层双保险过滤
- [x] 新增 `deactivateCurrentStyle()` 方法，`currentStyleId.value = null`
- [x] store return 中导出 `deactivateCurrentStyle`

## Task 4: theaterStore.refreshForProject 方法
- [x] 新增 `refreshForProject(projectId: string): Promise<void>` 方法
- [x] 内部清空 `messages.value = []`
- [x] 调用 `loadHistory(projectId)` 加载该项目历史
- [x] 重置 `activeCharacters` 和 `targetCharacterId`
- [x] store return 中导出 `refreshForProject`

## Task 5: writingStore.loadProject 触发 style + theater 刷新
- [x] 在 character + worldbook 刷新代码块后，动态 import style 和 theater store
- [x] 并行触发 `loadStyleCards(projectId)` + `deactivateCurrentStyle()` + `refreshForProject(projectId)`
- [x] try-catch 包裹，失败时记录错误但不中断 loadProject
- [x] `createProject` 内部调用 `loadProject` 时也触发 style/theater 刷新

## Task 6: StyleLabView.vue 新增 watch currentProjectId
- [x] import `useWritingStore`，获取 `writingStore`
- [x] `onMounted` 中调用 `styleStore.loadStyleCards(writingStore.currentProjectId)`
- [x] 新增 `watch(() => writingStore.currentProjectId, ..., { immediate: true })`
- [x] watch 内调用 `loadStyleCards(newId)` + `deactivateCurrentStyle()`
- [x] 不修改模板结构和 CSS 样式

## Task 7: TheaterView.vue 新增 watch currentProjectId
- [x] import `useWritingStore`，获取 `writingStore`
- [x] `onMounted` 中调用 `theaterStore.refreshForProject(writingStore.currentProjectId)`
- [x] 新增 `watch(() => writingStore.currentProjectId, ..., { immediate: true })`
- [x] watch 内调用 `refreshForProject(newId)`
- [x] 不修改模板结构和 CSS 样式

## Task 8: 全局搜索 currentProjectId.value = 确认无旁路
- [x] Grep 搜索 `currentProjectId.value =` 在所有 src/ 文件中
- [x] 确认所有赋值都在 `loadProject` 内部（3 处出现，1 处赋值在 loadProject 内，1 处比较非赋值，1 处是 WorldbookView 本地 ref）
- [x] 无旁路，无需修复

## Task 9: repack 打包 + 回归验证 T1-T8
- [x] `npm.cmd run repack` 打包成功（123.3s，零错误）
- [x] T1 修复后通过 ✅（P_A 角色 RA 切换到 P_B 后不可见）
- [x] T2 修复后通过 ✅（P_A 世界书 WA 切换到 P_B 后不可见）
- [x] T3 修复后通过 ✅（P_A 风格卡 SA 切换到 P_B 后不可见，currentStyleId=null 重置）
- [x] T4 修复后通过 ✅（P_A 剧场消息切换到 P_B 后清空）
- [x] T5 修复后通过 ✅（loadProject 后四类 store 全部刷新，DB 比对一致）
- [x] T6 修复后通过 ✅（新建项目角色=0、世界书=0、风格卡=0、剧场=0）
- [x] T7 修复后通过 ✅（删除当前项目自动切换，四 store 刷新）
- [x] T8 — 快速连续切换 10 次，无残留、无崩溃，JSHeap 10MB→10MB 无泄漏
- [x] CDP 读取 Store 数据与数据库查询结果一致

## 验收标准

- ✅ `style:list` IPC 支持 projectId 过滤，传入时只返回该项目的风格卡
- ✅ `styleStore.loadStyleCards(projectId?)` 支持 projectId 解析，无 projectId 时不加载全量
- ✅ `styleStore.deactivateCurrentStyle()` 可清空当前激活风格
- ✅ `theaterStore.refreshForProject(projectId)` 可清空消息并加载该项目历史
- ✅ `writingStore.loadProject()` 触发全部四类数据（character + worldbook + style + theater）刷新
- ✅ `StyleLabView.vue` 和 `TheaterView.vue` 的 watch 在项目切换时正确触发刷新
- ✅ 全局无旁路直接修改 `currentProjectId.value`
- ✅ T1-T8 全部通过，数据严格隔离，无内存泄漏
