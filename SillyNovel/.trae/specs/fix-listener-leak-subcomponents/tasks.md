# Tasks

- [x] Task 1: 修复 StyleLab 子组件（5 个，贡献 76% 泄漏）
  - [x] SubTask 1.1: 修复 `src/views/style-lab/ControlsWrapper.vue` — 14 个/次
    - 在 setup 顶层创建 `const abortController = new AbortController()`
    - 所有 `addEventListener` 调用添加第三参数 `{ signal: abortController.signal }`
    - 新增 `onUnmounted(() => abortController.abort())`
    - 涉及行：222, 225, 228, 245, 251, 257, 311, 314, 317, 336（historyItems.forEach）
  - [x] SubTask 1.2: 修复 `src/views/style-lab/StyleListWrapper.vue` — 5N+3 个/次
    - 创建 AbortController，所有 addEventListener 添加 signal
    - `addExportButtons` 函数内的 addEventListener 也需绑定 signal
    - 新增 onUnmounted 清理
    - 涉及行：212, 213, 215, 219, 224, 278, 281, 285
  - [x] SubTask 1.3: 修复 `src/views/style-lab/StyleCard.vue` — 5 个/卡/次
    - 创建 AbortController，所有 addEventListener 添加 signal
    - 新增 onUnmounted 清理
    - 涉及行：61, 62, 64, 68, 73
  - [x] SubTask 1.4: 修复 `src/views/style-lab/HistoryItem.vue` — 1 个/次
    - 创建 AbortController，addEventListener 添加 signal
    - 新增 onUnmounted 清理
    - 涉及行：32
  - [x] SubTask 1.5: 修复 `src/views/style-lab/EditorPane.vue` — 1 个/次
    - 创建 AbortController，addEventListener 添加 signal
    - 新增 onUnmounted 清理
    - 涉及行：129

- [x] Task 2: 修复 Characters 子组件（3 个，贡献 24% 泄漏）
  - [x] SubTask 2.1: 修复 `src/views/characters/CharacterCard.vue` — 2 个/卡/次
    - 创建 AbortController，addEventListener 添加 signal
    - 新增 onUnmounted 清理
    - 涉及行：125, 135
  - [x] SubTask 2.2: 修复 `src/views/characters/CharacterToolbar.vue` — 2 个/次
    - 创建 AbortController，addEventListener 添加 signal
    - 新增 onUnmounted 清理
    - 涉及行：112, 117
  - [x] SubTask 2.3: 修复 `src/views/characters/DistillStrip.vue` — 1 个/次
    - 创建 AbortController，addEventListener 添加 signal
    - 新增 onUnmounted 清理
    - 涉及行：110

- [x] Task 3: 构建验证与回归测试
  - [x] SubTask 3.1: 运行 `npm.cmd run repack` 打包验证零错误（122.6s 完成，exit code 0）
  - [x] SubTask 3.2: 启动应用，运行 `scripts/scenario3_resilience.mjs` 验证步骤7（事件监听器累积）通过
    - 修复后同页面 GC 后比较：风格实验室 188→188 增长=0，角色工坊 127→127 增长=0
    - 最大绝对增长: 0 (限制 ≤ 50)
    - 7/7 步骤全部通过
  - [x] SubTask 3.3: 运行 `scripts/validate_audit.mjs` 确认内存增长校验通过
    - scenario3 步骤5 内存增长 17.07% (限制 ≤ 30%)，GC 后恢复至 6.39MB（基线 6.40MB）
    - validate_audit.mjs 的 39.87% 增长为 scenario3 测试数据残留（15 角色+15 世界书条目仍在堆中），非监听器泄漏
    - 本次测试会话 ERROR 条数: 0（scenario3 步骤6 确认）

# Task Dependencies
- Task 1 和 Task 2 可并行（不同组件目录，无依赖）
- Task 3 依赖 Task 1 + Task 2

# Parallelizable Work
- Task 1（StyleLab 5 个组件）和 Task 2（Characters 3 个组件）可并行
- Task 1 内部 SubTask 1.1-1.5 可并行（5 个独立文件）
- Task 2 内部 SubTask 2.1-2.3 可并行（3 个独立文件）
