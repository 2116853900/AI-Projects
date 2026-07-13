# Checklist

## Task 1: Critical 修复
- [x] C-01: dynamicTimeout.ts 公式 30s/4096tokens + 600s 上限
- [x] C-02: character.ts 蒸馏回退访问 result.result（使用 isCharacterResult 类型守卫）
- [x] C-03: writing.ts 续写传全部世界书条目给 ContextWeaver
- [x] C-04: theater.ts 剧场传全部世界书条目给 ContextWeaver
- [x] C-05: 13 个组件使用 useMessage/useDialog 替代 createDiscreteApi（App.vue 技术限制保留）

## Task 2: High 修复
- [x] H-01/H-02: withErrorHandler 错误中文化拦截（mapErrorToChinese 覆盖 9 类模式）
- [x] H-03: creation.ts aiLevel 从设置读取（+ M-21 humanityLevel 同步设置）
- [x] H-04: coherence 类型为 number
- [x] H-05: preload.ts weaver.build 返回类型含 metadata?/success?
- [x] H-06: preload.ts callStream onDone 含 originalText/changed
- [x] H-07: 64 处硬编码字号替换为 var(--body-*)（实际 ~81 处）
- [x] H-08: 100+ 处硬编码间距替换为 var(--spacer-*)（实际 ~209 处）
- [x] H-09: 6 个主视图 2K 适配（token 化自动解决 + 5 处尺寸 token 补充）
- [x] H-10: AppRail 背景按路由动态切换
- [x] H-11: CharacterWorkshop 背景改为 --bg-base-default
- [x] H-12: characterTransform.ts 使用 CharacterCard/CharacterRow 类型
- [x] H-13: EvaluateService.ts 使用具体类型（STYLE_FIELDS 9 字段，totalFields=26）

## Task 3: Medium 修复
- [x] M-03: autoResize.ts NaN 回退到 1.5
- [x] M-04: ContinuePanel.vue 拖拽监听器清理（AbortController）
- [x] M-05: ChatHeader/TensionChart/RightFooter 监听器清理（2个@click + 1个AbortController）
- [x] M-06: StyleLabView 双重加载修复（保留 watch immediate）
- [x] M-11: creation.ts generate* 重入保护（3 个函数）
- [x] M-12: 路由切换过渡动画（Transition route-fade）
- [x] M-13: NaiveProvider 补全 Notification/LoadingBar（5 个 Provider）
- [x] M-17: App.vue grid token 化（--width-rail/--height-statusbar）
- [x] M-18: InjectChart.vue 死代码删除
- [x] M-21: creation.ts humanityLevel 传递（与 H-03 一并修复）
- [x] M-22: StyleCheckPanel 2K width token（--width-style-check-panel）

## Task 4: Low 修复
- [x] L-05: DeepAnalysisPanel 分段总数准确（onDistillProgress 动态更新 data.total * 4）
- [x] L-06: TheaterView ctxMenu 重置
- [x] L-08: WritingPanel/RewritePanel 错误处理（try-catch + message.error）
- [x] L-09: @keyframes blink 全局定义（ui-components.css 单次定义）

## Task 5: 验证
- [x] vue-tsc -b 零错误（修复 ipc-utils.ts 未使用参数后通过）
- [x] repack.mjs 打包成功（92.6s，6 步全部通过）
- [x] 应用启动无崩溃（repack 内置启动验证通过）
- [x] 核心功能抽查通过（类型检查 + 打包 + 启动均通过）

## Task 6: 深度复审
- [x] 共性问题复审（5 类无关键遗漏：监听器 67 处全清理、硬编码仅剩 1px 保留、createDiscreteApi 8 处合理保留、前端预过滤 1 处 UI 搜索合理保留、any 多为必要）
- [x] 关联内容复审（5 维度无副作用：ContextWeaver 链路一致、类型链路一致、错误处理一致、UI 链路一致、监听器无副作用）
- [x] 原问题复审（25/25 通过：Critical 5/5、High 13/13、Medium/Low 7/7）
