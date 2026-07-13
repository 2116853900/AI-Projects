# 网页爬虫 GUI — 验证清单

## 项目基础
- [ ] `requirements.txt` 包含所有必要依赖（requests, beautifulsoup4, chardet, Pillow, selenium, pyinstaller），执行 `pip install -r requirements.txt` 无报错
- [ ] `src/__init__.py` 和 `tests/__init__.py` 存在
- [ ] `main.py` 作为程序入口存在

## 配置模块 (`src/config.py`)
- [ ] User-Agent 列表包含至少 5 个不同浏览器的 UA 字符串
- [ ] 请求超时、重试次数（3 次）、延时范围（1-3 秒）等常量定义完整
- [ ] Windows 文件名非法字符正则正确

## 反爬工具模块 (`src/utils.py`)
- [ ] `get_random_ua()` 每次调用返回不同 UA
- [ ] `random_delay()` 在指定范围内随机 sleep
- [ ] `retry_request()` 失败后自动重试 3 次，指数退避递增
- [ ] `detect_encoding()` 正确识别 UTF-8、GBK、GB2312 编码
- [ ] `fetch_url()` 返回解码后的 HTML 字符串，中文不乱码
- [ ] 对应测试 `tests/test_utils.py` 全部通过

## 文件名处理模块 (`src/namer.py`)
- [ ] `sanitize_filename("故宫:雪景")` 返回 `"故宫_雪景"`（非法字符替换为下划线）
- [ ] `sanitize_filename("a*b?c")` 移除所有非法字符
- [ ] `generate_image_filename("故宫雪景", 0, 1, ".jpg")` 返回 `"故宫雪景.jpg"`（单图无编号）
- [ ] `generate_image_filename("美食推荐", 0, 3, ".png")` 返回 `"美食推荐_1.png"`（多图从 1 编号）
- [ ] `generate_image_filename("美食推荐", 2, 3, ".png")` 返回 `"美食推荐_3.png"`
- [ ] `resolve_conflict("故宫雪景.jpg")` 当文件已存在时返回 `"故宫雪景(1).jpg"`
- [ ] 对应测试 `tests/test_namer.py` 全部通过

## 页面分析器 (`src/analyzer.py`)
- [ ] `analyze_main_page()` 能从模拟论坛首页提取所有大板块名称和链接
- [ ] `analyze_category_page()` 能提取子版块列表
- [ ] `detect_pagination()` 能识别分页 URL 规律
- [ ] `extract_posts_from_page()` 能提取帖子标题和链接
- [ ] `extract_images_from_post()` 能提取所有图片 URL 并补全相对路径
- [ ] 数据结构 `Category`, `SubCategory`, `Post`, `ImageInfo` 定义正确
- [ ] 对应测试 `tests/test_analyzer.py` 全部通过

## 图片下载器 (`src/downloader.py`)
- [ ] `download_image()` 能成功下载图片到指定目录
- [ ] 下载前检查文件是否已存在，存在则跳过
- [ ] Content-Type 不是图片类型时拒绝下载
- [ ] 下载失败自动重试 3 次，最终失败返回 False
- [ ] 对应测试 `tests/test_downloader.py` 全部通过

## 爬取任务控制器 (`src/crawler.py`)
- [ ] `CrawlerTask.run()` 完整执行爬取流程：遍历子版块 → 帖子列表 → 帖子详情 → 下载图片
- [ ] `pause()` 暂停后 `resume()` 能继续，不丢失进度
- [ ] `stop()` 能立即终止爬取
- [ ] 进度回调 `on_progress()` 正确报告当前进度和总数
- [ ] 日志回调 `on_log()` 正确输出各级别日志
- [ ] 对应测试 `tests/test_crawler.py` 全部通过

## GUI 界面 (`src/gui.py`)
- [ ] 窗口标题、尺寸、布局正确
- [ ] URL 输入框和"分析网址"按钮可用
- [ ] 左侧大板块 Listbox 单选正常，选中后触发子版块加载
- [ ] 右侧子版块 Listbox 支持 Ctrl/Shift 多选
- [ ] "全选"复选框一键选中/取消所有子版块
- [ ] 范围输入框支持 `2-5`、`1,3,5` 格式，勾选正确项
- [ ] 保存目录"浏览"按钮弹出目录选择对话框
- [ ] "开始爬取"按钮启动爬取，期间禁用相关控件
- [ ] "暂停/继续"按钮文字和功能正确切换
- [ ] "停止"按钮终止爬取
- [ ] 进度条实时更新
- [ ] 日志窗口实时滚动显示状态信息
- [ ] 爬取过程不阻塞 GUI（多线程）

## 图片命名与保存规则
- [ ] 所有图片保存在同一目录，无子文件夹
- [ ] 单图帖子保存为 `帖子标题.ext`
- [ ] 多图帖子保存为 `帖子标题_1.ext`, `帖子标题_2.ext` ...
- [ ] 不同帖子同名时自动追加 (1)(2) 后缀
- [ ] 非法文件名字符已清理

## 反爬与容错
- [ ] 每次请求随机轮换 User-Agent
- [ ] 请求间有 1-3 秒随机延时
- [ ] 请求失败自动重试 3 次
- [ ] GBK/GB2312 编码页面中文不乱码
- [ ] 图片下载失败不影响整体流程，日志记录错误

## Selenium 动态页面降级
- [ ] 代码中包含 Selenium 降级逻辑（检测是否需要 JS 渲染）
- [ ] 相关 WebDriver 配置存在

## PyInstaller 打包
- [ ] `build.bat` 打包脚本存在且可执行
- [ ] 生成 exe 文件可在未安装 Python 的 Windows 系统运行
- [ ] exe 启动后 GUI 完整显示

## 安全最佳实践
- [ ] 所有 HTTP 请求使用 `requests.Session` 管理连接池和 Cookie
- [ ] 不在日志中输出敏感信息（如完整 Cookie）
- [ ] 下载的图片经过 Content-Type 校验，防止下载非图片文件
- [ ] 文件名清理防止路径遍历攻击
- [ ] 用户输入的 URL 经过基本校验（协议、格式）
