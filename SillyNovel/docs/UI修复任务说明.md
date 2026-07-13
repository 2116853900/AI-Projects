# SillyNovel UI 修复任务说明

## 概述

以下是 SillyNovel 桌面小说创作软件 UI 的 4 个需要修复的问题。请仅修改以下明确指出的内容，不要改动其他任何代码。

## 编程目录

`C:\Users\heor\Documents\AI\SillyNovel`

---

## 问题 1：写作编辑器黑色背景不统一

**现象**：写作编辑器页面的编辑区背景色看起来偏灰、发"脏"，与世界书房等其他页面的纯黑背景不一致。

**原因**：编辑区 `.editor-surface` 的背景色可能包含了渐变或半透明混色。

**修复方法**：

在 `写作编辑器.html` 中找到 `.editor-surface` 的 CSS 样式，确保 `background` 属性直接设为纯色变量，不要使用任何 `linear-gradient`、`rgba` 混色或半透明叠加：

```css
/* 错误示例（会导致偏灰） */
background: linear-gradient(135deg, var(--bg-base-default) 0%, rgba(255,255,255,0.01) 100%);

/* 正确写法（纯色，与其他页面一致） */
background: var(--bg-base-default);
```

同时检查页面中其他区域的背景色，确保没有使用 `rgba(255,255,255,...)` 与 `--bg-base-default` 混合的情况。所有使用 `--bg-base-default` 的地方都应该是纯色引用。

---

## 问题 2：浮动工具栏拖拽限制 + 默认位置 + 靠边隐藏

**现象**：浮动工具栏（续写/仿写/询问角色/世界书）的拖拽没有边界限制，可以拖出编辑区可视范围。默认位置在编辑区中间偏上，遮挡正文。

**修复要求**（共 3 项）：

### 2a. 拖拽限制在编辑区内

在拖拽的 `mousemove` 事件中，计算工具栏新位置时，必须约束在编辑区的 `getBoundingClientRect()` 范围内：

```javascript
// 约束逻辑（伪代码）
var rect = editorSurface.getBoundingClientRect();
var newLeft = Math.max(0, Math.min(rect.width - toolbar.offsetWidth, startLeft + dx));
var newTop = Math.max(0, Math.min(rect.height - toolbar.offsetHeight, startTop + dy));
```

### 2b. 默认位置改为编辑区左上角

将工具栏的初始 CSS 位置从 `top:180px; left:380px` 改为贴近编辑区左上角：

```css
.floating-toolbar {
  top: 12px;    /* 距编辑区顶部 12px */
  left: 12px;   /* 距编辑区左侧 12px */
}
```

### 2c. 靠边隐藏与展开机制

增加"贴边自动收起"功能，减少对编辑的干扰：

- 工具栏左侧（或右侧）增加一个 4px 宽的**贴边吸附区**
- 当用户将工具栏拖拽到编辑区左边缘（left <= 4px）时，工具栏自动滑出视野，仅露出一个 8px 宽的小标签条（带品牌红色 `#B83B3B` 背景和一个 "AI" 文字或小图标）
- 鼠标悬停该标签条时，工具栏从左侧平滑滑出（CSS transition: transform 0.2s ease）
- 鼠标离开工具栏区域后，延迟 800ms 自动滑回隐藏状态

实现思路：

```javascript
// 贴边检测
if (newLeft <= 4) {
  toolbar.classList.add('docked-left');
} else {
  toolbar.classList.remove('docked-left');
}
```

```css
/* 隐藏状态 */
.floating-toolbar.docked-left {
  transform: translateX(calc(-100% + 8px));
  transition: transform 0.2s ease;
}

/* 展开状态 */
.floating-toolbar.docked-left:hover,
.floating-toolbar.docked-left.expanded {
  transform: translateX(0);
}

/* 露出的小标签 */
.floating-toolbar.docked-left::after {
  content: 'AI';
  position: absolute;
  right: -20px;
  top: 50%;
  transform: translateY(-50%);
  background: var(--bg-brand);
  color: white;
  font-size: 10px;
  padding: 2px 4px;
  border-radius: 0 4px 4px 0;
  cursor: pointer;
}
```

---

## 问题 3：后续加入的交互界面与原有 UI 色调不统一

**现象**：优化阶段新添加的一些交互元素（如角色标签、分支卡片、张力曲线等）使用了硬编码颜色值或与主设计系统不一致的配色。

**修复原则**：

所有颜色必须通过 `design-tokens.css` 中定义的 CSS 变量引用，不得使用任何硬编码的十六进制颜色或 `rgba()` 值（`<style id="theme-vars">` 中定义基础变量值除外）。

**统一色调规则**：

### 3a. 绝对禁止的写法

```css
/* 禁止：硬编码颜色 */
color: #7BB8FF;
background: #BFA5FF;
border: 1px solid #2DD288;

/* 禁止：直接写 rgba 值作为界面颜色 */
background: rgba(184, 59, 59, 0.15);
```

### 3b. 正确写法

```css
/* 正确：使用设计变量 */
color: var(--accent-blue);
background: var(--accent-violet);
border: 1px solid var(--accent-teal);

/* 半透明使用品牌色的 popup 变体 */
background: var(--bg-brand-popup);
```

### 3c. 各类元素的配色映射表

| UI 元素 | 应使用的 CSS 变量 | 禁止使用的硬编码 |
|---------|-----------------|----------------|
| 主角标签/角色色 | `var(--accent-coral)` | `#FF9392` |
| 配角标签 | `var(--accent-blue)` | `#7BB8FF` |
| 反派标签 | `var(--accent-violet)` | `#BFA5FF` |
| 成功状态 | `var(--status-success-default)` | `#33C192` |
| 警告状态 | `var(--status-alert-default)` | `#D29D00` |
| 错误状态 | `var(--status-error-default)` | `#F65A5A` |
| 品牌按钮 | `var(--bg-brand)` / `var(--bg-brand-hover)` | `#B83B3B` |
| 信息提示 | `var(--status-primary-default)` | `#387BFF` |
| 半透明品牌底 | `var(--bg-brand-popup)` | `rgba(184,59,59,...)` |
| 角色标签半透明底 | `var(--bg-overlay-l2)` | `rgba(...)` |

### 3d. 检查范围

需要检查以下文件中的所有 `<style>` 块和内联 `style` 属性，将硬编码颜色替换为对应变量：

- `写作编辑器.html`
- `角色工坊.html`
- `世界书房.html`
- `风格实验室.html`
- `交互剧场.html`

搜索方法：在每个 HTML 文件中搜索 `#[0-9a-fA-F]{3,6}` 和 `rgba\(` 模式，排除 `<style id="theme-vars">` 中的基础定义，其余所有硬编码颜色都需要替换。

---

## 问题 4：设计系统主题统一规范文档

请创建一个 CSS 文件 `theme-rules.css`，放在项目的 `src/styles/` 目录下，作为开发阶段的主题约束文件。内容如下：

```css
/* =============================================
   SillyNovel 主题约束规则
   以下规则在开发过程中必须严格遵守
   ============================================= */

/* 规则 1：所有颜色必须通过 CSS 变量引用 */

/* 允许的背景变量 */
/* --bg-base-default        主背景 (#1A1B1D) */
/* --bg-base-secondary      二级背景 (#222427) */
/* --bg-base-tertiary       三级背景 (#2A2D31) */
/* --bg-brand               品牌色 (#B83B3B) */
/* --bg-brand-hover         品牌色悬停 (#C94A4A) */
/* --bg-brand-popup         品牌色弹窗底 */
/* --bg-brand-disabled      品牌色禁用 */
/* --bg-overlay-l1~l4        各级遮罩层 */
/* --bg-invert               反色（亮色） */
/* --bg-menu                 菜单背景 */

/* 允许的文本变量 */
/* --text-default           正文 (#D1D3DB) */
/* --text-secondary         次要文本 (#9599A6) */
/* --text-tertiary          三级文本 (#666B75) */
/* --text-brand             品牌文本 */
/* --text-onbrand           品牌色上的文本 (白色) */
/* --text-onaccent          强调色上的文本 */

/* 允许的强调色变量（仅用于角色标签、分类标识） */
/* --accent-coral           主角 (#FF9392) */
/* --accent-blue            配角 (#7BB8FF) */
/* --accent-violet          反派 (#BFA5FF) */
/* --accent-teal            青色 (#2DD288) */
/* --accent-amber           琥珀 (#DCB364) */
/* --accent-slate           灰色 (#AFB9CF) */

/* 允许的状态色变量 */
/* --status-primary-*       信息/主要 */
/* --status-success-*       成功 */
/* --status-alert-*         警告 */
/* --status-warning-*       注意 */
/* --status-error-*         错误 */

/* 允许的边框变量 */
/* --border-neutral-l1~l3   各级边框 */
/* --border-brand           品牌边框 */
/* --border-contrast        高对比边框 */

/* =============================================
   规则 2：禁止事项（代码审查检查项）
   ============================================= */

/* 禁止：在组件样式中使用硬编码十六进制颜色 */
/* 禁止：在组件样式中使用 rgba() 值（除 theme-vars 定义外） */
/* 禁止：使用 !important 覆盖主题变量 */
/* 禁止：引入与上述变量体系不兼容的第三方 UI 库主题 */
/* 禁止：在不同页面中对同一 UI 元素使用不同的变量 */

/* =============================================
   规则 3：字体使用
   ============================================= */

/* 界面元素（导航、按钮、标签、表单） */
font-family: var(--font-family-default);

/* 小说正文（编辑区内容、对话气泡中的叙述文字） */
font-family: var(--font-family-serif);

/* 代码/快捷键提示 */
font-family: var(--font-family-mono);

/* =============================================
   规则 4：圆角使用
   ============================================= */

/* 按钮、输入框、标签        → var(--radius-4) (4px) */
/* 卡片、面板、弹窗           → var(--radius-6) (6px) */
/* 大型容器                   → var(--radius-8) (8px) */
/* 药丸形（搜索框、工具栏）    → var(--radius-full) (9999px) */

/* =============================================
   规则 5：间距使用（4px 网格）
   ============================================= */

/* 所有 padding、margin、gap 必须为 4 的倍数 */
/* 推荐值：4 / 8 / 12 / 16 / 24 / 32 / 40px */
/* 对应变量：--spacer-4 / --spacer-8 / --spacer-12 / --spacer-16 / --spacer-24 / --spacer-32 / --spacer-40 */

/* =============================================
   规则 6：图标规范
   ============================================= */

/* 导航栏/标题栏图标          → 16px, stroke-width: 1.5 */
/* 内容区操作图标              → 20px, stroke-width: 1.5 */
/* 状态指示小图标              → 12px */
/* 禁止使用不同尺寸的图标混排  */
```

---

## 总结：Code 智能体需要执行的 4 项任务

1. **统一黑色背景**：删除编辑区的渐变背景，改为 `var(--bg-base-default)` 纯色
2. **浮动工具栏改进**：默认位置左上角 + 拖拽限制在编辑区内 + 贴边自动隐藏/展开
3. **硬编码颜色替换**：5 个 HTML 文件中搜索所有 `#hex` 和 `rgba()` 值，替换为对应 CSS 变量
4. **创建主题约束文件**：在 `src/styles/theme-rules.css` 创建上述规范文件

**重要**：仅修改上述 4 个问题涉及的代码，不要改动任何其他功能、布局或内容。
