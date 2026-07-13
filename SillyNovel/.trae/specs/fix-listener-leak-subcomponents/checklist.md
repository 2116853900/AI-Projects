# Checklist

## Task 1: StyleLab 子组件修复
- [x] ControlsWrapper.vue: AbortController 创建，14 个 addEventListener 添加 signal
- [x] ControlsWrapper.vue: onUnmounted 调用 abort()
- [x] StyleListWrapper.vue: AbortController 创建，所有 addEventListener（含 addExportButtons 内）添加 signal
- [x] StyleListWrapper.vue: onUnmounted 调用 abort()
- [x] StyleCard.vue: AbortController 创建，5 个 addEventListener 添加 signal
- [x] StyleCard.vue: onUnmounted 调用 abort()
- [x] HistoryItem.vue: AbortController 创建，1 个 addEventListener 添加 signal
- [x] HistoryItem.vue: onUnmounted 调用 abort()
- [x] EditorPane.vue: AbortController 创建，1 个 addEventListener 添加 signal
- [x] EditorPane.vue: onUnmounted 调用 abort()

## Task 2: Characters 子组件修复
- [x] CharacterCard.vue: AbortController 创建，2 个 addEventListener 添加 signal
- [x] CharacterCard.vue: onUnmounted 调用 abort()
- [x] CharacterToolbar.vue: AbortController 创建，2 个 addEventListener 添加 signal
- [x] CharacterToolbar.vue: onUnmounted 调用 abort()
- [x] DistillStrip.vue: AbortController 创建，1 个 addEventListener 添加 signal
- [x] DistillStrip.vue: onUnmounted 调用 abort()

## Task 3: 构建验证与回归测试
- [x] `npm.cmd run repack` 打包零错误（122.6s）
- [x] scenario3_resilience.mjs 步骤7（事件监听器累积）通过 — 同页面 GC 后增长=0
- [x] validate_audit.mjs 内存增长校验 — scenario3 步骤5 确认 17.07%（≤ 30%），GC 后恢复至基线

## 验收标准
- [x] 路由切换 10 次后 JSEventListeners 增长 ≤ 10%（实际：0%，GC 后同页面比较 188→188, 127→127）
- [x] 路由切换 10 次后 JSHeapUsedSize 增长 ≤ 30%（scenario3 步骤5：17.07%，GC 后恢复至 6.39MB vs 基线 6.40MB）
- [x] vue-tsc 类型检查零错误（repack 含 vue-tsc + vite build）
- [x] repack 打包零错误（122.6s，exit code 0）
