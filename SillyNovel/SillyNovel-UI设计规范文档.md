# SillyNovel UI 设计规范文档

## 1. 布局结构

### 1.1 顶层布局

- **布局方式**：CSS Grid
- **全局尺寸**：100vw × 100vh，overflow: hidden
- **网格定义**：
  ```
  grid-template-rows: 40px 1fr 24px;
  grid-template-columns: 60px 1fr;
  ```
- **区域划分**：
  ```
  ┌──────────────────────────────────────────┐
  │  Titlebar (40px, 1/-1)                    │
  ├────┬─────────────────────────────────────┤
  │Rail│  Main Content Area (1fr)             │
  │60px│                                      │
  │    │                                      │
  ├────┴─────────────────────────────────────┤
  │  Status Bar (24px, 1/-1)                  │
  └──────────────────────────────────────────┘
  ```

### 1.2 各页面主内容区布局

#### 写作编辑器
- **布局方式**：Grid
- **网格定义**：`grid-template-columns: 60px 220px 1fr 280px`
- **区域**：`"rail sidebar editor context"`
- **折叠态**：`.context-collapsed` 将 context 列变为 0px，transition: width 0.25s ease, padding 0.25s ease, opacity 0.2s ease

#### 角色工坊
- **布局方式**：Grid
- **网格定义**：`grid-template-columns: 1fr 40%`
- **区域**：左侧角色卡片网格区 + 右侧详情面板

#### 世界书房
- **布局方式**：Grid
- **网格定义**：`grid-template-columns: 35% 1fr`
- **区域**：左侧树状列表 + 右侧详情编辑区

#### 风格实验室
- **布局方式**：Grid
- **网格定义**：`grid-template-columns: 30% 1fr`
- **区域**：左侧风格列表+控制区 + 右侧编辑/对比区

#### 交互剧场
- **布局方式**：Grid
- **网格定义**（默认折叠）：`grid-template-columns: 40px 1fr 20%`
- **网格定义**（展开）：`grid-template-columns: 15% 1fr 20%`
- **过渡**：transition: grid-template-columns 0.25s ease

### 1.3 响应式策略

固定布局，无响应式变化。所有页面均设计为桌面端固定尺寸，不包含 `@media` 查询。

---

## 2. 组件规范

### 2.1 全局基础样式

- **用途**：重置所有元素的盒模型与外边距
- **样式**：`*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }`
- **html, body**：
  - width: 100vw; height: 100vh; overflow: hidden
  - font-family: `var(--font-family-default)` → `"SF Pro Text", system-ui, -apple-system, sans-serif`
  - font-size: `var(--body-base-font-size)` → 13px
  - line-height: `var(--body-base-line-height)` → 20px
  - color: `var(--text-default)` → `#D1D3DB`
  - background: `var(--bg-base-default)` → `#1A1B1D`
- **button 重置**：`font-family: inherit; cursor: pointer; border: none; background: none; color: inherit;`
- **::selection**：background: `var(--status-primary-surface-l1)` → `rgba(53, 121, 255, 0.18)`

### 2.2 全局滚动条

- **用途**：默认隐藏，悬停时淡入显示
- **尺寸**：width: 6px; height: 6px（大部分页面）；部分页面 width: 5px
- **track**：background: transparent
- **thumb**：background: transparent，border-radius: `var(--radius-full)` → 9999px
- **悬停态**：thumb background 变为 `var(--bg-overlay-l4)` → `rgba(224, 226, 242, 0.12)` 或 `var(--border-neutral-l2)` → `rgba(224, 226, 242, 0.16)`
- **Firefox**：scrollbar-width: thin; scrollbar-color: transparent transparent
- **过渡动画**：`transition: background 0.3s`（角色工坊）/ `transition: opacity 0.25s`（风格实验室）
- **特殊说明**：部分页面使用 `.no-scrollbar` class 完全隐藏滚动条（`display: none`）

---

### 2.3 Titlebar（标题栏）

#### 2.3.1 Titlebar 容器

- **用途**：页面顶部标题栏
- **尺寸**：height: 40px; width: 100%（grid-column: 1 / -1）
- **背景**：background: `var(--bg-base-default)` → `#1A1B1D`（写作/角色/世界/剧场）或 `var(--bg-base-secondary)` → `#222427`（风格）
- **边框**：border-bottom: 1px solid `var(--border-neutral-l1)` → `rgba(224, 226, 242, 0.1)`
- **内间距**：padding: 0 12px（写作/世界/剧场）/ padding: 0 `var(--spacer-12)` → 12px（风格）/ padding: 0 `var(--spacer-16)` → 16px（角色）
- **布局**：display: flex; align-items: center; gap: `var(--spacer-16)` → 16px
- **特殊**：-webkit-app-region: drag; user-select: none; z-index: 100

#### 2.3.2 Titlebar Logo

- **用途**：应用名称标识
- **尺寸**：SVG icon: 18px × 18px（风格）/ 16px × 16px（世界/角色）
- **文字**：font-family: `var(--font-family-heading)`; font-size: 13px（风格）/ 12px（世界/角色）；font-weight: 600；color: `var(--text-onbrand)` → `#FFFFFF`（风格）/ `var(--text-brand)` → `#B83B3B`（角色）/ `var(--text-default)` → `#D1D3DB`（世界）
- **布局**：display: flex; align-items: center; gap: `var(--spacer-6)` → 6px
- **特殊说明**：角色工坊有独立 SVG 品牌 logo（16×16 红色方块内含"S"）

#### 2.3.3 Titlebar 分隔线

- **用途**：标题栏元素间的视觉分隔
- **尺寸**：width: 1px; height: 18px（风格）/ 20px（世界）
- **背景**：background: `var(--border-neutral-l2)` → `rgba(224, 226, 242, 0.16)`
- **外间距**：margin: 0 4px

#### 2.3.4 Project Selector（项目选择器）

- **用途**：显示和切换当前项目
- **尺寸**：height: auto
- **背景**：background: transparent（风格）/ `var(--bg-overlay-l1)` → `rgba(224, 226, 242, 0.04)`（写作）/ `var(--bg-overlay-l2)`（剧场）
- **边框**：border: 1px solid transparent（风格）/ 1px solid `var(--border-neutral-l1)`（写作/剧场）
- **圆角**：border-radius: `var(--radius-4)` → 4px（风格/写作）/ `var(--radius-6)` → 6px（剧场）
- **内间距**：padding: 4px 10px（风格/写作）/ 4px 8px（剧场）
- **文字**：font-size: 12px; font-weight: 500; color: `var(--text-secondary)` → `#9599A6`; line-height: 1
- **布局**：display: flex; align-items: center; gap: `var(--spacer-4)` → 4px
- **图标**：SVG 14px × 14px（风格）/ 12px × 12px（角色），color: `var(--text-tertiary)` → `#666B75`
- **悬停态**：background: `var(--bg-overlay-l2)`; border-color: `var(--border-neutral-l2)`; color: `var(--text-default)`
- **过渡动画**：transition: all 0.15s
- **特殊**：-webkit-app-region: no-drag

#### 2.3.5 Version Badge（版本标签）

- **用途**：显示项目版本号（仅写作编辑器）
- **尺寸**：height: auto
- **背景**：background: `var(--bg-brand)` → `#B83B3B`
- **圆角**：border-radius: `var(--radius-full)` → 9999px
- **内间距**：padding: 1px 5px
- **文字**：font-size: 9px; font-weight: 600; color: `var(--text-onbrand)` → `#FFFFFF`

#### 2.3.6 Titlebar Search（搜索框）

- **用途**：全局搜索入口
- **尺寸**：width: 180px（风格/角色）/ auto（世界/写作/剧场）
- **背景**：background: `var(--bg-overlay-l2)` → `rgba(224, 226, 242, 0.06)`（风格）/ `var(--bg-base-secondary)` → `#222427`（世界）/ `var(--bg-base-tertiary)` → `#2A2D31`（角色）/ `var(--bg-overlay-l1)`（写作/剧场）
- **边框**：border: 1px solid `var(--border-neutral-l1)`（风格/角色/写作）/ `var(--border-neutral-l2)`（世界/剧场）
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **内间距**：padding: 4px 10px（风格）/ 3px 10px（世界）/ padding: `var(--spacer-4)` → 4px + `var(--spacer-8)` → 8px（角色）/ 4px 12px 4px 8px（写作）/ 4px 8px（剧场）
- **文字**：font-size: 11px（风格）/ 12px（世界/角色/剧场）/ `var(--body-sm-font-size)` → 11px（写作）; color: `var(--text-tertiary)` → `#666B75`
- **布局**：display: flex; align-items: center; gap: `var(--spacer-4)` → 4px or 6px
- **图标**：SVG 14px × 14px（风格）/ 16px × 16px（世界/角色/写作/剧场），color: `var(--text-tertiary)` → `#666B75`
- **input 文字**：font-size: 11px; color: `var(--text-default)`; background: none; border: none; outline: none; width: 100%
- **input placeholder**：color: `var(--text-tertiary)`
- **悬停态**：border-color: `var(--border-neutral-l2)`（角色/世界）
- **特殊**：写作编辑器中包含 `.search-shortcut` 快捷键提示，font-size: 9px; padding: 2px 6px; border-radius: `var(--radius-2)`; background: `var(--bg-overlay-l3)`; margin-left: auto

#### 2.3.7 Titlebar Toggle Button（标题栏切换按钮）

- **用途**：标题栏中的功能按钮（设置/通知/AI等）
- **尺寸**：width: 28px; height: 28px（风格/写作）/ 32px × 24px（剧场）/ padding: `var(--spacer-4)` → 4px（角色）
- **背景**：background: none
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **布局**：display: flex; align-items: center; justify-content: center
- **图标**：SVG 16px × 16px; color: `var(--text-secondary)` → `#9599A6`（风格）/ `var(--icon-secondary)` → `#9599A6`（角色/写作）/ `var(--icon-tertiary)` → `#666B75`（剧场）
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--text-default)` → `#D1D3DB`（角色/写作）/ `var(--icon-default)` → `#D1D3DB`（剧场）
- **激活态**（.active）：color: `var(--text-brand)` → `#B83B3B`（角色）/ background: `var(--bg-brand-popup)`; color: `var(--text-brand)`（剧场）
- **过渡动画**：transition: background 0.15s（风格）/ color 0.15s, background 0.15s（角色）/ all 0.15s（剧场）
- **特殊**：-webkit-app-region: no-drag

#### 2.3.8 Titlebar Avatar（用户头像）

- **用途**：显示当前用户
- **尺寸**：width: 26px; height: 26px（风格/写作）/ 22px（角色）/ 24px（世界/剧场）
- **背景**：background: `var(--bg-brand)` → `#B83B3B`
- **圆角**：border-radius: `var(--radius-full)` → 9999px
- **文字**：font-size: 11px; font-weight: 600; color: `var(--text-onbrand)` → `#FFFFFF`; line-height: 1
- **布局**：display: flex; align-items: center; justify-content: center
- **外间距**：margin-left: `var(--spacer-8)` → 8px
- **特殊**：-webkit-app-region: no-drag; cursor: pointer

#### 2.3.9 Titlebar Nav（导航按钮）

- **用途**：前进/后退按钮（角色/写作）
- **尺寸**：width: 28px; height: 28px（写作）/ padding: `var(--spacer-4)` → 4px（角色）
- **背景**：background: none; border: none
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **图标**：SVG 16px × 16px; color: `var(--icon-secondary)` → `#9599A6`
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--icon-default)` → `#D1D3DB`（写作）/ `var(--text-default)` → `#D1D3DB`（角色）
- **过渡动画**：transition: color 0.15s, background 0.15s

#### 2.3.10 Titlebar Nav Item（菜单项）

- **用途**：标题栏文字菜单（世界书房）
- **尺寸**：padding: 4px 8px
- **背景**：background: transparent
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px; color: `var(--text-secondary)` → `#9599A6`
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--text-default)`
- **过渡动画**：transition: background 0.15s, color 0.15s

#### 2.3.11 Titlebar Toggle（带文字切换按钮）

- **用途**：标题栏的文字+图标切换按钮（世界书房）
- **尺寸**：padding: 3px 8px
- **背景**：background: transparent
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 11px; color: `var(--text-secondary)` → `#9599A6`
- **图标**：SVG 16px × 16px
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--text-default)`
- **过渡动画**：transition: background 0.15s, color 0.15s

#### 2.3.12 Titlebar Window Controls（窗口控制按钮）

- **用途**：macOS 风格窗口控制按钮（世界书房）
- **尺寸**：width: 28px; height: 28px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **布局**：display: flex; align-items: center; justify-content: center
- **图标**：SVG 16px × 16px; color: `var(--text-secondary)` → `#9599A6`
- **悬停态**：background: `var(--bg-overlay-l2)`
- **过渡动画**：transition: background 0.15s
- **外间距**：margin-left: 4px

#### 2.3.13 Traffic Lights（红绿灯窗口按钮）

- **用途**：macOS 风格红绿灯（写作编辑器）
- **尺寸**：width: 12px; height: 12px; border-radius: 50%
- **颜色**：.close: `#FF5F57`; .minimize: `#FEBC2E`; .maximize: `#28C840`
- **布局**：display: flex; gap: 8px

---

### 2.4 Activity Rail（活动导航栏）

#### 2.4.1 Activity Rail 容器

- **用途**：左侧垂直导航栏
- **尺寸**：width: 60px; height: 100%
- **背景**：background: `var(--bg-base-default)` → `#1A1B1D`（角色/世界/剧场）/ `var(--bg-base-secondary)` → `#222427`（风格/写作）
- **边框**：border-right: 1px solid `var(--border-neutral-l1)` → `rgba(224, 226, 242, 0.1)`
- **内间距**：padding: `var(--spacer-8)` → 8px 0（风格/角色/世界）/ `var(--spacer-12)` → 12px 0（写作）
- **布局**：display: flex; flex-direction: column; align-items: center; gap: `var(--spacer-4)` → 4px（风格/角色/世界）/ margin-bottom: `var(--spacer-4)`（写作）
- **特殊**：包含 `.rail-spacer`（flex: 1）用于底部按钮定位

#### 2.4.2 Rail Item（导航项）

- **用途**：单个导航图标按钮
- **尺寸**：width: 44px; height: 44px（风格/剧场）/ 60px × 40px（角色）/ 40px × 40px（写作）/ 48px × 40px（世界）
- **背景**：background: transparent
- **圆角**：border-radius: `var(--radius-8)` → 8px（风格/剧场）/ 0（角色）/ `var(--radius-6)` → 6px（写作/世界）
- **布局**：display: flex; flex-direction: column（风格，含 label）/ flex（其他）; align-items: center; justify-content: center; gap: 2px
- **图标**：SVG 16px × 16px（风格/角色/剧场）/ 20px × 20px（写作/世界）; color: `var(--icon-secondary)` → `#9599A6`（风格/写作/世界）/ `var(--icon-tertiary)` → `#666B75`（角色/剧场）
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--icon-default)` → `#D1D3DB`（写作）/ `var(--text-default)`（角色/世界）
- **激活态**（.active）：
  - background: `var(--bg-brand-popup)` → `rgba(184, 59, 59, 0.12)`（风格/角色/写作）/ `var(--bg-overlay-l4)`（剧场）
  - color: `var(--icon-brand)` → `#B83B3B`（风格/写作）/ `var(--text-brand)` → `#B83B3B`（角色）/ `var(--text-default)`（世界）/ `var(--icon-default)`（剧场）
  - 伪元素 `::before`：
    - content: ''
    - position: absolute; left: 0
    - top: 10px; bottom: 10px（风格）/ top: 8px; bottom: 8px（角色/世界/写作）/ top: 50%; transform: translateY(-50%); height: 20px（剧场）
    - width: 2px
    - background: `var(--bg-brand)` → `#B83B3B`（风格/角色/写作/剧场）/ `var(--text-default)`（世界）
    - border-radius: 0 2px 2px 0（风格/角色/写作）/ 0 1px 1px 0（世界）
- **过渡动画**：transition: background 0.15s（风格）/ color 0.15s, background 0.15s（角色/世界）/ all 0.15s（剧场）

#### 2.4.3 Rail Item Label（导航项文字标签）

- **用途**：导航图标下方的文字（仅风格实验室）
- **文字**：font-size: 9px; line-height: 1; color: `var(--text-tertiary)` → `#666B75`; white-space: nowrap
- **激活态**：color: `var(--text-brand)` → `#B83B3B`

#### 2.4.4 Rail Bottom Icon（底部导航图标）

- **用途**：底部固定导航图标（世界书房）
- **尺寸**：width: 48px; height: 40px
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **图标**：SVG 20px × 20px; color: `var(--icon-secondary)` → `#9599A6`
- **悬停态**：background: `var(--bg-overlay-l2)`
- **过渡动画**：transition: background 0.15s

---

### 2.5 Status Bar（状态栏）

#### 2.5.1 Status Bar（风格实验室）

- **用途**：底部状态信息栏
- **尺寸**：height: 24px; grid-column: 1 / -1
- **背景**：background: `var(--bg-brand)` → `#B83B3B`
- **内间距**：padding: 0 `var(--spacer-12)` → 12px
- **文字**：font-family: `var(--font-family-default)`; font-size: `var(--body-xs-font-size)` → 10px; font-weight: 400; line-height: `var(--body-xs-line-height)` → 14px; color: `var(--text-onbrand)` → `#FFFFFF`
- **布局**：display: flex; align-items: center; gap: `var(--spacer-16)` → 16px
- **子项**：display: flex; align-items: center; gap: `var(--spacer-4)` → 4px
- **图标**：SVG 12px × 12px

#### 2.5.2 Status Bar（角色工坊）

- **用途**：底部状态信息栏
- **尺寸**：height: 24px; grid-area: statusbar
- **背景**：background: `var(--bg-base-default)` → `#1A1B1D`; border-top: 1px solid `var(--border-neutral-l1)`
- **内间距**：padding: 0 `var(--spacer-16)` → 16px
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)` → `#666B75`
- **布局**：display: flex; align-items: center; justify-content: space-between; gap: `var(--spacer-16)` → 16px
- **状态圆点**：width: 6px; height: 6px; border-radius: `var(--radius-full)`; background: `var(--status-success-default)` → `#33C192`
- **就绪文字**：color: `var(--status-success-default)` → `#33C192`

#### 2.5.3 Status Bar（世界书房）

- **用途**：底部状态信息栏
- **尺寸**：height: 24px; grid-row: 3
- **背景**：background: `var(--bg-base-default)` → `#1A1B1D`; border-top: 1px solid `var(--border-neutral-l1)`
- **内间距**：padding: 0 12px; gap: 16px
- **文字**：font-size: 11px; color: `var(--text-tertiary)` → `#666B75`
- **布局**：display: flex; align-items: center
- **图标**：SVG 16px × 16px
- **就绪圆点**：width: 6px; height: 6px; border-radius: `var(--radius-full)`; background: `var(--status-success-default)`; color: `var(--status-success-default)`

#### 2.5.4 Status Bar（写作编辑器）

- **用途**：底部状态信息栏
- **尺寸**：height: 24px; grid-area: statusbar
- **背景**：background: `var(--bg-base-secondary)` → `#222427`; border-top: 1px solid `var(--border-neutral-l1)`
- **内间距**：padding: 0 `var(--spacer-12)` → 12px; gap: `var(--spacer-12)` → 12px
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)` → `#666B75`
- **布局**：display: flex; align-items: center; justify-content: space-between
- **状态圆点**：width: 8px; height: 8px; border-radius: 50%
  - `.saved`：background: `var(--status-success-default)` → `#33C192`
  - `.unsaved`：background: `var(--status-alert-default)` → `#D29D00`
  - `.ai-active`：background: `var(--status-primary-default)` → `#387BFF`; animation: `pulse-dot 2s ease-in-out infinite`
- **状态分隔线**：width: 1px; height: 12px; background: `var(--border-neutral-l1)`
- **字数进度条**：width: 100%; height: 2px; background: `var(--bg-overlay-l3)`; border-radius: 1px; margin-top: 2px
  - `.word-progress-fill`：height: 100%; background: `var(--bg-brand)`; border-radius: 1px; transition: width 0.3s ease

#### 2.5.5 Status Bar（交互剧场）

- **用途**：底部状态信息栏
- **尺寸**：height: 24px; grid-column: 1 / -1
- **背景**：background: `var(--bg-base-default)`; border-top: 1px solid `var(--border-neutral-l1)`
- **内间距**：padding: 0 12px; gap: 16px
- **文字**：font-size: 11px; color: `var(--text-tertiary)` → `#666B75`
- **布局**：display: flex; align-items: center
- **图标**：SVG 16px × 16px

---

### 2.6 写作编辑器专属组件

#### 2.6.1 Chapter Sidebar（章节侧边栏）

- **用途**：左侧章节导航树
- **尺寸**：width: 220px; grid-area: sidebar
- **背景**：background: `var(--bg-base-secondary)` → `#222427`; border-right: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; flex-direction: column; overflow: hidden

##### 2.6.1.1 Sidebar Header

- **尺寸**：padding: `var(--spacer-12)` → 12px + `var(--spacer-12)` → 12px + `var(--spacer-8)` → 8px
- **文字**：h3: font-size: `var(--heading-3xs-font-size)` → 11px; font-weight: 600; color: `var(--text-secondary)`; text-transform: uppercase; letter-spacing: 0.5px
- **布局**：display: flex; align-items: center; justify-content: space-between; user-select: none

##### 2.6.1.2 Sidebar Actions Button

- **尺寸**：width: 24px; height: 24px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **图标**：SVG 16px × 16px; color: `var(--icon-tertiary)`
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--icon-default)`

##### 2.6.1.3 Chapter Tree

- **布局**：flex: 1; overflow-y: auto; padding: `var(--spacer-4)` → 4px + `var(--spacer-8)` → 8px
- **滚动条**：thumb: background: transparent; border-radius: 3px; 悬停: background: `var(--border-neutral-l2)`; width: 6px

##### 2.6.1.4 Tree Item（树节点）

- **尺寸**：padding: `var(--spacer-4)` → 4px + `var(--spacer-8)` → 8px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: `var(--body-sm-font-size)` → 11px; color: `var(--text-secondary)`; white-space: nowrap; overflow: hidden; text-overflow: ellipsis
- **布局**：display: flex; align-items: center; gap: `var(--spacer-6)` → 6px
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--text-default)`
- **激活态**（.active）：background: `var(--bg-brand-popup)`; color: `var(--text-default)`
- **卷节点**（.volume）：font-weight: 500; color: `var(--text-default)`; font-size: `var(--body-sm-strong-font-size)` → 11px
- **图标**：chevron: 16px × 16px, color: `var(--icon-tertiary)`; file-icon: 14px × 14px, color: `var(--icon-tertiary)`
- **激活态图标**：file-icon color: `var(--icon-brand)` → `#B83B3B`
- **子节点**：padding-left: `var(--spacer-16)` → 16px

##### 2.6.1.5 Word Count Badge（字数标签）

- **尺寸**：padding: 0 6px; line-height: 16px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: 9px; font-weight: 500; color: `var(--text-tertiary)`
- **背景**：background: `var(--bg-overlay-l1)`
- **激活态**：color: `var(--icon-brand)`; background: `var(--bg-brand-popup)`

#### 2.6.2 Editor Tabs（编辑器标签页）

- **用途**：编辑器顶部标签页栏
- **尺寸**：height: 36px; flex-shrink: 0
- **背景**：background: `var(--bg-base-secondary)` → `#222427`; border-bottom: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; overflow-x: auto
- **滚动条**：height: 0（隐藏）

##### 2.6.2.1 Tab（标签页）

- **尺寸**：padding: 0 `var(--spacer-12)` → 12px; height: 100%
- **文字**：font-size: `var(--body-sm-font-size)` → 11px; color: `var(--text-secondary)`; white-space: nowrap
- **边框**：border-right: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; gap: `var(--spacer-6)` → 6px; position: relative
- **悬停态**：color: `var(--text-default)`; background: `var(--bg-overlay-l1)`
- **激活态**（.active）：color: `var(--text-default)`; background: `var(--bg-base-default)`
  - 伪元素 `::after`：content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 2px; background: `var(--bg-brand)` → `#B83B3B`
- **图标**：tab-icon: 14px × 14px; color: `var(--icon-tertiary)`; 激活态: `var(--icon-brand)`
- **关闭按钮**：width: 16px; height: 16px; border-radius: `var(--radius-2)`; color: `var(--icon-tertiary)`; opacity: 0; transition: opacity 0.15s
  - 悬停时：opacity: 1（tab:hover 或 tab.active）
  - 关闭按钮悬停：background: `var(--bg-overlay-l3)`; color: `var(--icon-default)`

##### 2.6.2.2 Tab New Button（新建标签按钮）

- **尺寸**：width: 36px; height: 100%
- **图标**：SVG 16px × 16px; color: `var(--icon-tertiary)`
- **悬停态**：background: `var(--bg-overlay-l1)`; color: `var(--icon-default)`

#### 2.6.3 Editor Surface（编辑器主区域）

- **用途**：小说文本编辑区
- **尺寸**：flex: 1; overflow-y: auto
- **背景**：background: linear-gradient(135deg, `var(--bg-base-default)` 0%, rgba(255,255,255,0.01) 100%)
- **内间距**：padding: `var(--spacer-40)` → 40px 48px `var(--spacer-80)` → 80px（注：无对应 token，使用裸值）
- **布局**：display: flex; justify-content: center
- **滚动条**：width: 6px; thumb: transparent, border-radius: 3px; 悬停: `var(--border-neutral-l2)`

##### 2.6.3.1 Editor Content

- **尺寸**：max-width: 740px; width: 100%

##### 2.6.3.2 Novel Title（小说标题）

- **文字**：font-family: `var(--font-family-serif)` → "Georgia", "Noto Serif SC", serif; font-size: 28px; font-weight: 400; color: `var(--text-default)`; text-align: center; line-height: 1.4
- **外间距**：margin-bottom: `var(--spacer-32)` → 32px

##### 2.6.3.3 Novel Body（小说正文）

- **文字**：font-family: `var(--font-family-serif)`; font-size: 16px; line-height: 1.9; color: `var(--text-default)`; text-align: justify
- **段落**：margin-bottom: `var(--spacer-16)` → 16px; text-indent: 2em

##### 2.6.3.4 Selection Highlight（选中高亮）

- **背景**：background: `var(--bg-brand-popup)`; border-radius: 2px; padding: 0 1px

##### 2.6.3.5 Cursor（光标）

- **尺寸**：width: 2px; height: 1.2em
- **背景**：background: `var(--bg-brand)`
- **动画**：animation: `blink 1s step-end infinite`
- **位置**：display: inline-block; vertical-align: text-bottom

#### 2.6.4 Floating Toolbar（浮动工具栏）

- **用途**：选中文本后出现的浮动操作栏
- **尺寸**：自动
- **背景**：background: `var(--bg-base-tertiary)` → `#2A2D31`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: 20px
- **内间距**：padding: 4px 4px 4px 2px
- **阴影**：box-shadow: 0 4px 16px rgba(0,0,0,0.3)
- **布局**：display: flex; align-items: center; gap: `var(--spacer-2)` → 2px; position: absolute; z-index: 50; user-select: none
- **默认位置**：top: 180px; left: 380px

##### 2.6.4.1 Drag Handle（拖拽手柄）

- **尺寸**：width: 20px; height: 20px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **图标**：color: `var(--text-tertiary)`; cursor: grab; margin-right: 2px
- **悬停态**：color: `var(--text-secondary)`; background: `var(--bg-overlay-l2)`
- **激活态**：cursor: grabbing
- **过渡动画**：transition: color 0.15s, background 0.15s

##### 2.6.4.2 Toolbar Button（工具栏按钮）

- **尺寸**：padding: 4px 10px
- **圆角**：border-radius: 16px
- **文字**：font-size: 11px; color: `var(--text-default)`; white-space: nowrap; font-family: `var(--font-family-default)`
- **布局**：display: flex; align-items: center
- **悬停态**：background: `var(--bg-overlay-l2)`
- **主按钮**（.primary）：background: `var(--bg-brand)`; color: `var(--text-onbrand)`; font-weight: 500
  - 悬停态：background: `var(--bg-brand-hover)`

##### 2.6.4.3 Toolbar Divider（工具栏分隔线）

- **尺寸**：width: 1px; height: 12px
- **背景**：background: `var(--border-neutral-l2)`

#### 2.6.5 Context Panel（上下文面板）

- **用途**：右侧上下文信息面板
- **尺寸**：width: 280px; grid-area: context
- **背景**：background: `var(--bg-base-secondary)` → `#222427`; border-left: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; flex-direction: column; overflow: hidden
- **折叠态**：width: 0; padding: 0; overflow: hidden; border-left: none; opacity: 0
- **过渡动画**：transition: width 0.25s ease, padding 0.25s ease, opacity 0.2s ease

##### 2.6.5.1 Context Header

- **尺寸**：padding: `var(--spacer-12)` → 12px + `var(--spacer-12)` → 12px + `var(--spacer-8)` → 8px
- **文字**：h3: font-size: `var(--heading-3xs-font-size)` → 11px; font-weight: 600; color: `var(--text-secondary)`; text-transform: uppercase; letter-spacing: 0.5px
- **布局**：display: flex; align-items: center; justify-content: space-between
- **折叠按钮**：width: 24px; height: 24px; border-radius: `var(--radius-4)`; color: `var(--icon-tertiary)`; 悬停: background: `var(--bg-overlay-l2)`; color: `var(--icon-default)`

##### 2.6.5.2 Context Body

- **布局**：flex: 1; overflow-y: auto; padding: `var(--spacer-8)` → 8px + `var(--spacer-12)` → 12px
- **滚动条**：width: 6px; thumb: transparent; border-radius: 3px; 悬停: `var(--border-neutral-l2)`

##### 2.6.5.3 Context Section

- **外间距**：margin-bottom: `var(--spacer-16)` → 16px

##### 2.6.5.4 Context Section Title

- **文字**：font-size: `var(--body-xs-font-size)` → 10px; font-weight: 600; color: `var(--text-tertiary)`; text-transform: uppercase; letter-spacing: 0.5px
- **外间距**：margin-bottom: `var(--spacer-8)` → 8px

##### 2.6.5.5 World Book Entry（世界书条目）

- **尺寸**：padding: `var(--spacer-8)` → 8px + `var(--spacer-10)` → 10px
- **背景**：background: `var(--bg-overlay-l1)`; border-left: 3px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **外间距**：margin-bottom: `var(--spacer-6)` → 6px
- **注入态**（.injected）：border-left-color: `var(--bg-brand)`; background: `var(--bg-brand-popup)`
- **条目行**：display: flex; align-items: center; gap: `var(--spacer-6)` → 6px; cursor: pointer
- **展开箭头**：width: 12px; height: 12px; color: `var(--icon-tertiary)`; transition: transform 0.15s ease
- **展开态箭头**：transform: rotate(180deg)
- **条目标题**：font-size: `var(--body-sm-strong-font-size)` → 11px; color: `var(--text-default)`
- **条目描述**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`; line-height: `var(--body-sm-line-height)` → 16px; max-height: 0; overflow: hidden; opacity: 0; transition: max-height 0.2s ease, opacity 0.2s ease, margin 0.2s ease
- **展开态描述**：max-height: 200px; opacity: 1; margin-top: `var(--spacer-6)` → 6px
- **关键词容器**：display: flex; flex-wrap: wrap; gap: `var(--spacer-4)` → 4px; max-height: 0; overflow: hidden; opacity: 0; transition: max-height 0.2s ease, opacity 0.2s ease
- **注入态关键词**：max-height: 200px; opacity: 1
- **注入态圆点**：width: 6px; height: 6px; border-radius: 50%; background: `var(--bg-brand)`; margin-left: auto

##### 2.6.5.6 Keyword Badge（关键词标签）

- **尺寸**：padding: 2px 8px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: 9px; font-weight: 600
- **背景**：background: `var(--bg-overlay-l3)`; color: `var(--text-secondary)`; border: 1px solid `var(--border-neutral-l1)`
- **注入态**：border-color: `var(--bg-brand)`; color: `var(--icon-brand)`

##### 2.6.5.7 Scene Character Card（场景角色卡片）

- **尺寸**：padding: `var(--spacer-8)` → 8px
- **背景**：background: `var(--bg-overlay-l1)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **布局**：display: flex; align-items: center; gap: `var(--spacer-8)` → 8px
- **悬停态**：background: `var(--bg-overlay-l2)`
- **角色头像**：width: 32px; height: 32px; border-radius: 50%; color: `var(--text-onbrand)`; font-size: `var(--body-sm-strong-font-size)` → 11px; font-weight: 600
  - `.char-a`：background: `var(--accent-blue)` → `#7BB8FF`
  - `.char-b`：background: `var(--accent-coral)` → `#FF9392`
  - `.char-c`：background: `var(--accent-teal)` → `#2DD288`
- **角色名**：font-size: `var(--body-sm-strong-font-size)` → 11px; color: `var(--text-default)`
- **角色定位**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`

##### 2.6.5.8 Style Card（风格卡片）

- **尺寸**：padding: `var(--spacer-10)` → 10px
- **背景**：background: `var(--bg-overlay-l1)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **风格图标**：width: 28px; height: 28px; border-radius: `var(--radius-4)`; background: `var(--bg-brand-popup)`; color: `var(--icon-brand)`
- **风格名称**：font-size: `var(--body-sm-strong-font-size)` → 11px; color: `var(--text-default)`
- **风格描述**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`; line-height: `var(--body-sm-line-height)` → 16px
- **风格标签**：padding: 2px 8px; border-radius: `var(--radius-full)`; font-size: 9px; background: `var(--bg-overlay-l2)`; color: `var(--text-secondary)`

---

### 2.7 角色工坊专属组件

#### 2.7.1 Toolbar（工具栏）

- **尺寸**：padding: `var(--spacer-8)` → 8px + `var(--spacer-16)` → 16px
- **背景**：background: `var(--bg-base-secondary)`; border-bottom: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; justify-content: space-between
- **标题**：font-family: `var(--font-family-heading)`; font-size: `var(--heading-2xs-font-size)` → 12px; font-weight: 600; color: `var(--text-default)`
- **计数标签**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`; background: `var(--bg-overlay-l3)`; padding: 1px `var(--spacer-6)` → 6px; border-radius: `var(--radius-full)`; line-height: 16px

#### 2.7.2 Button（通用按钮）

##### 2.7.2.1 btn-primary（主按钮）

- **尺寸**：padding: `var(--spacer-4)` → 4px + `var(--spacer-8)` → 8px
- **背景**：background: `var(--bg-brand)`; color: `var(--text-onbrand)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; font-weight: 500
- **图标**：SVG, flex-shrink: 0
- **悬停态**：background: `var(--bg-brand-hover)`
- **过渡动画**：transition: all 0.15s

##### 2.7.2.2 btn-outline（描边按钮）

- **尺寸**：padding: `var(--spacer-4)` → 4px + `var(--spacer-8)` → 8px
- **背景**：background: none; border: 1px solid `var(--border-neutral-l2)`; color: `var(--text-default)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; font-weight: 500
- **悬停态**：border-color: `var(--border-neutral-l3)`; background: `var(--bg-overlay-l2)`
- **过渡动画**：transition: all 0.15s

#### 2.7.3 Toolbar Search（工具栏搜索）

- **尺寸**：width: 160px; padding: `var(--spacer-4)` → 4px + `var(--spacer-8)` → 8px
- **背景**：background: `var(--bg-base-tertiary)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`
- **悬停态**：border-color: `var(--border-neutral-l2)`

#### 2.7.4 Keyboard Shortcut Hint（快捷键提示）

- **尺寸**：padding: 0 `var(--spacer-4)` → 4px; line-height: 16px
- **背景**：background: `var(--bg-overlay-l3)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-2)` → 2px
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`; font-family: `var(--font-family-mono)`; letter-spacing: 0.02em
- **外间距**：margin-left: `var(--spacer-4)` → 4px
- **品牌色变体**（.shortcut-hint--brand）：color: `var(--text-onbrand)`; background: rgba(0,0,0,0.25); border-color: rgba(255,255,255,0.15)

#### 2.7.5 Distill Hero Strip（蒸馏横幅）

- **尺寸**：height: 48px; padding: 0 `var(--spacer-16)` → 16px
- **背景**：background: `var(--bg-overlay-l1)`; border-bottom: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; justify-content: space-between

##### 2.7.5.1 btn-distill-hero（蒸馏按钮）

- **尺寸**：padding: `var(--spacer-6)` → 6px + `var(--spacer-16)` → 16px
- **背景**：background: `var(--bg-brand)`; color: `var(--text-onbrand)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：font-size: `var(--body-sm-strong-font-size)` → 11px; font-weight: 600
- **悬停态**：background: `var(--bg-brand-hover)`; transform: translateY(-1px)
- **过渡动画**：transition: all 0.15s

##### 2.7.5.2 Distill Subtitle

- **文字**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`

##### 2.7.5.3 Drop Hint

- **文字**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`

#### 2.7.6 Character Grid（角色卡片网格）

- **布局**：display: grid; grid-template-columns: repeat(3, 1fr); gap: `var(--spacer-8)` → 8px
- **内间距**：padding: `var(--spacer-12)` → 12px; align-content: start

##### 2.7.6.1 Character Card（角色卡片）

- **尺寸**：padding: `var(--spacer-10)` → 10px + `var(--spacer-12)` → 12px; min-height: 0
- **背景**：background: `var(--bg-base-tertiary)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **布局**：position: relative; cursor: pointer
- **悬停态**：border-color: `var(--border-neutral-l2)`; background: `var(--bg-overlay-l3)`
- **选中态**（.selected）：border-color: `var(--border-brand)`; border-left: 3px solid `var(--bg-brand)`; background: `var(--bg-overlay-l3)`
- **过渡动画**：transition: border-color 0.15s, background 0.15s, box-shadow 0.15s

##### 2.7.6.2 Card Top

- **布局**：display: flex; align-items: center; gap: `var(--spacer-8)` → 8px; margin-bottom: `var(--spacer-6)` → 6px

##### 2.7.6.3 Card Avatar（角色头像）

- **尺寸**：width: 32px; height: 32px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: `var(--heading-3xs-font-size)` → 11px; font-weight: 600; color: `var(--text-onbrand)`
- **主角**（.protagonist）：background: `var(--bg-brand)` → `#B83B3B`
- **配角**（.supporting）：background: `var(--status-primary-default)` → `#387BFF`
- **反派**（.antagonist）：background: `var(--accent-violet)` → `#BFA5FF`

##### 2.7.6.4 Card Name

- **文字**：font-size: `var(--body-md-strong-font-size)` → 12px; font-weight: 500; color: `var(--text-default)`; white-space: nowrap; overflow: hidden; text-overflow: ellipsis

##### 2.7.6.5 Role Chip（角色定位标签）

- **尺寸**：padding: 1px `var(--spacer-6)` → 6px; line-height: 14px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; font-weight: 500
- **主角**：background: rgba(184,59,59,0.15); color: `var(--accent-coral)` → `#FF9392`
- **配角**：background: `var(--status-primary-surface-l1)`; color: `var(--accent-blue)` → `#7BB8FF`
- **反派**：background: rgba(191,165,255,0.15); color: `var(--accent-violet)` → `#BFA5FF`

##### 2.7.6.6 Keyword Tag（关键词标签）

- **尺寸**：padding: 1px `var(--spacer-6)` → 6px; line-height: 14px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-secondary)`
- **背景**：background: `var(--bg-overlay-l2)`

##### 2.7.6.7 Card Status Row

- **布局**：display: flex; flex-wrap: wrap; gap: `var(--spacer-4)` → 4px

##### 2.7.6.8 Card Tag（状态标签）

- **尺寸**：padding: 0 `var(--spacer-4)` → 4px; line-height: 14px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: 9px
- **已蒸馏**（.tag-distilled）：background: `var(--status-success-surface-l1)`; color: `var(--status-success-default)` → `#33C192`
- **世界书**（.tag-worldbook）：background: rgba(124,184,255,0.15); color: `var(--accent-blue)` → `#7BB8FF`

##### 2.7.6.9 Card Hover Actions（悬停操作按钮）

- **布局**：position: absolute; top: `var(--spacer-6)` → 6px; right: `var(--spacer-6)` → 6px; display: flex; gap: `var(--spacer-2)` → 2px; opacity: 0
- **显示**：.character-card:hover .card-hover-actions → opacity: 1
- **过渡动画**：transition: opacity 0.15s

##### 2.7.6.10 Card Action Button（卡片操作按钮）

- **尺寸**：width: 22px; height: 22px; padding: `var(--spacer-2)` → 2px + `var(--spacer-4)` → 4px
- **背景**：background: `var(--bg-base-default)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 0; color: `var(--text-secondary)`
- **悬停态**：background: `var(--bg-overlay-l3)`; color: `var(--text-default)`
- **危险操作**（.danger）：悬停时 color: `var(--status-error-default)` → `#F65A5A`
- **过渡动画**：transition: color 0.15s, background 0.15s

#### 2.7.7 Detail Panel（详情面板）

- **尺寸**：width: 40%
- **背景**：background: `var(--bg-base-default)`; border-left: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; flex-direction: column; overflow: hidden

##### 2.7.7.1 Detail Header

- **尺寸**：padding: `var(--spacer-12)` → 12px + `var(--spacer-16)` → 16px
- **边框**：border-bottom: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: flex-start; gap: `var(--spacer-12)` → 12px

##### 2.7.7.2 Detail Avatar（详情头像）

- **尺寸**：width: 44px; height: 44px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: `var(--heading-sm-font-size)` → 16px; font-weight: 600; color: `var(--text-onbrand)`
- **背景**：background: `var(--bg-brand)`

##### 2.7.7.3 Detail Name

- **文字**：font-size: `var(--heading-sm-font-size)` → 16px; font-weight: 600; color: `var(--text-default)`; margin-bottom: `var(--spacer-4)` → 4px

##### 2.7.7.4 Relationship Graph Section（关系图）

- **尺寸**：padding: `var(--spacer-8)` → 8px + `var(--spacer-16)` → 16px
- **背景**：background: `var(--bg-base-secondary)`; border-bottom: 1px solid `var(--border-neutral-l1)`
- **标签**：font-size: `var(--body-xs-font-size)` → 10px; font-weight: 500; color: `var(--text-tertiary)`; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: `var(--spacer-4)` → 4px
- **SVG**：width: 100%; height: auto; display: block

##### 2.7.7.5 Detail Body

- **布局**：flex: 1; overflow-y: auto; padding: `var(--spacer-8)` → 8px + `var(--spacer-16)` → 16px

##### 2.7.7.6 Field Group（可折叠字段组）

- **尺寸**：margin-bottom: `var(--spacer-4)` → 4px
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **边框**：border: 1px solid transparent
- **悬停态**：border-color: `var(--border-neutral-l1)`; background: `var(--bg-overlay-l1)`
- **展开态**（.expanded）：border-color: `var(--border-neutral-l2)`; background: `var(--bg-overlay-l2)`
- **过渡动画**：transition: border-color 0.15s, background 0.15s

##### 2.7.7.7 Field Header

- **尺寸**：padding: `var(--spacer-6)` → 6px + `var(--spacer-8)` → 8px
- **布局**：display: flex; align-items: center; justify-content: space-between; cursor: pointer; user-select: none; gap: `var(--spacer-8)` → 8px
- **标签**：font-size: `var(--body-sm-strong-font-size)` → 11px; font-weight: 500; color: `var(--text-default)`; white-space: nowrap
- **预览**：font-size: `var(--body-xs-font-size)` → 10px; color: `var(--text-tertiary)`; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; text-align: right
- **折叠箭头**：color: `var(--icon-tertiary)`; transition: transform 0.2s
- **展开态箭头**：transform: rotate(180deg)

##### 2.7.7.8 Field Content Collapsed

- **尺寸**：max-height: 0; overflow: hidden; padding: 0 `var(--spacer-8)` → 8px
- **过渡动画**：transition: max-height 0.25s ease, padding 0.25s ease
- **展开态**：max-height: 400px; padding: 0 `var(--spacer-8)` → 8px + `var(--spacer-8)` → 8px

##### 2.7.7.9 Field Full Content

- **文字**：font-size: `var(--body-sm-font-size)` → 11px; color: `var(--text-secondary)`; line-height: `var(--body-sm-line-height)` → 16px; white-space: pre-wrap; margin-bottom: `var(--spacer-8)` → 8px

##### 2.7.7.10 Field Edit Button

- **尺寸**：padding: `var(--spacer-2)` → 2px + `var(--spacer-4)` → 4px
- **背景**：background: none; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **图标**：SVG 12px × 12px; color: `var(--icon-tertiary)`
- **悬停态**：background: `var(--bg-overlay-l3)`; color: `var(--text-default)`
- **过渡动画**：transition: color 0.15s, background 0.15s

##### 2.7.7.11 Dialogue Item（对话示例项）

- **尺寸**：padding: `var(--spacer-6)` → 6px + `var(--spacer-8)` → 8px; margin-bottom: `var(--spacer-4)` → 4px
- **背景**：background: `var(--bg-base-tertiary)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: `var(--body-sm-font-size)` → 11px; color: `var(--text-secondary)`
- **说话者**：color: `var(--accent-coral)` → `#FF9392`; font-weight: 500; margin-right: `var(--spacer-4)` → 4px

##### 2.7.7.12 Detail Footer

- **尺寸**：padding: `var(--spacer-8)` → 8px + `var(--spacer-16)` → 16px
- **边框**：border-top: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; gap: `var(--spacer-6)` → 6px
- **按钮**：font-size: `var(--body-xs-font-size)` → 10px
- **背景**：background: `var(--bg-base-default)`

---

### 2.8 世界书房专属组件

#### 2.8.1 Left Panel（左侧面板）

- **尺寸**：width: 35%
- **背景**：background: `var(--bg-base-default)`; border-right: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; flex-direction: column; overflow: hidden

##### 2.8.1.1 Left Header

- **尺寸**：padding: 16px 16px 12px; gap: 8px
- **布局**：display: flex; flex-direction: column
- **标题**：font-family: `var(--font-family-heading)`; font-size: `var(--heading-xs-font-size)` → 13px; font-weight: `var(--heading-xs-font-weight)` → 600; line-height: `var(--heading-xs-line-height)` → 20px; color: `var(--text-default)`

##### 2.8.1.2 Left Search Input（树搜索）

- **尺寸**：width: 100%; height: 32px; padding: 0 44px 0 32px
- **背景**：background: `var(--bg-base-secondary)`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px; color: `var(--text-default)`; outline: none
- **placeholder**：color: `var(--text-tertiary)`; font-size: 11px
- **悬停态**：border-color: `var(--border-neutral-l3)`
- **聚焦态**：border-color: `var(--border-brand)`; background: `var(--bg-overlay-l1)`
- **过渡动画**：transition: border-color 0.15s, background 0.15s
- **搜索图标**：position: absolute; left: 8px; top: 50%; transform: translateY(-50%); width: 16px; height: 16px; color: `var(--icon-tertiary)`; transition: color 0.15s
- **聚焦态图标**：color: `var(--icon-brand)`
- **快捷键提示**：position: absolute; right: 8px; top: 50%; transform: translateY(-50%); font-size: 10px; color: `var(--text-tertiary)`; background: `var(--bg-overlay-l3)`; border: 1px solid `var(--border-neutral-l2)`; border-radius: `var(--radius-2)` → 2px; padding: 1px 4px; line-height: 14px; font-family: `var(--font-family-default)`

##### 2.8.1.3 Left Header Filter（过滤按钮）

- **尺寸**：padding: 4px 8px
- **背景**：background: transparent; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 11px; color: `var(--text-secondary)`
- **图标**：SVG 16px × 16px
- **悬停态**：background: `var(--bg-overlay-l2)`
- **过渡动画**：transition: background 0.15s

##### 2.8.1.4 Left Actions（操作按钮区）

- **尺寸**：padding: 0 16px 12px
- **布局**：display: flex; align-items: center; gap: 8px

##### 2.8.1.5 btn-primary（主按钮）

- **尺寸**：padding: 6px 12px
- **背景**：background: `var(--bg-brand)`; color: `var(--text-onbrand)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px; font-weight: 500; border: none
- **图标**：SVG 16px × 16px
- **悬停态**：background: `var(--bg-brand-hover)`
- **过渡动画**：transition: background 0.15s

##### 2.8.1.6 btn-ghost（幽灵按钮）

- **尺寸**：padding: 6px 12px
- **背景**：background: transparent; color: `var(--text-brand)`; border: 1px solid `var(--border-brand)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px; font-weight: 500
- **图标**：SVG 16px × 16px
- **悬停态**：background: `var(--bg-brand-popup)`; color: `var(--text-brand-hover)`
- **过渡动画**：transition: background 0.15s, color 0.15s

##### 2.8.1.7 Tree Divider（树分组标题）

- **尺寸**：padding: 12px 8px 4px（首个: padding-top: 4px）
- **布局**：display: flex; align-items: center; gap: 8px; user-select: none
- **标签**：font-size: 11px; font-weight: 500; color: `var(--text-tertiary)`; letter-spacing: 0.2px; white-space: nowrap
- **计数**：font-size: 10px; color: `var(--text-disabled)` → `#666B75`
- **分隔线**：flex: 1; height: 1px; background: `var(--border-neutral-l1)`; min-width: 20px

##### 2.8.1.8 Tree Entry（树条目）

- **尺寸**：padding: 8px 12px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **边框**：border-left: 4px solid transparent
- **布局**：display: flex; align-items: center; gap: 8px; cursor: pointer; position: relative
- **悬停态**：background: `var(--bg-overlay-l1)`
- **选中态**（.selected）：background: `var(--bg-overlay-l3)`; border-left-color: `var(--border-neutral-l3)`
- **过渡动画**：transition: background 0.15s
- **优先级 P0**：border-left-color: `var(--bg-brand)` → `#B83B3B`
- **优先级 P1**：border-left-color: `var(--status-alert-default)` → `#D29D00`
- **优先级 P2**：border-left-color: `var(--accent-slate)` → `#AFB9CF`
- **触发态**（.triggered）：border-left-color: `var(--bg-brand)`; animation: `triggerBorderPulse 2.5s ease-in-out infinite`
- **标签**：font-size: 13px; color: `var(--text-default)`; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; line-height: 20px

##### 2.8.1.9 Badge Keyword（词数标签）

- **尺寸**：padding: 2px 6px; line-height: 14px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: 10px; color: `var(--text-tertiary)`
- **背景**：background: `var(--bg-overlay-l2)`

#### 2.8.2 Right Panel（右侧详情面板）

- **背景**：background: `var(--bg-base-secondary)`
- **布局**：display: flex; flex-direction: column; overflow: hidden

##### 2.8.2.1 Right Header

- **尺寸**：padding: 16px 24px 12px; gap: 12px
- **布局**：display: flex; align-items: center

##### 2.8.2.2 Right Title Input

- **尺寸**：flex: 1; padding: 4px 8px
- **背景**：background: transparent; border: 1px solid transparent
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-family: `var(--font-family-heading)`; font-size: `var(--heading-md-font-size)` → 20px; font-weight: `var(--heading-md-font-weight)` → 600; line-height: `var(--heading-md-line-height)` → 28px; color: `var(--text-default)`; outline: none
- **悬停态**：border-color: `var(--border-neutral-l2)`
- **聚焦态**：border-color: `var(--border-brand)`; background: `var(--bg-overlay-l1)`
- **过渡动画**：transition: border-color 0.15s, background 0.15s

##### 2.8.2.3 Right Triggered Badge

- **尺寸**：padding: 4px 10px
- **圆角**：border-radius: `var(--radius-full)`
- **背景**：background: `var(--bg-brand-popup)`; color: `var(--accent-coral)` → `#FF9392`
- **文字**：font-size: 11px; font-weight: 500
- **圆点**：width: 6px; height: 6px; border-radius: `var(--radius-full)`; background: `var(--bg-brand)`; animation: `dotPulse 2s ease-in-out infinite`

##### 2.8.2.4 Right Meta（元数据区）

- **尺寸**：padding: 0 24px 16px; gap: 20px
- **布局**：display: flex; align-items: center
- **标签**：font-size: 11px; color: `var(--text-tertiary)`

##### 2.8.2.5 Meta Select（元数据下拉）

- **尺寸**：padding: 4px 28px 4px 8px
- **背景**：background: `var(--bg-base-tertiary)`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px; color: `var(--text-default)`; outline: none; appearance: none
- **下拉箭头**：内联 SVG data-uri，颜色 `#666B75`
- **聚焦态**：border-color: `var(--border-brand)`
- **过渡动画**：transition: border-color 0.15s

##### 2.8.2.6 Separator V（垂直分隔线）

- **尺寸**：width: 1px; height: 16px
- **背景**：background: `var(--border-neutral-l2)`

##### 2.8.2.7 Section Label（区块标签）

- **文字**：font-size: 11px; font-weight: 600; color: `var(--text-secondary)`; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px

##### 2.8.2.8 Keyword Chip（关键词卡片）

- **尺寸**：padding: 6px 12px
- **圆角**：border-radius: `var(--radius-full)`
- **背景**：background: `var(--bg-overlay-l2)`; border: 1px solid `var(--border-neutral-l1)`
- **文字**：font-size: 12px; color: `var(--text-secondary)`; cursor: default
- **悬停态**：background: `var(--bg-overlay-l3)`; border-color: `var(--border-neutral-l2)`; color: `var(--text-default)`
- **过渡动画**：transition: background 0.15s, border-color 0.15s, color 0.15s
- **删除按钮**：width: 12px; height: 12px; color: `var(--icon-tertiary)`; opacity: 0; transition: opacity 0.15s, color 0.15s
  - 悬停 chip 时：opacity: 0.7
  - 悬停删除按钮时：opacity: 1; color: `var(--icon-default)`

##### 2.8.2.9 Keyword Add（添加关键词）

- **尺寸**：width: 28px; height: 28px
- **圆角**：border-radius: `var(--radius-full)`
- **背景**：background: transparent; border: 1px dashed `var(--border-neutral-l2)`
- **图标**：SVG 16px × 16px; color: `var(--icon-tertiary)`
- **悬停态**：background: `var(--bg-overlay-l1)`; border-color: `var(--border-neutral-l3)`
- **过渡动画**：transition: background 0.15s, border-color 0.15s

##### 2.8.2.10 Content Textarea

- **尺寸**：width: 100%; min-height: 320px; padding: 16px
- **背景**：background: `var(--bg-base-default)`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：font-family: `var(--font-family-serif)`; font-size: 14px; line-height: 24px; color: `var(--text-default)`; outline: none; resize: vertical
- **悬停态**：border-color: `var(--border-neutral-l3)`
- **聚焦态**：border-color: `var(--border-brand)`
- **过渡动画**：transition: border-color 0.15s

##### 2.8.2.11 Inject Chart（注入统计图表）

- **尺寸**：padding: 12px 16px; gap: 4px
- **背景**：background: `var(--bg-overlay-l1)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **柱状图**：height: 40px; flex: 1; min-height: 4px; max-width: 24px; background: `var(--bg-brand)`; border-radius: 2px 2px 0 0; transition: opacity 0.15s
- **悬停态**：opacity: 1 !important
- **标签**：flex: 1; text-align: center; font-size: 10px; color: `var(--text-tertiary)`

##### 2.8.2.12 Right Footer

- **尺寸**：padding: 12px 24px; gap: 8px
- **背景**：background: `var(--bg-base-secondary)`; border-top: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; justify-content: space-between

##### 2.8.2.13 btn-save（保存按钮）

- **尺寸**：padding: 6px 16px
- **背景**：background: `var(--bg-brand)`; color: `var(--text-onbrand)`; border: none
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px; font-weight: 500
- **图标**：SVG 16px × 16px
- **悬停态**：background: `var(--bg-brand-hover)`
- **过渡动画**：transition: background 0.15s

##### 2.8.2.14 btn-secondary（次要按钮）

- **尺寸**：padding: 6px 12px
- **背景**：background: transparent; color: `var(--text-secondary)`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px
- **图标**：SVG 16px × 16px
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--text-default)`
- **过渡动画**：transition: background 0.15s, color 0.15s

##### 2.8.2.15 btn-danger（删除按钮）

- **尺寸**：padding: 6px 12px
- **背景**：background: transparent; color: `var(--status-error-default)` → `#F65A5A`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 12px
- **图标**：SVG 16px × 16px
- **悬停态**：background: `var(--status-error-surface-l1)` → `rgba(246, 70, 70, 0.18)`
- **过渡动画**：transition: background 0.15s

---

### 2.9 风格实验室专属组件

#### 2.9.1 Panel Left（左侧面板）

- **尺寸**：width: 30%
- **背景**：background: `var(--bg-base-default)`; border-right: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; flex-direction: column; overflow: hidden

##### 2.9.1.1 Panel Section Header

- **尺寸**：padding: 8px 12px 6px; flex-shrink: 0
- **布局**：display: flex; align-items: center; justify-content: space-between
- **标题**：font: 600 `var(--body-sm-strong-font-size)` / `var(--body-sm-strong-line-height)` → 11px/16px `var(--font-family-heading)`; color: `var(--text-default)`
- **图标**：width: 16px; height: 16px; color: `var(--icon-tertiary)`

##### 2.9.1.2 btn-new-style（新建风格按钮）

- **尺寸**：padding: 3px 8px; gap: 4px
- **背景**：background: transparent; border: 1px solid `var(--border-brand)`; color: `var(--text-brand)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font: 500 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` → 10px/14px `var(--font-family-default)`
- **图标**：SVG 12px × 12px
- **悬停态**：background: `var(--bg-brand-popup)`
- **过渡动画**：transition: all 0.15s

##### 2.9.1.3 Style List Wrapper

- **尺寸**：max-height: 45%; flex-shrink: 0
- **边框**：border-bottom: 1px solid `var(--border-neutral-l1)`

##### 2.9.1.4 Style List

- **尺寸**：padding: 0 8px 8px; gap: 4px
- **布局**：flex: 1; overflow-y: auto; display: flex; flex-direction: column

##### 2.9.1.5 Style Card（风格卡片）

- **尺寸**：padding: 6px 8px; border: 1px solid transparent; border-left: 2px solid transparent
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **布局**：cursor: pointer; flex-shrink: 0
- **悬停态**：background: `var(--bg-overlay-l1)`; border-color: `var(--border-neutral-l1)`; border-left-color: `var(--border-neutral-l2)`
- **激活态**（.active）：background: `var(--bg-brand-popup)`; border-color: `var(--border-brand)`; border-left-color: `var(--border-brand)`
- **过渡动画**：transition: all 0.12s
- **卡片名**：font: 600 12px/16px `var(--font-family-heading)`; color: `var(--text-default)`; margin-bottom: 2px
- **激活态卡片名**：color: `var(--text-brand)`
- **摘录**：font: 400 `var(--body-xs-font-size)` / 14px `var(--font-family-serif)`; color: `var(--text-tertiary)`; white-space: nowrap; overflow: hidden; text-overflow: ellipsis

##### 2.9.1.6 Controls Wrapper（控制区）

- **布局**：flex: 1; overflow-y: auto; padding: 0 8px 8px; display: flex; flex-direction: column

##### 2.9.1.7 ctrl-dropdown（下拉框）

- **尺寸**：width: 100%; padding: 5px 28px 5px 8px; appearance: none
- **背景**：background: `var(--bg-overlay-l1)`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font: 400 `var(--body-sm-font-size)` / `var(--body-sm-line-height)` → 11px/16px `var(--font-family-default)`; color: `var(--text-default)`
- **下拉箭头**：内联 SVG data-uri，颜色 `#9599A6`，12px × 12px
- **悬停态**：border-color: `var(--border-neutral-l3)`
- **聚焦态**：border-color: `var(--bg-brand)`; outline: none
- **过渡动画**：transition: border-color 0.15s

##### 2.9.1.8 ctrl-row.compact（紧凑控制行）

- **尺寸**：margin-bottom: 4px; gap: 8px
- **布局**：display: flex; align-items: center

##### 2.9.1.9 ctrl-label

- **尺寸**：width: 36px; flex-shrink: 0
- **文字**：font: 400 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` → 10px/14px `var(--font-family-default)`; color: `var(--text-secondary)`; white-space: nowrap

##### 2.9.1.10 ctrl-slider（滑块）

- **尺寸**：flex: 1; height: 3px
- **背景**：background: `var(--border-neutral-l2)`; border-radius: `var(--radius-full)`
- **滑块拇指**：width: 12px; height: 12px; border-radius: `var(--radius-full)`; background: `var(--bg-brand)`; border: 2px solid `var(--bg-base-default)`; box-shadow: 0 0 0 1px `var(--bg-brand)`
- **悬停态拇指**：transform: scale(1.2)
- **过渡动画**：transition: transform 0.1s

##### 2.9.1.11 ctrl-value（值显示）

- **尺寸**：min-width: 36px; padding: 1px 6px
- **背景**：background: `var(--bg-overlay-l2)`; border-radius: `var(--radius-full)`
- **文字**：font: 500 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` → 10px/14px `var(--font-family-mono)`; color: `var(--text-default)`; text-align: center

##### 2.9.1.12 ctrl-toggle（开关按钮）

- **尺寸**：width: 28px; height: 16px
- **背景**：background: `var(--border-neutral-l2)`; border-radius: `var(--radius-full)`
- **布局**：position: relative; cursor: pointer; flex-shrink: 0
- **开启态**（.on）：background: `var(--bg-brand)`
- **过渡动画**：transition: background 0.2s
- **伪元素**：content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: `var(--radius-full)`; background: `var(--text-default)`; transition: transform 0.2s
- **开启态伪元素**：transform: translateX(12px); background: `var(--text-onbrand)`

##### 2.9.1.13 ctrl-toggle-label

- **文字**：font: 400 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` → 10px/14px `var(--font-family-default)`; color: `var(--text-secondary)`; margin-right: 8px

##### 2.9.1.14 Branch Card（分支卡片）

- **尺寸**：padding: 6px 8px; gap: 4px
- **背景**：background: `var(--bg-overlay-l1)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **悬停态**：background: `var(--bg-overlay-l2)`; border-color: `var(--border-neutral-l2)`
- **过渡动画**：transition: all 0.12s
- **分支ID**：font: 600 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` → 10px/14px `var(--font-family-mono)`; color: `var(--text-tertiary)`; width: 16px
- **分支预览**：font: 400 `var(--body-xs-font-size)` / 14px `var(--font-family-serif)`; color: `var(--text-tertiary)`; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1
- **匹配度**：font: 500 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` `var(--font-family-mono)`; color: `var(--accent-teal)` → `#2DD288`
- **分支按钮**：font: 500 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` `var(--font-family-default)`; padding: 2px 6px; border-radius: `var(--radius-4)`; color: `var(--text-brand)`; border: 1px solid `var(--border-brand)`
  - 悬停态：background: `var(--bg-brand-popup)`
  - 过渡：transition: all 0.12s

##### 2.9.1.15 History Item（历史记录项）

- **尺寸**：padding: 4px 6px; gap: 6px; min-height: 24px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **布局**：display: flex; align-items: center
- **悬停态**：background: `var(--bg-overlay-l1)`
- **过渡动画**：transition: background 0.12s
- **图标圆点**：width: 6px; height: 6px; border-radius: `var(--radius-full)`
  - `.continue`：background: `var(--bg-brand)` → `#B83B3B`
  - `.rewrite`：background: `var(--accent-amber)` → `#DCB364`
  - `.transfer`：background: `var(--accent-cyan)` → `#04CBE5`
- **时间**：font: 400 9px/1 `var(--font-family-mono)`; color: `var(--text-tertiary)`; width: 32px
- **标签**：font: 500 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` `var(--font-family-default)`; color: `var(--text-secondary)`; max-width: 120px
- **预览**：font: 400 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` `var(--font-family-serif)`; color: `var(--text-tertiary)`; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1

#### 2.9.2 Panel Right Editor（右侧编辑区）

- **尺寸**：width: 70%
- **背景**：background: `var(--bg-base-default)`
- **布局**：display: flex; flex-direction: column; overflow: hidden

##### 2.9.2.1 Editor Pane（编辑面板）

- **布局**：display: flex; flex-direction: column; overflow: hidden; position: relative; flex: 1

##### 2.9.2.2 Editor Label（编辑区标签）

- **尺寸**：padding: 4px 16px; min-height: 28px; flex-shrink: 0
- **边框**：border-bottom: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; justify-content: space-between
- **标签图标**：width: 16px; height: 16px; color: `var(--icon-tertiary)`
- **标签文字**：font: 600 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` `var(--font-family-default)`; color: `var(--text-secondary)`; text-transform: uppercase; letter-spacing: 0.5px

##### 2.9.2.3 gen-badge（生成中标签）

- **尺寸**：padding: 1px 6px
- **背景**：background: `var(--bg-brand)`; color: `var(--text-onbrand)`
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font: 500 9px/12px `var(--font-family-default)`
- **动画**：animation: `gen-badge-pulse 2s ease-in-out infinite`

##### 2.9.2.4 Editor Action Button

- **尺寸**：width: 22px; height: 22px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **图标**：SVG 14px × 14px; color: `var(--icon-tertiary)`
- **悬停态**：background: `var(--bg-overlay-l2)`
- **过渡动画**：transition: background 0.12s

##### 2.9.2.5 char-count（字数统计）

- **文字**：font: 400 `var(--body-xs-font-size)` / `var(--body-xs-line-height)` `var(--font-family-mono)`; color: `var(--text-tertiary)`

##### 2.9.2.6 Editor Label Separator

- **尺寸**：width: 1px; height: 12px
- **背景**：background: `var(--border-neutral-l1)`

##### 2.9.2.7 Editor Area（编辑区）

- **尺寸**：padding: 12px 24px
- **布局**：flex: 1; overflow-y: auto

##### 2.9.2.8 Novel Text（原文文本）

- **文字**：font: 400 14px/26px `var(--font-family-serif)`; color: `var(--text-default)`; white-space: pre-wrap; tab-size: 2
- **选中文本**：background: `var(--status-primary-surface-l1)`; border-radius: `var(--radius-2)` → 2px; position: relative

##### 2.9.2.9 Floating Toolbar（浮动工具栏）

- **尺寸**：padding: 3px 4px; gap: 2px
- **背景**：background: `var(--bg-menu)` → `#202123`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-8)` → 8px
- **阴影**：box-shadow: 0 4px 16px rgba(0,0,0,0.3)
- **位置**：position: absolute; top: 40px; left: 160px; z-index: 10
- **箭头伪元素**：content: ''; position: absolute; bottom: -5px; left: 40px; width: 10px; height: 10px; background: `var(--bg-menu)`; border-right: 1px solid `var(--border-neutral-l2)`; border-bottom: 1px solid `var(--border-neutral-l2)`; transform: rotate(45deg)

##### 2.9.2.10 ft-btn（浮动工具栏按钮）

- **尺寸**：padding: 4px 10px; gap: 4px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font: 500 11px/1 `var(--font-family-default)`; white-space: nowrap
- **图标**：SVG 14px × 14px
- **过渡动画**：transition: all 0.12s
- **主按钮**（.primary）：background: `var(--bg-brand)`; color: `var(--text-onbrand)`
  - 悬停态：background: `var(--bg-brand-hover)`
- **描边按钮**（.outline）：color: `var(--text-secondary)`; border: 1px solid `var(--border-neutral-l2)`
  - 悬停态：background: `var(--bg-overlay-l2)`; color: `var(--text-default)`; border-color: `var(--border-neutral-l3)`
- **幽灵按钮**（.ghost）：color: `var(--text-tertiary)`
  - 悬停态：color: `var(--text-secondary)`; background: `var(--bg-overlay-l1)`

##### 2.9.2.11 ft-sep（工具栏分隔线）

- **尺寸**：width: 1px; height: 16px
- **背景**：background: `var(--border-neutral-l2)`; margin: 0 2px

##### 2.9.2.12 Pane Divider（面板分隔线）

- **尺寸**：height: 1px; flex-shrink: 0
- **背景**：background: `var(--border-neutral-l1)`
- **布局**：position: relative; cursor: row-resize; z-index: 5
- **悬停/激活态**：background: `var(--bg-brand)`
- **拖拽手柄**：width: 32px; height: 3px; border-radius: `var(--radius-full)`; background: `var(--border-neutral-l2)`; position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); opacity: 0; transition: opacity 0.15s
- **悬停态手柄**：opacity: 1; background: `var(--bg-brand)`

##### 2.9.2.13 AI Output Area

- **尺寸**：padding: 12px 24px
- **布局**：flex: 1; overflow-y: auto

##### 2.9.2.14 AI Text

- **文字**：font: 400 14px/26px `var(--font-family-serif)`; color: `var(--text-secondary)`; white-space: pre-wrap

##### 2.9.2.15 AI Cursor

- **尺寸**：width: 2px; height: 18px
- **背景**：background: `var(--bg-brand)`
- **布局**：display: inline-block; vertical-align: text-bottom; margin-left: 1px
- **动画**：animation: `blink 1s step-end infinite`

##### 2.9.2.16 AI Actions（AI 操作栏）

- **尺寸**：padding: 6px 16px 8px; gap: 6px; flex-shrink: 0
- **边框**：border-top: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center

##### 2.9.2.17 ai-action-btn（AI 操作按钮）

- **尺寸**：padding: 4px 12px; gap: 4px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font: 500 `var(--body-sm-font-size)` / `var(--body-sm-line-height)` → 11px/16px `var(--font-family-default)`; white-space: nowrap
- **图标**：SVG 14px × 14px
- **过渡动画**：transition: all 0.12s
- **主按钮**（.primary）：background: `var(--bg-brand)`; color: `var(--text-onbrand)`
  - 悬停态：background: `var(--bg-brand-hover)`
- **次要按钮**（.secondary）：color: `var(--text-secondary)`; border: 1px solid `var(--border-neutral-l2)`
  - 悬停态：background: `var(--bg-overlay-l2)`; color: `var(--text-default)`
- **幽灵按钮**（.ghost）：color: `var(--text-tertiary)`
  - 悬停态：color: `var(--text-secondary)`

---

### 2.10 交互剧场专属组件

#### 2.10.1 Left Panel（左侧抽屉面板）

- **背景**：background: `var(--bg-base-secondary)`; border-right: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; flex-direction: column; overflow: hidden
- **过渡动画**：transition: all 0.25s ease

##### 2.10.1.1 Drawer Header（抽屉头部）

- **尺寸**：padding: 8px 4px
- **边框**：border-bottom: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; justify-content: center

##### 2.10.1.2 Drawer Toggle（抽屉切换按钮）

- **尺寸**：width: 32px; height: 32px
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **图标**：SVG 16px × 16px; color: `var(--icon-tertiary)`
- **悬停态**：background: `var(--bg-overlay-l2)`; color: `var(--icon-default)`
- **过渡动画**：transition: all 0.15s

##### 2.10.1.3 Drawer Icon Button（抽屉图标按钮）

- **尺寸**：width: 32px; height: 32px
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **图标**：SVG 16px × 16px; color: `var(--icon-tertiary)`
- **悬停态**：color: `var(--icon-default)`; background: `var(--bg-overlay-l2)`
- **激活态**（.active）：color: `var(--icon-default)`; background: `var(--bg-overlay-l4)`
- **过渡动画**：transition: all 0.15s

##### 2.10.1.4 Panel Header（面板标题）

- **尺寸**：padding: 12px 12px 8px
- **文字**：font-size: 12px; font-weight: 600; color: `var(--text-default)`; letter-spacing: 0.02em
- **图标**：SVG 20px × 20px; color: `var(--text-secondary)`

##### 2.10.1.5 Form Section

- **尺寸**：padding: 0 12px 12px
- **紧凑版**（.compact）：padding-bottom: 8px

##### 2.10.1.6 Form Label

- **文字**：font-size: 11px; font-weight: 500; color: `var(--text-secondary)`; margin-bottom: 4px

##### 2.10.1.7 Form Input / Form Select

- **尺寸**：width: 100%; padding: 8px
- **背景**：background: `var(--bg-overlay-l2)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：font-size: 12px; color: `var(--text-default)`; outline: none
- **聚焦态**：border-color: `var(--border-brand)`
- **过渡动画**：transition: border-color 0.15s
- **下拉箭头**：内联 SVG data-uri，颜色 `#666B75`，12px × 12px; padding-right: 28px

##### 2.10.1.8 Mode Option（模式选项）

- **尺寸**：padding: 8px; gap: 8px; margin-bottom: 4px
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **边框**：border: 1px solid transparent
- **悬停态**：background: `var(--bg-overlay-l2)`
- **激活态**（.active）：background: `var(--bg-brand-popup)`; border-color: `var(--border-brand)`
- **过渡动画**：transition: all 0.15s
- **单选圈**：width: 16px; height: 16px; border: 2px solid `var(--text-tertiary)`; border-radius: `var(--radius-full)`
  - 激活态：border-color: `var(--bg-brand)`
  - 激活态伪元素：content: ''; width: 8px; height: 8px; border-radius: `var(--radius-full)`; background: `var(--bg-brand)`
- **模式标签**：font-size: 12px; font-weight: 500; color: `var(--text-default)`
- **模式描述**：font-size: 10px; color: `var(--text-tertiary)`; margin-top: 4px

##### 2.10.1.9 btn-secondary（保存按钮）

- **尺寸**：width: 100%; padding: 8px; gap: 8px
- **背景**：background: `var(--bg-overlay-l3)`; border: 1px solid `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：font-size: 12px; font-weight: 500; color: `var(--text-secondary)`
- **图标**：SVG 20px × 20px
- **悬停态**：background: `var(--bg-overlay-l4)`; color: `var(--text-default)`
- **过渡动画**：transition: all 0.15s

##### 2.10.1.10 Panel Divider

- **尺寸**：height: 1px; margin: 0 12px 8px
- **背景**：background: `var(--border-neutral-l1)`

#### 2.10.2 Center Panel（对话区）

- **背景**：background: `var(--bg-base-default)`
- **布局**：display: flex; flex-direction: column; overflow: hidden

##### 2.10.2.1 Chat Header（对话头部）

- **尺寸**：padding: 8px 16px; flex-shrink: 0
- **边框**：border-bottom: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center
- **标题**：font-size: 13px; font-weight: 600; color: `var(--text-default)`; gap: 8px
- **标题图标**：SVG 20px × 20px; color: `var(--bg-brand)`
- **模式标签**：padding: 4px 8px; background: `var(--bg-brand-popup)`; border: 1px solid `var(--border-brand)`; border-radius: `var(--radius-full)`; font-size: 10px; font-weight: 500; color: `var(--text-brand)`; margin-left: 4px
- **清除按钮**：padding: 4px 8px; font-size: 11px; color: `var(--text-tertiary)`; border-radius: `var(--radius-6)`; gap: 4px
  - 悬停态：background: `var(--bg-overlay-l2)`; color: `var(--text-default)`
  - 过渡：transition: all 0.15s
  - 图标：SVG 16px × 16px

##### 2.10.2.2 Chat Messages（消息区）

- **尺寸**：padding: 16px; gap: 12px
- **布局**：flex: 1; overflow-y: auto; display: flex; flex-direction: column

##### 2.10.2.3 System Message（系统消息）

- **尺寸**：padding: 4px 16px; max-width: 80%
- **背景**：background: `var(--bg-overlay-l1)`; border-radius: `var(--radius-full)`
- **文字**：font-size: 11px; color: `var(--text-tertiary)`; text-align: center
- **布局**：align-self: center

##### 2.10.2.4 Message Row（消息行）

- **尺寸**：max-width: 85%; gap: 8px
- **作者**（.author）：align-self: flex-start
- **角色**（.character）：align-self: flex-end; flex-direction: row-reverse

##### 2.10.2.5 Message Avatar（消息头像）

- **尺寸**：width: 32px; height: 32px
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: 13px; font-weight: 600; color: #fff

##### 2.10.2.6 Message Name（消息发送者名）

- **文字**：font-size: 11px; font-weight: 500; color: `var(--text-secondary)`; gap: 4px
- **时间戳**：font-size: 10px; color: `var(--text-tertiary)`; font-weight: 400

##### 2.10.2.7 Message Bubble（消息气泡）

- **尺寸**：padding: 8px 12px
- **圆角**：border-radius: `var(--radius-8)` → 8px
- **文字**：font-size: 13px; line-height: 20px; color: `var(--text-default)`
- **作者气泡**：background: `var(--bg-overlay-l3)`; border: 1px solid `var(--border-neutral-l1)`; border-top-left-radius: `var(--radius-4)` → 4px
- **角色气泡**：background: `var(--bg-base-secondary)`; border: 1px solid `var(--border-neutral-l1)`; border-top-right-radius: `var(--radius-4)`; font-family: `var(--font-family-serif)`; font-size: 13px

##### 2.10.2.8 Character-Colored Borders（角色颜色边框）

- **林晚秋**（.char-linwq）：border-left: 3px solid `var(--accent-blue)` → `#7BB8FF`; avatar background: `var(--accent-blue)`
- **陈默**（.char-chenmo）：border-left: 3px solid `var(--accent-teal)` → `#2DD288`; avatar background: `var(--accent-teal)`
- **苏晴**（.char-suqing）：border-left: 3px solid `var(--accent-violet)` → `#BFA5FF`; avatar background: `var(--accent-violet)`

##### 2.10.2.9 Message Action（消息操作按钮）

- **尺寸**：margin-top: 4px; gap: 4px

##### 2.10.2.10 btn-ghost-brand（品牌幽灵按钮）

- **尺寸**：padding: 4px 8px; gap: 4px
- **背景**：background: transparent; border: 1px solid `var(--border-brand)`
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **文字**：font-size: 10px; font-weight: 500; color: `var(--text-brand)`
- **图标**：SVG 20px × 20px
- **悬停态**：background: `var(--bg-brand-popup)`
- **过渡动画**：transition: all 0.15s

##### 2.10.2.11 God Divider（上帝指令分隔线）

- **尺寸**：padding: 12px 0
- **布局**：display: flex; align-items: center
- **伪元素**：content: ''; flex: 1; border-top: 1px solid `#B83B3B`
- **标签**：padding: 4px 12px; background: `var(--bg-base-tertiary)`; border-radius: `var(--radius-full)`; font-size: 11px; font-weight: 500; color: `var(--text-brand)`; margin: 0 12px; white-space: nowrap
- **图标**：SVG 16px × 16px

##### 2.10.2.12 God Command Message（上帝指令消息）

- **尺寸**：max-width: 75%; padding: 8px 12px; gap: 8px
- **背景**：background: `var(--bg-brand-popup)`; border: 1px solid `var(--border-brand)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：font-size: 12px; color: `var(--text-brand)`
- **布局**：align-self: flex-start; display: flex; align-items: center
- **图标圆**：width: 24px; height: 24px; border-radius: `var(--radius-full)`; background: `var(--bg-brand)`; color: `var(--text-onbrand)`; SVG 16px × 16px

##### 2.10.2.13 Reaction Timeline（反应时间线）

- **尺寸**：width: 85%; padding-left: 16px
- **布局**：align-self: flex-end; display: flex; flex-direction: column; position: relative
- **时间线伪元素**：content: ''; position: absolute; left: 15px; top: 0; bottom: 16px; width: 1px; background: `var(--border-neutral-l2)`

##### 2.10.2.14 Timeline Item（时间线项）

- **尺寸**：padding-bottom: 12px; gap: 12px
- **布局**：position: relative; display: flex

##### 2.10.2.15 Timeline Dot（时间线圆点）

- **尺寸**：width: 8px; height: 8px; position: absolute; left: 8px; top: 16px; z-index: 1
- **圆角**：border-radius: `var(--radius-full)`
- **边框**：border: 2px solid

##### 2.10.2.16 Timeline Content（时间线内容）

- **尺寸**：margin-left: 24px; gap: 4px
- **布局**：flex: 1; display: flex; flex-direction: column
- **角色气泡**：border-left: 3px solid 对应角色颜色

##### 2.10.2.17 Timeline Header（时间线头部）

- **布局**：display: flex; align-items: center; gap: 8px
- **头像**：width: 24px; height: 24px; font-size: 10px

##### 2.10.2.18 Insert All Row（一键插入行）

- **尺寸**：margin-top: 8px; margin-left: 24px
- **布局**：display: flex; justify-content: flex-end

##### 2.10.2.19 btn-filled-brand（实心品牌按钮）

- **尺寸**：padding: 8px 16px; gap: 8px
- **背景**：background: `var(--bg-brand)`; color: `var(--text-onbrand)`; border: none
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：font-size: 12px; font-weight: 500
- **图标**：SVG 20px × 20px
- **悬停态**：background: `var(--bg-brand-hover)`
- **过渡动画**：transition: all 0.15s

#### 2.10.3 Chat Input（对话输入区）

##### 2.10.3.1 Chat Input Area

- **尺寸**：padding: 12px 16px; flex-shrink: 0
- **边框**：border-top: 1px solid `var(--border-neutral-l1)`

##### 2.10.3.2 Chat Input Box

- **背景**：background: `var(--bg-base-secondary)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-8)` → 8px
- **聚焦态**：border-color: `var(--border-brand)`
- **过渡动画**：transition: border-color 0.15s

##### 2.10.3.3 Chat Textarea

- **尺寸**：width: 100%; padding: 8px 12px; min-height: 56px
- **背景**：background: transparent; border: none; outline: none; resize: none
- **文字**：font-size: 13px; line-height: 20px; color: `var(--text-default)`
- **placeholder**：color: `var(--text-tertiary)`

##### 2.10.3.4 Chat Toolbar

- **尺寸**：padding: 4px 8px
- **边框**：border-top: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; align-items: center; justify-content: space-between

##### 2.10.3.5 Tool Button（工具按钮）

- **尺寸**：width: 28px; height: 28px
- **圆角**：border-radius: `var(--radius-4)` → 4px
- **图标**：SVG 20px × 20px; color: `var(--icon-tertiary)`
- **悬停态**：background: `var(--bg-overlay-l3)`; color: `var(--icon-default)`
- **过渡动画**：transition: all 0.15s

##### 2.10.3.6 Send Hint（发送提示）

- **文字**：font-size: 10px; color: `var(--text-tertiary)`; white-space: nowrap

##### 2.10.3.7 Send Button（发送按钮）

- **尺寸**：padding: 4px 12px; gap: 4px
- **背景**：background: `var(--bg-brand)`; color: `var(--text-onbrand)`; border: none
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：font-size: 12px; font-weight: 500
- **图标**：SVG 20px × 20px
- **悬停态**：background: `var(--bg-brand-hover)`
- **过渡动画**：transition: all 0.15s

#### 2.10.4 Right Panel（角色面板）

- **尺寸**：width: 20%
- **背景**：background: `var(--bg-base-secondary)`; border-left: 1px solid `var(--border-neutral-l1)`
- **布局**：display: flex; flex-direction: column; overflow-y: auto

##### 2.10.4.1 Character Chip（角色卡片标签）

- **尺寸**：padding: 4px 8px 4px 4px; gap: 4px
- **背景**：background: `var(--bg-overlay-l3)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-full)`
- **文字**：font-size: 11px; color: `var(--text-default)`
- **头像**：width: 20px; height: 20px; border-radius: `var(--radius-full)`; font-size: 10px; font-weight: 600; color: #fff
- **删除按钮**：width: 16px; height: 16px; border-radius: `var(--radius-full)`; color: `var(--text-tertiary)`; margin-left: 4px
  - 悬停态：background: `var(--bg-overlay-l4)`; color: `var(--text-default)`
  - 过渡：transition: all 0.15s
  - 图标：SVG 10px × 10px

##### 2.10.4.2 Chip Add（添加角色）

- **尺寸**：width: 28px; height: 28px
- **背景**：background: `var(--bg-overlay-l1)`; border: 1px dashed `var(--border-neutral-l2)`
- **圆角**：border-radius: `var(--radius-full)`
- **图标**：SVG 12px × 12px; color: `var(--text-tertiary)`
- **悬停态**：border-color: `var(--text-secondary)`; color: `var(--text-secondary)`
- **过渡动画**：transition: all 0.15s

##### 2.10.4.3 Character Card（角色卡片）

- **尺寸**：padding: 8px; gap: 8px
- **背景**：background: `var(--bg-overlay-l2)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-8)` → 8px
- **布局**：display: flex; cursor: pointer
- **悬停态**：background: `var(--bg-overlay-l3)`; border-color: `var(--border-neutral-l2)`
- **过渡动画**：transition: all 0.15s
- **头像**：width: 32px; height: 32px; border-radius: `var(--radius-full)`; font-size: 12px; font-weight: 600; color: #fff; position: relative
- **状态圆点**：position: absolute; bottom: -1px; right: -1px; width: 8px; height: 8px; border-radius: `var(--radius-full)`; background: `var(--status-success-default)`; border: 2px solid `var(--bg-base-secondary)`
- **角色名**：font-size: 12px; font-weight: 600; color: `var(--text-default)`; gap: 4px
- **角色标签**：padding: 4px 8px; background: `var(--bg-overlay-l4)`; border-radius: `var(--radius-full)`; font-size: 10px; font-weight: 400; color: `var(--text-secondary)`
- **秘密指示器**：width: 16px; height: 16px; color: `var(--icon-tertiary)`; SVG 16px × 16px
- **描述**：font-size: 11px; color: `var(--text-tertiary)`; margin-top: 4px; line-height: 16px; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical
- **限制行数**（.limited）：-webkit-line-clamp: 1

##### 2.10.4.4 Stats Section（统计区）

- **尺寸**：padding: 12px 12px 12px; border-top: 1px solid `var(--border-neutral-l1)`

##### 2.10.4.5 Stats Grid

- **布局**：display: grid; grid-template-columns: 1fr 1fr; gap: 8px

##### 2.10.4.6 Stat Card

- **尺寸**：padding: 8px
- **背景**：background: `var(--bg-overlay-l1)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-6)` → 6px
- **文字**：text-align: center
- **数值**：font-size: 20px; font-weight: 700; color: `var(--text-default)`; line-height: 28px
- **品牌色数值**（.brand）：color: `var(--text-brand)`
- **标签**：font-size: 10px; color: `var(--text-tertiary)`; margin-top: 4px

##### 2.10.4.7 Tension Chart（张力曲线图）

- **尺寸**：padding: 8px
- **背景**：background: `var(--bg-overlay-l1)`; border: 1px solid `var(--border-neutral-l1)`
- **圆角**：border-radius: `var(--radius-8)` → 8px
- **SVG**：width: 100%; height: 80px; display: block
- **数据点**：圆点默认隐藏，悬停时 opacity 变化
  - 圆环（.dot-ring）：opacity: 0; transition: opacity 0.15s ease; 悬停: opacity: 0.2
  - 圆点（.dot）：悬停时 r: 4
  - 提示（.tip-bg, .tip-text）：opacity: 0; transition: opacity 0.15s ease; 悬停: opacity: 1

---

## 3. Design Tokens

### 3.1 颜色

#### 3.1.1 表面（Surface）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--bg-base-default` | `#1A1B1D` | 主背景色，页面底色 |
| `--bg-base-secondary` | `#222427` | 二级背景，标题栏/侧边栏/状态栏 |
| `--bg-base-tertiary` | `#2A2D31` | 三级背景，卡片/输入框 |
| `--bg-overlay-l1` | `rgba(224, 226, 242, 0.04)` | 叠加层 L1，悬停态轻微高亮 |
| `--bg-overlay-l2` | `rgba(224, 226, 242, 0.06)` | 叠加层 L2，搜索框/按钮悬停 |
| `--bg-overlay-l3` | `rgba(224, 226, 242, 0.08)` | 叠加层 L3，选中态/输入框背景 |
| `--bg-overlay-l4` | `rgba(224, 226, 242, 0.12)` | 叠加层 L4，激活态/滚动条 |
| `--bg-menu` | `#202123` | 浮动菜单/工具栏背景 |
| `--bg-tooltip` | `#1A1B1D` | 工具提示背景 |

#### 3.1.2 品牌色（Brand）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--bg-brand` | `#B83B3B` | 主品牌色（胭脂红），主按钮/链接/激活态 |
| `--bg-brand-hover` | `#C94A4A` | 品牌色悬停 |
| `--bg-brand-disabled` | `rgba(184, 59, 59, 0.2)` | 品牌色禁用态 |
| `--bg-brand-popup` | `rgba(184, 59, 59, 0.12)` | 品牌色弹窗/选中背景 |

#### 3.1.3 反色（Invert）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--bg-invert-active` | `#979AA4` | 反色激活态 |
| `--bg-invert` | `#DADDE5` | 反色默认 |
| `--bg-invert-hover` | `#EDEFF2` | 反色悬停 |
| `--bg-invert-disabled` | `rgba(224, 226, 242, 0.12)` | 反色禁用态 |

#### 3.1.4 文本（Text）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--text-default` | `#D1D3DB` | 正文文本 |
| `--text-default-hover` | `#F5F9FE` | 正文悬停 |
| `--text-default-active` | `#F5F9FE` | 正文激活 |
| `--text-secondary` | `#9599A6` | 次要文本 |
| `--text-secondary-hover` | `#D1D3DB` | 次要文本悬停 |
| `--text-secondary-active` | `#D1D3DB` | 次要文本激活 |
| `--text-tertiary` | `#666B75` | 三级文本/占位符 |
| `--text-disabled` | `#666B75` | 禁用文本 |
| `--text-onaccent` | `#0C0C0D` | 强调色上的文本 |
| `--text-onbrand` | `#FFFFFF` | 品牌色上的文本 |
| `--text-brand` | `#B83B3B` | 品牌色文本 |
| `--text-brand-hover` | `#C94A4A` | 品牌色文本悬停 |

#### 3.1.5 图标（Icon）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--icon-default` | `#D1D3DB` | 默认图标 |
| `--icon-default-hover` | `#F5F9FE` | 默认图标悬停 |
| `--icon-default-active` | `#F5F9FE` | 默认图标激活 |
| `--icon-secondary` | `#9599A6` | 次要图标 |
| `--icon-secondary-hover` | `#D1D3DB` | 次要图标悬停 |
| `--icon-secondary-active` | `#D1D3DB` | 次要图标激活 |
| `--icon-tertiary` | `#666B75` | 三级图标 |
| `--icon-disabled` | `#666B75` | 禁用图标 |
| `--icon-onaccent` | `#0C0C0D` | 强调色上图标 |
| `--icon-onbrand` | `#FFFFFF` | 品牌色上图标 |
| `--icon-brand` | `#B83B3B` | 品牌色图标 |
| `--icon-brand-hover` | `#C94A4A` | 品牌色图标悬停 |

#### 3.1.6 边框（Border）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--border-neutral-l1` | `rgba(224, 226, 242, 0.1)` | 边框 L1，主要分隔线 |
| `--border-neutral-l2` | `rgba(224, 226, 242, 0.16)` | 边框 L2，输入框/卡片边框 |
| `--border-neutral-l3` | `rgba(224, 226, 242, 0.2)` | 边框 L3，悬停边框 |
| `--border-contrast` | `#FFFFFF` | 对比边框 |
| `--border-brand` | `#B83B3B` | 品牌色边框 |

#### 3.1.7 状态（Status）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--status-primary-default` | `#387BFF` | 主状态色（蓝色） |
| `--status-primary-hover` | `#4C88FF` | 主状态色悬停 |
| `--status-primary-active` | `#1759DD` | 主状态色激活 |
| `--status-primary-surface-l1` | `rgba(53, 121, 255, 0.18)` | 主状态背景 L1 |
| `--status-primary-surface-l2` | `rgba(53, 121, 255, 0.28)` | 主状态背景 L2 |
| `--status-primary-surface-l3` | `rgba(53, 121, 255, 0.36)` | 主状态背景 L3 |
| `--status-success-default` | `#33C192` | 成功色（绿色） |
| `--status-success-hover` | `#5ED4AD` | 成功色悬停 |
| `--status-success-active` | `#27B082` | 成功色激活 |
| `--status-success-surface-l1` | `rgba(0, 165, 110, 0.18)` | 成功背景 L1 |
| `--status-success-surface-l2` | `rgba(0, 165, 110, 0.28)` | 成功背景 L2 |
| `--status-success-surface-l3` | `rgba(0, 165, 110, 0.36)` | 成功背景 L3 |
| `--status-alert-default` | `#D29D00` | 警告色（琥珀） |
| `--status-alert-hover` | `#DFB949` | 警告色悬停 |
| `--status-alert-active` | `#AB8820` | 警告色激活 |
| `--status-alert-surface-l1` | `rgba(210, 157, 0, 0.16)` | 警告背景 L1 |
| `--status-alert-surface-l2` | `rgba(210, 157, 0, 0.28)` | 警告背景 L2 |
| `--status-alert-surface-l3` | `rgba(210, 157, 0, 0.36)` | 警告背景 L3 |
| `--status-warning-default` | `#D27E24` | 提醒色（橙色） |
| `--status-warning-hover` | `#D78B28` | 提醒色悬停 |
| `--status-warning-active` | `#B46510` | 提醒色激活 |
| `--status-warning-surface-l1` | `rgba(210, 126, 36, 0.16)` | 提醒背景 L1 |
| `--status-warning-surface-l2` | `rgba(210, 126, 36, 0.28)` | 提醒背景 L2 |
| `--status-warning-surface-l3` | `rgba(210, 126, 36, 0.36)` | 提醒背景 L3 |
| `--status-error-default` | `#F65A5A` | 错误色（红色） |
| `--status-error-hover` | `#F86262` | 错误色悬停 |
| `--status-error-active` | `#B33636` | 错误色激活 |
| `--status-error-surface-l1` | `rgba(246, 70, 70, 0.18)` | 错误背景 L1 |
| `--status-error-surface-l2` | `rgba(246, 70, 70, 0.28)` | 错误背景 L2 |
| `--status-error-surface-l3` | `rgba(246, 70, 70, 0.36)` | 错误背景 L3 |

#### 3.1.8 强调色（Accent）

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--accent-coral` | `#FF9392` | 珊瑚色，主角标签 |
| `--accent-amber` | `#DCB364` | 琥珀色，仿写图标 |
| `--accent-lime` | `#8ACB3A` | 青柠色 |
| `--accent-teal` | `#2DD288` | 青色，配角/匹配度 |
| `--accent-cyan` | `#04CBE5` | 青色，风格迁移图标 |
| `--accent-blue` | `#7BB8FF` | 蓝色，配角标签/大头像 |
| `--accent-slate` | `#AFB9CF` | 灰蓝色，P2 优先级 |
| `--accent-violet` | `#BFA5FF` | 紫色，反派标签/大角色头像 |

| `--accent-magenta` | `#EC93FF` | 洋红色，备用强调色

### 3.2 字体

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--font-family-default` | `"SF Pro Text", system-ui, -apple-system, sans-serif` | 界面正文，所有 UI 组件默认字体 |
| `--font-family-heading` | `"SF Pro", system-ui, -apple-system, sans-serif` | 标题字体，用于 heading-sm 及以上 |
| `--font-family-mono` | `"JetBrains Mono", "Fira Code", system-ui, monospace` | 等宽字体，代码/数字/统计 |
| `--font-family-serif` | `"Georgia", "Noto Serif SC", serif` | 衬线字体，原文/小说文本 |

### 3.3 字号/行高

#### 正文（Body）

| Token 名 | 字号 | 行高 | 字重 | 用途 |
|----------|------|------|------|------|
| `--body-xs` | 10px | 14px | 400 | 极小型文本，标签/徽章/时间戳 |
| `--body-sm` | 11px | 16px | 400 | 小型文本，辅助说明/状态栏 |
| `--body-sm-strong` | 11px | 16px | 500 | 小型加粗文本，面板标题 |
| `--body-md` | 12px | 18px | 400 | 中型文本，列表项/卡片描述 |
| `--body-md-strong` | 12px | 18px | 500 | 中型加粗文本 |
| `--body-base` | 13px | 20px | 400 | 基础正文，全局默认字号 |
| `--body-base-strong` | 13px | 20px | 500 | 基础加粗文本 |

#### 标题（Heading）

| Token 名 | 字号 | 行高 | 字重 | 用途 |
|----------|------|------|------|------|
| `--heading-3xs` | 11px | 16px | 600 | 极小标题 |
| `--heading-2xs` | 12px | 18px | 600 | 超小标题，面板区标题 |
| `--heading-xs` | 13px | 20px | 600 | 小标题 |
| `--heading-sm` | 16px | 24px | 600 | 小标题，页面副标题 |
| `--heading-md` | 20px | 28px | 600 | 中标题 |
| `--heading-lg` | 22px | 30px | 600 | 大标题 |
| `--heading-xl` | 24px | 32px | 600 | 超大标题 |
| `--heading-2xl` | 28px | 36px | 600 | 2XL 标题 |
| `--heading-3xl` | 32px | 40px | 600 | 3XL 标题 |

#### 代码（Code）

| Token 名 | 字号 | 行高 | 字重 | 用途 |
|----------|------|------|------|------|
| `--code-editor` | 13px | 20px | 450 | 编辑器代码 |
| `--code-terminal` | 12px | 18px | 450 | 终端代码 |

### 3.4 间距

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--spacer-0` | 0px | 零间距 |
| `--spacer-4` | 4px | 紧凑间距，图标间距/标签内边距 |
| `--spacer-6` | 6px | 小间距，组内元素间距 |
| `--spacer-8` | 8px | 基础间距，卡片内边距/输入框内边距 |
| `--spacer-12` | 12px | 中等间距，面板内边距 |
| `--spacer-16` | 16px | 大间距，区块间距/标题栏内边距 |
| `--spacer-24` | 24px | 超大间距，编辑器内边距 |
| `--spacer-32` | 32px | 特大间距 |
| `--spacer-40` | 40px | 最大间距 |

### 3.5 圆角

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `--radius-2` / `--radius-xs` | 2px | 极小圆角，选中文本高亮 |
| `--radius-4` / `--radius-sm` | 4px | 小圆角，按钮/输入框/卡片/标签 |
| `--radius-6` / `--radius-md` | 6px | 中圆角，面板卡片/搜索框/菜单 |
| `--radius-8` / `--radius-lg` | 8px | 大圆角，导航图标/气泡/浮动工具栏 |
| `--radius-10` / `--radius-xl` | 10px | 超大圆角 |
| `--radius-full` | 9999px | 全圆角，头像/开关/标签/状态点 |

### 3.6 阴影

| Token 名 | 值 | 用途 |
|----------|-----|------|
| `box-shadow（浮动工具栏）` | `0 4px 16px rgba(0,0,0,0.3)` | 浮动工具栏/弹出菜单阴影 |
| `box-shadow（滑动条滑块）` | `0 0 0 1px var(--bg-brand)` | 滑块拖拽手柄外圈 |

---

## 4. 动画规范

### 4.1 @keyframes

| 动画名 | 属性 | 时长 | 缓动 | 触发条件 | 使用位置 |
|--------|------|------|------|----------|----------|
| `blink` | opacity: 1 ↔ 0 | 1s | step-end | 无限循环 | AI 光标闪烁（写作编辑器/风格实验室） |
| `gen-badge-pulse` | opacity: 0.85 ↔ 1 | 2s | ease-in-out | 无限循环 | 风格实验室"生成中"徽章 |

### 4.2 过渡动画

| 目标元素 | 属性 | 时长 | 缓动 | 触发条件 |
|----------|------|------|------|----------|
| 上下文面板折叠（`.context-collapsed`） | width, padding, opacity | 0.25s / 0.2s | ease | 点击上下文面板切换按钮 |
| 抽屉展开（`.main-body.drawer-expanded`） | grid-template-columns | 0.25s | ease | 点击抽屉切换按钮 |
| 抽屉面板（`.left-panel`） | all | 0.25s | ease | 抽屉展开/折叠 |
| 导航按钮（`rail-icon`, `activity-btn`） | all | 0.15s | ease | hover/active 状态切换 |
| 标题栏按钮（`toggle-btn`, `nav-btn`） | all | 0.15s | ease | hover/active 状态切换 |
| 项目选择器（`project-selector`） | all | 0.15s | ease | hover 状态切换 |
| 风格卡片（`style-card`） | all | 0.12s | ease | hover/active 状态切换 |
| 分支卡片（`branch-card`） | all | 0.12s | ease | hover 状态切换 |
| 历史记录项（`history-item`） | background | 0.12s | ease | hover 状态切换 |
| 浮动工具栏按钮（`ft-btn`） | all | 0.12s | ease | hover 状态切换 |
| AI 操作按钮（`ai-action-btn`） | all | 0.12s | ease | hover 状态切换 |
| 编辑器操作按钮（`editor-action-btn`） | background | 0.12s | ease | hover 状态切换 |
| 面板分隔线手柄（`divider-grip`） | opacity | 0.15s | ease | 分隔线 hover |
| 下拉选择器（`ctrl-dropdown`, `form-select`） | border-color | 0.15s | ease | focus 状态切换 |
| 开关滑块（`ctrl-toggle`） | background | 0.2s | ease | 点击切换 on/off |
| 开关滑块手柄（`ctrl-toggle::after`） | transform | 0.2s | ease | 点击切换 on/off |
| 滑块拖拽手柄（`ctrl-slider::-webkit-slider-thumb`） | transform | 0.1s | ease | hover 放大 |
| 输入框（`form-input`, `form-select`） | border-color | 0.15s | ease | focus 状态切换 |
| 聊天输入框（`chat-input-box`） | border-color | 0.15s | ease | focus-within 状态切换 |
| 模式选项（`mode-option`） | all | 0.15s | ease | hover/active 状态切换 |
| 角色卡片（`char-card`） | all | 0.15s | ease | hover 状态切换 |
| 张力曲线数据点（`data-point`） | opacity | 0.15s | ease | hover 显示 tooltip |
| 对话框按钮（`btn-ghost-brand`, `btn-filled-brand`, `btn-secondary`） | all | 0.15s | ease | hover 状态切换 |
| 发送按钮（`send-btn`） | all | 0.15s | ease | hover 状态切换 |
| 工具按钮（`tool-btn`） | all | 0.15s | ease | hover 状态切换 |
| 清除按钮（`clear-btn`） | all | 0.15s | ease | hover 状态切换 |
| 新建按钮（`btn-new-style`） | all | 0.15s | ease | hover 状态切换 |
| 模式单选按钮（`mode-radio`） | all | 0.15s | ease | active 状态切换 |
| 抽屉切换/图标按钮（`drawer-toggle`, `drawer-icon-btn`） | all | 0.15s | ease | hover/active 状态切换 |
| 滚动条滑块（`::-webkit-scrollbar-thumb`） | background | 0.2s | ease | hover 显示滚动条 |
| Firefox 滚动条（`.scroll-hover`） | scrollbar-color | 0.2s | ease | hover 显示滚动条 |

---

## 5. 资源清单

### 5.1 字体

| 名称 | 引入方式 | 使用位置 |
|------|----------|----------|
| SF Pro Text | 系统内置（macOS/iOS 原生），Windows 回退至 system-ui | 全局默认字体 `--font-family-default` |
| SF Pro | 系统内置（macOS/iOS 原生），Windows 回退至 system-ui | 标题字体 `--font-family-heading` |
| JetBrains Mono | 系统内置或本地安装，回退至 Fira Code、system-ui monospace | 代码/数字/统计 `--font-family-mono` |
| Georgia | 系统内置，回退至 Noto Serif SC | 小说正文/衬线文本 `--font-family-serif` |

### 5.2 图标

| 库名称 | 版本 | 引入方式 | 使用页面 |
|--------|------|----------|----------|
| TailwindCSS Browser | 4.3.1 | CDN `<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.1/dist/index.global.js">` | 全部页面 |
| Lucide Icons | 1.8.0 | CDN `<script src="https://unpkg.com/lucide@1.8.0/dist/umd/lucide.min.js">` | 写作编辑器、角色工坊 |
| 内联 SVG | — | 直接嵌入 HTML，使用 `currentColor` | 全部页面（所有图标均为内联 SVG） |

### 5.3 图片

| 用途 | 路径 |
|------|------|
| 无外部图片资源 | 全部视觉元素通过 CSS 和内联 SVG 实现 |

### 5.4 外部依赖

| 名称 | 版本 | 用途 |
|------|------|------|
| TailwindCSS | 4.3.1 (browser runtime) | 全局 CSS 工具类框架 |
| Lucide | 1.8.0 | 图标库（写作编辑器、角色工坊） |

---

## 6. 组件树（供 Vue 组件拆分参考）

```
AppLayout
├── AppTitlebar
│   ├── TrafficLights（macOS 风格窗口控制按钮）
│   ├── LogoGroup（Logo 图标 + 应用名称）
│   ├── ProjectSelector（项目选择器 + 版本徽章）
│   ├── NavButtons（前进/后退按钮）
│   ├── SearchBar（搜索栏 + Ctrl+K 快捷键）
│   ├── ToggleButtons（章节切换/上下文面板切换）
│   └── UserAvatar（用户头像）
│
├── AppRail（活动导航栏）
│   ├── RailIcon（写作编辑器）×1
│   ├── RailIcon（角色工坊）×1
│   ├── RailIcon（世界书房）×1
│   ├── RailIcon（风格实验室）×1
│   ├── RailIcon（交互剧场）×1
│   ├── RailSpacer
│   └── RailIcon（设置）×1
│
├── RouterView（主内容区）
│   ├── WriterView（写作编辑器）
│   │   ├── ChapterSidebar（章节列表侧边栏）
│   │   │   ├── ChapterTreeHeader（章节树头部）
│   │   │   └── ChapterTreeItem ×N
│   │   ├── EditorTabs（编辑器标签页）
│   │   ├── EditorArea（编辑区）
│   │   │   ├── NovelText（原文文本）
│   │   │   └── FloatingToolbar（浮动工具栏）
│   │   ├── PaneDivider（面板分隔线）
│   │   ├── AIOutputArea（AI 输出区）
│   │   │   ├── AIText（AI 生成文本）
│   │   │   └── AICursor（AI 光标）
│   │   ├── AIActions（AI 操作栏）
│   │   └── ContextPanel（上下文面板，可折叠）
│   │       ├── PanelSection（面板区块）
│   │       │   ├── WorldBookSection（世界书引用）
│   │       │   └── CharacterSection（角色引用）
│   │       └── ContextCollapseBtn（折叠按钮）
│   │
│   ├── CharacterWorkshop（角色工坊）
│   │   ├── CharacterGrid（角色卡片网格，3列）
│   │   │   └── CharacterCard ×N
│   │   ├── DistillStrip（蒸馏条）
│   │   └── CharacterDetail（角色详情面板）
│   │       ├── DetailHeader（详情头部）
│   │       ├── CollapsibleFieldGroup ×N（可折叠字段组）
│   │       └── RelationshipGraph（关系图）
│   │
│   ├── WorldbookView（世界书房）
│   │   ├── WorldTreePanel（左侧树状列表）
│   │   │   ├── TreeHeader（搜索头部）
│   │   │   ├── WorldTreeItem ×N（树节点，含优先级色条）
│   │   │   └── KeywordChips（关键词标签）
│   │   └── WorldDetailPanel（右侧详情编辑）
│   │       ├── DetailToolbar（详情工具栏）
│   │       ├── ContentTextarea（内容文本区）
│   │       └── InjectChart（注入图表）
│   │
│   ├── StyleLabView（风格实验室）
│   │   ├── StyleLeftPanel（左侧30%）
│   │   │   ├── StyleListWrapper（风格角色列表）
│   │   │   │   ├── StyleCard ×N
│   │   │   │   └── BtnNewStyle（新建按钮）
│   │   │   └── ControlsWrapper（生成控制）
│   │   │       ├── CtrlDropdown（风格选择下拉）
│   │   │       ├── CtrlSlider ×N（滑块控制：长度/创造性/温度）
│   │   │       ├── CtrlToggles（开关控制：世界书/角色卡/连贯）
│   │   │       ├── BranchList（分支探索）
│   │   │       │   └── BranchCard ×N
│   │   │       └── HistoryList（历史记录）
│   │   │           └── HistoryItem ×N
│   │   └── StyleRightPanel（右侧70%）
│   │       ├── SourcePane（原始文本面板）
│   │       │   ├── EditorLabel（编辑器标签）
│   │       │   ├── FloatingToolbar（浮动工具栏）
│   │       │   └── EditorArea（编辑区）
│   │       ├── PaneDivider（面板分隔线）
│   │       └── OutputPane（AI 输出面板）
│   │           ├── EditorLabel（编辑器标签 + 生成徽章）
│   │           ├── AIOutputArea（AI 输出区）
│   │           └── AIActions（AI 操作栏）
│   │
│   └── TheaterView（交互剧场）
│       ├── DrawerPanel（左侧抽屉，可折叠）
│       │   ├── DrawerHeader（抽屉头部 + 切换按钮）
│       │   ├── DrawerIcons（收起态图标条）
│       │   │   └── DrawerIconBtn ×N
│       │   ├── DrawerContent（展开态内容）
│       │   │   ├── PanelHeader（面板标题）
│       │   │   ├── FormSection（章节选择）
│       │   │   ├── FormSection（地点输入）
│       │   │   └── ModeToggle（交互模式：询问/推演）
│       │   └── DrawerFooter（保存按钮）
│       ├── ChatPanel（对话区）
│       │   ├── ChatHeader（对话头部 + 模式徽章 + 清除按钮）
│       │   ├── ChatMessages（消息区）
│       │   │   ├── SystemMessage（系统消息）
│       │   │   ├── AuthorMessage（创作者消息）
│       │   │   ├── CharacterMessage ×N（角色回复，3px 彩色左边框）
│       │   │   ├── GodDivider（上帝指令分隔线）
│       │   │   ├── GodCommand（上帝指令）
│       │   │   └── ReactionTimeline（反应时间线）
│       │   │       ├── TimelineItem ×N（角色反应）
│       │   │       └── InsertAllRow（一键插入）
│       │   └── ChatInput（输入区）
│       │       ├── ChatTextarea（文本输入）
│       │       └── ChatToolbar（工具栏 + 发送按钮）
│       └── RightPanel（右侧20%角色面板）
│           ├── PanelHeader（角色阵容标题）
│           ├── CharChips（在场角色标签）
│           │   └── CharChip ×N
│           ├── PanelDivider
│           ├── CharList（角色卡片列表）
│           │   └── CharCard ×N
│           ├── StatsSection（对话统计）
│           │   └── StatCard ×N
│           └── TensionSection（张力曲线）
│               └── TensionChart（SVG 曲线图）
│
└── AppStatusBar（状态栏）
    ├── StatusLeft（当前页面/风格/生成进度）
    └── StatusRight（项目名/章节/编码/连接状态）
```

---

## 7. 页面路由映射

| 路由路径 | 对应视图组件 | 对应设计图区域 | 导航图标 |
|----------|-------------|---------------|----------|
| `/writer` | `WriterView` | 写作编辑器（写作编辑器.html） | 钢笔图标 |
| `/characters` | `CharacterWorkshop` | 角色工坊（角色工坊.html） | 人物图标 |
| `/worldbook` | `WorldbookView` | 世界书房（世界书房.html） | 书本图标 |
| `/style-lab` | `StyleLabView` | 风格实验室（风格实验室.html） | 调色板图标 |
| `/theater` | `TheaterView` | 交互剧场（交互剧场.html） | 对话气泡图标 |
| `/settings` | `SettingsView` | 设置页（未实现） | 齿轮图标 |
