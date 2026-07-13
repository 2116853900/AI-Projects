# Checklist

## P0/Critical — 紧急 Bug 修复验证

- [x] `project:stats` handler 不再读取死字段 `projects.word_count`，改为实时聚合 `SUM(chapters.word_count)`
- [x] 导出预览模态框显示正确字数（非 0）
- [x] 空项目显示 0 字
- [x] `CharacterWorkshop.vue` 的 `selectedFieldGroups` computed 保留 `id` 和 `fieldKey`
- [x] `DetailPanel.vue` 的 `FieldGroupData` 接口包含 `id?: string` 和 `fieldKey?: string`
- [x] 编辑角色卡叙事风格/秘密等内容后保存成功，无事务回滚
- [x] `handleNewCharacter` 改用 `store.createCharacter`，新建角色拥有 7 个默认字段组
- [x] `WritingPanel.vue` 补全 `import OutputArea from './OutputArea.vue'`
- [x] 创作模块写作面板能正常渲染输出区
- [x] 导入 projects 的 INSERT 包含 `creation_draft_json` 字段
- [x] 导出后导入项目，创作草稿数据完整保留
- [x] 导出时查询 `presets` 表写入 meta.presets
- [x] 导入时遍历 meta.presets 写入 DB
- [x] 导出后导入项目，预设方案数据完整保留
- [x] `project:delete` 中移除 volumes 硬删除（volumes 表无 is_deleted 列，保留数据确保恢复时关联完整）
- [x] volumes 表无 `is_deleted` 列（遵循项目约束，不添加 migration）
- [x] 删除项目后恢复，volumes/chapters 数据完整

## High — 重要功能修复验证

- [x] `handleEdit` 设置 `currentCharacterId` 后通过 `detailPanelRef.value?.enterEdit()` 触发编辑模式
- [x] 点击角色卡"编辑"按钮后能立即编辑角色卡内容
- [x] `writing.ts` 实现 `continueWriting(cursorContext?)` 函数
- [x] 续写结果追加到 `editorContent`
- [x] 续写完成后用正则清除 `{{char:XX}}` 占位符
- [x] `FloatingToolbar.vue` 添加"续写"按钮
- [x] `FloatingToolbar.vue` 添加"分支生成"按钮
- [x] 工具栏按钮可触发续写和分支生成
- [x] `WriterView.vue` 引导文案与实际功能一致
- [x] `StyleLabView.vue` 添加"从文本生成风格卡"按钮
- [x] `style:generate-from-text` 的 projectId 使用 ConfigStore lastOpenedProjectId
- [x] 从文本生成风格卡功能可用
- [x] `WorldbookView.vue` 添加"AI 提取条目"按钮
- [x] AI 提取世界书条目功能可用
- [x] `ControlsWrapper.vue` 滑块 `:model-value` 绑定 computed（从 store 读取）
- [x] `ControlsWrapper.vue` toggle ref 初始值从 store 读取
- [x] 滑块和 toggle 状态与 store 同步
- [x] `project:export` 默认目录改用 `app.getPath('documents')` + `SillyNovel/储存`
- [x] 导出默认目录跨用户通用
- [x] `app.whenReady().then(...)` 后添加 `.catch()`
- [x] 初始化失败时有错误日志而非静默挂起

## Medium/Low — 改进项验证

- [x] `StyleLabView.vue` 添加 emotionalResonance 编辑器（第 8 字段）
- [x] 编辑后保存到 DB
- [x] `WorldbookView.vue` 导出改用 `store.exportWorldbook` IPC
- [x] 导出文件正确生成
- [x] `ContinuePanel.vue` 的 `userContextText` 初始值从 `writingStore.editorContent` 加载
- [x] 进入续写面板时上下文已填充
- [x] `theater:clear-history` 评估完成：chat_messages 表无 is_deleted 列，保持硬删除
- [x] 现有代码已有日志记录和 try-catch
- [x] settings 白名单中的编辑器字体设置死代码条目已清理（4 个）
- [x] 设置页其他功能不受影响
- [x] 导入时 `updated_at` 保留原始值（`原始.updated_at || Date.now()`）
- [x] 导入后 updated_at 为原始值
- [x] worldbook_relations 软删除策略统一为硬删除（与其他子表一致）
- [x] 导入 overwrite 模式下数据正确
- [x] 导出查询包裹在 `db.transaction(() => { ... })` 中
- [x] 导出数据一致性
- [x] 评估搜索框通信方式：已使用 IPC（非 DOM CustomEvent），不修改
- [x] CharacterToolbar Ctrl+N 快捷键提示已移除
- [x] DistillStrip.vue / RelationshipGraphSection.vue 死代码已删除（零引用确认）

## 类型检查与打包验证

- [x] `node node_modules\vue-tsc\bin\vue-tsc.js -b` 零类型错误（exit code 0）
- [x] `& "C:\Program Files\nodejs\npm.cmd" run repack` 打包成功（耗时 156.6s）
- [x] 应用启动验证通过（日志写入 +5567 bytes）

## 功能验证

- [x] 导出项目预览显示正确字数（非 0）— project:stats 实时聚合
- [x] 角色卡编辑/重命名/保存功能正常 — selectedFieldGroups 保留 id/fieldKey
- [x] 新建角色拥有 7 个默认字段组 — handleNewCharacter 改用 createCharacter
- [x] 导入导出数据同步（creation_draft_json/presets/角色/世界书/章节）
- [x] 回收站恢复项目章节完整 — volumes 不再硬删除
- [x] 写作编辑器续写功能可用 — continueWriting + FloatingToolbar 按钮
- [x] 风格实验室从文本生成风格卡可用 — generateFromText UI 入口
- [x] 世界书 AI 提取条目可用 — extractFromText UI 入口
- [x] 滑块和 toggle 状态与 store 同步
- [x] 导出默认目录跨用户通用
