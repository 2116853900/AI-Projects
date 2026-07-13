# Tasks

- [x] Task 1: 审核三层风格指纹升级
  - [x] SubTask 1.1: 审核 ContextWeaver.ts 的 buildAuthorFingerprintSection/buildStructuralStyleSection 函数——空字段处理、模板拼接、注入顺序
  - [x] SubTask 1.2: 审核 main.ts 的 styleCardToRow/styleRowToCard 转换——JSON 序列化/反序列化、NULL 处理、try-catch
  - [x] SubTask 1.3: 审核 StyleAnalyzer.ts 的三层解析——LLM 返回格式兼容、字段校验、写入逻辑
  - [x] SubTask 1.4: 审核 StructuralStyleEditor.vue 和 AuthorFingerprintEditor.vue——双向绑定、防抖保存、空值处理、UI 布局

- [x] Task 2: 审核编辑器增强 5 模块
  - [x] SubTask 2.1: 审核 writing.ts 的 formatDocument/applyFormatting——竞态保护、AI 调用、状态管理
  - [x] SubTask 2.2: 审核 writing.ts 的 exportProject/importProject——数据完整性、冲突解决、错误处理
  - [x] SubTask 2.3: 审核 App.vue 关闭确认——自动保存、对话框交互、键盘支持
  - [x] SubTask 2.4: 审核 DeepAnalysisPanel.vue——预估计算、暂停/取消、成果卡片
  - [x] SubTask 2.5: 审核 FontSettingsPopover.vue 和 EditorSurface.vue——CSS 变量、持久化、实时应用

- [x] Task 3: 审核续写功能改进
  - [x] SubTask 3.1: 审核 writing.ts continueWriting——角色/世界书注入、深拷贝、竞态保护
  - [x] SubTask 3.2: 审核 ContinueContextPopover.vue——数据加载、选择器交互、跳转管理
  - [x] SubTask 3.3: 审核 EditorPane.vue 风格实验室集成——ContinueContextPopover 显示、handleContinue 适配

- [x] Task 4: 修复审核发现的问题
  - [x] SubTask 4.1: 修复三层风格指纹的 bug
    - ContextWeaver buildAuthorFingerprintSection/buildStructuralStyleSection 同时支持对象形式（style.authorFingerprint/structuralStyle）和 JSON 字符串形式（style.authorFingerprintJson/structuralStyleJson），确保 continueWriting/polishText 路径下三层注入真正生效
    - preload.ts analyze 返回类型补全 structuralStyle/authorFingerprint 字段
    - 补齐 ContextWeaver 三层注入遗漏的字段（留白深度、是否相信绝对真相、信息类型分布）
    - 钩子强度输入添加 min=1 max=5 约束
    - 统一 StyleAnalyzer 与 ContextWeaver 的层级编号（1/2/3 一致）
  - [x] SubTask 4.2: 修复编辑器增强的 bug
    - formatDocument finally 块添加 formatToken 守卫，避免跨项目竞态清空新项目的 formatting 状态
    - getPendingChangesInfo charCount 改为基于字符级 diff，hasChanges 改为 current !== saved，解决等长替换误判
    - DeepAnalysisPanel stopAnalysis 调用 window.silly.distill.cancel()，并避免 finally 块无条件重置 isPaused，使"分析已停止"提示能显示
    - estimateTextLength 计算属性去除 message.warning 副作用，改用纯计算或预计算文本
    - FormatPreviewPanel 标题统计基于 diff 而非全量计数
  - [x] SubTask 4.3: 修复续写功能改进的 bug
    - continueWriting 在 loadCharacters/loadEntries 完成后增加 continueWritingToken 校验，避免跨项目竞态
    - ContinueContextPopover 添加 watch(() => store.currentProjectId)，项目切换时重新加载角色/世界书列表
  - [x] SubTask 4.4: 修复 UI 界面不合理之处
    - 风格实验室 EditorPane source 面板 padding 与设计令牌对齐
    - ContinueContextPopover 在 NPopover 中宽度自适应（已 width:100%）
    - 其他审核发现的视觉/交互问题

- [x] Task 5: 构建验证与 repack
  - [x] SubTask 5.1: npm run build 零错误
  - [x] SubTask 5.2: npm run repack 打包验证

# Task Dependencies
- Task 4 依赖 Task 1/2/3 审核结果
- Task 5 依赖 Task 4 修复完成
- Task 1/2/3 可并行
