# Tasks

- [x] Task 1: 修复不存在 token 引用（7 处）
  - [x] SubTask 1.1: AppRail.vue 第 266 行 `var(--bg-error)` → `var(--status-error-default)`
  - [x] SubTask 1.2: SettingsView.vue 第 503/585 行 `var(--text-on-brand)` → `var(--text-onbrand)`
  - [x] SubTask 1.3: SettingsView.vue 第 539/618 行 `var(--text-danger)` → `var(--status-error-default)`
  - [x] SubTask 1.4: SettingsView.vue 第 584 行 `var(--bg-brand-secondary)` → `var(--bg-brand-hover)`
  - [x] SubTask 1.5: CharacterWorkshop.vue 第 360 行 `var(--text-primary)` → `var(--text-default)`
  - [x] SubTask 1.6: 验证 vue-tsc 零错误

- [x] Task 2: 删除死代码组件
  - [x] SubTask 2.1: 确认 TitlebarNav.vue 0 处引用后删除
  - [x] SubTask 2.2: 确认 TitlebarWinControls.vue 0 处引用后删除
  - [x] SubTask 2.3: 验证 vue-tsc 零错误

- [x] Task 3: 创建共享 UI 组件 CSS 类库
  - [x] SubTask 3.1: 创建 `src/styles/ui-components.css`，定义 `.ui-btn-primary` / `.ui-btn-ghost` / `.ui-btn-danger` 按钮类
  - [x] SubTask 3.2: 定义 `.ui-input` / `.ui-textarea` / `.ui-select` 表单元素类（含 focus 状态 `--input-focus-shadow`）
  - [x] SubTask 3.3: 定义 `.ui-empty-state` 空状态类
  - [x] SubTask 3.4: 定义 `.ui-loading-text` 加载状态文本类
  - [x] SubTask 3.5: 在 main.ts 或 App.vue 中导入 ui-components.css
  - [x] SubTask 3.6: 验证 vue-tsc 零错误

- [x] Task 4: 迁移按钮到共享类（5 套 → 1 套）
  - [x] SubTask 4.1: WorldbookView.vue 的 `.btn-primary` / `.btn-ghost` 替换为 `.ui-btn-primary` / `.ui-btn-ghost`
  - [x] SubTask 4.2: TheaterView.vue 的 `.btn-secondary` 替换为 `.ui-btn-ghost`
  - [x] SubTask 4.3: StyleLabView.vue 的 `.analyze-btn` 替换为 `.ui-btn-primary`
  - [x] SubTask 4.4: theater/BtnFilledBrand.vue 和 BtnGhostBrand.vue 内部样式对齐 `.ui-btn-primary` / `.ui-btn-ghost`（保留组件封装，内部使用共享类样式）
  - [x] SubTask 4.5: WriterView.vue 的 `.deep-analysis-entry` / `.style-check-entry` 按钮区域样式对齐共享类
  - [x] SubTask 4.6: 验证 vue-tsc 零错误

- [x] Task 5: 迁移表单元素到共享类（4 套 → 1 套）
  - [x] SubTask 5.1: WorldbookView.vue 的 `.deep-wb-textarea` / `.relation-select` / `.scene-tag-input` / `.behavior-input` 替换为 `.ui-textarea` / `.ui-select` / `.ui-input`
  - [x] SubTask 5.2: StyleLabView.vue 的 `.analyze-textarea` 和 `.fingerprint-textarea` 合并为 `.ui-textarea`
  - [x] SubTask 5.3: theater/FormInput.vue 和 FormSelect.vue 内部样式对齐 `.ui-input` / `.ui-select`
  - [x] SubTask 5.4: 验证 vue-tsc 零错误

- [x] Task 6: SettingsView 回收站面板声明式重构
  - [x] SubTask 6.1: 将 SettingsView.vue 第 447-624 行的 document.createElement 逻辑改为 `<template v-if="showTrash">` 声明式渲染
  - [x] SubTask 6.2: 回收站面板的类型选择、加载按钮、列表、恢复按钮全部用 Vue 模板实现
  - [x] SubTask 6.3: 所有样式使用 scoped CSS + 设计 token
  - [x] SubTask 6.4: 验证回收站功能正常（加载、查看、恢复）
  - [x] SubTask 6.5: 验证 vue-tsc 零错误

- [x] Task 7: 弹窗内联样式提取
  - [x] SubTask 7.1: TheaterView.vue 第 661-700/684-720/764-797 行 dialog.create 的内联 style 字符串提取为 scoped CSS 类（`.dialog-item` / `.dialog-item-label` 等）
  - [x] SubTask 7.2: CharacterWorkshop.vue 第 318-406 行 dialog.create 的内联样式提取
  - [x] SubTask 7.3: WorldbookView.vue 第 762/973 行 dialog.create 的内联样式提取（已使用 class，无需修改）
  - [x] SubTask 7.4: 验证 vue-tsc 零错误

- [x] Task 8: hover/focus/active 状态统一
  - [x] SubTask 8.1: 确认 `.ui-input` / `.ui-textarea` / `.ui-select` 的 focus 状态应用 `--input-focus-shadow`
  - [x] SubTask 8.2: 确认 `.ui-btn-*` 的 hover 状态应用 `--button-hover-lift`
  - [x] SubTask 8.3: 在需要卡片悬浮效果的组件上应用 `--card-hover-lift`（StyleCard.vue 修正为 card-hover-lift，CharacterWorkshop 角色卡已有）
  - [x] SubTask 8.4: 验证 vue-tsc 零错误

- [x] Task 9: 硬编码值批量清理（高优先级三视图）
  - [x] SubTask 9.1: WorldbookView.vue 清理 12 处硬编码 font-size + 15 处硬编码间距 + 3 处硬编码圆角 + 滚动条宽度统一（共 26 处）
  - [x] SubTask 9.2: TheaterView.vue 清理硬编码 font-size + 间距 + 过渡动画（共 12 处）
  - [x] SubTask 9.3: SettingsView.vue 清理硬编码 font-size + 间距 + max-width（共 4 处）
  - [x] SubTask 9.4: CharacterWorkshop.vue 清理硬编码 font-size + 间距 + 过渡动画 + 布局宽度（共 4 处）
  - [x] SubTask 9.5: WriterView.vue 清理硬编码过渡动画（共 2 处）
  - [x] SubTask 9.6: AppRail.vue 清理 `font-size: 9px` 等硬编码值（共 2 处）
  - [x] SubTask 9.7: 验证 vue-tsc 零错误

- [x] Task 10: 2K 适配完善
  - [x] SubTask 10.1: 在 tokens.css 的 2K 媒体查询中补充 `--spacer-*` 缩放规则（13 个）
  - [x] SubTask 10.2: 补充 `--size-icon-*` 缩放规则（5 个）
  - [x] SubTask 10.3: 验证 2K 屏幕下视觉比例协调（字号/间距/图标同步缩放）
  - [x] SubTask 10.4: 验证 vue-tsc 零错误

- [x] Task 11: 最终验证
  - [x] SubTask 11.1: vue-tsc (tsconfig.electron.json) 零错误
  - [x] SubTask 11.2: vue-tsc (tsconfig.app.json) 零错误
  - [x] SubTask 11.3: vitest 全部通过
  - [x] SubTask 11.4: check-preload-sync 通过
  - [x] SubTask 11.5: 视觉验证：各视图按钮/表单/弹窗样式一致

# Task Dependencies
- [Task 4] 依赖 [Task 3]（按钮迁移需要共享类先定义）
- [Task 5] 依赖 [Task 3]（表单迁移需要共享类先定义）
- [Task 8] 依赖 [Task 3]（hover/focus/active 统一需要共享类先定义）
- [Task 9] 依赖 [Task 4] 和 [Task 5]（硬编码清理在类迁移后进行，避免重复工作）
- [Task 11] 依赖 [Task 1]-[Task 10] 全部完成
- [Task 1] 和 [Task 2] 可独立并行
- [Task 6] 和 [Task 7] 可独立并行
- [Task 10] 可独立并行
