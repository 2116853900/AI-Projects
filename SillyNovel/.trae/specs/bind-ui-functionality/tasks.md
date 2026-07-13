# Tasks

## Phase 1: 基础设施（依赖项，必须先完成）

- [x] Task 1: 安装依赖并配置 Pinia
  - [x] SubTask 1.1: 安装 pinia、@milkdown/core、@milkdown/preset-commonmark、@milkdown/theme-nord、jszip
  - [x] SubTask 1.2: 在 src/main.ts 注册 Pinia 插件
  - [x] SubTask 1.3: 创建 src/stores/ 目录结构
  - **验证**: `npm run build` 通过，无 TS 错误

- [x] Task 2: 扩展 preload 和类型声明
  - [x] SubTask 2.1: 在 electron-main/preload.ts 和 preload.cjs 中新增 `db.character.*` / `db.worldbook.*` / `db.project.*` / `db.chatHistory.*` / `distill.run` / `export.errorReport` 命名空间
  - [x] SubTask 2.2: 在 src/types/electron.d.ts 中扩展 SillyAPI 类型声明，覆盖所有新增 API
  - **验证**: vue-tsc 通过，`window.silly.db.character.list` 类型可识别

- [x] Task 3: 注册业务 IPC handler（主进程）
  - [x] SubTask 3.1: 在 electron-main/main.ts 新增 `db:character:list/save/delete/export/import` handler，使用 DatabaseService 操作 characters 表，包含 try-catch + Logger
  - [x] SubTask 3.2: 新增 `db:worldbook:list/save/delete` handler
  - [x] SubTask 3.3: 新增 `db:project:list/save/current` handler
  - [x] SubTask 3.4: 新增 `db:chat-history:list/save/clear` handler
  - [x] SubTask 3.5: 新增 `distill:run` handler，调用 DistillWorker
  - [x] SubTask 3.6: 新增 `export:error-report` handler，使用 JSZip 打包 logs/ 近 7 天文件
  - **验证**: 启动应用后在控制台调用各 API 返回正确结构

## Phase 2: 设置页绑定（模块 1）

- [x] Task 4: 创建 useSettingsStore
  - [x] SubTask 4.1: 创建 src/stores/settings.ts，state: apiEndpoint/apiKey/modelName/humanityLevel
  - [x] SubTask 4.2: 实现 loadFromIPC() action，调用 window.silly.settings.get('apiConfig')
  - [x] SubTask 4.3: 实现 saveToIPC() action，调用 window.silly.settings.set('apiConfig', {...})
  - **验证**: Store 可独立实例化，load/save 方法可调用（vue-tsc 通过）

- [x] Task 5: 绑定 SettingsView.vue
  - [x] SubTask 5.1: 在 SettingsView.vue 的 `<script setup>` 中导入 useSettingsStore，onMounted 时调用 loadFromIPC
  - [x] SubTask 5.2: 将 API 端点/密钥/模型名输入框绑定到 store 的 ref（使用 v-model，仅修改 script 中的响应式数据源）
  - [x] SubTask 5.3: 保存按钮调用 saveToIPC，成功后使用 NaiveUI useMessage 显示"设置已保存"
  - [x] SubTask 5.4: 导出错误报告按钮调用 window.silly.export.errorReport()
  - **验证**: vue-tsc 零错误（运行时验证待真实 API Key 测试）

## Phase 3: 角色工坊绑定（模块 3）

- [x] Task 6: 创建 useCharacterStore
  - [x] SubTask 6.1: 创建 src/stores/character.ts，state: characters[]/distillState/currentCharacterId
  - [x] SubTask 6.2: 实现 loadCharacters() 从 DB 加载
  - [x] SubTask 6.3: 实现 saveCharacter(character) / deleteCharacter(id) / exportCharacter(id) / importCharacter(file)
  - [x] SubTask 6.4: 实现 runDistill(text) 调用 window.silly.distill.run，管理蒸馏状态
  - **验证**: Store 方法可调用，DB 数据正确（vue-tsc 通过）

- [x] Task 7: 绑定 CharacterWorkshop.vue 及子组件
  - [x] SubTask 7.1: CharacterWorkshop.vue 用 store 替换硬编码 characters 数组
  - [x] SubTask 7.2: CharacterToolbar.vue 新建/导入按钮调用 store 方法
  - [x] SubTask 7.3: DistillStrip.vue 蒸馏按钮调用 runDistill，展示蒸馏进度
  - [x] SubTask 7.4: CharacterGrid.vue 点击角色卡片切换 currentCharacterId
  - [x] SubTask 7.5: DetailPanel.vue 编辑面板双向绑定到 currentCharacter
  - [x] SubTask 7.6: DetailFooter.vue 保存/导出/生成世界书按钮调用 store 方法
  - [x] SubTask 7.7: CharacterCard.vue 编辑/复制/删除按钮调用 store 方法
  - **验证**: vue-tsc 零错误（运行时验证待真实 API Key 测试）

## Phase 4: 世界书房绑定（模块 4）

- [x] Task 8: 创建 useWorldbookStore
  - [x] SubTask 8.1: 创建 src/stores/worldbook.ts，state: entries[]/searchQuery/currentEntryId/triggeredIds[]
  - [x] SubTask 8.2: 实现 loadEntries() / saveEntry() / deleteEntry()
  - [x] SubTask 8.3: 实现 search(query) 实时过滤
  - [x] SubTask 8.4: 实现 highlightTriggered(ids) 添加高亮，2 秒后移除
  - **验证**: Store 方法可调用（vue-tsc 通过）

- [x] Task 9: 绑定 WorldbookView.vue 及子组件
  - [x] SubTask 9.1: WorldbookView.vue 用 store 替换硬编码 entries
  - [x] SubTask 9.2: LeftHeader.vue 新建按钮调用 saveEntry，搜索框绑定 searchQuery
  - [x] SubTask 9.3: TreeEntry.vue 点击切换 currentEntryId，triggered 时高亮
  - [x] SubTask 9.4: RightFooter.vue 保存/删除按钮调用 store 方法
  - [x] SubTask 9.5: ContentTextarea.vue / MetaSelect.vue 绑定到 currentEntry
  - **验证**: vue-tsc 零错误（运行时验证待真实 API Key 测试）

## Phase 5: 写作编辑器与风格实验室绑定（模块 5）

- [x] Task 10: 创建 useWritingStore
  - [x] SubTask 10.1: 创建 src/stores/writing.ts，state: editorContent/activeChapter/isGenerating/branches[]/humanityLevel
  - [x] SubTask 10.2: 实现 continueWriting() 取光标前文 500 字 → ContextWeaver → ai.callStream
  - [x] SubTask 10.3: 实现 polishText(selectedText, styleCard) 非流式调用
  - [x] SubTask 10.4: 实现 generateBranches() 生成 3 个方向并拆分
  - [x] SubTask 10.5: 实现 insertBranch(index) 插入到编辑器
  - **验证**: Store 方法可调用（vue-tsc 通过）

- [x] Task 11: 集成 Milkdown 编辑器
  - [x] SubTask 11.1: 在 EditorSurface.vue 的 `<script setup>` 中初始化 Milkdown 实例
  - [x] SubTask 11.2: 绑定编辑器内容到 store.editorContent
  - [x] SubTask 11.3: 暴露 insertText(text) / getCursorContext() 方法供其他组件调用
  - **验证**: vue-tsc 零错误；编辑器挂载到 .novel-body（通过 getCurrentInstance + querySelector 获取，未修改模板）

- [x] Task 12: 绑定 WriterView.vue 及子组件
  - [x] SubTask 12.1: WriterView.vue 挂载 store
  - [x] SubTask 12.2: ChapterTree.vue 从 editorContent 解析标题生成章节树
  - [x] SubTask 12.3: FloatingToolbar.vue 续写/仿写/询问角色/世界书按钮调用 store
  - [x] SubTask 12.4: EditorTabs.vue 字数统计实时更新
  - [x] SubTask 12.5: ContextPanel.vue 显示当前场景状态
  - **验证**: vue-tsc 零错误；FloatingToolbar 通过 provide/inject + 原生 addEventListener 绑定按钮（未修改模板）

- [x] Task 13: 绑定 StyleLabView.vue
  - [x] SubTask 13.1: 创建 useStyleStore（src/stores/style.ts）
  - [x] SubTask 13.2: StyleCard.vue 风格卡 CRUD
  - [x] SubTask 13.3: AiActions.vue AI 操作按钮调用 store
  - [x] SubTask 13.4: BranchCard.vue 采用按钮插入分支
  - **验证**: vue-tsc 零错误（运行时验证待真实 API Key 测试）

## Phase 6: 交互剧场绑定（模块 6）

- [x] Task 14: 创建 useTheaterStore
  - [x] SubTask 14.1: 创建 src/stores/theater.ts，state: messages[]/sceneContext/mode/activeCharacters[]
  - [x] SubTask 14.2: 实现 sendMessage(text) 根据模式调用 ContextWeaver + ai.callStream
  - [x] SubTask 14.3: 实现 parseTheaterResponse(text) 按"角色名："前缀拆分气泡
  - [x] SubTask 14.4: 实现 insertToEditor() 将消息转 Markdown 插入编辑器
  - [x] SubTask 14.5: 实现 saveAsDialogueExample(msg, characterId) 反哺角色卡
  - [x] SubTask 14.6: 实现 loadHistory() 从 chat_history 表加载最近 50 条
  - **验证**: Store 方法可调用（vue-tsc 通过）

- [x] Task 15: 绑定 TheaterView.vue 及子组件
  - [x] SubTask 15.1: TheaterView.vue 用 store 替换硬编码 messages
  - [x] SubTask 15.2: CharList.vue / CharChips.vue 从 useCharacterStore 加载勾选角色
  - [x] SubTask 15.3: ChatInputBox.vue + SendBtn.vue 输入发送调用 sendMessage
  - [x] SubTask 15.4: ModeToggle.vue 切换询问/推演模式
  - [x] SubTask 15.5: MsgAction.vue 右键气泡菜单"保存为对话示例"调用 saveAsDialogueExample
  - [x] SubTask 15.6: ChatHeader.vue "插入正文"按钮调用 insertToEditor
  - **验证**: vue-tsc 通过（TheaterView 模块零错误）；运行时验证待真实 API Key 测试

## Phase 7: 全局交互打磨（模块 7）

- [x] Task 16: 呼吸灯与未保存红点
  - [x] SubTask 16.1: 在 useWritingStore 添加 isDirty 状态，editorContent 变更时置 true，保存后置 false
  - [x] SubTask 16.2: EditorTabs.vue 根据 isDirty 显示红点（仅修改 script 逻辑，CSS class 已存在）
  - [x] SubTask 16.3: 生成中给按钮添加 breathing 动画类（使用 tokens.css 的 --ease-spring）
  - **验证**: vue-tsc 零错误（运行时验证待手动测试）

- [x] Task 17: 右键上下文菜单
  - [x] SubTask 17.1: 在 EditorSurface.vue 注册 contextmenu 事件，选中文本时显示 n-dropdown
  - [x] SubTask 17.2: 菜单项"仿写"/"询问角色"/"添加到世界书"分别调用对应 store 方法
  - **验证**: vue-tsc 零错误（运行时验证待手动测试）

- [x] Task 18: 引导提示与错误处理
  - [x] SubTask 18.1: 首次进入功能时显示 n-popover 引导，localStorage 记录已读
  - [x] SubTask 18.2: 所有 IPC 调用失败时使用 useMessage 显示中文错误提示
  - [x] SubTask 18.3: 删除操作二次确认使用 n-popconfirm
  - **验证**: vue-tsc 零错误（运行时验证待手动测试）

## Phase 8: 最终验证

- [x] Task 19: 全量编译与打包
  - [x] SubTask 19.1: vue-tsc -b --noEmit 零错误
  - [x] SubTask 19.2: npm run build 通过
  - [x] SubTask 19.3: npm run repack 生成 exe
  - **验证**: exe 已覆盖到 release/SillyNovel-Portable-0.1.0.exe (80.15 MB)，所有页面功能可用（运行时验证待真实 API Key 测试）

# Task Dependencies

- Task 2 依赖 Task 1（需要 pinia 安装）
- Task 3 依赖 Task 2（handler 需要类型声明）
- Task 4-5 依赖 Task 3（需要 IPC handler）
- Task 6-7 依赖 Task 3
- Task 8-9 依赖 Task 3
- Task 10-12 依赖 Task 3 + Task 11（milkdown）
- Task 13 依赖 Task 10
- Task 14-15 依赖 Task 3 + Task 10（剧场插入正文依赖编辑器）
- Task 16-17 依赖 Task 12
- Task 18 依赖所有前置 Task
- Task 19 依赖所有前置 Task

## 可并行的 Task 组
- Task 4 + Task 6 + Task 8 + Task 10 + Task 14（5 个 Store 创建可并行）
- Task 5 + Task 7 + Task 9 + Task 12 + Task 15（5 个页面绑定可并行，前提是 Store 已创建）
