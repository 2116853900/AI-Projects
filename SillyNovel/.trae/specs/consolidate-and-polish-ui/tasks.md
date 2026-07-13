# Tasks

- [x] Task 1: 移除顶部菜单栏并统一收敛到设置入口
  - [x] SubTask 1.1: 清理 AppTitlebar.vue 中 File/Edit/View/Window/Help 等顶部菜单相关 DOM 与样式
  - [x] SubTask 1.2: 确认 AppRail.vue 中设置齿轮入口可用，并在点击时导航到 /settings
  - [x] SubTask 1.3: 运行 `npm run build` 验证编译通过

- [x] Task 2: 设置页新增文档资源库目录与日志输出目录
  - [x] SubTask 2.1: 在 settings store 新增 `libraryPath` 与 `logPath` 状态及 IPC 读写方法
  - [x] SubTask 2.2: 在 SettingsView.vue 中新增"文档资源库目录"和"日志输出目录"表单项，含浏览按钮
  - [x] SubTask 2.3: 在 ConfigStore 中新增 `libraryPath` 与 `logPath` 默认值为空字符串，并支持持久化
  - [x] SubTask 2.4: 在主进程实现 `settings:get/set` 对 `libraryPath` / `logPath` 的读取与保存
  - [x] SubTask 2.5: 验证保存后重启应用配置可恢复

- [x] Task 3: 章节标签页支持真实章节切换
  - [x] SubTask 3.1: 将 EditorTabs.vue 的 tabs 与 writing store / db chapter 列表绑定
  - [x] SubTask 3.2: 点击标签时调用 writing store 切换当前章节并加载对应 content
  - [x] SubTask 3.3: 关闭标签时仅移除标签视图，不删除章节数据
  - [x] SubTask 3.4: 调整标签样式，宽度随标题内容自适应，最小宽度保证可读
  - [x] SubTask 3.5: 验证新建章节后标签自动出现并切换

- [x] Task 4: 章节导航支持三级层级与点击跳转
  - [x] SubTask 4.1: 修改 ChapterTree.vue parseHeadings 逻辑，支持 `# 卷`、`## 章`、`### 节` 三级层级
  - [x] SubTask 4.2: 点击章节树节点时，调用 EditorSurface 提供的滚动定位方法跳转到对应标题
  - [x] SubTask 4.3: 右键菜单支持"新建子章节"，在当前节点下插入对应层级的新标题
  - [x] SubTask 4.4: 验证 WPS 式点击跳转在较长文档中可正确定位

- [x] Task 5: 底部状态栏增强模型与进度信息
  - [x] SubTask 5.1: 在 AppStatusBar.vue 中扩展 items 插槽或 props，支持模型/提供商/字数进度显示
  - [x] SubTask 5.2: 在 App.vue 中组合状态栏数据，注入当前模型、提供商、目标字数/当前字数/百分比
  - [x] SubTask 5.3: 验证写作页状态栏显示"deepseek-v4-flash"、"OpenAI 兼容"与字数进度

- [x] Task 6: 浮动工具栏迁移到固定工具区
  - [x] SubTask 6.1: 移除或隐藏 FloatingToolbar.vue 的悬浮显示逻辑，改为 EditorTabs 下方或上下文面板侧边的固定工具区
  - [x] SubTask 6.2: 固定工具区保留续写/仿写/询问角色/世界书 4 个入口，样式沿用 design tokens
  - [x] SubTask 6.3: 保留 Ctrl+Enter 续写快捷键与右键仿写菜单
  - [x] SubTask 6.4: 验证点击固定工具区按钮功能与之前一致

- [x] Task 7: 角色工坊编辑按钮修复与收起动画优化
  - [x] SubTask 7.1: 在 DetailPanel.vue 中为"编辑"按钮绑定点击事件，进入编辑模式
  - [x] SubTask 7.2: 编辑模式下角色名称与字段组变为可编辑，保存时调用 store.saveCharacter
  - [x] SubTask 7.3: 在 CharacterWorkshop.vue 中实现详情面板折叠/展开状态与箭头按钮
  - [x] SubTask 7.4: 使用 CSS transition（0.25s ease）平滑过渡详情面板宽度
  - [x] SubTask 7.5: 验证编辑按钮可正常修改并保存角色信息

- [x] Task 8: 默认模型升级为 deepseek-v4-flash
  - [x] SubTask 8.1: 修改 ConfigStore.ts 中 DEFAULT_CONFIG.apiConfig.model 为 `deepseek-v4-flash`
  - [x] SubTask 8.2: 修改 settings store 中 modelName 默认值为 `deepseek-v4-flash`
  - [x] SubTask 8.3: 修改 main.ts 中所有 `deepseek-chat` fallback 默认值为 `deepseek-v4-flash`
  - [x] SubTask 8.4: 修改 SettingsView.vue 中模型名称 placeholder 为 `deepseek-v4-flash`
  - [x] SubTask 8.5: 验证设置页默认显示 deepseek-v4-flash

# Task Dependencies

- Task 2 依赖 Task 1（设置入口确认后才能安全地添加配置项）
- Task 5 依赖 Task 8（状态栏模型信息需要默认模型已升级）
- Task 4 依赖 Task 3（章节树跳转需先与编辑器章节内容联动）
- 其余任务可并行执行
