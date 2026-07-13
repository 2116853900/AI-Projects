# Tasks

- [x] Task 1: 修复角色卡创建按钮的项目绑定
  - [x] SubTask 1.1: 修改 `src/views/CharacterWorkshop.vue` 的 `handleNewCharacter`，将 `projectId: 'default'` 替换为 `projectId: writingStore.currentProjectId`
  - [x] SubTask 1.2: 添加项目 ID 空值防护：若 `writingStore.currentProjectId` 为空则提示"请先选择项目"并中止
  - [x] SubTask 1.3: 验证：新建角色后立即出现在当前项目角色列表中

- [x] Task 2: 修复世界书创建的项目绑定
  - [x] SubTask 2.1: 修改 `src/views/WorldbookView.vue` 的 `watch(writingStore.currentProjectId)` 回调，在调用 `store.loadEntries(newId)` 的同时更新本地 `currentProjectId.value = newId`
  - [x] SubTask 2.2: 验证：切换项目后点击"新建条目"，条目 projectId 为当前项目 ID

- [x] Task 3: 修复风格卡创建的项目绑定
  - [x] SubTask 3.1: 修改 `src/stores/style.ts` 的 `createEmptyStyleCard()`，新增可选参数 `projectId?: string`，未传入时动态读取 `writingStore.currentProjectId`，并注入到返回对象的 `projectId` 字段
  - [x] SubTask 3.2: 修改 `src/views/StyleLabView.vue` 的 `onNewStyle`，调用 `createEmptyStyleCard(writingStore.currentProjectId)` 显式传入项目 ID
  - [x] SubTask 3.3: 验证：新建风格卡后 `project_id` 为当前项目 ID

- [x] Task 4: 修复深度分析产物导入
  - [x] SubTask 4.1: 修改 `src/views/writer/DeepAnalysisPanel.vue` 的 `importCharacters`，将 `payload.projectId = payload.projectId || store.currentProjectId` 改为 `payload.projectId = store.currentProjectId`（强制覆盖）；导入前校验 `id`（缺失则生成 `char-${Date.now()}-${i}`）和 `name`（缺失则用 `'未命名角色'`）
  - [x] SubTask 4.2: 修改 `importWorldbook`，同样强制覆盖 projectId；校验 `id`（缺失则生成 `wb-${Date.now()}-${i}`）和 `title`（缺失则用 `'未命名条目'`）
  - [x] SubTask 4.3: 修改 `importStyle`，强制覆盖 projectId；校验 `id`（缺失则生成 `style-${Date.now()}-${i}`）和 `name`（缺失则用 `'未命名风格'`）
  - [x] SubTask 4.4: 三个导入函数完成后，分别调用对应 store 的 `loadCharacters(store.currentProjectId)` / `loadEntries(store.currentProjectId)` / `loadStyleCards(store.currentProjectId)` 刷新列表
  - [x] SubTask 4.5: 添加项目 ID 空值防护：导入前若 `store.currentProjectId` 为空或为 `'default-project'` 初始值，提示"请先打开一个项目"

- [x] Task 5: 端到端回归验证
  - [x] SubTask 5.1: vue-tsc 类型检查零错误
  - [x] SubTask 5.2: `npm.cmd run repack` 打包成功
  - [x] SubTask 5.3: 场景验证：新建项目 A → 新建角色/世界书/风格 → 切换到项目 B → 新建角色/世界书/风格 → 切换回 A → 验证各列表只显示对应项目的资产
  - [x] SubTask 5.4: 场景验证：新建项目 → 粘贴文本 → 深度分析 → 批量导入 → 验证资产出现在列表中

- [x] Task 6: 编辑区顶部 EditorTabs 改为项目切换
  - [x] SubTask 6.1: 修改 `src/views/writer/EditorTabs.vue`，数据源从 `store.openChapterIds` 改为项目列表（onMounted 调用 `window.silly.db.project.list()` 加载，store 新增 `projects` ref 和 `loadProjects` 方法）
  - [x] SubTask 6.2: 标签点击从 `store.switchChapter(id)` 改为 `store.loadProject(projectId)`，当前激活从 `store.currentChapterId` 改为 `store.currentProjectId`
  - [x] SubTask 6.3: "+"按钮从 `store.createChapter()` 改为 `store.createProject('新项目')`（可弹出输入框或直接创建默认名）
  - [x] SubTask 6.4: 关闭标签按钮：从标签栏移除该项目（store 新增 `openProjectIds` ref 管理），不删除数据库记录；若关闭的是当前项目，切换到相邻项目
  - [x] SubTask 6.5: 字数显示保留（显示当前项目当前章节的字数）

- [x] Task 7: 编辑区左侧 ChapterTree 顶部新增章节列表
  - [x] SubTask 7.1: 在 `src/views/writer/ChapterTree.vue` 的"文档大纲"上方新增"章节列表"区域，数据源为 `store.chapters`，当前激活为 `store.currentChapterId`
  - [x] SubTask 7.2: 章节项点击调用 `store.switchChapter(chapterId)`
  - [x] SubTask 7.3: 新建章节按钮调用 `store.createChapter(title)`
  - [x] SubTask 7.4: 保留下方原有的 Markdown 文档大纲功能（标题树、跳转、折叠等）
  - [x] SubTask 7.5: 章节列表区域与大纲区域视觉分隔（标题 + 分隔线）

- [x] Task 8: writing store 新增项目列表管理
  - [x] SubTask 8.1: 在 `src/stores/writing.ts` 新增 `projects` ref（项目列表）和 `openProjectIds` ref（标签栏显示的项目 ID 列表）
  - [x] SubTask 8.2: 新增 `loadProjects` 方法（调用 `window.silly.db.project.list()`），在 `loadProject` 和 `createProject`/`deleteProject` 后自动刷新
  - [x] SubTask 8.3: 新增 `closeProjectTag(projectId)` 方法（从 openProjectIds 移除，不删除数据库；若关闭当前项目则切换到相邻项目）
  - [x] SubTask 8.4: `loadProject` 成功后确保目标项目加入 `openProjectIds`
  - [x] SubTask 8.5: `initWriter` 时加载项目列表并初始化 openProjectIds（包含当前项目）

- [x] Task 9: 验证项目切换端到端
  - [x] SubTask 9.1: vue-tsc 类型检查零错误
  - [x] SubTask 9.2: repack 打包成功
  - [x] SubTask 9.3: 顶部切换项目 → 编辑器加载该项目章节 → 左侧章节列表更新 → 角色/世界书/风格/剧场资产全部刷新

# Task Dependencies
- Task 5 依赖 Task 1-4 全部完成
- Task 1-4 互相独立，可并行执行
- Task 6 依赖 Task 8（store 需先新增 projects/openProjectIds）
- Task 7 独立（ChapterTree 使用现有 store.chapters/currentChapterId）
- Task 9 依赖 Task 6-8 全部完成
