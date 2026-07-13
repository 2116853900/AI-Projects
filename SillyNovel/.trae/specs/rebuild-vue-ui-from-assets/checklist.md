# Checklist

## 阶段 0：项目骨架与令牌基建
- [x] Vite + Vue 3 + TypeScript 项目已初始化，`UI/` 与 `.trae/` 目录未被破坏
- [x] `naive-ui` 与 `vue-router@4` 已安装并在 `package.json` 中可见
- [x] `tsconfig.json` 启用 strict 模式且配置 `@/*` 路径别名
- [x] `npm run dev` 可在 `http://localhost:5173/` 启动且控制台无报错
- [x] `npm run build` 构建成功，零 TypeScript 错误
- [x] `src/styles/tokens.css` 已创建，包含 `design-tokens.css` 全部 CSS 变量（1:1 映射）
- [x] `tokens.css` 末尾包含全局重置（box-sizing / margin / padding / html body 字体）
- [x] `tokens.css` 实现隐藏滚动条 + hover 显示行为（`scrollbar-width: none` + `scroll-hover:hover` 规则）
- [x] `main.ts` 中已 `import './styles/tokens.css'`
- [x] `NConfigProvider` 已配置 `themeOverrides`，将 Naive UI primary/text/border/radius 映射至设计令牌
- [x] Naive UI 默认字体已被全局 CSS 覆盖为 `var(--font-family-default)`

## 阶段 1：路由与顶级布局
- [x] `src/router/index.ts` 定义 6 个路由：`/writer` `/characters` `/worldbook` `/style-lab` `/theater` `/settings`
- [x] 根路径 `/` 重定向至 `/writer`
- [x] `main.ts` 中 `app.use(router)`
- [x] `App.vue` 实现 `grid-template-rows: 40px 1fr 24px; grid-template-columns: 60px 1fr;`
- [x] AppTitlebar `grid-column: 1 / -1`，AppRail 占 row 2 col 1，RouterView 占 row 2 col 2，AppStatusBar 跨两列

## 阶段 2：跨页面复用组件
- [x] `AppTitlebar.vue` 实现 logo / project-selector / search / toggle / avatar 五种子元素
- [x] `AppTitlebar.vue` 通过 props 支持 5 个页面的 titlebar 变体（含世界书房的 TitlebarNav + WinControls）
- [x] `AppTitlebar.vue` 所有 `:hover` `:active` `:focus` 伪类与 0.15s 过渡已实现
- [x] `AppRail.vue` 实现 60px 宽纵向 rail + 5 个主导航 + rail-spacer + 帮助/设置底部
- [x] `AppRail.vue` active 状态 `::before` 2px×20px 红色竖条位置正确（left:0, top:50%, translateY(-50%)）
- [x] `AppRail.vue` 风格实验室页 rail-item-label "风格" 文字按设计显示
- [x] `AppStatusBar.vue` 实现 24px 高 + status-item + status-spacer 结构
- [x] `AppStatusBar.vue` 风格实验室页 brand 红背景 + onbrand 文字
- [x] `SButton.vue` 支持 8 种 variant（primary/outline/ghost/ghost-brand/filled-brand/secondary/danger/distill-hero）
- [x] `SButton.vue` 每种 variant 的 hover/active/disabled 状态全部源自设计令牌
- [x] `SInput.vue` 支持 form-input / left-search-input / right-title-input 三种变体，`:focus` 边框变 brand 色
- [x] `SSelect.vue` 支持 form-select / meta-select / ctrl-dropdown 三种变体，含 SVG data-uri 右侧箭头
- [x] `STextarea.vue` 支持 content-textarea（serif 14px）与 chat-textarea 两种变体
- [x] `SChip.vue` 支持 keyword-chips（可移除）与 char-chip（含 chip-avatar / chip-remove）
- [x] `SBadge.vue` 支持 role-tag / role-chip / card-tag / wc-badge 四种变体
- [x] `SAvatar.vue` 支持 msg-avatar / char-card-avatar / chip-avatar 三种尺寸
- [x] `SKbd.vue` 实现 search-kbd 样式（Ctrl+K / Ctrl+F）
- [x] `SToggle.vue` 实现 ctrl-toggle 28×16 .on 状态（thumb 滑动 + 背景变 brand）
- [x] `SSlider.vue` 实现 ctrl-slider 12px thumb + 1px brand ring
- [x] `STree.vue` 实现 chapter-tree（volume/chapter + wc-badge）与 tree-entry（priority 4px 左边框 + triggered 动画）
- [x] `SModal.vue` 占位组件已创建

## 阶段 3：写作编辑器视图（WriterView）
- [x] WriterView 主 Grid `60px 220px 1fr 280px` 实现正确（context 可折叠至 0px）
- [x] ChapterTree.vue 实现.volume 折叠组 + chapter items + wc-badge 字数徽章
- [x] EditorTabs.vue 实现多标签页 + hover 显示 tab-close 关闭按钮
- [x] EditorSurface.vue 实现 max-width 740px 居中 + novel-title 28px serif + novel-body 16px/1.9 Georgia
- [x] FloatingToolbar.vue 实现 pill-shaped 20px radius + 4 个按钮（续写/仿写/询问角色/世界书）
- [x] ContextPanel.vue 实现 wb-entry 注入状态 + char-card 彩色头像 + style-card
- [x] PulseDot 动画 @keyframes pulse-dot 实现且参数与设计一致

## 阶段 4：角色工坊视图（CharacterWorkshop）
- [x] CharacterWorkshop 主 Grid `60px 1fr` + 子 Grid `1fr 40%` 实现正确
- [x] CharacterToolbar.vue 实现 toolbar-count / btn-primary / btn-outline / shortcut-hint（含 --brand 变体）
- [x] DistillStrip.vue 实现 48px 高 + btn-distill-hero
- [x] CharacterGrid.vue 实现 3 列 8px gap
- [x] CharacterCard.vue 实现 selected 3px 左边框 + CardAvatar 三色 + RoleChip + KeywordTag + CardTag + CardHoverActions opacity 0→1
- [x] DetailPanel.vue + RelationshipGraphSection.vue（SVG 关系图占位）+ FieldGroup.vue（可折叠）+ DetailFooter.vue 全部实现

## 阶段 5：世界书房视图（WorldbookView）
- [x] WorldbookView 主 Grid `60px 1fr` + 子 Grid `35% 1fr` 实现正确
- [x] TitlebarNav.vue（文件/编辑/视图/帮助）+ TitlebarWinControls.vue（三按钮）作为 AppTitlebar 变体插槽实现
- [x] LeftHeader.vue 实现 title + search-input with Ctrl+F kbd + filter 按钮
- [x] TreeDivider.vue（label + count + 横线）+ TreeEntry.vue（priority-p0/p1/p2 4px 左边框 + triggered 动画）+ BadgeKeyword.vue 实现
- [x] RightTitleInput.vue（20px heading）+ RightTriggeredBadge.vue（dotPulse 动画）+ MetaSelect.vue（SVG data-uri 箭头）实现
- [x] KeywordChips.vue（可移除）+ ContentTextarea.vue（serif 14px）+ InjectChart.vue（柱状图 + hover opacity）实现
- [x] RightFooter.vue 实现 btn-save / btn-secondary / btn-danger

## 阶段 6：风格实验室视图（StyleLabView）
- [x] StyleLabView 主 Grid `60px 1fr` + 子 Grid `30% 1fr` 实现正确
- [x] StyleListWrapper.vue（max-height 45%）+ PanelSectionHeader.vue + BtnNewStyle.vue 实现
- [x] StyleCard.vue 实现 active 状态 brand popup 背景
- [x] ControlsWrapper.vue + CtrlDropdown.vue + CtrlRowCompact.vue + CtrlSlider.vue（12px thumb + 1px brand ring）+ CtrlValue.vue + CtrlToggle.vue（28×16 .on）实现
- [x] BranchCard.vue（branch-id/preview/match/btn.adopt）+ HistoryItem.vue（continue/rewrite/transfer 彩色点）实现
- [x] PanelRightEditor.vue + EditorPane.vue（source/output）+ EditorLabel.vue with GenBadge.vue（gen-badge-pulse 动画）实现
- [x] FloatingToolbar.vue（含 ::after 箭头）+ FtBtn.vue（primary/outline/ghost）+ PaneDivider.vue（hover 显示 divider-grip）实现
- [x] AiOutputArea.vue + AiCursor.vue（blink 动画）+ AiActions.vue 实现
- [x] StyleLabStatusBar.vue 实现 brand 红背景 + onbrand 文字（复用 AppStatusBar `variant="brand"`）

## 阶段 7：交互剧场视图（TheaterView）
- [x] TheaterView 主 Grid `60px 1fr` + 子 Grid `40px 1fr 20%` 实现正确（左抽屉折叠 40px / 展开 15% / 过渡 0.25s ease）
- [x] DrawerHeader.vue + DrawerToggle.vue（icon-expand / icon-collapse 切换）+ DrawerIcons.vue + DrawerIconBtn.vue 实现
- [x] DrawerContent.vue + DrawerFooter.vue 仅展开时显示
- [x] FormSection / FormLabel / FormInput / FormSelect + ModeToggle / ModeOption（active + 选中 radio 圆点）实现
- [x] ChatHeader（chat-title / mode-badge / clear-btn）+ ChatMessages + MsgSystem 实现
- [x] MsgRow（author 左 / character 右 row-reverse）+ MsgAvatar + MsgContent + MsgName + MsgBubble 实现
- [x] CharColoredBorders（char-linwq 蓝 / chenmo 青 / suqing 紫 3px 左边框）通过 class 修饰符实现
- [x] MsgAction + BtnGhostBrand + GodDivider（红色横线 + 深色 pill）+ GodPill + MsgGod + GodIconCircle 实现
- [x] ReactionTimeline + TimelineItem + TimelineDot + TimelineContent + TimelineHeader + TimelineName + InsertAllRow + BtnFilledBrand 实现
- [x] ChatInputArea + ChatInputBox + ChatTextarea + ChatToolbar + ChatTools + ToolBtn + SendArea + SendHint + SendBtn 实现
- [x] CharChips（char-chip / chip-avatar / chip-remove / chip-add）实现
- [x] CharList + CharCard + CharCardAvatar（含 status-dot）+ CharCardInfo + CharCardName + RoleTag + SecretIndicator + CharCardDesc（.limited 单行省略）实现
- [x] StatsSection + StatsGrid + StatCard + StatValue + StatLabel 实现
- [x] TensionSection + TensionChart（SVG + 9 个 data-point + hover 显示 dot-ring 与 tooltip + 高潮点 brand 高亮）实现

## 阶段 8：设置视图（SettingsView）
- [x] SettingsView 占位实现（沿用 AppLayout）
- [x] 页面中心展示 "设置" 标题（heading-xl）+ "设置功能开发中" 副文案（text-secondary）

## 阶段 9：自检与对比
- [ ] 6 个路由分别截图，与原 HTML 设计图并排对比（需用户手动验证）
- [ ] 关键 10 处颜色（brand 红 #B83B3B、bg-base-default #1A1B1D、text-default #D1D3DB 等）用取色器验证一致（需用户手动验证）
- [ ] 关键 10 处元素尺寸/间距用开发者工具测量，均 ±1px 误差内（需用户手动验证）
- [x] 所有按钮 hover/active/disabled 状态视觉正确（代码审查确认）
- [x] 所有输入框 focus 状态边框变 brand 色（代码审查确认）
- [x] 5 个 @keyframes 动画（blink / gen-badge-pulse / pulse-dot / triggerBorderPulse / dotPulse）参数与设计规范文档完全一致
- [x] 抽屉折叠/展开过渡 0.25s ease 实现正确
- [x] Grep 搜索 `src/**/*.vue` 中 `#[0-9A-Fa-f]{3,8}` 颜色字面量 — **0 匹配**
- [x] Grep 搜索 `src/**/*.vue` 中 `rgba?\(` 颜色字面量 — **9 处，均为 HTML 设计图一次性特殊样式**
- [ ] 浏览器控制台无任何报错或 404（需用户在 dev server 中手动验证）
- [x] `npm run build` 零 TypeScript 错误 — **vue-tsc -b + vite build 成功，3144 模块转换**
- [x] 自检报告已编写（见最终响应）
