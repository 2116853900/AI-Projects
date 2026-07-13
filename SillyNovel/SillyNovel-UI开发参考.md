# SillyNovel 前端开发参考文档

## 设计令牌

所有设计变量定义在 `design-tokens.css` 中，使用 CSS 自定义属性。

### 色彩体系

| 用途 | 变量 | 值 |
|------|------|-----|
| 主背景 | `--bg-base-default` | `#1A1B1D` |
| 二级背景 | `--bg-base-secondary` | `#222427` |
| 三级背景 | `--bg-base-tertiary` | `#2A2D31` |
| 品牌色（胭脂红） | `--bg-brand` | `#B83B3B` |
| 品牌色悬停 | `--bg-brand-hover` | `#C94A4A` |
| 品牌色弹窗底 | `--bg-brand-popup` | `rgba(184, 59, 59, 0.12)` |
| 正文文本 | `--text-default` | `#D1D3DB` |
| 次要文本 | `--text-secondary` | `#9599A6` |
| 三级文本 | `--text-tertiary` | `#666B75` |
| 品牌文本 | `--text-brand` | `#B83B3B` |
| 边框一级 | `--border-neutral-l1` | `rgba(224, 226, 242, 0.1)` |
| 边框二级 | `--border-neutral-l2` | `rgba(224, 226, 242, 0.16)` |
| 品牌边框 | `--border-brand` | `#B83B3B` |

### 角色专属色

| 角色/用途 | 变量 | 值 |
|-----------|------|-----|
| 蓝色（配角） | `--accent-blue` | `#7BB8FF` |
| 珊瑚色（主角） | `--accent-coral` | `#FF9392` |
| 紫色（反派） | `--accent-violet` | `#BFA5FF` |
| 青色 | `--accent-teal` | `#2DD288` |
| 琥珀色 | `--accent-amber` | `#DCB364` |

### 字体

| 用途 | 变量 | 值 |
|------|------|-----|
| 界面字体 | `--font-family-default` | system-ui, sans-serif |
| 正文字体（衬线） | `--font-family-serif` | Georgia, serif |
| 等宽字体 | `--font-family-mono` | JetBrains Mono, monospace |

### 圆角

`--radius-2`(2px) / `--radius-4`(4px) / `--radius-6`(6px) / `--radius-8`(8px) / `--radius-full`(9999px)

### 间距（4px 网格）

`--spacer-4` / `--spacer-8` / `--spacer-12` / `--spacer-16` / `--spacer-24` / `--spacer-32` / `--spacer-40`

---

## 页面架构

### 统一布局骨架

```
Titlebar (40px) + Activity Rail (60px) + 主内容区 + 右侧面板(可折叠) + Status Bar (24px)
```

### 五个页面

1. **写作编辑器** — 60px | 220px(章节) | 1fr(编辑器) | 280px(上下文面板，可折叠)
2. **角色工坊** — 60px | 卡片网格(3列，60%) | 详情面板(40%，字段可折叠)
3. **世界书房** — 60px | 35%(树状列表) | 65%(详情编辑)
4. **风格实验室** — 60px | 30%(风格列表+控制) | 70%(编辑/对比区)
5. **交互剧场** — 60px | 40px~15%(场景抽屉，可折叠) | 1fr(对话区) | 20%(角色面板)

### 键盘快捷键

`Ctrl+K` 搜索 / `Ctrl+Enter` 续写 / `Ctrl+N` 新建角色 / `Ctrl+D` 蒸馏 / `Ctrl+F` 世界书搜索

### 交互规范

- 滚动条默认隐藏，悬停淡入（6px）
- 面板折叠通过 CSS class 切换，transition 平滑动画
- 导航图标 16px，内容图标 20px，全部内联 SVG
- 对话气泡角色专属色左边条 3px
- 世界书优先级色条：P0 红 / P1 琥珀 / P2 灰

---

## 文件清单

```
C:\Users\heor\Documents\AI\
  写作编辑器.html       — 写作编辑器页面
  角色工坊.html         — 角色工坊页面
  世界书房.html         — 世界书房页面
  风格实验室.html       — 风格实验室页面
  交互剧场.html         — 交互剧场页面
  design-tokens.css     — 完整设计令牌（CSS 变量）
  SillyNovel-UI开发参考.md — 本文档
```
