# Tasks: Win11 风格 UI 全面优化

> **For agentic workers:** 使用 TDD 方法论，每个任务先写测试再实现。任务间有依赖关系的按顺序执行，无依赖的可并行。

**Goal:** 将 Tkinter 界面从线性堆叠重构为 Win11 风格的四区布局，保留所有现有功能

**Architecture:** 渐进式升级 — 替换 `gui.py` 中 `_build_ui` 和 `_create_widgets` 方法，引入 `ttk.Notebook`/`ttk.Frame`/`ttk.PanedWindow` 实现四区布局，集成 `sv_ttk` 主题库

**Tech Stack:** Python 3.10+, Tkinter + ttk, sv_ttk (Sun Valley ttk theme)

---

## 阶段一：基础设施

### Task 1: 安装 sv_ttk 主题并更新依赖

**Files:**
- Modify: `WebCrawler.spec`（添加 sv_ttk 到 hiddenimports）
- Modify: `requirements.txt`（如存在）

- [x] **Step 1: 安装 sv_ttk**

```bash
pip install sv_ttk
```

- [x] **Step 2: 验证安装**

```bash
python -c "import sv_ttk; print('sv_ttk version:', sv_ttk.__version__)"
```

- [x] **Step 3: 更新 PyInstaller spec**

在 `WebCrawler.spec` 的 `hiddenimports` 中添加 `'sv_ttk'`。

---

### Task 2: 创建 UIStyles 配置模块

**Files:**
- Create: `src/ui_styles.py`

- [x] **Step 1: 编写测试（RED）**

在 `tests/test_image_extraction.py` 末尾添加：

```python
def test_ui_styles_module_exists():
    """ui_styles 模块应导出颜色/字体/间距常量"""
    from src.ui_styles import LIGHT_THEME, DARK_THEME, SPACING, FONTS
    assert LIGHT_THEME["bg"] == "#F3F3F3"
    assert DARK_THEME["bg"] == "#1E1E1E"
    assert SPACING["xs"] == 4
    assert SPACING["sm"] == 8
    assert FONTS["heading"]["size"] == 20
```

- [x] **Step 2: 运行测试确认失败**

```bash
cd "c:\Users\heor\Documents\AI项目\网页爬虫"; python tests\test_image_extraction.py
```

- [x] **Step 3: 实现 ui_styles.py（GREEN）**

```python
# -*- coding: utf-8 -*-
"""UI 样式常量 — Windows 11 设计规范"""

# 浅色主题
LIGHT_THEME = {
    "bg": "#F3F3F3",
    "surface": "#FFFFFF",
    "text": "#1A1A1A",
    "text_secondary": "#666666",
    "accent": "#60CDFF",
    "success": "#0F7B0F",
    "warning": "#E8A020",
    "error": "#C42B1C",
    "border": "#E0E0E0",
}

# 深色主题
DARK_THEME = {
    "bg": "#1E1E1E",
    "surface": "#2D2D2D",
    "text": "#E0E0E0",
    "text_secondary": "#999999",
    "accent": "#60CDFF",
    "success": "#6CCB6C",
    "warning": "#F0C040",
    "error": "#FF6B6B",
    "border": "#404040",
}

# 间距栅格（4px 基础）
SPACING = {
    "xs": 4,
    "sm": 8,
    "md": 12,
    "lg": 16,
    "xl": 24,
    "xxl": 32,
}

# 字体层级
FONTS = {
    "heading": {"family": "Segoe UI Variable", "size": 20, "weight": "bold"},
    "body": {"family": "Segoe UI Variable", "size": 14, "weight": "normal"},
    "caption": {"family": "Segoe UI Variable", "size": 12, "weight": "normal"},
    "mono": {"family": "Consolas", "size": 12, "weight": "normal"},
}

# 圆角
CORNER_RADIUS = {
    "container": 8,
    "control": 6,
    "small": 4,
}

# 动画时长（ms）
ANIMATION = {
    "fast": 150,
    "normal": 250,
    "slow": 400,
}

# 窗口尺寸
WINDOW_SIZE = {
    "default": (1200, 800),
    "min": (900, 600),
}

# 左侧导航栏
NAV_WIDTH = 56
```

- [x] **Step 4: 运行测试确认通过**

```bash
python tests\test_image_extraction.py
```

---

## 阶段二：布局重构

### Task 3: 重构窗口为四区布局

**Files:**
- Modify: `src/gui.py`（重构 `_build_ui` 方法）

- [x] **Step 1: 编写测试（RED）**

```python
def test_app_has_four_zone_layout():
    """App 窗口应包含四个主要区域"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    # 验证四个区域存在
    assert hasattr(app, '_top_bar'), "FAIL: 缺少高频操作区"
    assert hasattr(app, '_dashboard'), "FAIL: 缺少仪表盘"
    assert hasattr(app, '_content_area'), "FAIL: 缺少内容区"
    assert hasattr(app, '_advanced_panel'), "FAIL: 缺少高级设置面板"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

```bash
python tests\test_image_extraction.py
```

- [x] **Step 3: 实现四区布局（GREEN）**

在 `gui.py` 的 `App.__init__` 中修改 `_build_ui` 方法，创建四个 `ttk.Frame`：
- `_top_bar`：输入区 + 操作按钮
- `_dashboard`：统计卡片 + 进度条
- `_content_area`：ttk.Notebook（帖子列表/日志/失败列表）
- `_advanced_panel`：可折叠高级设置

保留所有现有 Tkinter 变量和回调函数签名不变。

- [x] **Step 4: 运行测试确认通过**

---

### Task 4: 实现左侧导航栏

**Files:**
- Modify: `src/gui.py`（新增 `_create_navbar` 方法）

- [x] **Step 1: 编写测试（RED）**

```python
def test_app_has_navbar():
    """App 窗口应包含左侧导航栏，宽度 56px"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_navbar'), "FAIL: 缺少左侧导航栏"
    assert len(app._nav_buttons) == 5, f"FAIL: 导航按钮数应为 5，实际 {len(app._nav_buttons)}"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现导航栏（GREEN）**

在 `gui.py` 中新增 `_create_navbar` 方法：
- 创建 56px 宽的 `ttk.Frame`
- 5 个导航按钮：📋 任务、📁 文件、⚙️ 设置、📜 历史、❓ 帮助
- 每个按钮绑定对应的回调函数
- 使用 Unicode 符号作为图标占位符

- [x] **Step 4: 运行测试确认通过**

---

## 阶段三：仪表盘

### Task 5: 实现仪表盘统计卡片

**Files:**
- Modify: `src/gui.py`（新增 `_create_dashboard` 方法）

- [x] **Step 1: 编写测试（RED）**

```python
def test_dashboard_stat_cards():
    """仪表盘应包含 4 张统计卡片"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_stat_posts'), "FAIL: 缺少帖子统计"
    assert hasattr(app, '_stat_images'), "FAIL: 缺少图片统计"
    assert hasattr(app, '_stat_failed'), "FAIL: 缺少失败统计"
    assert hasattr(app, '_stat_elapsed'), "FAIL: 缺少耗时统计"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现仪表盘（GREEN）**

在 `gui.py` 中新增 `_create_dashboard` 方法：
- 4 张 `ttk.LabelFrame` 卡片横向排列
- 每张卡片：大号数字（24px bold）+ 小号标签（12px）
- 进度条 + 百分比文字 + ETA 文字

- [x] **Step 4: 运行测试确认通过**



### Task 6: 实现 ETA 剩余时间预估

**Files:**
- Modify: `src/gui.py`（`_handle` 方法中新增 ETA 计算）

- [x] **Step 1: 编写测试（RED）**

```python
def test_eta_calculation():
    """ETA 计算应基于最近 N 个文件的下载速度"""
    from src.gui import _calculate_eta
    # 模拟：已下载 50 张，共 100 张，最近 10 张耗时 5 秒
    eta = _calculate_eta(completed=50, total=100, recent_speed_seconds=0.5)
    assert eta > 0, "FAIL: ETA 应为正数"
    assert eta < 100, "FAIL: ETA 不应过大"
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现 ETA 计算（GREEN）**

在 `gui.py` 中新增 `_calculate_eta` 函数，在 `_handle` 方法中调用：
- 维护最近 10 次下载的耗时列表
- 计算平均速度
- ETA = 剩余图片数 × 平均速度

- [x] **Step 4: 运行测试确认通过**



---

## 阶段四：内容区 Tab 化

### Task 7: 实现内容区 Tab 切换

**Files:**
- Modify: `src/gui.py`（`_content_area` 改为 `ttk.Notebook`）

- [x] **Step 1: 编写测试（RED）**

```python
def test_content_area_has_three_tabs():
    """内容区应包含 3 个 Tab 页"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_notebook'), "FAIL: 缺少 Notebook"
    tabs = app._notebook.tabs()
    assert len(tabs) == 3, f"FAIL: Tab 数应为 3，实际 {len(tabs)}"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现 Tab 切换（GREEN）**

将 `_content_area` 从普通 Frame 改为 `ttk.Notebook`：
- Tab 1 "帖子列表"：保留现有 Listbox + Scrollbar
- Tab 2 "实时日志"：保留现有 ScrolledText
- Tab 3 "失败列表"：新增 ScrolledText，显示失败 URL 和原因

- [x] **Step 4: 运行测试确认通过**



### Task 8: 实现失败列表收集

**Files:**
- Modify: `src/gui.py`（`_handle` 方法中新增失败收集）

- [x] **Step 1: 编写测试（RED）**

```python
def test_failed_list_collection():
    """失败列表应收集下载失败的图片 URL 和原因"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_failed_images'), "FAIL: 缺少失败列表"
    assert isinstance(app._failed_images, list), "FAIL: 失败列表应为 list"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现失败收集（GREEN）**

在 `App.__init__` 中初始化 `self._failed_images = []`，在 `_handle` 方法中处理 `download_failed` 消息时追加到列表，更新失败列表 Tab 内容。

- [x] **Step 4: 运行测试确认通过**



---

## 阶段五：交互优化

### Task 9: 实现密码显示切换

**Files:**
- Modify: `src/gui.py`（密码输入框添加切换按钮）

- [x] **Step 1: 编写测试（RED）**

```python
def test_password_toggle():
    """密码字段应有显示/隐藏切换按钮"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_pwd_visible'), "FAIL: 缺少密码可见状态"
    assert hasattr(app, '_pwd_toggle_btn'), "FAIL: 缺少密码切换按钮"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现密码切换（GREEN）**

在密码输入框右侧添加一个小按钮：
- 初始状态：显示 "👁" 图标，密码为密文
- 点击后：显示 "👁‍🗨" 图标，密码切换为明文（将 Entry 的 show 属性设为空）
- 再次点击恢复

- [x] **Step 4: 运行测试确认通过**



### Task 10: 实现保存目录快捷打开

**Files:**
- Modify: `src/gui.py`（目录输入框添加文件夹图标）

- [x] **Step 1: 编写测试（RED）**

```python
def test_open_save_dir():
    """保存目录旁应有快捷打开按钮"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_open_dir_btn'), "FAIL: 缺少打开目录按钮"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现快捷打开（GREEN）**

在保存目录输入框右侧添加 "📂" 图标按钮，点击时调用 `os.startfile` 打开当前目录。

- [x] **Step 4: 运行测试确认通过**



### Task 11: 实现验证码警告视觉增强

**Files:**
- Modify: `src/gui.py`（`_handle` 方法中处理 captcha 消息）

- [x] **Step 1: 编写测试（RED）**

```python
def test_captcha_warning_banner():
    """验证码检测时应显示警告横幅"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_warning_banner'), "FAIL: 缺少警告横幅"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现验证码警告（GREEN）**

在 `_handle` 方法中处理 `captcha_detected` 消息时：
- 创建橙色背景的警告横幅 Label
- 显示 "检测到验证码，已暂停，请手动处理" 文字
- 60 秒后自动隐藏
- 仪表盘区域添加红色边框闪烁效果（3 次）

- [x] **Step 4: 运行测试确认通过**



---

## 阶段六：高级设置重构

### Task 12: 重构高级设置为可折叠面板

**Files:**
- Modify: `src/gui.py`（`_advanced_panel` 改为可折叠）

- [x] **Step 1: 编写测试（RED）**

```python
def test_advanced_panel_collapsible():
    """高级设置面板应可折叠/展开"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_advanced_collapsed'), "FAIL: 缺少折叠状态"
    assert app._advanced_collapsed, "FAIL: 高级设置默认应为折叠"
    assert hasattr(app, '_toggle_advanced_btn'), "FAIL: 缺少折叠/展开按钮"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现可折叠面板（GREEN）**

- 创建 `_toggle_advanced_btn` 按钮，文字 "▼ 展开高级设置"
- 点击后切换 `_advanced_collapsed` 状态
- 展开时：按钮文字变为 "▲ 收起高级设置"，面板内容显示
- 折叠时：面板内容隐藏，按钮文字恢复
- 保留所有现有高级设置控件（速度模式、并发数、延时、代理等）

- [x] **Step 4: 运行测试确认通过**



---

## 阶段七：深色模式

### Task 13: 实现深色/浅色模式切换

**Files:**
- Modify: `src/gui.py`（新增 `_toggle_theme` 方法）
- Modify: `src/ui_styles.py`（如有需要）

- [x] **Step 1: 编写测试（RED）**

```python
def test_theme_toggle():
    """App 应支持深色/浅色模式切换"""
    from src.gui import App
    import tkinter as tk
    
    root = tk.Tk()
    root.withdraw()
    app = App()
    
    assert hasattr(app, '_current_theme'), "FAIL: 缺少当前主题状态"
    assert app._current_theme in ("light", "dark"), f"FAIL: 无效主题: {app._current_theme}"
    assert hasattr(app, '_toggle_theme'), "FAIL: 缺少 _toggle_theme 方法"
    
    app.destroy()
    root.destroy()
```

- [x] **Step 2: 运行测试确认失败**

- [x] **Step 3: 实现主题切换（GREEN）**

- 在左侧导航栏底部添加 "🌙/☀️" 主题切换按钮
- 调用 `sv_ttk.set_theme("dark")` 或 `sv_ttk.set_theme("light")`
- 自定义 `ttk.Style` 颜色以匹配 `ui_styles.py` 中的主题色

- [x] **Step 4: 运行测试确认通过**



---

## 阶段八：验证与构建

### Task 14: 全量回归测试 + 构建

**Files:**
- Modify: `src/gui.py`（版本号更新为 v3.1.0）

- [x] **Step 1: 运行所有现有测试**

```bash
cd "c:\Users\heor\Documents\AI项目\网页爬虫"; python tests\test_image_extraction.py
```

- [x] **Step 2: 手动验证 GUI 启动**

```bash
python main.py
```

- [x] **Step 3: 更新版本号**

```bash
# gui.py 中 self.title("网页爬虫 v3.1.0")
```

- [x] **Step 4: 构建 exe**

```bash
pyinstaller WebCrawler.spec --noconfirm
```

---

# Task Dependencies

- Task 3 依赖 Task 1, Task 2
- Task 4 依赖 Task 3
- Task 5 依赖 Task 3
- Task 6 依赖 Task 5
- Task 7 依赖 Task 3
- Task 8 依赖 Task 7
- Task 9, Task 10, Task 11 可并行，均依赖 Task 3
- Task 12 依赖 Task 3
- Task 13 依赖 Task 1, Task 2
- Task 14 依赖所有前置任务