# Tasks

- [x] Task 1: 2K 分辨率字号适配
  - [x] SubTask 1.1: 在 `src/styles/tokens.css` 末尾新增 `@media (min-width: 1920px) and (min-resolution: 1.5dppx)` 媒体查询，覆盖 body 与 heading 字号变量
  - [x] SubTask 1.2: 保持行高、字重不变，仅调整字号
  - [x] SubTask 1.3: 检查其他组件是否存在硬编码 `font-size` 未使用令牌，必要时同步替换

- [x] Task 2: 统一标题栏背景色
  - [x] SubTask 2.1: 修改 `src/components/AppTitlebar.vue` 中 `.app-titlebar.variant-style-lab` 的 `background` 为 `var(--bg-base-default)`
  - [x] SubTask 2.2: 全局检查 `AppTitlebar.vue` 各 variant，确保无其他偏离 `--bg-base-default` 的背景色

- [x] Task 3: 世界书提取输入对话框风格统一
  - [x] SubTask 3.1: 在 `src/views/WorldbookView.vue` 的 `<style>` 块中为提取输入对话框添加 `.wb-extract-input` 系列 class
  - [x] SubTask 3.2: 将 `onExtractFromText` 中 `h('textarea', { style: '...' })` 的内联样式改为 class 绑定
  - [x] SubTask 3.3: 删除输入对话框中所有硬编码颜色/字号/边框字符串

- [x] Task 4: 世界书提取结果预览对话框风格统一
  - [x] SubTask 4.1: 在 `src/views/WorldbookView.vue` 的 `<style>` 块中为预览对话框添加 `.wb-extract-preview` 系列 class
  - [x] SubTask 4.2: 将 `showExtractPreviewDialog` 中 `h('label', { style: '...' })` 等内联样式改为 class 绑定
  - [x] SubTask 4.3: 使用 `--text-default`、`--text-secondary`、`--text-tertiary`、`--border-neutral-l1`、`--bg-overlay-l2` 等变量控制颜色
  - [x] SubTask 4.4: 删除预览对话框中所有硬编码颜色/字号/边框字符串

- [x] Task 5: 构建与类型验证
  - [x] SubTask 5.1: 运行 `vue-tsc --noEmit` 确认零错误
  - [x] SubTask 5.2: 运行 `vite build` 确认构建成功
  - [x] SubTask 5.3: 运行 `npm.cmd run repack` 覆盖 release 目录 portable exe

# Task Dependencies

- Task 1 与 Task 2、Task 3/4 相互独立，可并行执行
- Task 5 依赖 Task 1–4 全部完成
