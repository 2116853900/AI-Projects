# Checklist

- [x] `NaiveProvider.vue` 模板中 `<NConfigProvider>` 内层包含 `<NMessageProvider>` 和 `<NDialogProvider>` 包裹 `<slot />`
- [x] `NaiveProvider.vue` 的 `<script setup>` 已导入 `NMessageProvider` 和 `NDialogProvider`
- [x] `themeOverrides` 与 `cssVar` 逻辑未被改动
- [x] `worldbook.ts` 的 `loadEntries` 在 projectId 缺失时惰性解析 `useWritingStore().currentProjectId`
- [x] `loadEntries` 在 projectId 最终为空时记录错误日志并返回空数组，不加载全量
- [x] `saveEntry` / `deleteEntry` / `createEntry` / `extractFromText` 调用 `loadEntries()` 时无需显式传参即可绑定当前项目
- [x] `db:worldbook:list` IPC handler 按 `projectId` 过滤（`WHERE project_id = ?`）
- [x] 切换项目后世界书房只显示当前项目的条目
- [x] 风格实验室页面不再白屏，`useMessage()` 不抛错
- [x] 世界书提取 `dialog.create` 不抛 `No outer <n-dialog-provider>` 错误
- [x] `npm.cmd run build` 通过，零错误
- [x] `npm.cmd run repack` 成功生成 portable exe
- [x] 未修改与本次修复无关的代码
