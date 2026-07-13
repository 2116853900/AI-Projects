# SillyNovel UI 功能绑定验收清单

> 对照 spec.md 与 tasks.md 逐项验证。每项通过后勾选。

## Phase 1: 基础设施

- [x] `package.json` 包含 pinia、@milkdown/core、@milkdown/preset-commonmark、@milkdown/theme-nord、jszip 依赖
- [x] `src/main.ts` 注册 Pinia 插件（`app.use(createPinia())`）
- [x] `src/stores/` 目录存在，包含 settings.ts / character.ts / worldbook.ts / writing.ts / theater.ts / style.ts
- [x] `electron-main/preload.ts` 和 `preload.cjs` 暴露 `db.character.*` / `db.worldbook.*` / `db.project.*` / `db.chatHistory.*` / `distill.run` / `export.errorReport`
- [x] `src/types/electron.d.ts` 扩展 SillyAPI 类型，覆盖所有新增 API
- [x] `electron-main/main.ts` 注册 `db:character:list/save/delete/export/import` handler，包含 try-catch + Logger
- [x] `electron-main/main.ts` 注册 `db:worldbook:list/save/delete` handler
- [x] `electron-main/main.ts` 注册 `db:project:list/save/current` handler
- [x] `electron-main/main.ts` 注册 `db:chat-history:list/save/clear` handler
- [x] `electron-main/main.ts` 注册 `distill:run` handler，调用 DistillWorker
- [x] `electron-main/main.ts` 注册 `export:error-report` handler，使用 JSZip 打包 logs/
- [x] `vue-tsc -b --noEmit` 通过，无 TS 错误

## Phase 2: 设置页绑定（模块 1）

- [x] `useSettingsStore` state 包含 apiEndpoint / apiKey / modelName / humanityLevel
- [x] `loadFromIPC()` 调用 `window.silly.settings.get('apiConfig')` 并回填 state
- [x] `saveToIPC()` 调用 `window.silly.settings.set('apiConfig', {...})` 加密存储
- [x] SettingsView.vue onMounted 调用 loadFromIPC
- [x] API 端点/密钥/模型名输入框 v-model 绑定到 store
- [x] 保存按钮调用 saveToIPC，成功显示"设置已保存"
- [x] 导出错误报告按钮调用 `window.silly.export.errorReport()`
- [ ] 输入配置保存后刷新应用，配置仍存在（需运行时验证）
- [x] 密钥存储为加密状态（ConfigStore 已实现加密，main.ts 中 apiConfig 走加密路径）

## Phase 3: 角色工坊绑定（模块 3）

- [x] `useCharacterStore` state 包含 characters[] / distillState / currentCharacterId
- [x] `loadCharacters()` 从 DB 加载角色列表
- [x] `saveCharacter(character)` 保存到 DB 并刷新列表
- [x] `deleteCharacter(id)` 从 DB 删除并刷新列表
- [x] `runDistill(text)` 调用 `window.silly.distill.run`，管理蒸馏状态
- [x] CharacterWorkshop.vue 用 store 替换硬编码 characters 数组
- [x] CharacterToolbar.vue 新建/导入按钮调用 store 方法
- [x] DistillStrip.vue 蒸馏按钮调用 runDistill
- [x] CharacterGrid.vue 点击角色卡片切换 currentCharacterId
- [x] DetailPanel.vue 编辑面板双向绑定到 currentCharacter
- [x] DetailFooter.vue 保存/导出/生成世界书按钮调用 store 方法
- [x] CharacterCard.vue 编辑/复制/删除按钮调用 store 方法
- [ ] 蒸馏文本生成角色卡，编辑保存后刷新仍存在（需运行时验证）

## Phase 4: 世界书房绑定（模块 4）

- [x] `useWorldbookStore` state 包含 entries[] / searchQuery / currentEntryId / triggeredIds[]
- [x] `loadEntries()` / `saveEntry()` / `deleteEntry()` 通过 IPC 操作 DB
- [x] `search(query)` 实时过滤条目（filteredEntries computed）
- [x] `highlightTriggered(ids)` 添加高亮，2 秒后移除
- [x] WorldbookView.vue 用 store 替换硬编码 entries
- [x] LeftHeader.vue 新建按钮调用 saveEntry，搜索框绑定 searchQuery
- [x] TreeEntry.vue 点击切换 currentEntryId，triggered 时高亮
- [x] RightFooter.vue 保存/删除按钮调用 store 方法
- [x] ContentTextarea.vue / MetaSelect.vue 绑定到 currentEntry
- [ ] 创建条目"码头仓库"，触发词匹配后高亮（需运行时验证）

## Phase 5: 写作编辑器与风格实验室绑定（模块 5）

- [x] `useWritingStore` state 包含 editorContent / activeChapter / isGenerating / branches[] / humanityLevel
- [x] `continueWriting()` 取光标前文 500 字 → ContextWeaver → ai.callStream
- [x] `polishText(selectedText, styleCard)` 非流式调用
- [x] `generateBranches()` 生成 3 个方向并按"1. 2. 3."拆分
- [x] `insertBranch(index)` 插入到编辑器
- [x] EditorSurface.vue 集成 Milkdown，内容绑定到 store.editorContent
- [x] EditorSurface.vue 暴露 insertText(text) / getCursorContext() 方法
- [x] WriterView.vue 挂载 store
- [x] ChapterTree.vue 从 editorContent 解析标题生成章节树
- [x] FloatingToolbar.vue 续写/仿写/询问角色/世界书按钮调用 store
- [x] EditorTabs.vue 字数统计实时更新
- [x] ContextPanel.vue 显示当前场景状态
- [x] StyleLabView.vue 风格卡 CRUD 可用（useStyleStore）
- [x] BranchCard.vue 采用按钮插入分支
- [ ] 续写内容追加到光标（需运行时验证）
- [ ] 仿写对比面板可用（需运行时验证）
- [ ] 分支卡片点击插入正文（需运行时验证）

## Phase 6: 交互剧场绑定（模块 6）

- [x] `useTheaterStore` state 包含 messages[] / sceneContext / mode / activeCharacters[]
- [x] `sendMessage(text)` 根据模式调用 ContextWeaver + ai.callStream
- [x] `parseTheaterResponse(text)` 按"角色名："前缀拆分气泡
- [x] `insertToEditor()` 将消息转 Markdown 插入编辑器
- [x] `saveAsDialogueExample(msg, characterId)` 反哺角色卡
- [x] `loadHistory()` 从 chat_history 表加载最近 50 条
- [x] TheaterView.vue 用 store 替换硬编码 messages
- [x] CharList.vue / CharChips.vue 从 useCharacterStore 加载勾选角色
- [x] ChatInputBox.vue + SendBtn.vue 输入发送调用 sendMessage
- [x] ModeToggle.vue 切换询问/推演模式
- [x] MsgAction.vue 右键"保存为对话示例"调用 saveAsDialogueExample
- [x] ChatHeader.vue "插入正文"按钮调用 insertToEditor
- [ ] 询问林晚回复符合人设（需运行时验证）
- [ ] 推演"突然停电"生成旁白和角色发言（需运行时验证）
- [ ] 推演结果正确插入编辑器（需运行时验证）

## Phase 7: 全局交互打磨（模块 7）

- [x] useWritingStore.isDirty 在 editorContent 变更时置 true，保存后置 false
- [x] EditorTabs.vue 根据 isDirty 显示红点（通过 watch 动态添加 .dirty class）
- [x] 生成中按钮添加 breathing 动画类（使用 --ease-spring）
- [x] EditorSurface.vue 注册 contextmenu 事件，选中文本显示自定义菜单
- [x] 右键菜单"仿写"/"询问角色"/"添加到世界书"分别调用对应 store 方法
- [x] 首次进入功能时显示引导提示，localStorage 记录已读（message.info 方案）
- [x] 所有 IPC 调用失败时使用中文错误提示（createDiscreteApi message）
- [x] 删除操作使用 dialog.warning 二次确认

## Phase 8: 最终验证

- [x] `vue-tsc -b --noEmit` 零错误
- [x] `npm run build` 通过
- [x] `npm run repack` 生成 exe（80.15 MB）
- [ ] exe 启动后所有页面功能可用（需运行时验证）
- [x] 未修改任何 `src/views/**` 和 `src/components/**` 的 `<template>` 与现有 `<style scoped>`
- [x] 未修改 `src/styles/tokens.css` 现有内容
- [x] 未修改 `src/router/index.ts`
- [x] 未新增硬编码颜色 / 尺寸 / 间距（新增样式均使用设计令牌）
- [x] 所有新增代码包含清晰注释
- [x] 所有 IPC handler 包含 try-catch 和 Logger 记录
- [x] 所有错误向用户展示中文提示
