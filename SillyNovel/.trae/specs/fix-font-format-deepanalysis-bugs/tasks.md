# Tasks

## Task 1: 修复字号切换功能
- [x] SubTask 1.1: FontSettingsPopover.vue — 字号滑块增加 NInputNumber 数字输入框，范围扩大为 10-48px
- [x] SubTask 1.2: NaiveProvider.vue — 修复主题同步竞态，确保 cssVar() 在 DOM ready 后读取，NaiveUI 组件跟随主色调
- [x] SubTask 1.3: 验证字号切换后编辑器字体实时更新

## Task 2: 删除排版预览面板
- [x] SubTask 2.1: 删除 FormatPreviewPanel.vue 组件文件
- [x] SubTask 2.2: writing.ts — 删除 formattingResult 状态、clearFormattingResult 方法，保留 previousContent
- [x] SubTask 2.3: FloatingToolbar.vue — 移除 FormatPreviewPanel 的 import 和挂载
- [x] SubTask 2.4: WriterView.vue — 移除 FormatPreviewPanel 的引用（如有）

## Task 3: 修复排版功能数据丢失
- [x] SubTask 3.1: writing.ts formatDocument — 排版前校验 editorContent.length > 6000 时拒绝并提示
- [x] SubTask 3.2: writing.ts formatDocument — 排版 LLM 调用设置 maxTokens=8192（通过 input 参数传递）
- [x] SubTask 3.3: writing.ts formatDocument — 排版返回后校验 result.text.length < 原文 × 0.7 时弹窗警告
- [x] SubTask 3.4: writing.ts formatDocument — 删除预览面板逻辑，排版成功后直接 applyFormatting
- [x] SubTask 3.5: writing.ts applyFormatting — 保留 previousContent，应用后 message.success 提示"可按 Ctrl+Z 撤销"

## Task 4: 修复深度分析识别不全
- [x] SubTask 4.1: main.ts executeDistill — maxTokens 按 mode 动态设置（character/worldbuilding=16384, style=8192）
- [x] SubTask 4.2: distill-worker-entry.ts — character/worldbuilding 解析增加段间回退（类似 style 模式）
- [x] SubTask 4.3: DeepAnalysisPanel.vue — Promise.allSettled 结果改为显式提示部分失败，收集错误信息
- [x] SubTask 4.4: DeepAnalysisPanel.vue — runDistillMode 失败时返回错误信息而非直接 throw（供 allSettled 收集）

## Task 5: 编译与打包验证
- [x] SubTask 5.1: npx vue-tsc --noEmit 零错误
- [x] SubTask 5.2: node repack.mjs 打包成功
- [x] SubTask 5.3: 启动验证无崩溃

# Task Dependencies
- Task 2 必须在 Task 3 之前完成（删除预览面板后才能重写排版逻辑）
- Task 1、Task 4 与 Task 2/3 相互独立，可并行
