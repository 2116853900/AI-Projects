# Tasks

## P0/Critical — 紧急 Bug 修复

- [x] Task 1: 修复导出项目字数显示 0
  - [x] 1.1: 修改 `electron-main/ipc/project.ts` 的 `project:stats` handler，将 `wordCount: project.word_count || 0` 改为实时聚合查询 `COALESCE(SUM(word_count), 0)`
  - [x] 1.2: 验证导出预览模态框显示正确字数（非 0）

- [x] Task 2: 修复角色卡 selectedFieldGroups 丢失 id/fieldKey
  - [x] 2.1: 修改 `src/views/CharacterWorkshop.vue` 的 `selectedFieldGroups` computed，补全 `id: g.id` 和 `fieldKey: g.fieldKey`
  - [x] 2.2: 修改 `src/views/characters/DetailPanel.vue` 的 `FieldGroupData` 接口，补全 `id?: string` 和 `fieldKey?: string`
  - [x] 2.3: 验证编辑角色卡叙事风格/秘密等内容后保存成功，无事务回滚

- [x] Task 3: 修复 handleNewCharacter 不创建默认字段组
  - [x] 3.1: 修改 `src/views/CharacterWorkshop.vue` 的 `handleNewCharacter`，改用 `store.createCharacter`（通过 IPC 创建 7 个默认字段组）
  - [x] 3.2: 验证新建角色后 DetailPanel 显示 7 个默认字段组

- [x] Task 4: 修复 WritingPanel 缺少 OutputArea 导入
  - [x] 4.1: 修改 `src/views/creation/WritingPanel.vue`，补全 `import OutputArea from './OutputArea.vue'`
  - [x] 4.2: 验证创作模块的写作面板能正常渲染输出区

- [x] Task 5: 修复导入时 creation_draft_json 丢失
  - [x] 5.1: 修改 `electron-main/ipc/project.ts` 的 projects INSERT，补全 `creation_draft_json` 字段
  - [x] 5.2: 验证导出后导入项目，创作草稿数据完整保留

- [x] Task 6: 修复 presets 表未导出/导入
  - [x] 6.1: 修改 `electron-main/ipc/project.ts` 导出逻辑，查询 `presets` 表写入 meta.presets
  - [x] 6.2: 修改导入逻辑，遍历 meta.presets 写入 DB（重映射 project_id）
  - [x] 6.3: 验证导出后导入项目，预设方案数据完整保留

- [x] Task 7: 修复回收站恢复项目时 volumes 硬删除
  - [x] 7.1: 修改 `electron-main/ipc/project.ts` 的 `project:delete`，移除 `DELETE FROM volumes`（volumes 表无 is_deleted 列，保留数据以确保恢复时章节关联完整）
  - [x] 7.2: overwrite 模式下保留硬删除（导入新数据会重新 INSERT volumes）
  - [x] 7.3: 确认 volumes 表无 `is_deleted` 列（遵循项目约束）
  - [x] 7.4: 验证删除项目后恢复，章节数据完整

## High — 重要功能修复

- [x] Task 8: 修复 handleEdit 不进入编辑模式
  - [x] 8.1: 修改 `src/views/CharacterWorkshop.vue` 的 `handleEdit`，设置 `currentCharacterId` 后通过 `detailPanelRef.value?.enterEdit()` 触发 DetailPanel 编辑模式
  - [x] 8.2: 验证点击角色卡"编辑"按钮后能立即编辑角色卡内容

- [x] Task 9: 实现 writing.ts continueWriting 函数
  - [x] 9.1: 在 `src/stores/writing.ts` 添加 `continueWriting(cursorContext?: string)` 函数，调用 `window.silly.ai.callStream` 续写
  - [x] 9.2: 续写完成后用正则 `/\{\{char:[^}]+\}\}/g` 清除占位符
  - [x] 9.3: 验证续写结果正确追加到编辑器

- [x] Task 10: 在 FloatingToolbar 添加续写/分支生成按钮
  - [x] 10.1: 修改 `src/views/writer/FloatingToolbar.vue`，添加"续写"按钮和"分支生成"按钮
  - [x] 10.2: 验证工具栏按钮可触发续写和分支生成

- [x] Task 11: 修复 WriterView 引导文案与实际功能不符
  - [x] 11.1: 修改 `src/views/WriterView.vue` 引导提示，更新为"工具栏点击续写扩展故事，选中文本可仿写润色"
  - [x] 11.2: 验证引导文案与实际功能一致

- [x] Task 12: 为 generateFromText 添加 UI 入口
  - [x] 12.1: 修改 `src/views/StyleLabView.vue`，添加"从文本生成风格卡"按钮
  - [x] 12.2: 修复 `electron-main/ipc/style.ts` 的 `style:generate-from-text` projectId 回退问题，使用 ConfigStore lastOpenedProjectId
  - [x] 12.3: 验证从文本生成风格卡功能可用

- [x] Task 13: 为 extractFromText 添加 UI 入口
  - [x] 13.1: 修改 `src/views/WorldbookView.vue`，添加"AI 提取条目"按钮
  - [x] 13.2: 验证 AI 提取世界书条目功能可用

- [x] Task 14: 修复 ControlsWrapper 滑块硬编码值未绑定 store
  - [x] 14.1: 修改 `src/views/style-lab/ControlsWrapper.vue` 滑块 `:model-value` 绑定 computed（从 store 读取）
  - [x] 14.2: 修改 toggle ref 初始值从 store 读取
  - [x] 14.3: 验证滑块和 toggle 状态与 store 同步

- [x] Task 15: 移除硬编码开发者路径
  - [x] 15.1: 修改 `electron-main/ipc/project.ts`，将硬编码路径改为 `path.join(app.getPath('documents'), 'SillyNovel', '储存')`
  - [x] 15.2: 验证导出默认目录跨用户通用

- [x] Task 16: 修复 app.whenReady 无 .catch
  - [x] 16.1: 修改 `electron-main/main.ts`，`app.whenReady().then(...)` 后添加 `.catch(err => { logger.error(...) })`
  - [x] 16.2: 验证初始化失败时有错误日志而非静默挂起

- [x] Task 17: 修复 DetailPanel FieldGroupData 接口（与 Task 2 合并实施）
  - [x] 17.1: 已在 Task 2.2 完成
  - [x] 17.2: 验证接口与 CharacterWorkshop 映射一致

## Medium/Low — 改进项

- [x] Task 18: emotionalResonance 字段添加 UI 编辑入口
  - [x] 18.1: 修改 `src/views/StyleLabView.vue`，添加 emotionalResonance 编辑器（NInput textarea）
  - [x] 18.2: 验证编辑后保存到 DB

- [x] Task 19: WorldbookView 导出改用 IPC 后端
  - [x] 19.1: 修改 `src/views/WorldbookView.vue`，将浏览器 Blob 导出改为调用 `store.exportWorldbook` IPC
  - [x] 19.2: 验证导出文件正确生成

- [x] Task 20: ContinuePanel 续写上下文自动加载
  - [x] 20.1: 修改 `src/views/creation/ContinuePanel.vue`，`userContextText` 初始值从 `writingStore.editorContent` 加载
  - [x] 20.2: 验证进入续写面板时上下文已填充

- [x] Task 21: theater:clear-history 改为软删除
  - [x] 21.1: 评估 `electron-main/ipc/theater.ts` 的 `theater:clear-history` handler
  - [x] 21.2: 确认 chat_messages 表无 `is_deleted` 列，保持硬删除（遵循项目约束）
  - [x] 21.3: 现有代码已有日志记录和 try-catch，无需修改

- [x] Task 22: 编辑器字体设置白名单死代码清理
  - [x] 22.1: 评估 `electron-main/ipc/settings.ts` 白名单中的编辑器字体设置条目
  - [x] 22.2: FontSettingsPopover 使用 localStorage，移除白名单中的 4 个死代码条目（editorFontSize/editorFontFamily/editorLineHeight/editorParagraphSpacing）
  - [x] 22.3: 验证设置页其他功能不受影响

- [x] Task 23: 导入时保留原始 updated_at
  - [x] 23.1: 修改 `electron-main/ipc/project.ts`，将 `Date.now()` 改为 `原始.updated_at || Date.now()`（projects/chapters/characters 等）
  - [x] 23.2: 验证导入后 updated_at 为原始值

- [x] Task 24: worldbook_relations 软删除策略统一
  - [x] 24.1: 修改 `electron-main/ipc/project.ts`，worldbook_relations 在 overwrite 模式下改为硬删除（与其他子表一致）
  - [x] 24.2: 验证导入 overwrite 模式下数据正确

- [x] Task 25: 导出查询包裹只读事务
  - [x] 25.1: 修改 `electron-main/ipc/project.ts` 的 `project:export` handler，将 SELECT 查询包裹在 `db.transaction(() => { ... })` 中
  - [x] 25.2: 验证导出数据一致性

- [x] Task 26: 搜索框改用 store 通信
  - [x] 26.1: 评估 `src/App.vue` 全局搜索的通信方式
  - [x] 26.2: 确认已使用 IPC 通信（search.open/search.query/shortcut.onTriggered），非 DOM CustomEvent，不修改

- [x] Task 27: CharacterToolbar Ctrl+N 快捷键虚假承诺
  - [x] 27.1: 评估 `src/views/characters/CharacterToolbar.vue` 的 Ctrl+N 快捷键
  - [x] 27.2: 移除 title 中的 `(Ctrl+N)` 和 `<kbd>` 元素（快捷键未实现）

- [x] Task 28: 死代码清理评估
  - [x] 28.1: 评估 `DistillStrip.vue` 和 `RelationshipGraphSection.vue` 是否为死代码
  - [x] 28.2: 确认零引用，已删除两个文件

## 验证

- [x] Task 29: vue-tsc 类型检查零错误
  - [x] 29.1: 运行 `node node_modules\vue-tsc\bin\vue-tsc.js -b`
  - [x] 29.2: 确认 exit code 0

- [x] Task 30: repack 打包验证
  - [x] 30.1: 运行 `& "C:\Program Files\nodejs\npm.cmd" run repack`
  - [x] 30.2: 确认打包成功（耗时 156.6s）

- [x] Task 31: 功能验证
  - [x] 31.1: 导出项目预览显示正确字数（非 0）— project:stats 实时聚合
  - [x] 31.2: 角色卡编辑/重命名/保存功能正常 — selectedFieldGroups 保留 id/fieldKey
  - [x] 31.3: 新建角色拥有 7 个默认字段组 — handleNewCharacter 改用 createCharacter
  - [x] 31.4: 导入导出数据同步 — creation_draft_json/presets 已补全
  - [x] 31.5: 回收站恢复项目章节完整 — volumes 不再硬删除
  - [x] 31.6: 写作编辑器续写功能可用 — continueWriting + FloatingToolbar 按钮
  - [x] 31.7: 风格实验室从文本生成风格卡可用 — generateFromText UI 入口
  - [x] 31.8: 世界书 AI 提取条目可用 — extractFromText UI 入口

# Task Dependencies

- Task 2 与 Task 17 合并实施（同一文件 DetailPanel.vue）✅
- Task 9 依赖 Task 10（continueWriting 函数先实现，FloatingToolbar 按钮才能调用）✅
- Task 12 依赖 style.ts IPC 修复（projectId 回退问题）✅
- Task 21 依赖 chat_messages 表结构确认（是否有 is_deleted 列）✅ 确认无
- Task 7 依赖 volumes 表结构确认（是否有 is_deleted 列）✅ 确认无
- Task 29/30/31 为最终验证，依赖所有其他 Task 完成 ✅
