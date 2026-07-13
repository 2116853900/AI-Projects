# 爬虫高级功能增强 — 验证清单

## 反检测模块 (`src/anti_detect.py`)
- [x] `AntiDetect` 类存在且可独立实例化
- [x] `USER_AGENTS` 列表包含至少 20 个 UA 字符串（实测 34 个）
- [x] `get_random_ua()` 每次调用返回不同 UA
- [x] `random_headers()` 返回包含 Accept、Accept-Language、User-Agent 的字典（8 个键）
- [x] `random_delay(2.0, 8.0)` 在范围内随机 sleep

## 代理管理模块 (`src/proxy.py`)
- [x] `ProxyPool` 类存在且可独立实例化
- [x] `load_from_file()` 正确解析 `http://1.2.3.4:8080` 格式
- [x] `get_proxy()` 返回 `{"http": "...", "https": "..."}` 格式字典
- [x] `mark_failed()` 标记代理为失效并记录冷却时间
- [x] `available_count()` / `total_count()` 返回正确数量
- [x] `recover_expired()` 在冷却时间到期后恢复代理

## 限速降级模块 (`src/rate_limiter.py`)
- [x] `RateLimiter` 类存在且可独立实例化
- [x] `on_429()` 将并发数降至 1，延时倍率设为 2x
- [x] `on_403()` 记录事件并返回通知消息
- [x] `detect_captcha(html)` 能检测验证码特征（captcha/验证码/sec-cpt）
- [x] `should_recover()` 在 30 秒后返回 True
- [x] `get_current_delay_multiplier()` 正确返回当前倍率
- [x] `get_current_max_concurrency()` 正确返回当前最大并发数

## 任务状态管理模块 (`src/task_state.py`)
- [x] `TaskState` 类存在且可独立实例化
- [x] `save()` 将进度字典写入 `task_state.json`
- [x] `load()` 从 `task_state.json` 正确读取进度
- [x] `clear()` 删除 `task_state.json`
- [x] `is_resumable()` 在文件存在时返回 True，不存在返回 False
- [x] 状态数据包含所有必需字段（url, save_dir, current_page, completed_posts 等）

## 并发控制模块 (`src/concurrency.py`)
- [x] `ConcurrencyManager` 类存在且可独立实例化
- [x] `set_max_workers(3)` 创建大小为 3 的线程池
- [x] `submit(func, *args)` 正确提交任务并返回 Future
- [x] `shutdown()` 等待所有任务完成
- [x] `randomize_posts(posts)` 随机打乱帖子列表
- [x] 动态调整并发数不中断已有任务

## 配置模块更新 (`src/config.py`)
- [x] `USER_AGENTS` 包含至少 20 个 UA（实测 34 个）
- [x] 新增 `DEFAULT_DELAY_MIN`、`DEFAULT_DELAY_MAX`、`DEFAULT_MAX_WORKERS`
- [x] 新增 `PROXY_COOLDOWN_SECONDS`、`RATE_LIMIT_RECOVERY_SECONDS`、`MAX_PROXY_RETRIES`

## 爬虫控制器重构 (`src/crawler.py`)
- [x] `CrawlerTask` 接受 `start_page`、`end_page`、`max_workers`、`delay_range` 参数
- [x] 使用 `ConcurrencyManager` 线程池并行处理帖子
- [x] 使用 `AntiDetect` 执行请求前延时和 UA 轮换
- [x] 使用 `ProxyPool` 发起代理请求（如启用）
- [x] 使用 `RateLimiter` 检测响应状态码并触发降级
- [x] 使用 `TaskState` 保存/恢复进度
- [x] 帖子列表在提交前随机打乱
- [x] 断点恢复时跳过已处理帖子

## 下载器更新 (`src/downloader.py`)
- [x] `download_image()` 接受 `proxies` 参数
- [x] 代理失败时自动换代理重试（最多 2 次）
- [x] 429/403 响应触发相应降级逻辑

## GUI 界面更新 (`src/gui.py`)
- [x] 界面包含"高级设置"面板（并发数、延时范围、页码范围）
- [x] 界面包含代理设置区域（导入按钮、状态显示、启用复选框）
- [x] 界面包含任务状态显示和"清除任务记录"按钮
- [x] 所有新配置参数正确传递给 `CrawlerTask`
- [x] 布局合理，不遮挡原有控件

## 程序入口更新 (`main.py`)
- [x] 启动时检查可恢复任务并弹窗询问
- [x] 所有新模块正常导入

## 打包验证
- [x] `requirements.txt` 包含所有依赖
- [x] `build.bat` 打包脚本可执行
- [x] 生成的 exe 文件可正常运行（模块导入验证通过）