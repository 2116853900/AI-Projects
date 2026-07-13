# Tasks

- [x] Task 1: 设置页模型选择器确认与收尾
  - [x] SubTask 1.1: 确认 `SettingsView.vue` 云端模型下拉仅含 `deepseek-v4-flash` / `deepseek-v4-pro`
  - [x] SubTask 1.2: 清理 `DistillStrip.vue` 中模型选择器遗留代码（`AbortController`、原生 DOM select 注入逻辑）
  - [x] SubTask 1.3: 清理 `character.ts` 中已废弃的 `selectedModel` 透传分支和类型字段
  - [x] SubTask 1.4: 全项目搜索确认无其他独立模型选择器

- [x] Task 2: 风格实验室子风格面板视觉统一
  - [x] SubTask 2.1: 修改 `StructuralStyleEditor.vue` 样式，使其折叠头部、分组标题、字段标签、输入框与 `.fingerprint-section` 一致
  - [x] SubTask 2.2: 修改 `AuthorFingerprintEditor.vue` 样式，与 `StructuralStyleEditor.vue` 保持统一
  - [x] SubTask 2.3: 折叠箭头增加 0.2s ease 旋转动画
  - [x] SubTask 2.4: 字段输入框统一使用 `.fingerprint-textarea` 的视觉风格

- [x] Task 3: 风格实验室文本框自动高度
  - [x] SubTask 3.1: 在 `StyleLabView.vue` 中为 `analyze-textarea` 和 `fingerprint-textarea` 添加 auto-resize 逻辑
  - [x] SubTask 3.2: 在 `StructuralStyleEditor.vue` / `AuthorFingerprintEditor.vue` 中为子字段输入框添加 auto-resize（单行输入框可保持默认，多行/长文本输入框需要）
  - [x] SubTask 3.3: 保留 `resize: vertical` 能力，设置最小/最大高度限制

- [x] Task 4: 全局动画细腻度审查与优化
  - [x] SubTask 4.1: 扫描 `src/` 下所有 Vue 组件的 `transition` 属性，列出时长/缓动不一致的位置
  - [x] SubTask 4.2: 统一所有过渡为 `--duration-fast` / `--duration-normal` + `--ease-out` / `--ease-in-out`
  - [x] SubTask 4.3: 为 `details[open]` 展开/收起添加 `grid-template-rows` / `max-height` 动画
  - [x] SubTask 4.4: 优化按钮悬停动画（增加 `translateY(-1px)` 微抬升）
  - [x] SubTask 4.5: 优化输入框聚焦动画（border-color + box-shadow 双重过渡）
  - [x] SubTask 4.6: 优化卡片/列表项入场动画（staggered fade + translateY）
  - [x] SubTask 4.7: 优化 `AppRail` 标签显隐动画（opacity + transform）
  - [x] SubTask 4.8: 优化滚动条 thumb hover 淡入动画

- [x] Task 5: 构建与测试验证
  - [x] SubTask 5.1: 运行 `vue-tsc --noEmit` 确认零错误
  - [x] SubTask 5.2: 运行 `vite build` 确认构建成功
  - [x] SubTask 5.3: 运行 `npm run repack` 确认打包成功

# Task Dependencies
- Task 1-4 可并行开展
- Task 5 依赖 Task 1-4 全部完成
