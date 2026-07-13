# SillyNovel UI 精确还原 Spec

## Why
之前的 Vue 实现**未达到像素级还原标准**已被废弃。需要从零开始，100% 基于 `UI/` 目录提供的 HTML 页面、设计令牌 CSS、UI 开发参考文档与 UI 设计规范文档，重建整套 Vue 3 前端 UI 骨架。本次仅做视觉与交互状态还原，不引入任何业务逻辑、状态管理或 API 调用，为后续 Pinia + Electron 主进程 + IPC 集成提供清晰的组件接口与语义化命名基础。

## What Changes
- **新增** Vite + Vue 3 + TypeScript 项目骨架（覆盖现有不合格产物）
- **新增** 全局设计令牌样式文件 `src/styles/tokens.css`，作为唯一合法样式来源
- **新增** Naive UI 集成并通过 `NConfigProvider` + 全局 CSS 覆盖其默认主题，使其视觉与设计令牌完全一致
- **新增** 5 个页面级视图 + 1 个设置占位视图（共 6 个路由）
- **新增** 一组跨页面复用的语义化基础组件（S 前缀）与页面专用组件
- **新增** Vue Router 配置，路由映射严格遵循设计规范文档"页面路由映射"章节
- **新增** 顶级 `App.vue` Grid 布局：`grid-template-rows: 40px 1fr 24px; grid-template-columns: 60px 1fr;`
- **BREAKING** 完全替换之前的 UI 实现（旧文件应视为已废弃）

## Impact
- 受影响资产目录：`c:\Users\heor\Documents\AI\SillyNovel\UI\` （5 个 HTML + 3 份文档，作为权威设计源）
- 受影响代码目录：`c:\Users\heor\Documents\AI\SillyNovel\` 项目根（重建 Vite 项目）
- 后续衔接：Pinia / Electron 主进程 / IPC 将在此 UI 骨架之上扩展，因此组件 props 暂留空但接口须清晰

## ADDED Requirements

### Requirement: 项目骨架与技术栈
系统 SHALL 使用 Vite + Vue 3 + TypeScript 创建项目，并集成 Naive UI 作为底层组件库（通过主题覆盖使其视觉与设计令牌一致）。

#### Scenario: 项目可运行
- **WHEN** 开发者执行 `npm install` 后运行 `npm run dev`
- **THEN** Vite 开发服务器在 `http://localhost:5173/` 启动且控制台无报错

#### Scenario: TypeScript 严格类型
- **WHEN** 执行 `npm run build`
- **THEN** 构建成功，零 TypeScript 编译错误

---

### Requirement: 全局设计令牌文件
系统 SHALL 在 `src/styles/tokens.css` 中完整定义 `UI/design-tokens.css` 的所有 CSS 变量（Surface / Brand / Invert / Text / Icon / Border / Status / Accent / Typography / Radius / Spacers），并通过 `main.ts` 全局引入。所有组件样式 MUST 通过 `var(--token-name)` 引用，禁止硬编码任何视觉数值。

#### Scenario: 令牌完整映射
- **WHEN** 审查 `tokens.css`
- **THEN** 所有 `design-tokens.css` 中的变量均被 1:1 映射，包括 body/heading 字号、字重、行高、字族四元组

#### Scenario: 禁止硬编码
- **WHEN** 在任意 `.vue` 文件中搜索颜色值（如 `#B83B3B`、`rgba(...)`）、像素数值（除 `0` 外的纯数字 px）
- **THEN** 不应出现，除非该值属于设计图中的一次性特殊样式且令牌中确实不存在

---

### Requirement: 顶级布局与路由
系统 SHALL 在 `App.vue` 中实现顶级 Grid 布局：`grid-template-rows: 40px 1fr 24px; grid-template-columns: 60px 1fr;`，并将 Titlebar 跨两列、Activity Rail 占第 2 行第 1 列、RouterView 占第 2 行第 2 列、StatusBar 跨两列。

#### Scenario: 路由映射
- **WHEN** 用户访问根路径
- **THEN** 重定向至 `/writer`
- **WHEN** 用户访问 `/writer` `/characters` `/worldbook` `/style-lab` `/theater` `/settings`
- **THEN** 分别渲染 WriterView / CharacterWorkshop / WorldbookView / StyleLabView / TheaterView / SettingsView

---

### Requirement: 跨页面复用组件
系统 SHALL 提供以下跨页面复用组件，每个组件的 DOM 结构、class 命名、尺寸、间距、颜色、阴影、圆角、过渡动画 MUST 与对应 HTML 设计图及设计规范文档"组件规范"章节完全一致：

| 组件 | 对应设计元素 |
|---|---|
| `AppTitlebar` | 5 个 HTML 中的 `.titlebar`（含 logo / project-selector / search / toggle / avatar） |
| `AppRail` | `.activity-rail` / `.rail-icon` / `.rail-item`（含 active 状态 `::before` 2px 红色竖条） |
| `AppStatusBar` | `.statusbar`（含 status-item / status-spacer） |
| `SButton` | `btn-primary` / `btn-outline` / `btn-ghost` / `btn-ghost-brand` / `btn-filled-brand` / `btn-secondary` / `btn-danger` / `btn-distill-hero` |
| `SInput` | `form-input` / `left-search-input` / `right-title-input` |
| `SSelect` | `form-select` / `meta-select` / `ctrl-dropdown`（含 SVG data-uri 箭头） |
| `STextarea` | `content-textarea`（serif 14px）/ `chat-textarea` |
| `SChip` | `keyword-chips` / `char-chip` / `badge-keyword` |
| `SToggle` | `ctrl-toggle`（28×16, .on 状态） |
| `SSlider` | `ctrl-slider`（12px thumb + 1px brand ring） |
| `STree` | `chapter-tree` / `tree-entry`（priority-p0/p1/p2 4px 左边框 + triggered 动画） |
| `SAvatar` | `msg-avatar` / `char-card-avatar` / `chip-avatar` |
| `SBadge` | `role-tag` / `role-chip` / `card-tag` / `wc-badge` |
| `SKbd` | `search-kbd`（Ctrl+K / Ctrl+F） |
| `SModal` | 设置弹窗占位（无 HTML，仅占位） |

#### Scenario: 交互状态全覆盖
- **WHEN** 鼠标悬停 / 点击 / 聚焦 / 禁用任一组件
- **THEN** `:hover` / `:active` / `:focus` / `:disabled` 伪类样式与设计图及设计规范文档"交互状态定义"完全一致

#### Scenario: 动画参数一致
- **WHEN** 触发 `blink` / `gen-badge-pulse` / `pulse-dot` / `triggerBorderPulse` / `dotPulse` 动画
- **THEN** `@keyframes` 与 `transition` 的属性、时长（0.12s/0.15s/0.2s/0.25s）、缓动函数（ease）与设计规范文档"动画规范"章节完全一致

---

### Requirement: 写作编辑器视图（WriterView）
系统 SHALL 实现 `/writer` 路由对应的 WriterView，Grid 布局 `60px 220px 1fr 280px`（rail / sidebar / editor / context，context 可折叠至 0px）。

#### Scenario: 编辑器核心元素
- **WHEN** 渲染 WriterView
- **THEN** 包含 ChapterTree（含 volume/chapter items 与 wc-badge）、EditorTabs（含 hover 时显示的 tab-close）、EditorSurface（max-width 740px, novel-title 28px serif, novel-body 16px/1.9 行高）、FloatingToolbar（pill-shaped 20px radius，含 续写/仿写/询问角色/世界书 4 个按钮）、ContextPanel（含 wb-entry / char-card / style-card）、状态栏 PulseDot 动画

---

### Requirement: 角色工坊视图（CharacterWorkshop）
系统 SHALL 实现 `/characters` 路由对应的 CharacterWorkshop，Grid 布局 `60px 1fr`，主区域子布局 `1fr 40%`（grid + detail）。

#### Scenario: 角色卡片网格
- **WHEN** 渲染 CharacterWorkshop
- **THEN** 包含 Toolbar（toolbar-count / btn-primary / btn-outline / shortcut-hint）、DistillStrip（48px 高，btn-distill-hero）、CharacterGrid（3 列 8px 间距）、CharacterCard（selected 状态 3px 左边框）、CardAvatar（protagonist/supporting/antagonist 三色）、RoleChip / KeywordTag / CardTag、CardHoverActions（hover 时 opacity 0→1）、DetailPanel、RelationshipGraphSection（SVG）、FieldGroup（可折叠）、DetailFooter

---

### Requirement: 世界书房视图（WorldbookView）
系统 SHALL 实现 `/worldbook` 路由对应的 WorldbookView，Grid 布局 `60px 1fr`，主区域子布局 `35% 1fr`。

#### Scenario: 条目编辑面板
- **WHEN** 渲染 WorldbookView
- **THEN** 包含 TitlebarNav（文件/编辑/视图/帮助）、TitlebarWinControls、RailIconBottom（设置）、LeftHeader（title + search-input with Ctrl+F kbd + filter）、TreeDivider（label + count + line）、TreeEntry（priority-p0/p1/p2 4px 左边框 + triggered 动画）、BadgeKeyword、RightTitleInput（20px heading）、RightTriggeredBadge（dotPulse 动画）、MetaSelect（SVG data-uri 箭头）、KeywordChips（可移除）、ContentTextarea（serif 14px）、InjectChart（柱状图 + hover opacity）、RightFooter（btn-save / btn-secondary / btn-danger）

---

### Requirement: 风格实验室视图（StyleLabView）
系统 SHALL 实现 `/style-lab` 路由对应的 StyleLabView，Grid 布局 `60px 1fr`，主区域子布局 `30% 1fr`。状态栏背景为 brand 红、文字为 onbrand。

#### Scenario: 风格控制与分支
- **WHEN** 渲染 StyleLabView
- **THEN** 包含 StyleListWrapper（max-height 45%）、PanelSectionHeader、BtnNewStyle、StyleCard（active 状态 brand popup 背景）、ControlsWrapper、CtrlDropdown（SVG data-uri 箭头）、CtrlRowCompact、CtrlSlider（12px thumb + 1px brand ring）、CtrlValue、CtrlToggle（28×16 .on 状态）、BranchCard（branch-id / branch-preview / branch-match / branch-btn.adopt）、HistoryItem（continue/rewrite/transfer 彩色点）、PanelRightEditor、EditorPane（source/output）、EditorLabel with GenBadge（gen-badge-pulse 动画）、FloatingToolbar（含 ::after 箭头）、FtBtn（primary/outline/ghost）、PaneDivider（hover 显示 divider-grip）、AiOutputArea、AiCursor（blink 动画）、AiActions

---

### Requirement: 交互剧场视图（TheaterView）
系统 SHALL 实现 `/theater` 路由对应的 TheaterView，Grid 布局 `60px 1fr`，主区域子布局 `40px 1fr 20%`（左抽屉默认折叠 40px，展开后 15%）。

#### Scenario: 对话区与时间线
- **WHEN** 渲染 TheaterView
- **THEN** 包含 DrawerHeader / DrawerToggle（icon-expand / icon-collapse 切换）、DrawerIcons / DrawerIconBtn（active 状态）、DrawerContent / DrawerFooter、PanelHeader、FormSection / FormLabel / FormInput / FormSelect、ModeToggle / ModeOption（active 状态 brand popup + 选中 radio 圆点）、ChatHeader（chat-title / mode-badge / clear-btn）、ChatMessages、MsgSystem、MsgRow（author 左对齐 / character 右对齐 row-reverse）、MsgAvatar / MsgContent / MsgName / MsgBubble、CharColoredBorders（char-linwq 蓝 / chenmo 青 / suqing 紫 3px 左边框）、MsgAction / BtnGhostBrand、GodDivider（红色横线 + 深色 pill）/ GodPill / MsgGod / GodIconCircle、ReactionTimeline / TimelineItem / TimelineDot、TimelineContent / TimelineHeader / TimelineName、InsertAllRow / BtnFilledBrand、ChatInputArea / ChatInputBox / ChatTextarea、ChatToolbar / ChatTools / ToolBtn、SendArea / SendHint / SendBtn、CharChips / CharChip / ChipAvatar / ChipRemove / ChipAdd、CharList / CharCard / CharCardAvatar / CharCardInfo / CharCardName、RoleTag / SecretIndicator / CharCardDesc、StatsSection / StatsGrid / StatCard / StatValue / StatLabel、TensionSection / TensionChart（SVG + 可交互数据点，hover 显示 dot-ring 与 tooltip）

#### Scenario: 抽屉折叠/展开
- **WHEN** 点击 DrawerToggle 或任一 DrawerIconBtn
- **THEN** left-panel 从 40px 展开至 15%，过渡时长 0.25s ease，icon-expand 隐藏 / icon-collapse 显示，drawer-icons 隐藏 / drawer-content 与 drawer-footer 显示

---

### Requirement: 设置视图（SettingsView）
系统 SHALL 实现 `/settings` 路由对应的 SettingsView 占位视图（无 HTML 设计图），仅展示页面标题与"设置功能开发中"占位文案，使用设计令牌保持视觉一致。

---

### Requirement: 图标实现策略
由于 HTML 设计使用 Lucide 1.8.0 与内联 SVG，系统 SHALL 在 Vue 组件中**全部使用内联 SVG**（`stroke="currentColor"`、`stroke-width` 与原 HTML 一致），不引入外部图标库，以保证 `currentColor` 主题着色与设计图完全一致。

#### Scenario: 图标视觉一致
- **WHEN** 对比 Vue 组件中的 SVG 与 HTML 设计图中的 SVG
- **THEN** viewBox / path / stroke-width / stroke-linecap / stroke-linejoin 完全一致

---

### Requirement: 样式封装与全局样式
每个 Vue 组件 SHALL 使用 `<style scoped>`，全局样式（重置、滚动条、tokens）放入 `tokens.css` 与 `global.css`。Naive UI 主题覆盖通过 `NConfigProvider` 的 `themeOverrides` 与全局 CSS 双重保险实现。

#### Scenario: 滚动条行为
- **WHEN** 鼠标未悬停在可滚动区域
- **THEN** 滚动条透明（`scrollbar-width: none` / `::-webkit-scrollbar-thumb` 透明）
- **WHEN** 鼠标悬停
- **THEN** 滚动条 thumb 显示为 `var(--border-neutral-l2)`

---

### Requirement: 自检与对比报告
系统 SHALL 在实现完成后提供自检报告，包含：每个页面的截图与原 HTML 设计图的逐像素对比说明、关键 10 处元素（尺寸 / 颜色 / 间距）的测量数据、无法 100% 还原的细节清单与原因。

#### Scenario: 验收通过
- **WHEN** 用开发者工具测量任意 10 处关键元素
- **THEN** 尺寸、颜色、间距与设计图一致（允许 ±1px 误差）
- **WHEN** 检查浏览器控制台
- **THEN** 无任何报错或资源加载 404
