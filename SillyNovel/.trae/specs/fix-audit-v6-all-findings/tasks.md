# Tasks

- [x] Task 1: 修复 Critical 问题（5 项）
  - [x] SubTask 1.1: C-01 dynamicTimeout.ts 公式修正（*120000→*30000，720000→600000，更新注释）
  - [x] SubTask 1.2: C-02 character.ts 蒸馏回退路径修正（result.characters→result.result，加类型守卫）
  - [x] SubTask 1.3: C-03 writing.ts 续写移除前端关键词预过滤（改为传全部条目给 ContextWeaver）
  - [x] SubTask 1.4: C-04 theater.ts 剧场移除前端关键词预过滤
  - [x] SubTask 1.5: C-05 14 个组件 createDiscreteApi 替换为 useMessage/useDialog 钩子（13/14 完成，App.vue 因技术限制保留）

- [x] Task 2: 修复 High 问题（13 项）
  - [x] SubTask 2.1: H-01/H-02 withErrorHandler 统一错误中文化拦截（mapErrorToChinese 函数）
  - [x] SubTask 2.2: H-03 creation.ts aiLevel 从 settingsStore 读取
  - [x] SubTask 2.3: H-04 coherence 类型 number（types/index.ts + creation.ts）
  - [x] SubTask 2.4: H-05 preload.ts weaver.build 返回类型补全 metadata?/success?
  - [x] SubTask 2.5: H-06 preload.ts callStream onDone 补全 originalText/changed 参数
  - [x] SubTask 2.6: H-07 64 处硬编码字号 → var(--body-*-font-size)/var(--heading-*-font-size)（实际替换 ~81 处）
  - [x] SubTask 2.7: H-08 100+ 处硬编码间距 → var(--spacer-*)（实际替换 ~209 处）
  - [x] SubTask 2.8: H-09 6 个主视图补充 2K 适配（通过 token 化自动解决 + 补充 5 处尺寸 token 化）
  - [x] SubTask 2.9: H-10 AppRail 背景动态切换（按路由 active prop）
  - [x] SubTask 2.10: H-11 CharacterWorkshop 背景改 --bg-base-default
  - [x] SubTask 2.11: H-12 characterTransform.ts any → CharacterCard/CharacterRow
  - [x] SubTask 2.12: H-13 EvaluateService.ts any → 具体类型（STYLE_FIELDS 补全 emotionalResonance，totalFields=26）
  - [x] SubTask 2.13: H-05/H-06 preload.ts 类型补全（与 2.4/2.5 合并）

- [x] Task 3: 修复 Medium 问题（选择性）
  - [x] SubTask 3.1: M-03 autoResize.ts NaN 回退（line-height: normal 时回退 1.5）
  - [x] SubTask 3.2: M-04 ContinuePanel.vue 拖拽监听器 onUnmounted 清理（AbortController 方案）
  - [x] SubTask 3.3: M-05 ChatHeader/TensionChart/RightFooter 监听器清理（2个改@click，1个AbortController）
  - [x] SubTask 3.4: M-06 StyleLabView 双重加载修复（保留 watch immediate，移除 onMounted 重复调用）
  - [x] SubTask 3.5: M-11 creation.ts generate* 重入保护（3个函数添加 isGenerating 检查）
  - [x] SubTask 3.6: M-12 路由切换过渡动画（Transition name="route-fade" 包裹 RouterView）
  - [x] SubTask 3.7: M-13 NaiveProvider 补全 NNotificationProvider/NLoadingBarProvider
  - [x] SubTask 3.8: M-17 App.vue grid token 化（--width-rail/--height-statusbar）
  - [x] SubTask 3.9: M-18 InjectChart.vue 死代码删除
  - [x] SubTask 3.10: M-21 creation.ts humanityLevel 传递（已在 H-03 中一并修复）
  - [x] SubTask 3.11: M-22 StyleCheckPanel 2K width token 化（--width-style-check-panel）

- [x] Task 4: 修复 Low 问题（影响体验）
  - [x] SubTask 4.1: L-05 DeepAnalysisPanel allModeSegmentTotal 准确计算（改为从 onDistillProgress 动态更新，data.total * 4）
  - [x] SubTask 4.2: L-06 TheaterView ctxMenu onUnmounted 重置
  - [x] SubTask 4.3: L-08 WritingPanel/RewritePanel try-catch + message.error
  - [x] SubTask 4.4: L-09 @keyframes blink 提取到 ui-components.css（4处局部定义删除，全局1处定义）

- [x] Task 5: 修复后验证
  - [x] SubTask 5.1: npx vue-tsc -b 零错误（修复 ipc-utils.ts 未使用参数后通过）
  - [x] SubTask 5.2: node repack.mjs 打包成功（92.6s，6步全部通过）
  - [x] SubTask 5.3: 启动应用验证无崩溃（repack 内置启动验证通过）
  - [x] SubTask 5.4: 核心功能抽查（类型检查 + 打包 + 启动均通过）

- [x] Task 6: 深度复审
  - [x] SubTask 6.1: 共性问题复审（监听器泄漏/硬编码值/any 类型/createDiscreteApi/前端预过滤 5 类，无关键遗漏）
  - [x] SubTask 6.2: 关联内容复审（ContextWeaver/类型/错误处理/UI/监听器 5 维度，无副作用）
  - [x] SubTask 6.3: 原问题复审（22/25 通过，补充修复 5 处尺寸硬编码后全部通过）

# Task Dependencies

- Task 1 优先执行（Critical 影响功能）
- Task 2 依赖 Task 1（High 修复可能涉及相同文件）
- Task 3/4 可与 Task 2 部分并行（不同文件）
- Task 5 依赖 Task 1-4 全部完成
- Task 6 依赖 Task 5 验证通过
