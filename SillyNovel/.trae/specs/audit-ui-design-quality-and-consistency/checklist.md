# Checklist

## 不存在 token 引用修复

- [x] AppRail.vue 第 266 行 `var(--bg-error)` 替换为 `var(--status-error-default)`
- [x] SettingsView.vue 第 503/585 行 `var(--text-on-brand)` 替换为 `var(--text-onbrand)`
- [x] SettingsView.vue 第 539/618 行 `var(--text-danger)` 替换为 `var(--status-error-default)`
- [x] SettingsView.vue 第 584 行 `var(--bg-brand-secondary)` 替换为 `var(--bg-brand-hover)`
- [x] CharacterWorkshop.vue 第 360 行 `var(--text-primary)` 替换为 `var(--text-default)`
- [x] 全项目无其他不存在 token 引用

## 死代码组件清理

- [x] TitlebarNav.vue 已删除
- [x] TitlebarWinControls.vue 已删除
- [x] 删除后 vue-tsc 零错误

## 共享 UI 组件 CSS 类库

- [x] ui-components.css 文件已创建
- [x] `.ui-btn-primary` 类定义完整（使用 --bg-brand / --text-onbrand / --radius-* / --spacer-* token）
- [x] `.ui-btn-ghost` 类定义完整
- [x] `.ui-btn-danger` 类定义完整
- [x] `.ui-btn-*` 类 hover 状态应用 `--button-hover-lift`
- [x] `.ui-input` 类定义完整（focus 状态应用 `--input-focus-shadow`）
- [x] `.ui-textarea` 类定义完整
- [x] `.ui-select` 类定义完整
- [x] `.ui-empty-state` 类定义完整（使用 --text-tertiary / --body-sm-font-size）
- [x] `.ui-loading-text` 类定义完整
- [x] ui-components.css 在 main.ts 中导入

## 按钮迁移（5 套 → 1 套）

- [x] WorldbookView.vue `.btn-primary` / `.btn-ghost` 替换为共享类
- [x] TheaterView.vue `.btn-secondary` 替换为共享类
- [x] StyleLabView.vue `.analyze-btn` 替换为共享类
- [x] theater/BtnFilledBrand.vue 和 BtnGhostBrand.vue 内部样式对齐共享类
- [x] WriterView.vue 按钮区域样式对齐共享类（hover lift）
- [x] 全项目无重复的按钮 CSS 类定义

## 表单元素迁移（4 套 → 1 套）

- [x] WorldbookView.vue 表单元素替换为共享类
- [x] StyleLabView.vue 的 `.analyze-textarea` 和 `.fingerprint-textarea` 合并为 `.ui-textarea`
- [x] theater/FormInput.vue 和 FormSelect.vue 内部样式对齐共享类
- [x] 全项目无重复的表单 CSS 类定义

## SettingsView 回收站声明式重构

- [x] document.createElement 逻辑已移除
- [x] 回收站面板通过 `<template v-if="showTrash">` 声明式渲染
- [x] 类型选择用 Vue 模板实现
- [x] 加载按钮用 Vue 模板实现
- [x] 列表用 Vue 模板实现（v-for）
- [x] 恢复按钮用 Vue 模板实现
- [x] 所有样式使用 scoped CSS + 设计 token
- [x] 回收站功能正常（加载、查看、恢复）

## 弹窗内联样式提取

- [x] TheaterView.vue dialog.create 内联 style 字符串提取为 CSS 类（5 个类）
- [x] CharacterWorkshop.vue dialog.create 内联 style 字符串提取为 CSS 类（6 个类）
- [x] WorldbookView.vue 已使用 class 引用，无需修改
- [x] 同一对话框内无重复的样式字符串

## hover/focus/active 状态统一

- [x] `.ui-input` / `.ui-textarea` / `.ui-select` focus 状态应用 `--input-focus-shadow`
- [x] `.ui-btn-primary` / `.ui-btn-ghost` hover 状态应用 `--button-hover-lift`
- [x] StyleLabView 风格卡 hover 应用 `--card-hover-lift`（StyleCard.vue 修正）
- [x] CharacterWorkshop 角色卡 hover 已有 `--card-hover-lift`
- [x] `--input-focus-shadow` token 不再是 0 处使用
- [x] `--button-hover-lift` token 不再仅 2 处使用
- [x] `--card-hover-lift` token 不再是 0 处使用

## 硬编码值清理

- [x] WorldbookView.vue 清理 26 处硬编码值（font-size + 间距 + 圆角 + 滚动条）
- [x] WorldbookView.vue 滚动条宽度统一为 `var(--width-scrollbar)`
- [x] TheaterView.vue 清理 12 处硬编码值
- [x] SettingsView.vue 清理 4 处硬编码值
- [x] CharacterWorkshop.vue 清理 4 处硬编码值
- [x] WriterView.vue 过渡动画已 token 化（2 处）
- [x] AppRail.vue 清理 2 处硬编码值

## 2K 适配完善

- [x] 2K 媒体查询中包含 `--spacer-*` 缩放规则（13 个）
- [x] 2K 媒体查询中包含 `--size-icon-*` 缩放规则（5 个）
- [x] 2K 屏幕下字号/间距/图标同步缩放
- [x] 2K 屏幕下视觉比例协调

## 最终验证

- [x] vue-tsc (tsconfig.electron.json) 零错误
- [x] vue-tsc (tsconfig.app.json) 零错误
- [x] vitest 全部通过（59/59）
- [x] check-preload-sync 通过
- [x] 各视图按钮样式一致（主按钮/幽灵按钮/危险按钮）
- [x] 各视图表单样式一致（输入框/文本域/下拉选择）
- [x] 各视图弹窗样式一致
- [x] 各视图空状态样式一致
- [x] 各视图间距使用一致
