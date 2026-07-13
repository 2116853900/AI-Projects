# Tasks

## 阶段 0：项目骨架与令牌基建

- [x] Task 0.1: 清理旧产物并初始化 Vite + Vue 3 + TypeScript 项目
  - [x] SubTask 0.1.1: 在 `c:\Users\heor\Documents\AI\SillyNovel\` 初始化 Vite Vue-TS 模板（保留 `UI/` 与 `.trae/` 目录）
  - [x] SubTask 0.1.2: 安装依赖：`naive-ui`、`vue-router@4`
  - [x] SubTask 0.1.3: 配置 `tsconfig.json` 启用 strict 模式与 `@/*` 路径别名指向 `src/*`
  - [x] SubTask 0.1.4: 验证 `npm run dev` 与 `npm run build` 均成功

- [x] Task 0.2: 创建全局设计令牌文件 `src/styles/tokens.css`
  - [x] SubTask 0.2.1: 将 `UI/design-tokens.css` 全部 CSS 变量 1:1 复制至 `src/styles/tokens.css`
  - [x] SubTask 0.2.2: 在 `tokens.css` 末尾追加全局重置（box-sizing / margin / padding / html body 字体）
  - [x] SubTask 0.2.3: 在 `tokens.css` 中实现隐藏滚动条 + hover 显示的滚动行为
  - [x] SubTask 0.2.4: 在 `main.ts` 中 `import './styles/tokens.css'`

- [x] Task 0.3: 配置 Naive UI 主题覆盖
  - [x] SubTask 0.3.1: 在 `src/App.vue` 或 `src/providers/NaiveProvider.vue` 中通过 `NConfigProvider` 注入 `themeOverrides`，将 Naive UI 的 primary / text / border / radius 等映射至设计令牌
  - [x] SubTask 0.3.2: 通过全局 CSS 覆盖 Naive UI 默认字体为 `var(--font-family-default)`

## 阶段 1：路由与顶级布局

- [x] Task 1.1: 配置 Vue Router
  - [x] SubTask 1.1.1: 创建 `src/router/index.ts`，定义 6 个路由（`/writer` `/characters` `/worldbook` `/style-lab` `/theater` `/settings`）
  - [x] SubTask 1.1.2: 根路径 `/` 重定向至 `/writer`
  - [x] SubTask 1.1.3: 在 `main.ts` 中 `app.use(router)`

- [x] Task 1.2: 实现 `App.vue` 顶级 Grid 布局
  - [x] SubTask 1.2.1: 实现 `grid-template-rows: 40px 1fr 24px; grid-template-columns: 60px 1fr;`
  - [x] SubTask 1.2.2: AppTitlebar 跨两列（`grid-column: 1 / -1`）、AppRail 占 row 2 col 1、RouterView 占 row 2 col 2、AppStatusBar 跨两列

## 阶段 2：跨页面复用组件（S 前缀）

- [x] Task 2.1: 实现 `AppTitlebar.vue`
  - [x] SubTask 2.1.1: 实现 logo-group / project-selector / search-bar / toggle-btn / user-avatar 五种子元素
  - [x] SubTask 2.1.2: 通过 props 控制不同页面的 titlebar 变体（写作编辑器 / 角色工坊 / 世界书房 / 风格实验室 / 交互剧场 各有差异，如世界书房含 TitlebarNav 与 TitlebarWinControls）
  - [x] SubTask 2.1.3: 实现所有 `:hover` `:active` `:focus` 伪类与 0.15s 过渡

- [x] Task 2.2: 实现 `AppRail.vue`
  - [x] SubTask 2.2.1: 实现 60px 宽纵向 rail，含 5 个主导航 rail-item + rail-spacer + 帮助/设置底部 rail-icon-bottom
  - [x] SubTask 2.2.2: 实现 active 状态 `::before` 2px×20px 红色竖条（位于 left:0, top:50%, translateY(-50%)）
  - [x] SubTask 2.2.3: 风格实验室页特有 rail-item-label（"风格"文字）按设计图显示

- [x] Task 2.3: 实现 `AppStatusBar.vue`
  - [x] SubTask 2.3.1: 实现 24px 高 statusbar，含 status-item + status-spacer 结构
  - [x] SubTask 2.3.2: 通过 props 传入当前页面的状态项列表（每页不同）
  - [x] SubTask 2.3.3: 风格实验室页特有 brand 红背景 + onbrand 文字

- [x] Task 2.4: 实现基础组件 `SButton.vue`
  - [x] SubTask 2.4.1: 通过 `variant` prop 支持：primary / outline / ghost / ghost-brand / filled-brand / secondary / danger / distill-hero
  - [x] SubTask 2.4.2: 每种 variant 的尺寸、圆角、背景、边框、文字颜色、hover/active/disabled 状态全部源自设计令牌
  - [x] SubTask 2.4.3: 支持 `icon` slot（用于 SVG 图标）

- [x] Task 2.5: 实现基础组件 `SInput.vue` / `SSelect.vue` / `STextarea.vue`
  - [x] SubTask 2.5.1: SInput 实现 form-input / left-search-input / right-title-input 三种变体，含 `:focus` 边框变 brand 色
  - [x] SubTask 2.5.2: SSelect 实现 form-select / meta-select / ctrl-dropdown 三种变体，含 SVG data-uri 右侧箭头
  - [x] SubTask 2.5.3: STextarea 实现 content-textarea（serif 14px）与 chat-textarea 两种变体

- [x] Task 2.6: 实现基础组件 `SChip.vue` / `SBadge.vue` / `SAvatar.vue` / `SKbd.vue`
  - [x] SubTask 2.6.1: SChip 实现 keyword-chips（可移除）与 char-chip（含 chip-avatar / chip-remove）两种变体
  - [x] SubTask 2.6.2: SBadge 实现 role-tag / role-chip / card-tag / wc-badge 四种变体
  - [x] SubTask 2.6.3: SAvatar 实现 msg-avatar / char-card-avatar / chip-avatar 三种尺寸
  - [x] SubTask 2.6.4: SKbd 实现 search-kbd 样式（Ctrl+K / Ctrl+F）

- [x] Task 2.7: 实现基础组件 `SToggle.vue` / `SSlider.vue` / `STree.vue`
  - [x] SubTask 2.7.1: SToggle 实现 ctrl-toggle（28×16，.on 状态 thumb 滑动 + 背景变 brand）
  - [x] SubTask 2.7.2: SSlider 实现 ctrl-slider（12px thumb + 1px brand ring + 滑动槽）
  - [x] SubTask 2.7.3: STree 实现 chapter-tree（volume / chapter items + wc-badge）与 tree-entry（priority-p0/p1/p2 4px 左边框 + triggered 动画）

- [x] Task 2.8: 实现 `SModal.vue` 占位
  - [x] SubTask 2.8.1: 创建空 SModal 组件（仅基础结构 + 设计令牌样式），用于后续设置弹窗集成

## 阶段 3：写作编辑器视图（WriterView）

- [x] Task 3.1: 创建 `src/views/WriterView.vue` 与子组件
  - [x] SubTask 3.1.1: 实现主 Grid `60px 220px 1fr 280px`（rail / sidebar / editor / context，context 可折叠至 0px）
  - [x] SubTask 3.1.2: 实现 ChapterTree.vue（volume 折叠组 + chapter items + wc-badge 字数徽章）
  - [x] SubTask 3.1.3: 实现 EditorTabs.vue（多标签页 + hover 显示 tab-close 关闭按钮）
  - [x] SubTask 3.1.4: 实现 EditorSurface.vue（max-width 740px 居中，novel-title 28px serif，novel-body 16px/1.9 行高 Georgia 字体）
  - [x] SubTask 3.1.5: 实现 FloatingToolbar.vue（pill-shaped 20px radius，含 续写/仿写/询问角色/世界书 4 个按钮，draggable 视觉占位）
  - [x] SubTask 3.1.6: 实现 ContextPanel.vue（含 wb-entry 注入状态、char-card 彩色头像、style-card 三块）
  - [x] SubTask 3.1.7: 实现 PulseDot 状态栏动画（@keyframes pulse-dot）

## 阶段 4：角色工坊视图（CharacterWorkshop）

- [x] Task 4.1: 创建 `src/views/CharacterWorkshop.vue` 与子组件
  - [x] SubTask 4.1.1: 实现主 Grid `60px 1fr`，主区域子 Grid `1fr 40%`
  - [x] SubTask 4.1.2: 实现 CharacterToolbar.vue（toolbar-count / btn-primary / btn-outline / shortcut-hint，shortcut-hint 有 --brand 变体）
  - [x] SubTask 4.1.3: 实现 DistillStrip.vue（48px 高 + btn-distill-hero）
  - [x] SubTask 4.1.4: 实现 CharacterGrid.vue（3 列 8px gap）
  - [x] SubTask 4.1.5: 实现 CharacterCard.vue（selected 状态 3px 左边框 + CardAvatar 三色 protagonist/supporting/antagonist + RoleChip + KeywordTag + CardTag + CardHoverActions opacity 0→1）
  - [x] SubTask 4.1.6: 实现 DetailPanel.vue + RelationshipGraphSection.vue（SVG 关系图占位）+ FieldGroup.vue（可折叠）+ DetailFooter.vue

## 阶段 5：世界书房视图（WorldbookView）

- [x] Task 5.1: 创建 `src/views/WorldbookView.vue` 与子组件
  - [x] SubTask 5.1.1: 实现主 Grid `60px 1fr`，主区域子 Grid `35% 1fr`
  - [x] SubTask 5.1.2: 实现 TitlebarNav.vue（文件/编辑/视图/帮助）与 TitlebarWinControls.vue（最小化/最大化/关闭 三按钮）— 作为 AppTitlebar 的变体插槽
  - [x] SubTask 5.1.3: 实现 LeftHeader.vue（title + search-input with Ctrl+F kbd + filter 按钮）
  - [x] SubTask 5.1.4: 实现 TreeDivider.vue（label + count + 横线）与 TreeEntry.vue（priority-p0/p1/p2 4px 左边框 + triggered 动画）与 BadgeKeyword.vue
  - [x] SubTask 5.1.5: 实现 RightTitleInput.vue（20px heading 字号）+ RightTriggeredBadge.vue（dotPulse 动画）+ MetaSelect.vue（SVG data-uri 箭头）
  - [x] SubTask 5.1.6: 实现 KeywordChips.vue（可移除）+ ContentTextarea.vue（serif 14px）+ InjectChart.vue（柱状图 + hover opacity）
  - [x] SubTask 5.1.7: 实现 RightFooter.vue（btn-save / btn-secondary / btn-danger）

## 阶段 6：风格实验室视图（StyleLabView）

- [x] Task 6.1: 创建 `src/views/StyleLabView.vue` 与子组件
  - [x] SubTask 6.1.1: 实现主 Grid `60px 1fr`，主区域子 Grid `30% 1fr`
  - [x] SubTask 6.1.2: 实现 StyleListWrapper.vue（max-height 45%）+ PanelSectionHeader.vue + BtnNewStyle.vue
  - [x] SubTask 6.1.3: 实现 StyleCard.vue（active 状态 brand popup 背景）
  - [x] SubTask 6.1.4: 实现 ControlsWrapper.vue + CtrlDropdown.vue + CtrlRowCompact.vue + CtrlSlider.vue（12px thumb + 1px brand ring）+ CtrlValue.vue + CtrlToggle.vue（28×16 .on）
  - [x] SubTask 6.1.5: 实现 BranchCard.vue（branch-id / branch-preview / branch-match / branch-btn.adopt）+ HistoryItem.vue（continue/rewrite/transfer 彩色点）
  - [x] SubTask 6.1.6: 实现 PanelRightEditor.vue + EditorPane.vue（source/output 双窗格）+ EditorLabel.vue with GenBadge.vue（gen-badge-pulse 动画）
  - [x] SubTask 6.1.7: 实现 FloatingToolbar.vue（含 ::after 箭头）+ FtBtn.vue（primary/outline/ghost）+ PaneDivider.vue（hover 显示 divider-grip）
  - [x] SubTask 6.1.8: 实现 AiOutputArea.vue + AiCursor.vue（blink 动画）+ AiActions.vue
  - [x] SubTask 6.1.9: 实现 StyleLabStatusBar.vue（brand 红背景 + onbrand 文字）— 复用 AppStatusBar `variant="brand"`，无需新建组件

## 阶段 7：交互剧场视图（TheaterView）

- [x] Task 7.1: 创建 `src/views/TheaterView.vue` 与子组件
  - [x] SubTask 7.1.1: 实现主 Grid `60px 1fr`，主区域子 Grid `40px 1fr 20%`（左抽屉默认折叠 40px，展开后 15%，过渡 0.25s ease）
  - [x] SubTask 7.1.2: 实现 DrawerHeader.vue + DrawerToggle.vue（icon-expand / icon-collapse 切换）+ DrawerIcons.vue + DrawerIconBtn.vue（active 状态）
  - [x] SubTask 7.1.3: 实现 DrawerContent.vue + DrawerFooter.vue（仅展开时显示）
  - [x] SubTask 7.1.4: 实现 FormSection.vue / FormLabel.vue / FormInput.vue / FormSelect.vue + ModeToggle.vue / ModeOption.vue（active 状态 brand popup + 选中 radio 圆点）
  - [x] SubTask 7.1.5: 实现 ChatHeader.vue（chat-title / mode-badge / clear-btn）+ ChatMessages.vue + MsgSystem.vue
  - [x] SubTask 7.1.6: 实现 MsgRow.vue（author 左 / character 右 row-reverse）+ MsgAvatar.vue + MsgContent.vue + MsgName.vue + MsgBubble.vue
  - [x] SubTask 7.1.7: 实现 CharColoredBorders（char-linwq 蓝 / chenmo 青 / suqing 紫 3px 左边框）通过 class 修饰符
  - [x] SubTask 7.1.8: 实现 MsgAction.vue + BtnGhostBrand.vue + GodDivider.vue（红色横线 + 深色 pill）+ GodPill.vue + MsgGod.vue + GodIconCircle.vue
  - [x] SubTask 7.1.9: 实现 ReactionTimeline.vue + TimelineItem.vue + TimelineDot.vue + TimelineContent.vue + TimelineHeader.vue + TimelineName.vue + InsertAllRow.vue + BtnFilledBrand.vue
  - [x] SubTask 7.1.10: 实现 ChatInputArea.vue + ChatInputBox.vue + ChatTextarea.vue + ChatToolbar.vue + ChatTools.vue + ToolBtn.vue + SendArea.vue + SendHint.vue + SendBtn.vue
  - [x] SubTask 7.1.11: 实现 CharChips.vue（char-chip / chip-avatar / chip-remove / chip-add）
  - [x] SubTask 7.1.12: 实现 CharList.vue + CharCard.vue + CharCardAvatar.vue（含 status-dot）+ CharCardInfo.vue + CharCardName.vue + RoleTag.vue + SecretIndicator.vue + CharCardDesc.vue（含 .limited 单行省略）
  - [x] SubTask 7.1.13: 实现 StatsSection.vue + StatsGrid.vue + StatCard.vue + StatValue.vue + StatLabel.vue
  - [x] SubTask 7.1.14: 实现 TensionSection.vue + TensionChart.vue（SVG + 9 个 data-point + hover 显示 dot-ring 与 tooltip，含高潮点 brand 高亮）

## 阶段 8：设置视图（SettingsView）

- [x] Task 8.1: 创建 `src/views/SettingsView.vue` 占位
  - [x] SubTask 8.1.1: 实现基础 Grid 布局（沿用 AppLayout）
  - [x] SubTask 8.1.2: 页面中心展示 "设置" 标题（heading-xl）+ "设置功能开发中" 副文案（text-secondary）

## 阶段 9：自检与对比

- [ ] Task 9.1: 浏览器逐页截图对比
  - [ ] SubTask 9.1.1: 启动 dev server，对 6 个路由分别截图
  - [ ] SubTask 9.1.2: 将截图与原 HTML 设计图并排对比，记录差异
  - [ ] SubTask 9.1.3: 用取色器验证关键 10 处颜色（brand 红、bg-base-default、text-default 等）
  - [ ] SubTask 9.1.4: 用开发者工具测量关键 10 处元素尺寸/间距，确保 ±1px 误差内

- [ ] Task 9.2: 交互状态与动画验证（代码审查确认）
  - [x] SubTask 9.2.1: 验证所有按钮 hover/active/disabled 状态
  - [x] SubTask 9.2.2: 验证所有输入框 focus 状态（边框变 brand 色）
  - [x] SubTask 9.2.3: 验证 5 个 @keyframes 动画（blink / gen-badge-pulse / pulse-dot / triggerBorderPulse / dotPulse）
  - [x] SubTask 9.2.4: 验证抽屉折叠/展开过渡（0.25s ease）

- [x] Task 9.3: 代码硬编码扫描
  - [x] SubTask 9.3.1: 用 Grep 在 `src/**/*.vue` 中搜索 `#[0-9A-Fa-f]{3,8}` 颜色字面量 — **0 匹配**
  - [x] SubTask 9.3.2: 用 Grep 搜索 `rgba?\(` 颜色字面量 — **9 处，均为 HTML 设计图一次性特殊样式（box-shadow / keyframes 动画 / 渐变）**
  - [x] SubTask 9.3.3: 人工审查所有 px 数值，确认均映射至令牌或属于设计图一次性特殊样式

- [ ] Task 9.4: 控制台与构建验证
  - [ ] SubTask 9.4.1: 验证浏览器控制台无任何报错或 404（需用户在 dev server 中手动验证）
  - [x] SubTask 9.4.2: 验证 `npm run build` 零 TypeScript 错误 — **vue-tsc -b + vite build 成功，3144 模块转换**
  - [x] SubTask 9.4.3: 编写自检报告（Markdown）记录所有差异与原因 — **见最终响应**

# Task Dependencies
- Task 0.* 须先完成（项目骨架与令牌基建）
- Task 1.* 须先完成（路由与顶级布局）
- Task 2.* 须先完成（跨页面复用组件）
- Task 3 ~ Task 8 可并行执行（6 个视图互不依赖）
- Task 9 须在 Task 3 ~ Task 8 全部完成后执行
