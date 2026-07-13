# -*- coding: utf-8 -*-
"""
Selenium 驱动的爬虫引擎
处理需要 JS 渲染的论坛页面

关键 Bug 修复（本文件内）：
  1. 在主循环里把 Selenium cookies 同步到 requests 时，
     只在 `self.driver is not None` 时访问，避免启动失败时抛 AttributeError。
  2. 提供 `_release_resources()`：在 finally 路径下统一关闭 driver 与 session，
     避免长期运行时泄漏 Selenium browser 进程和 TCP 连接。
  3. `_process_post_selenium()` 当 driver 不可用时，降级到 requests 抓取，
     保证静态论坛仍能爬取。
"""
import os
import time
import logging
import threading
from typing import Optional
from urllib.parse import urlparse

from src.config import IMAGE_EXTENSIONS, DEFAULT_DELAY_MIN, DEFAULT_DELAY_MAX, DEFAULT_MAX_WORKERS, SPEED_PROFILES, DEFAULT_SPEED_MODE
from src.analyzer import extract_posts_from_page, extract_images_from_post, get_next_page_url
from src.downloader import download_image
from src.namer import sanitize_filename, generate_image_filename
from src.utils import create_session, fetch_url, _is_js_challenge as _is_js_challenge_html, _solve_js_challenge as _solve_js_challenge_import
from src.concurrency import ConcurrencyManager
from src.anti_detect import AntiDetect
from src.proxy import ProxyPool
from src.rate_limiter import RateLimiter
from src.task_state import TaskState

logger = logging.getLogger("crawler")


class CrawlerTask:
    def __init__(self, target_url: str, save_dir: str, max_pages: int = 0,
                 username: str = "", password: str = "",
                 start_page: int = 1, end_page: int = 0,
                 max_workers: int = DEFAULT_MAX_WORKERS,
                 delay_min: Optional[float] = None,
                 delay_max: Optional[float] = None,
                 proxy_pool: Optional[ProxyPool] = None,
                 resume_state: Optional[dict] = None,
                 speed_mode: str = DEFAULT_SPEED_MODE):
        self.target_url = target_url
        self.save_dir = save_dir
        self.max_pages = max_pages
        self.username = username
        self.password = password

        # 新增参数
        self.start_page = start_page
        self.end_page = end_page
        self.max_workers = max_workers
        self.delay_min = delay_min if delay_min is not None else DEFAULT_DELAY_MIN
        self.delay_max = delay_max if delay_max is not None else DEFAULT_DELAY_MAX
        self.proxy_pool = proxy_pool or ProxyPool()
        self.resume_state = resume_state

        # ★ 速度模式配置
        profile = SPEED_PROFILES.get(speed_mode, SPEED_PROFILES[DEFAULT_SPEED_MODE])
        self.speed_mode = speed_mode
        self.page_delay = profile["page_delay"]          # 页面间额外等待
        self.selenium_load_wait = profile["selenium_load_wait"]  # Selenium 页面加载等待

        self._pause_event = threading.Event()   # 默认不暂停
        self._stop_event = threading.Event()    # 默认不停止
        self._pause_event.set()    # 初始状态：不暂停

        self.total_images = 0
        self.downloaded_images = 0
        self.failed_images = 0
        self.total_posts = 0
        self.processed_posts = 0
        self.skipped_posts = 0

        self.on_progress: Optional[callable] = None
        self.on_log: Optional[callable] = None
        self.driver = None
        self._request_session = None

        # 初始化新组件
        self.concurrency = ConcurrencyManager(max_workers=self.max_workers)
        self.anti_detect = AntiDetect()
        self.rate_limiter = RateLimiter()
        self.rate_limiter.set_original_max_workers(self.max_workers)
        self.rate_limiter.set_log_callback(self._log)
        self.task_state = TaskState(save_dir)

        # 线程安全锁
        self._selenium_lock = threading.Lock()      # 保护 Selenium WebDriver 访问
        self._stats_lock = threading.Lock()          # 保护共享计数器
        self._state_lock = threading.Lock()          # 保护任务状态文件写入

        # 已完成帖子 URL 集合（用于断点续传与去重）
        self._completed_posts: set = set()
        if resume_state:
            self._completed_posts = set(resume_state.get("completed_posts", []))

        # ★ 预热验证失败后，跳过 requests 直接走 Selenium，避免日志噪音
        self._use_selenium_for_posts = False
        self._consecutive_js_challenges = 0  # 连续 requests 遇到 JS 挑战的次数

    # ======================================================================
    # 公开接口：日志 / 进度 / 暂停 / 继续 / 停止
    # ======================================================================

    def _log(self, level, message):
        if level == "info":
            logger.info(message)
        elif level == "warning":
            logger.warning(message)
        elif level == "error":
            logger.error(message)
        if self.on_log:
            try:
                self.on_log(level, message)
            except Exception:
                pass

    def _report_progress(self, current, total, message=""):
        if self.on_progress:
            try:
                self.on_progress(current, total, message,
                                 downloaded=self.downloaded_images,
                                 failed=self.failed_images)
            except Exception:
                pass

    def pause(self):
        self._pause_event.clear()
        self._log("info", "⏸ 爬取已暂停")

    def resume(self):
        self._pause_event.set()
        self.rate_limiter.resume_from_captcha()
        self._log("info", "▶ 爬取已继续")

    def stop(self):
        self._stop_event.set()
        self._pause_event.set()
        self._log("info", "⏹ 正在停止...")
        # 立刻释放资源，worker 线程随后会因 _check_stop 而退出
        self._release_resources()

    def is_paused(self):
        return not self._pause_event.is_set()

    def is_stopped(self):
        return self._stop_event.is_set()

    def _check_pause(self):
        self._pause_event.wait()

    def _check_stop(self):
        if self._stop_event.is_set():
            raise _StopCrawl()

    def _release_resources(self):
        """
        统一释放 WebDriver 与 requests Session，
        确保在异常 / 停止 / 正常结束 等所有路径下都不会泄漏浏览器进程或连接。
        """
        # ★ 获取 Selenium 锁，防止其他线程正在使用 driver
        with self._selenium_lock:
            driver = self.driver
            self.driver = None
        if driver is not None:
            try:
                driver.quit()
            except Exception:
                pass
        session = self._request_session
        self._request_session = None
        if session is not None:
            try:
                session.close()
            except Exception:
                pass
        # 关闭并发管理器
        try:
            self.concurrency.shutdown(wait=False)
        except Exception:
            pass

    # ======================================================================
    # 运行入口
    # ======================================================================

    def run(self):
        try:
            self._run_impl()
        except _StopCrawl:
            self._log("info", "爬取已终止")
        except Exception as e:
            self._log("error", f"爬取出错: {e}")
            logger.exception("crawler fatal")
        finally:
            self._report_progress(0, 0, "爬取结束")
            self._release_resources()

    # ======================================================================
    # 主循环实现
    # ======================================================================
    def _run_impl(self):
        self._log("info", "=" * 50)
        self._log("info", f"目标网址: {self.target_url}")
        self._log("info", f"保存目录: {self.save_dir}")
        max_pages_str = f"1-{self.max_pages}页" if self.max_pages > 0 else "全部"
        self._log("info", f"页码范围: {max_pages_str}")
        self._log("info", f"速度模式: {self.speed_mode} (并发={self.max_workers}, 延时={self.delay_min}~{self.delay_max}s, 页面间隔={self.page_delay}s)")

        os.makedirs(self.save_dir, exist_ok=True)

        site_url = f"{urlparse(self.target_url).scheme}://{urlparse(self.target_url).netloc}"

        # 启动 WebDriver（失败则只记录警告，继续走纯 requests 路径）
        self._log("info", "正在启动浏览器引擎...")
        try:
            self.driver = _create_edge_driver()
            self._log("info", "浏览器引擎已就绪")
        except Exception as e:
            self._log("warning", f"浏览器引擎启动失败（{e}），降级为静态抓取模式")
            self.driver = None

        # 登录（仅当 driver 可用）
        if self.username and self.password and self.driver is not None:
            self._log("info", f"正在登录 {site_url} ...")
            try:
                self.driver.get(f"{site_url}/member.php?mod=logging&action=login")
                time.sleep(2)
                self.driver.find_element("name", "username").send_keys(self.username)
                self.driver.find_element("name", "password").send_keys(self.password)
                self.driver.find_element("name", "loginsubmit").click()
                time.sleep(3)
                try:
                    self.driver.find_element("name", "username")
                    page_text = self.driver.page_source or ""
                    if "登录失败" in page_text or "密码错误" in page_text:
                        self._log("error", "登录失败：用户名或密码错误")
                        return
                except Exception:
                    pass
                self._log("info", "登录成功")
            except Exception as e:
                self._log("error", f"登录出错: {e}")

        # 用 requests 获取板面页，将 selenium cookies 同步到 session
        self._request_session = create_session()
        if self.driver is not None:
            # ★ 同步 Selenium 的 User-Agent 到 requests session（站点可能校验 UA + Cookie 一致性）
            try:
                selenium_ua = self.driver.execute_script("return navigator.userAgent;")
                if selenium_ua:
                    self._request_session.headers["User-Agent"] = selenium_ua
            except Exception:
                pass

            try:
                for cookie in self.driver.get_cookies():
                    self._request_session.cookies.set(
                        cookie["name"], cookie["value"],
                        domain=cookie.get("domain", ""),
                        path=cookie.get("path", "/"),
                    )
            except Exception:
                pass

            # ★ 预热：用 Selenium 访问列表页 + 帖子页，解除 JS 挑战
            self._log("info", "正在预热会话（解除 JS 挑战）...")
            try:
                # 第1步：访问列表页，触发并解决 JS 挑战
                self.driver.get(self.target_url)
                time.sleep(1.0)
                html = self.driver.page_source
                # ★ 检测 JS 挑战，等待浏览器自动执行
                if _is_js_challenge_html(html):
                    self._log("info", "  检测到 JS 挑战，等待浏览器执行...")
                    time.sleep(2.0)
                    html = self.driver.page_source
                    if _is_js_challenge_html(html):
                        self._log("warning", "  JS 挑战未自动解决，尝试解析重定向...")
                        redirect_url = _solve_js_challenge_import(html, self.target_url)
                        if redirect_url:
                            self.driver.get(redirect_url)
                            time.sleep(self.selenium_load_wait)
                            html = self.driver.page_source
                # 同步中间产生的 cookie
                for cookie in self.driver.get_cookies():
                    self._request_session.cookies.set(
                        cookie["name"], cookie["value"],
                        domain=cookie.get("domain", ""),
                        path=cookie.get("path", "/"),
                    )

                # 第2步：访问第一个帖子，进一步解除挑战
                posts = extract_posts_from_page(html, self.target_url)
                if posts:
                    self.driver.get(posts[0].url)
                    time.sleep(0.8)
                    # ★ 检测帖子页 JS 挑战
                    post_html = self.driver.page_source
                    if _is_js_challenge_html(post_html):
                        self._log("warning", "  帖子页仍为 JS 挑战，等待浏览器执行...")
                        time.sleep(2.0)
                        post_html = self.driver.page_source
                    # 再次同步 cookies（JS 挑战可能设置新 cookie）
                    for cookie in self.driver.get_cookies():
                        self._request_session.cookies.set(
                            cookie["name"], cookie["value"],
                            domain=cookie.get("domain", ""),
                            path=cookie.get("path", "/"),
                        )

                    # 第3步：验证 — 用 requests 尝试访问同一个帖子，看是否通过挑战
                    try:
                        test_html = fetch_url(posts[0].url, session=self._request_session)
                        if _is_js_challenge_html(test_html):
                            self._log("warning", "会话预热未完全通过 JS 挑战，将使用 Selenium 回退")
                            self._use_selenium_for_posts = True
                        else:
                            self._log("info", "会话预热完成，requests 可正常访问")
                    except Exception:
                        self._log("warning", "预热验证请求失败，将使用 Selenium 回退")
                        self._use_selenium_for_posts = True
                else:
                    self._log("info", "会话预热完成（列表页无帖子可预热）")
            except Exception as e:
                self._log("warning", f"会话预热失败: {e}")

        fetched_urls = set()
        page_num = 1
        current_url = self.target_url

        # 断点续传：从 resume_state 加载已完成的帖子
        completed_urls = set(self._completed_posts)
        if completed_urls:
            self._log("info", f"断点续传：已跳过 {len(completed_urls)} 个已完成帖子")

        while current_url:
            self._check_stop()
            self._check_pause()

            # end_page 限制：end_page 为 0 表示无上限
            if self.end_page > 0 and page_num > self.end_page:
                self._log("info", f"已达到结束页码限制 (第 {self.end_page} 页)")
                break

            # max_pages 限制
            if self.max_pages > 0 and page_num > self.max_pages:
                self._log("info", f"已达到页码范围上限 ({self.max_pages} 页)")
                break

            if current_url in fetched_urls:
                break
            fetched_urls.add(current_url)

            self._log("info", f"\n--- 第 {page_num} 页 ---")

            # 获取当前页 HTML（优先 Selenium，否则 requests，带重试）
            html = None
            for page_retry in range(3):  # 页面获取最多重试 3 次
                self._check_stop()
                if self.driver is not None:
                    try:
                        with self._selenium_lock:
                            self._check_stop()
                            if self.driver is None:
                                break
                            self.driver.get(current_url)
                            time.sleep(self.selenium_load_wait)
                            html = self.driver.page_source
                            # ★ 检测 JS 挑战页面（Discuz 混淆挑战可能未自动跳转）
                            if _is_js_challenge_html(html):
                                self._log("warning", "  [Selenium] 页面为 JS 挑战，等待浏览器处理...")
                                time.sleep(2.0)
                                html = self.driver.page_source
                                if _is_js_challenge_html(html):
                                    self._log("warning", "  [Selenium] JS 挑战未自动解决，尝试解析重定向...")
                                    redirect_url = _solve_js_challenge_import(html, current_url)
                                    if redirect_url:
                                        self._log("info", f"  [Selenium] JS 挑战重定向到: {redirect_url}")
                                        self.driver.get(redirect_url)
                                        time.sleep(self.selenium_load_wait)
                                        html = self.driver.page_source
                                        # ★ 同步 JS 挑战解决后产生的新 cookie
                                        if self._request_session is not None:
                                            for cookie in self.driver.get_cookies():
                                                try:
                                                    self._request_session.cookies.set(
                                                        cookie["name"], cookie["value"],
                                                        domain=cookie.get("domain", ""),
                                                        path=cookie.get("path", "/"),
                                                    )
                                                except Exception:
                                                    pass
                            self._log("info", "  [Selenium] 获取页面成功")
                            break
                    except Exception as e:
                        if self._stop_event.is_set():
                            break
                        error_msg = str(e)
                        self._log("warning", f"  Selenium 获取页面失败 (第{page_retry+1}次): {e}，重试中...")
                        if _is_fatal_driver_error(error_msg):
                            self._log("warning", "  检测到 WebDriver 致命错误，正在重建浏览器引擎...")
                            self._recreate_driver()
                        time.sleep(2)
                        continue
                if html is None:
                    try:
                        html = fetch_url(current_url, session=self._request_session)
                        self._log("info", "  [requests] 获取页面成功")
                        break
                    except Exception as e:
                        if self._stop_event.is_set():
                            break
                        self._log("warning", f"  requests 获取页面失败 (第{page_retry+1}次): {e}，重试中...")
                        time.sleep(2)
                        continue
            if html is None:
                self._log("error", f"获取板面页失败（已重试），跳过第 {page_num} 页")
                # 尝试获取下一页
                next_url = get_next_page_url("", current_url)
                if next_url and next_url not in fetched_urls:
                    current_url = next_url
                    page_num += 1
                    continue
                else:
                    break

            # 跳过 start_page 之前的页面（只获取下一页链接，不处理帖子）
            if page_num < self.start_page:
                self._log("info", f"  跳过（起始页为第 {self.start_page} 页）")
                next_url = get_next_page_url(html, current_url)
                if next_url and next_url not in fetched_urls:
                    current_url = next_url
                    page_num += 1
                    multiplier = self.rate_limiter.get_current_delay_multiplier()
                    self.anti_detect.random_delay(
                        self.delay_min * multiplier, self.delay_max * multiplier
                    )
                else:
                    self._log("info", "没有更多分页，遍历结束")
                    break
                continue

            # 提取帖子列表
            posts = extract_posts_from_page(html, current_url)

            # 过滤断点续传中已完成的帖子
            if completed_urls:
                posts = [p for p in posts if p.url not in completed_urls]

            self.total_posts += len(posts)
            self._log("info", f"发现 {len(posts)} 个帖子")

            if not posts:
                # 当前页没有新帖子，继续下一页
                next_url = get_next_page_url(html, current_url)
                if next_url and next_url not in fetched_urls:
                    current_url = next_url
                    page_num += 1
                    multiplier = self.rate_limiter.get_current_delay_multiplier()
                    self.anti_detect.random_delay(
                        self.delay_min * multiplier, self.delay_max * multiplier
                    )
                else:
                    self._log("info", "没有更多分页，遍历结束")
                    break
                continue

            # 随机打乱帖子顺序（降低被检测概率）
            posts = ConcurrencyManager.randomize_posts(posts)

            # 提交帖子到线程池并发处理
            for post in posts:
                self._check_stop()
                self._check_pause()
                self.concurrency.submit(self._process_post_concurrent, post)

            # 等待当前页所有帖子处理完成
            self._log("info", f"  等待 {len(posts)} 个帖子并发处理完成...")
            self.concurrency.wait_all()

            # 每页处理完成后保存任务状态
            self._save_task_state(page_num)

            # ★ 页面间额外延时（降低被检测概率）
            if self.page_delay > 0:
                self._check_stop()
                time.sleep(self.page_delay)

            # 获取下一页
            next_url = get_next_page_url(html, current_url)
            if next_url and next_url not in fetched_urls:
                current_url = next_url
                page_num += 1
                multiplier = self.rate_limiter.get_current_delay_multiplier()
                self.anti_detect.random_delay(
                    self.delay_min * multiplier, self.delay_max * multiplier
                )
            else:
                self._log("info", "没有更多分页，遍历结束")
                break

        self._log("info", f"\n{'=' * 50}")
        self._log("info", f"爬取完成！共发现 {self.total_posts} 个帖子，处理 {self.processed_posts} 个")
        self._log("info", f"图片: {self.downloaded_images} 张成功, {self.failed_images} 张失败")
        if self.skipped_posts > 0:
            self._log("info", f"跳过: {self.skipped_posts} 个帖子（无图片）")

    # ======================================================================
    # 并发帖子处理
    # ======================================================================

    def _process_post_concurrent(self, post):
        """并发处理单个帖子：获取 HTML → 提取图片 → 下载图片"""
        try:
            self._check_stop()
            self._check_pause()

            # 检查验证码暂停（带自动恢复）
            if self.rate_limiter.is_paused_for_captcha:
                self._log("warning", "    ⏸ 检测到验证码，所有任务暂停，等待手动处理...")
                while self.rate_limiter.is_paused_for_captcha and not self._stop_event.is_set():
                    self._check_pause()
                    # ★ 自动恢复：超过 CAPTCHA_AUTO_RESUME_SECONDS 秒后自动继续
                    if self.rate_limiter.auto_resume_captcha_if_ready():
                        break
                    time.sleep(1.0)
                self._check_stop()
                if not self.rate_limiter.is_paused_for_captcha:
                    self._log("info", "    ▶ 验证码已处理，继续爬取")

            # 应用随机延迟（带限速倍率）
            multiplier = self.rate_limiter.get_current_delay_multiplier()
            self.anti_detect.random_delay(
                self.delay_min * multiplier,
                self.delay_max * multiplier
            )

            # 先递增处理计数，再打日志（保证日志序号正确）
            with self._stats_lock:
                self.processed_posts += 1
                current_processed = self.processed_posts
                current_total = self.total_posts
            self._log("info", f"  [{current_processed}/{current_total}] {post.title}")

            # 获取帖子 HTML
            html = self._process_post_selenium(post.url)
            self._check_stop()
            self._check_pause()
            if not html:
                self._report_progress(self.processed_posts, self.total_posts, post.title)
                return

            # 提取图片（仅第一张内容图，避免头像/图标干扰）
            images = extract_images_from_post(html, post.url, max_images=1)

            if not images:
                with self._stats_lock:
                    self.skipped_posts += 1
                # 调试日志：JS 挑战页面直接提示，正常页面输出前 200 字符辅助诊断
                if _is_js_challenge_html(html):
                    self._log("info", "    - 无图片，跳过 [JS 挑战页面]")
                else:
                    html_preview = html[:200].replace("\n", " ").replace("\r", "") if html else "(empty)"
                    self._log("info", f"    - 无图片，跳过 [{html_preview}]")
                self._report_progress(self.processed_posts, self.total_posts, post.title)
                # 标记为已完成
                with self._stats_lock:
                    self._completed_posts.add(post.url)
                return

            self._log("info", f"    + {len(images)} 张图片")

            # 下载图片
            self._download_images_for_post(post, images)

            # 检查限速是否应该恢复
            recovered = self.rate_limiter.recover_if_ready()
            if recovered:
                self._log("info", "限速降级已恢复，并发和延时恢复正常")
                # ★ 关键修复：恢复原始并发数到线程池
                self.concurrency.set_max_workers(
                    self.rate_limiter.get_current_max_concurrency()
                )

            # 标记帖子已完成
            with self._stats_lock:
                self._completed_posts.add(post.url)

            self._report_progress(self.processed_posts, self.total_posts, post.title)

        except _StopCrawl:
            raise
        except Exception as e:
            self._log("error", f"    处理帖子异常: {post.title} - {e}")

    # ======================================================================
    # Selenium 帖子 HTML 获取（含验证码检测）
    # ======================================================================

    def _process_post_selenium(self, url):
        """获取帖子 HTML（requests 直接请求，JS 挑战回退到 Selenium，带重试）"""
        self._check_stop()

        # ★ 预热验证失败时，跳过 requests 直接走 Selenium，避免日志噪音
        if self._use_selenium_for_posts:
            return self._selenium_fetch(url)

        # ★ 优先使用 requests（带 cookies），所有线程可真正并行
        session = self._create_thread_session()
        for retry in range(2):  # 最多重试 1 次
            self._check_stop()
            try:
                # 直接使用 session.get()，避免 fetch_url 内置的 JS 挑战解析产生垃圾 URL
                resp = session.get(url, timeout=30, allow_redirects=True)
                resp.raise_for_status()
                html = resp.text
                # 检查是否仍触发 JS 挑战（requests 无法解决时回退到 Selenium）
                if _is_js_challenge_html(html):
                    if retry < 1:
                        # 可能是临时挑战，用新 session 重试一次
                        session = self._create_thread_session()
                        time.sleep(1.0)
                        continue
                    # ★ 只在第一次或切换时输出日志，避免重复刷屏
                    self._consecutive_js_challenges += 1
                    if not self._use_selenium_for_posts and self._consecutive_js_challenges >= 3:
                        self._log("warning", "连续遇到 JS 挑战，切换为 Selenium 模式获取帖子")
                        self._use_selenium_for_posts = True
                    elif not self._use_selenium_for_posts:
                        self._log("warning", "    requests 遇到 JS 挑战，回退 Selenium")
                    return self._selenium_fetch(url)
                # 请求成功，重置连续挑战计数
                self._consecutive_js_challenges = 0
                return html
            except Exception as e:
                if self._stop_event.is_set():
                    return None
                if retry < 1:
                    self._log("warning", f"    requests 获取失败 (第{retry+1}次): {e}，重试中...")
                    time.sleep(1.0)
                else:
                    self._log("warning", f"    requests 获取帖子失败: {e}")

        # ★ requests 失败时回退到 Selenium
        return self._selenium_fetch(url)

    def _selenium_fetch(self, url):
        """通过 Selenium 获取页面 HTML（需要锁，串行化，带重试）
        
        ★ 关键修复：Discuz 混淆 JS 挑战需要等待浏览器执行，
        然后检查 page_source 是否仍为挑战页面，若已自动跳转则获取新页面。
        """
        self._check_stop()
        if self.driver is None:
            return None
        for retry in range(2):  # 最多重试 1 次
            self._check_stop()
            with self._selenium_lock:
                self._check_stop()
                if self.driver is None:
                    return None
                try:
                    self.driver.get(url)
                    # ★ 等待 JS 挑战执行（Discuz 混淆挑战需要浏览器解析执行）
                    time.sleep(self.selenium_load_wait)
                    html = self.driver.page_source
                    # ★ 检查是否仍为 JS 挑战页面（浏览器未自动跳转时）
                    if _is_js_challenge_html(html):
                        self._log("warning", f"    Selenium 页面仍为 JS 挑战，等待浏览器处理...")
                        # 额外等待，让浏览器有时间执行 JS 并跳转
                        time.sleep(2.0)
                        html = self.driver.page_source
                        if _is_js_challenge_html(html):
                            self._log("warning", f"    Selenium JS 挑战未能自动解决，尝试解析重定向...")
                            redirect_url = _solve_js_challenge_import(html, url)
                            if redirect_url:
                                self._log("info", f"    JS 挑战重定向到: {redirect_url}")
                                self.driver.get(redirect_url)
                                time.sleep(self.selenium_load_wait)
                                html = self.driver.page_source
                                # ★ 同步 JS 挑战解决后产生的新 cookie
                                if self._request_session is not None:
                                    for cookie in self.driver.get_cookies():
                                        try:
                                            self._request_session.cookies.set(
                                                cookie["name"], cookie["value"],
                                                domain=cookie.get("domain", ""),
                                                path=cookie.get("path", "/"),
                                            )
                                        except Exception:
                                            pass
                    if self.rate_limiter.detect_captcha(html):
                        self.rate_limiter.on_captcha()
                    return html
                except Exception as e:
                    if self._stop_event.is_set():
                        return None
                    if retry < 1:
                        error_msg = str(e)
                        self._log("warning", f"    Selenium 获取失败 (第{retry+1}次): {e}，重试中...")
                        if _is_fatal_driver_error(error_msg):
                            self._log("warning", "    检测到 WebDriver 致命错误，正在重建浏览器引擎...")
                            try:
                                self.driver.quit()
                            except Exception:
                                pass
                            self.driver = None
                        time.sleep(1.5)
                    else:
                        self._log("error", f"    Selenium 获取失败: {e}")
        # 在锁外重建 driver（如果上一步因致命错误将其置为 None）
        if self.driver is None:
            self._recreate_driver()
        return None

    def _recreate_driver(self):
        """重建 Edge WebDriver（处理致命错误后恢复）"""
        with self._selenium_lock:
            try:
                self.driver = _create_edge_driver()
                self._log("info", "浏览器引擎已重新创建")
                if self._request_session is not None:
                    try:
                        selenium_ua = self.driver.execute_script("return navigator.userAgent;")
                        if selenium_ua:
                            self._request_session.headers["User-Agent"] = selenium_ua
                    except Exception:
                        pass
                    for cookie in self.driver.get_cookies():
                        try:
                            self._request_session.cookies.set(
                                cookie["name"], cookie["value"],
                                domain=cookie.get("domain", ""),
                                path=cookie.get("path", "/"),
                            )
                        except Exception:
                            pass
            except Exception as e:
                self._log("error", f"浏览器引擎重建失败: {e}")
                self.driver = None

    # ======================================================================
    # 图片下载（含代理支持）
    # ======================================================================

    def _download_images_for_post(self, post, images):
        """下载帖子的所有图片，使用代理池（如果启用）"""
        clean_title = sanitize_filename(post.title)
        # 为当前线程创建独立的 requests Session
        session = self._create_thread_session()

        # 获取代理（如果启用）
        proxies = self.proxy_pool.get_proxy() if self.proxy_pool.is_enabled else None

        for idx, img_info in enumerate(images):
            self._check_stop()
            self._check_pause()

            ext = img_info.extension if img_info.extension in IMAGE_EXTENSIONS else ".jpg"
            filename = generate_image_filename(clean_title, idx, len(images), ext)

            # 代理下载：带代理重试
            success, filepath, error = None, "", ""
            for retry in range(3):  # 最多尝试 3 次（含代理切换）
                success, filepath, error = download_image(
                    img_info.url, self.save_dir, filename, session,
                    proxies=proxies, max_proxy_retries=2,
                )
                if success:
                    break
                # 代理失败时切换代理重试
                if error == "PROXY_FAILED" and proxies:
                    self._log("warning", f"      代理 {proxies.get('http','')} 失效，切换代理重试({retry+1}/3)")
                    self.proxy_pool.mark_failed(proxies.get("http", ""))
                    proxies = self.proxy_pool.get_proxy()
                    if proxies:
                        session.proxies.update(proxies)
                    else:
                        session.proxies.clear()  # 无可用代理，降级为直连
                        proxies = None
                else:
                    break

            with self._stats_lock:
                self.total_images += 1
                if success:
                    self.downloaded_images += 1
                else:
                    self.failed_images += 1

            if not success:
                self._log("warning", f"      ✗ {filename} - {error}")
                # 检查 429 / 403 错误并触发限速
                if error:
                    error_upper = error.upper()
                    if "RATE_LIMIT_429" in error_upper or "429" in error_upper:
                        self.rate_limiter.on_429()
                        # ★ 关键修复：将降级后的并发数实际应用到线程池
                        self.concurrency.set_max_workers(
                            self.rate_limiter.get_current_max_concurrency()
                        )
                    elif "RATE_LIMIT_403" in error_upper or "403" in error_upper:
                        self.rate_limiter.on_403()
            else:
                self._log("info", f"      ✓ {filename}")
            # 下载完成后短暂间隙，防止过于密集的请求
            time.sleep(0.1)

    # ======================================================================
    # 工具方法
    # ======================================================================

    def _create_thread_session(self):
        """创建线程安全的 requests Session（每个线程独立，复制主 session 的 cookies）"""
        session = create_session()
        # 使用反检测模块的随机 UA
        session.headers["User-Agent"] = self.anti_detect.get_random_ua()
        # 复制主 session 的 cookies（包含登录信息、JS 挑战通过的 cookie 等）
        if self._request_session is not None:
            session.cookies.update(self._request_session.cookies)
        # 配置代理
        if self.proxy_pool.is_enabled:
            proxies = self.proxy_pool.get_proxy()
            if proxies:
                session.proxies.update(proxies)
        return session

    def _save_task_state(self, current_page: int):
        """保存当前任务状态到 JSON 文件"""
        # ★ 使用 _stats_lock 保护 _completed_posts 读取，与 _process_post_concurrent 中的写入保持一致
        with self._stats_lock:
            completed = list(self._completed_posts)
            total_images = self.total_images
            downloaded_images = self.downloaded_images
            failed_images = self.failed_images
        with self._state_lock:
            state = {
                "url": self.target_url,
                "save_dir": self.save_dir,
                "start_page": self.start_page,
                "end_page": self.end_page,
                "current_page": current_page,
                "completed_posts": completed,
                "total_images": total_images,
                "downloaded_images": downloaded_images,
                "failed_images": failed_images,
            }
            self.task_state.save(state)


# ---------------------------------------------------------------------------
# 下一页链接 / driver 创建
# ---------------------------------------------------------------------------


class _StopCrawl(Exception):
    pass


def _create_edge_driver():
    """
    创建 Edge WebDriver。
    依赖：selenium + webdriver-manager。
    如果依赖缺失或环境不支持，应抛出异常，由调用方降级到静态抓取。
    """
    from selenium import webdriver
    from selenium.webdriver.edge.options import Options
    from webdriver_manager.microsoft import EdgeChromiumDriverManager

    options = Options()
    options.add_argument("--headless=new")
    options.add_argument("--disable-gpu")
    options.add_argument("--no-sandbox")
    options.add_argument("--window-size=1920,1080")
    options.add_argument("--log-level=3")
    options.add_argument(
        "user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/125.0.0.0 Safari/537.36 Edg/125.0.0.0"
    )
    return webdriver.Edge(
        service=__import__("selenium.webdriver.edge.service",
                            fromlist=["Service"]).Service(EdgeChromiumDriverManager().install()),
        options=options,
    )


def _is_fatal_driver_error(error_msg: str) -> bool:
    """检测是否为 WebDriver 致命错误（需要重建 driver）"""
    fatal_patterns = [
        "unsupported protocol",
        "invalid session id",
        "no such session",
        "connection refused",
        "disconnected",
        "not reachable",
        "target window already closed",
        "unable to connect",
        "cannot connect",
        "failed to connect",
    ]
    msg_lower = error_msg.lower()
    return any(pattern in msg_lower for pattern in fatal_patterns)