# Tasks

- [x] Task 1: 修复 S-01 — 补全 Naive UI 全局 Provider
  - [x] SubTask 1.1: 修改 `src/providers/NaiveProvider.vue` 模板，在 `<NConfigProvider>` 内层依次用 `<NMessageProvider>` 和 `<NDialogProvider>` 包裹 `<slot />`
  - [x] SubTask 1.2: 在 `<script setup>` 中从 `naive-ui` 导入 `NMessageProvider` 和 `NDialogProvider`
  - [x] SubTask 1.3: 保留 `themeOverrides` 与 `cssVar` 逻辑不变，不改动其他代码

- [x] Task 2: 修复 B-09 — worldbook loadEntries 默认绑定当前项目
  - [x] SubTask 2.1: 修改 `src/stores/worldbook.ts` 中 `loadEntries(projectId?: string)`，当 projectId 未传或为空时，惰性解析 `useWritingStore().currentProjectId` 作为默认值
  - [x] SubTask 2.2: 若最终 projectId 仍为空，记录 `console.error('[WorldbookStore] loadEntries 缺失 projectId，跳过加载')` 并将 `entries.value = []` 后返回
  - [x] SubTask 2.3: 确保 `saveEntry` / `deleteEntry` / `createEntry` / `extractFromText` 中调用 `loadEntries()` 不传参时自动使用当前项目（无需改动这些调用点，依靠默认值逻辑）
  - [x] SubTask 2.4: 校验 `electron-main/main.ts` 中 `db:worldbook:list` handler 已按 `projectId` 过滤（已确认 handler 收到 projectId 时使用 `WHERE is_deleted = 0 AND project_id = ?` 过滤，无需修改）

- [x] Task 3: 构建与类型验证
  - [x] SubTask 3.1: 运行 `npm.cmd run build`（vue-tsc + vite build）确认零错误
  - [x] SubTask 3.2: 运行 `npm.cmd run repack` 覆盖 release 目录 portable exe

# Task Dependencies

- Task 1 与 Task 2 相互独立，可并行执行
- Task 3 依赖 Task 1、Task 2 全部完成
