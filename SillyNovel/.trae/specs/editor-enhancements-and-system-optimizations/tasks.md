# Tasks

## 任务依赖关系
- Task 5（深度分析增强）和 Task 2（项目移植包前端入口）依赖后端已有 IPC，无代码依赖
- Task 1（智能排版）独立
- Task 3（关闭确认）独立
- Task 4（字体调节）独立
- Task 6（验证）依赖所有前序任务完成
- 可并行：Task 1 + Task 2 + Task 3 + Task 4 + Task 5

---

- [x] Task 1: 智能排版助手
  - [x] SubTask 1.1: writingStore 新增 previousContent 状态和 formatDocument action
    - 文件: `src/stores/writing.ts`
    - 新增 `const previousContent = ref<string | null>(null)`
    - 新增 `async function formatDocument()` action：预检查（空文本/已有格式）→ 调用 `window.silly.ai.call` 非流式 → 返回结果供面板使用
    - System Prompt 按提示词规范（智能分段、对话换行、章节识别、保留原文）
    - 请求参数：`{ model: settingsStore.modelName, messages: [{role:'system',...},{role:'user',content: fullText}], stream: false }`
    - 暴露 `previousContent`、`formatDocument`、`formattingResult`（排版结果 ref）
  - [x] SubTask 1.2: 新建 FormatPreviewPanel.vue 组件
    - 文件: `src/views/writer/FormatPreviewPanel.vue`（新建）
    - 左右分栏：左侧原文只读，右侧排版后效果（Milkdown 渲染或纯 Markdown 展示）
    - 差异高亮：检测新增空行和 `##` 标题行，浅绿色背景标记
    - 底部统计："共调整了 X 处分段、Y 处对话换行、Z 个标题"
    - 三按钮："全部应用"（替换编辑器内容，保存 previousContent，isDirty=true，关闭面板）/ "仅应用段落"（移除 ## 后替换）/ "放弃"（关闭面板）
    - 少于 3 处调整时显示提示
    - 通过 Teleport 挂载到 body，使用 design tokens 样式
  - [x] SubTask 1.3: FloatingToolbar 新增排版按钮
    - 文件: `src/views/writer/FloatingToolbar.vue`
    - 新增"排版"按钮（图标 ¶，title="智能排版"）
    - 点击调用 `store.formatDocument()`，`store.formatting` 为 true 时显示加载旋转图标
    - `store.formattingResult` 非空时打开 FormatPreviewPanel（通过 ref 或 store flag 控制）

- [x] Task 2: 项目移植包前端入口
  - [x] SubTask 2.1: writingStore 新增导出/导入函数
    - 文件: `src/stores/writing.ts`
    - 新增 `async function exportProject()`：调用 `window.silly.project.exportProject(store.currentProjectId)`，处理返回结果（USER_CANCELLED 静默，成功提示）
    - 新增 `async function importProject()`：调用 `window.silly.dialog.showOpenDialog` 选择文件 → `window.silly.project.import(filePath)` → 返回 { conflict, projectId, projectName }
    - 新增 `async function importProjectConfirm(filePath, strategy)`：调用 `window.silly.project.importConfirm(filePath, strategy)` → 成功后 `loadProject(newProjectId)`
    - 新增 `importBanner` ref（导入成功横幅文本，null 表示不显示）
  - [x] SubTask 2.2: SettingsView 新增导出按钮和预览清单
    - 文件: `src/views/SettingsView.vue`
    - form-actions 区域新增"导出项目"按钮
    - 点击后调用 IPC 收集数据（章节数、角色数、世界书数、风格卡数、剧场消息数、总字数），弹出 n-modal 预览清单
    - 预览清单展示项目名称、字数、章节数、角色卡数、世界书条目数、风格卡数、剧场消息数、预计文件大小
    - 用户点击"开始导出"调用 `store.exportProject()`
  - [x] SubTask 2.3: SettingsView 新增导入按钮和冲突解决
    - 文件: `src/views/SettingsView.vue`
    - form-actions 区域新增"导入项目"按钮
    - 点击后选择 .sillynovel 文件 → 调用 `store.importProject()` 获取预览信息
    - 无冲突：直接展示摘要卡片，确认后调用 `importProjectConfirm(filePath, 'overwrite')`（单项目场景）
    - 有冲突：展示对比对话框（双方名称、字数、角色数），提供"覆盖已有项目"/"作为新项目导入"选项
    - 导入成功后显示横幅"'项目名'已成功导入，共恢复X个角色、Y个世界书条目"

- [x] Task 3: 守护式关闭确认增强
  - [x] SubTask 3.1: writingStore 新增 getPendingChangesInfo getter
    - 文件: `src/stores/writing.ts`
    - 新增 `const lastSavedContent = ref<string>('')`（autoSave 成功后更新）
    - 新增 `getPendingChangesInfo` computed：计算 `editorContent.length - lastSavedContent.length` 差值
    - autoSave 成功后同步 `lastSavedContent.value = editorContent.value`
    - 暴露 `getPendingChangesInfo`、`lastSavedContent`
  - [x] SubTask 3.2: App.vue 增强关闭确认逻辑
    - 文件: `src/App.vue`
    - 修改 `onCheckDirty` 逻辑：先检查 `getPendingChangesInfo`，修改量 ≤50 字符时自动 autoSave 并回复 `close`
    - 大量修改时弹出 NaiveUI dialog（保存并关闭 / 放弃修改 / 继续写作）
    - 键盘支持：Enter 触发"保存并关闭"，Esc 触发"继续写作"
    - 自动聚焦"继续写作"按钮（dialog 的 `defaultFocus` 或手动 focus）
    - 项目切换 `loadProject` 前同样检查 getPendingChangesInfo

- [x] Task 4: 沉浸式编辑器字体调节
  - [x] SubTask 4.1: EditorSurface 应用 CSS 变量
    - 文件: `src/views/writer/EditorSurface.vue`
    - .novel-body CSS 改用 `var(--editor-font-family, var(--font-family-serif))`、`var(--editor-font-size, var(--font-size-novel-body))`、`var(--editor-line-height, var(--line-height-novel-body))`
    - onMounted 中读取 localStorage 初始化 CSS 变量到 `editorMountPoint` 或根元素
  - [x] SubTask 4.2: 新建 FontSettingsPopover.vue
    - 文件: `src/views/writer/FontSettingsPopover.vue`（新建）
    - 字号滑块（12-24px），拖拽实时应用
    - 三个预设主题按钮：经典写作（宋体 16px/1.8）、护眼模式（楷体 18px/2.0）、紧凑审阅（黑体 14px/1.5）
    - 应用方式：设置 CSS 变量到 `document.documentElement.style`
    - 持久化：localStorage 键 `sillynovel-editor-preset`（防抖 200ms）
  - [x] SubTask 4.3: FloatingToolbar 新增齿轮按钮
    - 文件: `src/views/writer/FloatingToolbar.vue`
    - 新增"显示设置"齿轮按钮，n-popover 包裹 FontSettingsPopover
    - 编辑器右下角状态栏增加"Aa"快捷控件（n-popover 包裹 FontSettingsPopover）

- [x] Task 5: 深度分析动态分段增强
  - [x] SubTask 5.1: segmentText 支持参数化 maxSegmentTokens
    - 文件: `electron-main/workers/distill-worker-entry.ts`
    - 修改 `segmentText(text, maxLen)` 调用点：从 `apiConfig` 读取模型类型，云端默认 24000，本地默认 6000
    - 传递 maxLen 给 segmentText
  - [x] SubTask 5.2: DeepAnalysisPanel 新增预估面板
    - 文件: `src/views/writer/DeepAnalysisPanel.vue`
    - 新增 `showEstimate` ref，点击"开始深度分析"先展示预估面板
    - 预估内容：文本总字数、预计分段数（文本长度/maxSegmentTokens）、预计耗时（段数×30秒）、预计 Token
    - "确认开始"按钮触发实际分析，"取消"退出
  - [x] SubTask 5.3: DeepAnalysisPanel 新增暂停按钮
    - 文件: `src/views/writer/DeepAnalysisPanel.vue`
    - 新增 `isPaused` ref，"暂停"按钮切换状态
    - 暂停时循环中检查 `isPaused`，停止发送后续分段
    - 按钮文字在"暂停"/"继续"间切换
  - [x] SubTask 5.4: DeepAnalysisPanel 新增成果卡片
    - 文件: `src/views/writer/DeepAnalysisPanel.vue`
    - 分析结束后（完成/取消/暂停手动结束）显示成果卡片
    - 角色以标签展示姓名和核心人设，点击跳转 `/characters`
    - 世界书条目以列表显示标题，点击跳转 `/worldbook`

- [x] Task 6: 构建验证与交付
  - [x] SubTask 6.1: 运行 npm run build 确保零类型错误
  - [x] SubTask 6.2: 运行 npm test 确保测试通过（如有）
  - [x] SubTask 6.3: 运行 npm run repack 覆盖 exe

# Task Dependencies
- Task 6 依赖 Task 1-5 全部完成
- Task 1-5 之间无依赖，可并行
