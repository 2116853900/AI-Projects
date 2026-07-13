# 爬虫高级功能增强 — 任务列表

> 任务按依赖顺序排列。标记为 [P] 的任务可并行执行。

---

## 阶段一：独立模块（可并行）

- [x] **Task 1: 反检测模块** (`src/anti_detect.py`)
  - [x] 实现 `AntiDetect` 类，封装 UA 轮换、请求头伪装、随机延时
  - [x] 扩展 `config.py` 中 `USER_AGENTS` 到 20+ 个（覆盖 Chrome/Firefox/Edge/Safari/Opera 各版本）
  - [x] 实现 `random_headers()` 方法：随机组合 Accept、Accept-Language、Referer 等头部
  - [x] 实现 `random_delay(min_s, max_s)` 方法：在用户设定范围内随机延时
  - [x] 实现 `get_random_ua()` 方法：从 UA 池随机选取
  - **依赖**: 无（仅依赖 config.py）

- [x] **[P] Task 2: 代理管理模块** (`src/proxy.py`)
  - [x] 实现 `ProxyPool` 类，管理代理池的增删查改
  - [x] 实现 `load_from_file(filepath)` 方法：从 txt 解析 `协议://IP:端口` 格式
  - [x] 实现 `get_proxy()` 方法：随机返回可用代理字典（`{"http": "...", "https": "..."}`）
  - [x] 实现 `mark_failed(proxy)` 方法：标记代理失效，记录冷却时间（5 分钟）
  - [x] 实现 `available_count()` / `total_count()` 方法：获取可用/总数
  - [x] 实现 `recover_expired()` 方法：恢复冷却到期的代理
  - **依赖**: 无

- [x] **[P] Task 3: 限速降级模块** (`src/rate_limiter.py`)
  - [x] 实现 `RateLimiter` 类，管理限速状态和降级策略
  - [x] 实现 `on_429()` 方法：触发 429 降级（并发→1，延时→2x，30s 恢复计时）
  - [x] 实现 `on_403(proxy)` 方法：触发 403 处理（暂停代理，通知）
  - [x] 实现 `detect_captcha(html)` 静态方法：检测响应是否含验证码
  - [x] 实现 `on_captcha()` 方法：触发验证码暂停（暂停所有任务，通知用户）
  - [x] 实现 `should_recover()` 方法：检查 429 降级是否到恢复时间
  - [x] 实现 `get_current_delay_multiplier()` 方法：返回当前延时倍率
  - [x] 实现 `get_current_max_concurrency()` 方法：返回当前最大并发数
  - **依赖**: 无

- [x] **[P] Task 4: 任务状态管理模块** (`src/task_state.py`)
  - [x] 实现 `TaskState` 类，管理爬取进度的保存与恢复
  - [x] 实现 `save(state_dict)` 方法：将进度写入 `task_state.json`
  - [x] 实现 `load()` 方法：从 `task_state.json` 读取进度，文件不存在返回 None
  - [x] 实现 `clear()` 方法：删除 `task_state.json`
  - [x] 实现 `is_resumable()` 方法：检查是否存在可恢复的任务
  - [x] 状态数据包含：`url`, `save_dir`, `max_pages`, `start_page`, `end_page`, `current_page`, `completed_posts`, `total_images`, `downloaded_images`, `failed_images`
  - **依赖**: 无

- [x] **[P] Task 5: 并发控制模块** (`src/concurrency.py`)
  - [x] 实现 `ConcurrencyManager` 类，封装线程池和任务调度
  - [x] 实现 `set_max_workers(n)` 方法：创建/替换 ThreadPoolExecutor
  - [x] 实现 `submit(func, *args)` 方法：提交任务到线程池
  - [x] 实现 `shutdown()` 方法：等待所有任务完成后关闭线程池
  - [x] 实现 `randomize_posts(posts)` 静态方法：随机打乱帖子列表
  - [x] 实现动态调整：不停止当前任务即可修改并发数
  - **依赖**: 无

---

## 阶段二：基础设施更新

- [x] **Task 6: 更新配置模块** (`src/config.py`)
  - [x] 扩展 `USER_AGENTS` 到 20+ 个（覆盖 Chrome 120-130, Firefox 120-130, Edge, Safari, Opera）
  - [x] 新增 `DEFAULT_DELAY_MIN = 2.0` 和 `DEFAULT_DELAY_MAX = 8.0`（默认延时范围）
  - [x] 新增 `DEFAULT_MAX_WORKERS = 3`（默认并发数）
  - [x] 新增 `PROXY_COOLDOWN_SECONDS = 300`（代理冷却时间 5 分钟）
  - [x] 新增 `RATE_LIMIT_RECOVERY_SECONDS = 30`（429 降级恢复时间）
  - [x] 新增 `MAX_PROXY_RETRIES = 2`（代理重试次数）
  - **依赖**: 无

---

## 阶段三：核心引擎重构

- [x] **Task 7: 重构爬虫控制器** (`src/crawler.py`)
  - [x] 集成 `ConcurrencyManager`：将帖子处理改为线程池提交
  - [x] 集成 `AntiDetect`：每次请求前执行随机延时和 UA 轮换
  - [x] 集成 `ProxyPool`：发起请求时使用代理（如已启用）
  - [x] 集成 `RateLimiter`：在请求响应后检查状态码，触发降级
  - [x] 集成 `TaskState`：每完成一个帖子保存进度
  - [x] 添加 `start_page` 和 `end_page` 参数，支持页码范围
  - [x] 实现帖子随机排序（`ConcurrencyManager.randomize_posts`）
  - [x] 实现断点恢复逻辑：加载 `TaskState`，跳过已完成的帖子
  - **依赖**: Task 1, Task 2, Task 3, Task 4, Task 5, Task 6

- [x] **Task 8: 更新下载器模块** (`src/downloader.py`)
  - [x] 支持代理参数：`download_image` 接受 `proxies` 参数
  - [x] 代理失败时换代理重试（最多 2 次）
  - [x] 集成 `RateLimiter` 的 429/403 检测
  - **依赖**: Task 2, Task 3

---

## 阶段四：GUI 更新

- [x] **Task 9: 更新 GUI 界面** (`src/gui.py`)
  - [x] 新增"高级设置"折叠面板（使用 ttk.LabelFrame）：
    - 并发数：Spinbox，范围 1-20，默认 3
    - 延时范围：两个 Entry（最小/最大），默认 2.0/8.0
    - 起始页/终止页：两个 Entry，默认 1/0
  - [x] 新增代理设置面板：
    - 代理文件路径显示 + "导入代理列表"按钮
    - 代理状态标签（可用/失效数量）
    - 启用/禁用代理复选框
  - [x] 新增任务状态区域：
    - 显示是否有可恢复任务
    - "清除任务记录"按钮
  - [x] 调整布局：将原"页码上限"扩展为"起始页/终止页"
  - [x] 将新配置参数传递给 `CrawlerTask`
  - **依赖**: Task 7

---

## 阶段五：入口与打包

- [x] **Task 10: 更新程序入口** (`main.py`)
  - [x] 在启动时检查 `TaskState.is_resumable()`，弹窗询问是否恢复
  - [x] 确保所有新模块可正常导入
  - **依赖**: Task 9

- [x] **Task 11: 更新打包配置**
  - [x] 更新 `requirements.txt`：无需新增依赖（所有新模块使用标准库 + 已有依赖）
  - [x] 更新 `build.bat`：确保新模块被包含在打包中
  - [x] 验证打包后 exe 可正常运行
  - **依赖**: Task 10

---

## 任务依赖关系

```
Task 1 (anti_detect.py) [P]
Task 2 (proxy.py)       [P]
Task 3 (rate_limiter.py)[P]  ──→ Task 7 (重构 crawler.py)
Task 4 (task_state.py)  [P]  ──→ Task 7
Task 5 (concurrency.py) [P]  ──→ Task 7
Task 6 (config.py)           ──→ Task 7
                                    │
Task 2,3 ──→ Task 8 (downloader.py) ──→ Task 7 (间接)
                                    │
                               Task 7 ──→ Task 9 (GUI)
                                            │
                                      Task 9 ──→ Task 10 (main.py)
                                                      │
                                                Task 10 ──→ Task 11 (打包)
```

[P] = 可并行执行