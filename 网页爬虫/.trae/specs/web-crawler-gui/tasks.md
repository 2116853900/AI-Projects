# 网页爬虫 GUI — 任务列表

> 任务按依赖顺序排列。标记为 [P] 的任务可并行执行。

---

## 阶段一：项目基础

- [ ] **Task 1: 项目初始化和依赖配置**
  - [ ] 创建项目目录结构：`src/`, `tests/`
  - [ ] 创建 `requirements.txt`，列出所有依赖（requests, beautifulsoup4, chardet, Pillow, selenium, pyinstaller）
  - [ ] 创建 `src/__init__.py`, `tests/__init__.py`
  - [ ] 验证：执行 `pip install -r requirements.txt` 成功

- [ ] **Task 2: 配置与常量模块** (`src/config.py`)
  - [ ] 定义 User-Agent 列表（至少 5 个）
  - [ ] 定义请求超时、重试次数、延时范围等常量
  - [ ] 定义 Windows 文件名非法字符正则
  - **依赖**: Task 1

---

## 阶段二：工具模块（可并行）

- [ ] **[P] Task 3: 反爬工具模块** (`src/utils.py`)
  - [ ] 实现 `get_random_ua()` 随机 User-Agent
  - [ ] 实现 `random_delay(min_s, max_s)` 随机延时
  - [ ] 实现 `retry_request(func, max_retries=3)` 装饰器/包装函数，含指数退避
  - [ ] 实现 `detect_encoding(response)` 自动编码检测（chardet + meta 标签回退）
  - [ ] 实现 `fetch_url(url, session)` 带 UA/编码/重试的完整请求
  - [ ] 编写对应单元测试 `tests/test_utils.py`
  - **依赖**: Task 2

- [ ] **[P] Task 4: 文件名处理模块** (`src/namer.py`)
  - [ ] 实现 `sanitize_filename(name)` 清理非法字符
  - [ ] 实现 `generate_image_filename(post_title, index, total_count, ext)` 生成文件名（单图不编号，多图从 1 编号）
  - [ ] 实现 `resolve_conflict(filepath)` 重名时追加 (1)(2)...后缀
  - [ ] 编写对应单元测试 `tests/test_namer.py`
  - **依赖**: Task 2

---

## 阶段三：核心引擎

- [ ] **Task 5: 页面分析器** (`src/analyzer.py`)
  - [ ] 实现 `analyze_main_page(html, base_url)` 分析首页，提取一级板块列表（返回 `List[Category]`）
  - [ ] 实现 `analyze_category_page(html, base_url)` 分析板块页，提取子版块列表（返回 `List[SubCategory]`）
  - [ ] 实现 `detect_pagination(html, base_url)` 自动识别分页规则（返回页码列表或下一页 URL 生成器）
  - [ ] 实现 `extract_posts_from_page(html, base_url)` 从列表页提取帖子标题和链接
  - [ ] 实现 `extract_images_from_post(html, base_url)` 从帖子详情页提取所有图片 URL（自动补全相对路径）
  - [ ] 使用 NamedTuple/dataclass 定义 `Category`, `SubCategory`, `Post`, `ImageInfo` 数据结构
  - [ ] 以 BeautifulSoup4 为主，Selenium 为降级方案
  - [ ] 编写对应单元测试 `tests/test_analyzer.py`（使用本地 HTML 样本文件）
  - **依赖**: Task 3

- [ ] **Task 6: 图片下载器** (`src/downloader.py`)
  - [ ] 实现 `download_image(url, save_dir, filename, session)` 下载单张图片
  - [ ] 实现下载前检查文件是否已存在（断点续传支持）
  - [ ] 实现 Content-Type 校验（确认为图片类型）
  - [ ] 实现下载失败重试 3 次，失败返回 False + 错误信息
  - [ ] 编写对应单元测试 `tests/test_downloader.py`
  - **依赖**: Task 3, Task 4

- [ ] **Task 7: 爬取任务控制器** (`src/crawler.py`)
  - [ ] 实现 `CrawlerTask` 类，封装单次爬取任务的状态和进度
  - [ ] 实现 `run()` 方法：遍历选中子版块 → 遍历帖子列表页 → 遍历帖子提取图片 → 下载
  - [ ] 实现 `pause()` / `resume()` / `stop()` 控制方法（使用 threading.Event）
  - [ ] 实现进度回调机制 `on_progress(current, total, message)`
  - [ ] 实现日志回调机制 `on_log(level, message)`
  - [ ] 编写对应单元测试 `tests/test_crawler.py`
  - **依赖**: Task 5, Task 6

---

## 阶段四：GUI

- [ ] **Task 8: 主窗口 GUI** (`src/gui.py`)
  - [ ] 实现 `App` 类（继承 `tk.Tk`）
  - [ ] 顶部框架：URL 输入框（Entry）+ "分析网址"按钮（Button）
  - [ ] 中间框架（PanedWindow 左右分栏）：
    - 左侧：大板块列表（Listbox，单选，绑定 `<<ListboxSelect>>` 事件）
    - 右侧：子版块列表面板，包含：
      - 子版块列表（Listbox，selectmode=EXTENDED，支持 Ctrl/Shift）
      - "全选"复选框（Checkbutton）
      - 范围输入框（Entry）+ "应用"按钮
  - [ ] 底部框架：
    - 保存目录选择（Entry + "浏览"按钮，使用 `filedialog.askdirectory`）
    - "开始爬取"按钮 + "暂停/继续"按钮 + "停止"按钮
    - 进度条（ttk.Progressbar）
    - 日志窗口（ScrolledText，只读，自动滚动）
  - [ ] 实现 `log(message)` 方法追加日志到窗口
  - [ ] 实现 `update_progress(value)` 更新进度条
  - [ ] 实现 `set_controls_state(state)` 批量控制按钮启用/禁用状态
  - **依赖**: Task 7

- [ ] **Task 9: GUI 事件绑定与业务逻辑** (`src/gui.py` 继续)
  - [ ] 实现"分析网址"按钮事件：调用 `analyzer.analyze_main_page()`，填充大板块列表
  - [ ] 实现大板块选中事件：调用 `analyzer.analyze_category_page()`，填充子版块列表
  - [ ] 实现"全选"复选框事件
  - [ ] 实现范围输入"应用"按钮事件：解析 `2-5` 或 `1,3,5` 格式，勾选对应项
  - [ ] 实现"开始爬取"按钮事件：收集选中子版块，启动 `CrawlerTask`（在新线程中运行）
  - [ ] 实现"暂停/继续"按钮事件：切换暂停状态
  - [ ] 实现"停止"按钮事件：停止爬取任务
  - [ ] 实现线程安全：使用 `queue.Queue` 将爬取线程的消息传递给 GUI 主线程（`after()` 轮询）
  - **依赖**: Task 8

---

## 阶段五：入口与打包

- [ ] **Task 10: 程序入口** (`main.py`)
  - [ ] 创建 `main.py`，初始化 Tkinter 并启动 `App`
  - [ ] 处理异常并显示错误对话框
  - [ ] 配置 Windows 任务栏图标
  - **依赖**: Task 9

- [ ] **Task 11: PyInstaller 打包**
  - [ ] 创建 `build.spec` PyInstaller 配置文件
  - [ ] 配置 `--onefile --windowed --name "网页爬虫"` 等参数
  - [ ] 添加隐式依赖（chardet、tkinter 等）
  - [ ] 编写打包脚本 `build.bat`（Windows 批处理）
  - [ ] 执行打包验证生成的 exe 可运行
  - **依赖**: Task 10

---

## 阶段六：样本测试数据

- [ ] **Task 12: 创建本地测试用 HTML 样本**
  - [ ] 创建 `tests/samples/forum_home.html` 模拟论坛首页（含多个大板块）
  - [ ] 创建 `tests/samples/category_page.html` 模拟板块页（含子版块和分页）
  - [ ] 创建 `tests/samples/post_detail.html` 模拟帖子详情页（含多张图片）
  - **依赖**: Task 1

---

## 任务依赖关系

```
Task 1 (项目初始化)
  ├── Task 2 (config.py)
  │     ├── Task 3 (utils.py) [P]
  │     └── Task 4 (namer.py) [P]
  ├── Task 12 (HTML样本) [P]
  │
Task 3 ──→ Task 5 (analyzer.py)
Task 3,4 ──→ Task 6 (downloader.py)
Task 5,6 ──→ Task 7 (crawler.py)
Task 7 ──→ Task 8 (GUI框架)
Task 8 ──→ Task 9 (GUI事件)
Task 9 ──→ Task 10 (main.py)
Task 10 ──→ Task 11 (打包)
```

[P] = 可并行执行
