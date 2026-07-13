# Checklist

- [x] `tokens.css` 中存在 2K/1440p 媒体查询，且 body/heading 字号均放大一级
- [x] 2K 媒体查询未修改 1080p 默认字号，未改行高和字重
- [x] `AppTitlebar.vue` 所有 variant 标题栏背景统一为 `--bg-base-default`
- [x] 切换到风格实验室页面时顶部无浅色/白色标题栏区域
- [x] `WorldbookView.vue` 中"从文本提取"输入对话框无内联硬编码样式
- [x] 提取输入对话框的文本域、提示文字、按钮颜色使用设计令牌变量
- [x] `WorldbookView.vue` 中提取结果预览对话框无内联硬编码样式
- [x] 预览条目卡片边框、悬停背景、标题/关键词/内容颜色使用设计令牌变量
- [x] 预览对话框滚动条与项目统一滚动条风格一致
- [x] `vue-tsc --noEmit` 通过，零错误
- [x] `vite build` 构建成功
- [x] `npm.cmd run repack` 成功生成 portable exe
- [x] 未修改任何排版布局、框大小、范围边界
