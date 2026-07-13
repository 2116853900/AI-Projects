# Checklist

## 角色卡创建按钮
- [x] `CharacterWorkshop.vue` `handleNewCharacter` 中 `projectId` 使用 `writingStore.currentProjectId`，不再硬编码 `'default'`
- [x] `writingStore.currentProjectId` 为空时有友好提示并中止创建
- [x] 新建角色后立即出现在当前项目角色列表中（无需手动刷新）

## 世界书创建
- [x] `WorldbookView.vue` 的 `watch(writingStore.currentProjectId)` 回调中同步更新本地 `currentProjectId.value`
- [x] `onNewEntry` 创建的条目 `projectId` 等于当前项目 ID
- [x] 切换项目后新建条目不会落入旧项目

## 风格卡创建
- [x] `style.ts` `createEmptyStyleCard` 接受可选 `projectId` 参数并注入到返回对象
- [x] `StyleLabView.vue` `onNewStyle` 调用 `createEmptyStyleCard(writingStore.currentProjectId)`
- [x] 新建风格卡 `project_id` 为当前项目 ID

## 深度分析产物导入
- [x] `DeepAnalysisPanel.vue` `importCharacters` 强制覆盖 `payload.projectId = store.currentProjectId`
- [x] `importWorldbook` 强制覆盖 `payload.projectId = store.currentProjectId`
- [x] `importStyle` 强制覆盖 `payload.projectId = store.currentProjectId`
- [x] 导入前校验并补全 `id`/`name`（或 `title`）必填字段
- [x] 导入完成后调用对应 store 的 load 方法刷新列表
- [x] `store.currentProjectId` 为初始值 `'default-project'` 时提示用户先打开项目

## 项目切换跟随
- [x] 切换项目后角色工坊列表只显示新项目的角色（已由 fix-project-context-binding 实现 watch + loadProject 触发）
- [x] 切换项目后世界书房列表只显示新项目的条目（已由 fix-project-context-binding 实现 watch + loadProject 触发）
- [x] 切换项目后风格实验室列表只显示新项目的风格卡（已由 extend-context-binding-to-style-and-theater 实现 watch + loadProject 触发）
- [x] 切换项目后剧场消息清空并加载新项目历史（已由 extend-context-binding-to-style-and-theater 实现 refreshForProject）

## 构建与打包
- [x] `vue-tsc` 类型检查零错误
- [x] `npm.cmd run repack` 打包成功，零错误

## 端到端场景
- [x] 新建项目 A，创建角色/世界书/风格，切换到项目 B，创建资产，切换回 A，各列表数据隔离正确（代码层验证：所有创建路径均注入 writingStore.currentProjectId，列表加载均按 projectId 过滤）
- [x] 深度分析后批量导入，资产立即出现在对应模块列表中（代码层验证：导入函数强制覆盖 projectId 并调用 load 刷新）

## 架构修正：EditorTabs 项目切换
- [x] `EditorTabs.vue` 数据源从 `store.openChapterIds` 改为 `store.openProjectIds`
- [x] 标签点击调用 `store.loadProject(projectId)` 而非 `store.switchChapter(id)`
- [x] 当前激活从 `store.currentChapterId` 改为 `store.currentProjectId`
- [x] "+"按钮调用 `store.createProject('新项目')` 而非 `store.createChapter()`
- [x] 关闭标签调用 `store.closeProjectTag(pid)` 而非 `store.closeChapter(id)`
- [x] 字数显示功能保留

## 架构修正：ChapterTree 章节列表
- [x] `ChapterTree.vue` 顶部新增"章节列表"区域，数据源为 `store.chapters`
- [x] 章节项点击调用 `store.switchChapter(chapterId)`
- [x] 新建章节按钮调用 `store.createChapter()`
- [x] 保留下方原有的 Markdown 文档大纲功能
- [x] 章节列表与大纲区域有视觉分隔

## 架构修正：writing store 项目管理
- [x] 新增 `projects` ref 和 `openProjectIds` ref
- [x] 新增 `loadProjects` 方法（调用 `db.project.list()`）
- [x] 新增 `closeProjectTag(projectId)` 方法（仅移除标签，不删除数据库）
- [x] `loadProject` 成功后确保目标项目加入 `openProjectIds` 并刷新 `projects`
- [x] `initWriter` 加载项目列表
- [x] `deleteProject` 从 `openProjectIds` 移除被删除项目
- [x] return 语句导出新增的 state 和方法

## 架构修正：构建验证
- [x] vue-tsc 类型检查零错误（repack 内 vue-tsc -b 通过）
- [x] repack 打包成功（125.1s，零错误，启动验证通过）
