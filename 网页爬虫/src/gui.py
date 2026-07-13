# -*- coding: utf-8 -*-
"""
GUI 主界面 — 支持登录、页码范围、爬取控制
"""
import os
import re
import time
import queue
import threading
import tkinter as tk
from tkinter import ttk, filedialog, messagebox, scrolledtext

from src.utils import is_valid_url
from src.crawler import CrawlerTask
from src.task_state import TaskState
from src.proxy import ProxyPool
from src.rizhi import save_rizhi, load_last_rizhi
from src.config import DEFAULT_DELAY_MIN, DEFAULT_DELAY_MAX, DEFAULT_MAX_WORKERS, SPEED_PROFILES, DEFAULT_SPEED_MODE


def _safe_int(value, default=5):
    """安全地将值转换为 int，失败时返回默认值（防止 rizhi 恢复时崩溃）"""
    try:
        return int(value)
    except (ValueError, TypeError):
        return default


def _calculate_eta(completed, total, recent_speed_seconds):
    """基于最近 N 次下载的平均速度计算 ETA（秒）"""
    if completed >= total or total == 0:
        return 0
    remaining = total - completed
    if recent_speed_seconds <= 0:
        return 0
    return int(remaining * recent_speed_seconds)


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("网页爬虫 v3.2.2")
        self.geometry("1200x800")
        self.minsize(900, 600)

        # sv_ttk 主题
        import sv_ttk
        sv_ttk.set_theme("light")

        self.crawler_task: CrawlerTask = None
        self.crawl_thread: threading.Thread = None
        self._msg_queue = queue.Queue()

        self.proxy_pool = ProxyPool()
        self.task_state = TaskState()

        # 新属性
        self._failed_images = []  # 失败图片列表
        self._current_theme = "light"
        self._advanced_collapsed = True
        self._pwd_visible = False
        self._start_time = None

        self._build_ui()
        self._poll_queue()
        self.protocol("WM_DELETE_WINDOW", self._on_close)

    # ==================== UI ====================

    def _build_ui(self):
        # ---- 左侧导航栏 ----
        self._navbar = ttk.Frame(self, width=56)
        self._navbar.pack(side=tk.LEFT, fill=tk.Y)
        self._navbar.pack_propagate(False)
        self._create_navbar()

        # ---- 右侧主内容区 ----
        self._main_area = ttk.Frame(self)
        self._main_area.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)

        # ---- 验证码警告横幅 ----
        self._warning_banner = ttk.Label(
            self._main_area, text="⚠ 检测到验证码，已暂停，请手动处理",
            background="#FFF3CD", foreground="#856404",
            font=("Microsoft YaHei", 10, "bold"), anchor=tk.CENTER,
            padding=(8, 4))

        # ================================================================
        # Zone 1: _top_bar — 高频操作区
        # ================================================================
        self._top_bar = ttk.Frame(self._main_area, padding="8 4 8 4")
        self._top_bar.pack(fill=tk.X)

        # Row 1: URL
        row1 = ttk.Frame(self._top_bar)
        row1.pack(fill=tk.X, pady=(0, 2))
        ttk.Label(row1, text="目标网址:").pack(side=tk.LEFT, padx=(0, 5))
        self.url_var = tk.StringVar()
        self.url_entry = ttk.Entry(row1, textvariable=self.url_var, font=("Microsoft YaHei", 10))
        self.url_entry.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(0, 8))

        # Row 2: credentials + page range
        row2 = ttk.Frame(self._top_bar)
        row2.pack(fill=tk.X, pady=(0, 2))
        ttk.Label(row2, text="用户名:").pack(side=tk.LEFT, padx=(0, 3))
        self.user_var = tk.StringVar()
        ttk.Entry(row2, textvariable=self.user_var, width=14).pack(side=tk.LEFT, padx=(0, 8))
        ttk.Label(row2, text="密码:").pack(side=tk.LEFT, padx=(0, 3))
        self.pwd_var = tk.StringVar()
        self.pwd_entry = ttk.Entry(row2, textvariable=self.pwd_var, width=14, show="*")
        self.pwd_entry.pack(side=tk.LEFT, padx=(0, 2))
        self._pwd_toggle_btn = ttk.Button(row2, text="👁", width=3, command=self._toggle_password)
        self._pwd_toggle_btn.pack(side=tk.LEFT, padx=(0, 12))
        ttk.Label(row2, text="起始页:").pack(side=tk.LEFT, padx=(0, 3))
        self.start_page_var = tk.StringVar(value="1")
        ttk.Entry(row2, textvariable=self.start_page_var, width=5).pack(side=tk.LEFT, padx=(0, 8))
        ttk.Label(row2, text="终止页:").pack(side=tk.LEFT, padx=(0, 3))
        self.end_page_var = tk.StringVar(value="0")
        ttk.Entry(row2, textvariable=self.end_page_var, width=5).pack(side=tk.LEFT)

        # Row 3: save dir + buttons + status
        row3 = ttk.Frame(self._top_bar)
        row3.pack(fill=tk.X, pady=(0, 2))
        ttk.Label(row3, text="保存目录:").pack(side=tk.LEFT, padx=(0, 5))
        self.dir_var = tk.StringVar()
        ttk.Entry(row3, textvariable=self.dir_var).pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(0, 3))
        self._open_dir_btn = ttk.Button(row3, text="📂", width=3, command=self._open_dir)
        self._open_dir_btn.pack(side=tk.LEFT, padx=(0, 5))
        ttk.Button(row3, text="浏览...", command=self._browse, width=8).pack(side=tk.LEFT, padx=(0, 12))

        self.start_btn = ttk.Button(row3, text="▶ 开始爬取", command=self._start, width=12)
        self.start_btn.pack(side=tk.LEFT, padx=(0, 6))
        self.pause_btn = ttk.Button(row3, text="⏸ 暂停", command=self._pause, width=8, state=tk.DISABLED)
        self.pause_btn.pack(side=tk.LEFT, padx=(0, 6))
        self.stop_btn = ttk.Button(row3, text="⏹ 停止", command=self._stop, width=8, state=tk.DISABLED)
        self.stop_btn.pack(side=tk.LEFT)
        self.status_var = tk.StringVar(value="就绪")
        ttk.Label(row3, textvariable=self.status_var, foreground="gray").pack(side=tk.RIGHT, padx=(0, 8))
        self._theme_btn = ttk.Button(row3, text="🌙", width=3, command=self._toggle_theme)
        self._theme_btn.pack(side=tk.RIGHT)

        # ================================================================
        # Zone 2: _dashboard — 仪表盘
        # ================================================================
        self._dashboard = ttk.Frame(self._main_area, padding="8 2 8 4")
        self._dashboard.pack(fill=tk.X)
        # 预配置闪烁边框样式，避免每次创建 ttk.Style()
        ttk.Style().configure("Dashboard.TFrame", bordercolor="red", relief="solid")

        # 4 张统计卡片
        cards_frame = ttk.Frame(self._dashboard)
        cards_frame.pack(fill=tk.X, pady=(0, 4))
        cards_frame.columnconfigure(0, weight=1)
        cards_frame.columnconfigure(1, weight=1)
        cards_frame.columnconfigure(2, weight=1)
        cards_frame.columnconfigure(3, weight=1)

        self._stat_posts = self._make_stat_card(cards_frame, "已处理帖子", "0", 0)
        self._stat_images = self._make_stat_card(cards_frame, "已下载图片", "0", 1)
        self._stat_failed = self._make_stat_card(cards_frame, "失败数", "0", 2)
        self._stat_elapsed = self._make_stat_card(cards_frame, "运行耗时", "00:00", 3)

        # 进度条
        progress_frame = ttk.Frame(self._dashboard)
        progress_frame.pack(fill=tk.X)
        self.progress_var = tk.DoubleVar(value=0)
        ttk.Progressbar(progress_frame, variable=self.progress_var, mode="determinate", maximum=100).pack(
            fill=tk.X, pady=(0, 2))
        self.progress_text_var = tk.StringVar(value="")
        self._eta_text_var = tk.StringVar(value="")
        text_row = ttk.Frame(progress_frame)
        text_row.pack(fill=tk.X)
        ttk.Label(text_row, textvariable=self.progress_text_var, foreground="gray").pack(side=tk.LEFT)
        ttk.Label(text_row, textvariable=self._eta_text_var, foreground="#60CDFF").pack(side=tk.RIGHT)

        # ================================================================
        # Zone 3: _content_area — Notebook（Tab 切换）
        # ================================================================
        self._content_area = ttk.Frame(self._main_area, padding="8 0 8 0")
        self._content_area.pack(fill=tk.BOTH, expand=True)

        self._notebook = ttk.Notebook(self._content_area)
        self._notebook.pack(fill=tk.BOTH, expand=True)

        # Tab 1: 帖子列表
        tab_posts = ttk.Frame(self._notebook, padding="4")
        self._notebook.add(tab_posts, text="帖子列表")
        self.post_listbox = tk.Listbox(tab_posts, selectmode=tk.SINGLE, exportselection=False,
                                        font=("Microsoft YaHei", 10))
        self.post_listbox.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        scrollbar_posts = ttk.Scrollbar(tab_posts, orient=tk.VERTICAL, command=self.post_listbox.yview)
        scrollbar_posts.pack(side=tk.RIGHT, fill=tk.Y)
        self.post_listbox.configure(yscrollcommand=scrollbar_posts.set)
        ttk.Label(tab_posts, text="程序自动识别帖子并提取图片，智能过滤头像图标",
                  foreground="gray").pack(side=tk.BOTTOM, anchor=tk.W)

        # Tab 2: 实时日志
        tab_log = ttk.Frame(self._notebook, padding="2")
        self._notebook.add(tab_log, text="实时日志")
        self.log_text = scrolledtext.ScrolledText(
            tab_log, wrap=tk.WORD, state=tk.DISABLED, font=("Consolas", 9))
        self.log_text.pack(fill=tk.BOTH, expand=True)
        self.log_text.tag_configure("error", foreground="red")
        self.log_text.tag_configure("warning", foreground="orange")
        self.log_text.tag_configure("info", foreground="black")
        self.log_text.tag_configure("success", foreground="green")

        # Tab 3: 失败列表
        tab_failed = ttk.Frame(self._notebook, padding="2")
        self._notebook.add(tab_failed, text="失败列表")
        self._failed_text = scrolledtext.ScrolledText(
            tab_failed, wrap=tk.WORD, state=tk.DISABLED, font=("Consolas", 9))
        self._failed_text.pack(fill=tk.BOTH, expand=True)

        # ================================================================
        # Zone 4: _advanced_panel — 可折叠高级设置
        # ================================================================
        self._advanced_panel = ttk.Frame(self._main_area, padding="8 4 8 8")
        self._advanced_panel.pack(fill=tk.X)

        self._toggle_advanced_btn = ttk.Button(
            self._advanced_panel, text="▼ 展开高级设置",
            command=self._toggle_advanced, width=16)
        self._toggle_advanced_btn.pack(anchor=tk.W)

        # 高级设置容器（默认隐藏）
        self.advanced_frame = ttk.LabelFrame(self._advanced_panel, text="高级设置", padding="6")

        # 速度模式
        f_adv0 = ttk.Frame(self.advanced_frame)
        f_adv0.pack(fill=tk.X, pady=(0, 4))
        ttk.Label(f_adv0, text="速度模式:").pack(side=tk.LEFT, padx=(0, 5))
        self.speed_mode_var = tk.StringVar(value=f"{SPEED_PROFILES[DEFAULT_SPEED_MODE]['label']} ({DEFAULT_SPEED_MODE})")
        speed_options = [f"{v['label']} ({k})" for k, v in SPEED_PROFILES.items()]
        self.speed_combo = ttk.Combobox(f_adv0, textvariable=self.speed_mode_var,
                                         values=speed_options, state="readonly", width=20)
        self.speed_combo.pack(side=tk.LEFT)
        self.speed_combo.bind("<<ComboboxSelected>>", self._on_speed_mode_changed)

        # 并发数
        f_adv1 = ttk.Frame(self.advanced_frame)
        f_adv1.pack(fill=tk.X, pady=(0, 4))
        ttk.Label(f_adv1, text="并发数:").pack(side=tk.LEFT, padx=(0, 5))
        self.workers_var = tk.IntVar(value=DEFAULT_MAX_WORKERS)
        ttk.Spinbox(f_adv1, from_=1, to=20, textvariable=self.workers_var, width=5).pack(side=tk.LEFT)

        # 延时范围
        f_adv2 = ttk.Frame(self.advanced_frame)
        f_adv2.pack(fill=tk.X, pady=(0, 4))
        ttk.Label(f_adv2, text="延时范围:").pack(side=tk.LEFT, padx=(0, 5))
        self.delay_min_var = tk.StringVar(value=str(DEFAULT_DELAY_MIN))
        ttk.Entry(f_adv2, textvariable=self.delay_min_var, width=5).pack(side=tk.LEFT)
        ttk.Label(f_adv2, text="~").pack(side=tk.LEFT)
        self.delay_max_var = tk.StringVar(value=str(DEFAULT_DELAY_MAX))
        ttk.Entry(f_adv2, textvariable=self.delay_max_var, width=5).pack(side=tk.LEFT)
        ttk.Label(f_adv2, text="秒").pack(side=tk.LEFT, padx=(3, 0))

        # 代理文件
        f_adv3 = ttk.Frame(self.advanced_frame)
        f_adv3.pack(fill=tk.X, pady=(0, 4))
        ttk.Label(f_adv3, text="代理文件:").pack(side=tk.LEFT, padx=(0, 5))
        self.proxy_path_var = tk.StringVar()
        self.proxy_entry = ttk.Entry(f_adv3, textvariable=self.proxy_path_var, state="readonly")
        self.proxy_entry.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(0, 5))
        ttk.Button(f_adv3, text="导入代理列表", command=self._import_proxy, width=12).pack(side=tk.LEFT, padx=(0, 5))
        self.proxy_enabled_var = tk.BooleanVar(value=False)
        ttk.Checkbutton(f_adv3, text="启用代理", variable=self.proxy_enabled_var,
                        command=self._toggle_proxy).pack(side=tk.LEFT)

        # 代理状态
        f_adv4 = ttk.Frame(self.advanced_frame)
        f_adv4.pack(fill=tk.X, pady=(0, 4))
        ttk.Label(f_adv4, text="代理状态:").pack(side=tk.LEFT, padx=(0, 5))
        self.proxy_status_var = tk.StringVar(value="可用: 0 / 总计: 0")
        ttk.Label(f_adv4, textvariable=self.proxy_status_var, foreground="gray").pack(side=tk.LEFT)

        # 任务状态
        f_adv5 = ttk.Frame(self.advanced_frame)
        f_adv5.pack(fill=tk.X)
        ttk.Label(f_adv5, text="任务状态:").pack(side=tk.LEFT, padx=(0, 5))
        self.task_status_var = tk.StringVar(value="无记录")
        ttk.Label(f_adv5, textvariable=self.task_status_var, foreground="gray").pack(side=tk.LEFT)
        ttk.Button(f_adv5, text="清除任务记录", command=self._clear_task_state, width=12).pack(side=tk.RIGHT)

        # 启动时检查任务状态
        self._update_task_status()

        # 启动时恢复上次 rizhi 配置
        self._restore_from_rizhi()

    def _create_navbar(self):
        self._nav_buttons = []
        icons = [("📋", "任务", lambda: self._notebook.select(0)),
                 ("📁", "文件", self._open_dir),
                 ("⚙️", "设置", self._toggle_advanced),
                 ("📜", "历史", lambda: None),
                 ("❓", "帮助", lambda: None)]
        for i, (icon, tooltip, cmd) in enumerate(icons):
            btn = ttk.Button(self._navbar, text=icon, width=3, command=cmd)
            btn.pack(pady=(16 if i == 0 else 4, 0))
            self._nav_buttons.append(btn)

    def _make_stat_card(self, parent, label, initial_value, column):
        """创建一张统计卡片"""
        card = ttk.LabelFrame(parent, text=label, padding="6")
        card.grid(row=0, column=column, sticky="ew", padx=3)
        value_label = ttk.Label(card, text=initial_value,
                                 font=("Segoe UI Variable", 20, "bold"))
        value_label.pack()
        return value_label

    def _toggle_password(self):
        """切换密码显示/隐藏"""
        self._pwd_visible = not self._pwd_visible
        if self._pwd_visible:
            self.pwd_entry.configure(show="")
            self._pwd_toggle_btn.configure(text="👁‍🗨")
        else:
            self.pwd_entry.configure(show="*")
            self._pwd_toggle_btn.configure(text="👁")

    def _open_dir(self):
        """打开保存目录"""
        d = self.dir_var.get().strip()
        if d and os.path.isdir(d):
            os.startfile(d)
        elif d:
            messagebox.showwarning("提示", "目录不存在")
        else:
            messagebox.showwarning("提示", "请先选择保存目录")

    def _toggle_theme(self):
        """切换深色/浅色模式"""
        import sv_ttk
        if self._current_theme == "light":
            sv_ttk.set_theme("dark")
            self._current_theme = "dark"
            self._theme_btn.configure(text="☀️")
        else:
            sv_ttk.set_theme("light")
            self._current_theme = "light"
            self._theme_btn.configure(text="🌙")

    # ==================== 事件 ====================

    def _start(self):
        url = self.url_var.get().strip()
        if not url:
            messagebox.showwarning("提示", "请输入目标网址")
            return
        if not is_valid_url(url):
            messagebox.showwarning("提示", "请输入有效网址 (http:// 或 https://)")
            return

        save_dir = self.dir_var.get().strip()
        if not save_dir:
            messagebox.showwarning("提示", "请选择保存目录")
            return
        os.makedirs(save_dir, exist_ok=True)

        try:
            start_page = int(self.start_page_var.get().strip() or "1")
        except ValueError:
            start_page = 1
        try:
            end_page = int(self.end_page_var.get().strip() or "0")
        except ValueError:
            end_page = 0
        try:
            max_workers = int(self.workers_var.get())
        except (ValueError, tk.TclError):
            max_workers = DEFAULT_MAX_WORKERS
        try:
            delay_min = float(self.delay_min_var.get().strip() or str(DEFAULT_DELAY_MIN))
        except ValueError:
            delay_min = DEFAULT_DELAY_MIN
        try:
            delay_max = float(self.delay_max_var.get().strip() or str(DEFAULT_DELAY_MAX))
        except ValueError:
            delay_max = DEFAULT_DELAY_MAX

        if delay_min > delay_max:
            messagebox.showwarning("提示", f"延时范围无效：最小值 ({delay_min}) 不能大于最大值 ({delay_max})")
            return
        if delay_min < 0 or delay_max < 0:
            messagebox.showwarning("提示", "延时范围不能为负数")
            return

        username = self.user_var.get().strip()
        password = self.pwd_var.get().strip()

        # 检查可恢复的任务状态
        resume_state = getattr(self, '_resume_data', None)
        self.task_state.set_save_dir(save_dir)
        if resume_state is None and self.task_state.is_resumable():
            resume_state = self.task_state.load()

        self.post_listbox.delete(0, tk.END)
        self.progress_var.set(0)
        self.progress_text_var.set("")
        self._eta_text_var.set("")
        self._failed_images.clear()
        self._failed_text.configure(state=tk.NORMAL)
        self._failed_text.delete("1.0", tk.END)
        self._failed_text.configure(state=tk.DISABLED)
        self._stat_posts.configure(text="0")
        self._stat_images.configure(text="0")
        self._stat_failed.configure(text="0")
        self._stat_elapsed.configure(text="00:00")
        self._start_time = time.time()
        self._set_state(True)

        self.crawler_task = CrawlerTask(
            target_url=url, save_dir=save_dir, max_pages=0,
            username=username, password=password,
            start_page=start_page, end_page=end_page,
            max_workers=max_workers, delay_min=delay_min, delay_max=delay_max,
            proxy_pool=self.proxy_pool, resume_state=resume_state,
            speed_mode=self._get_speed_mode_key(),
        )
        self.crawler_task.on_log = self._on_log
        self.crawler_task.on_progress = self._on_progress

        # 提前捕获 GUI 值，避免 crawl 线程中跨线程访问 Tkinter StringVar
        self._crawl_config = {
            "url": url,
            "username": username,
            "save_dir": save_dir,
            "start_page": str(start_page),
            "end_page": str(end_page),
            "max_workers": max_workers,
            "delay_min": str(delay_min),
            "delay_max": str(delay_max),
            "speed_mode": self.speed_mode_var.get(),
        }

        self.crawl_thread = threading.Thread(target=self._run, daemon=True)
        self.crawl_thread.start()

    def _run(self):
        try:
            self.crawler_task.run()
            status = "stopped" if self.crawler_task.is_stopped() else "completed"
        except Exception as e:
            self._queue("log", ("error", f"异常: {e}"))
            status = "error"
        finally:
            # ★ 保存 rizhi 日志
            self._save_rizhi_on_end(status)
            self._queue("done", ())

    def _pause(self):
        if not self.crawler_task:
            return
        if self.crawler_task.is_paused():
            self.crawler_task.resume()
            self.pause_btn.configure(text="⏸ 暂停")
            self.status_var.set("正在爬取...")
        else:
            self.crawler_task.pause()
            self.pause_btn.configure(text="▶ 继续")
            self.status_var.set("已暂停")

    def _stop(self):
        if not self.crawler_task:
            return
        if messagebox.askyesno("确认", "确定要停止爬取吗？已下载的图片将保留。"):
            self.crawler_task.stop()
            self.pause_btn.configure(state=tk.DISABLED)
            self.stop_btn.configure(state=tk.DISABLED)
            self.status_var.set("正在停止...")

    def _browse(self):
        d = filedialog.askdirectory(title="选择保存目录", initialdir=self.dir_var.get() or os.path.expanduser("~"))
        if d:
            self.dir_var.set(d)

    def _on_log(self, level, message):
        self._queue("log", (level, message))

    def _on_progress(self, current, total, message, downloaded=0, failed=0):
        self._queue("progress", (current, total, message, downloaded, failed))

    # ==================== 高级设置事件 ====================

    def _toggle_advanced(self):
        self._advanced_collapsed = not self._advanced_collapsed
        if self._advanced_collapsed:
            self.advanced_frame.pack_forget()
            self._toggle_advanced_btn.configure(text="▼ 展开高级设置")
        else:
            self.advanced_frame.pack(fill=tk.X, pady=(4, 0), before=self._toggle_advanced_btn)
            self._toggle_advanced_btn.configure(text="▲ 收起高级设置")

    def _get_speed_mode_key(self):
        """从速度模式显示字符串中提取模式 key"""
        val = self.speed_mode_var.get()
        # 格式: "标签 (key)"
        m = re.search(r'\((\w+)\)$', val)
        if m:
            return m.group(1)
        return DEFAULT_SPEED_MODE

    def _on_speed_mode_changed(self, event=None):
        """速度模式切换时自动更新并发数和延时范围"""
        key = self._get_speed_mode_key()
        profile = SPEED_PROFILES.get(key)
        if profile:
            self.workers_var.set(profile["workers"])
            self.delay_min_var.set(str(profile["delay_min"]))
            self.delay_max_var.set(str(profile["delay_max"]))

    def _import_proxy(self):
        filepath = filedialog.askopenfilename(
            title="导入代理列表",
            filetypes=[("文本文件", "*.txt"), ("所有文件", "*.*")],
        )
        if not filepath:
            return
        count = self.proxy_pool.load_from_file(filepath)
        self.proxy_path_var.set(filepath)
        self._update_proxy_status()
        messagebox.showinfo("导入完成", f"成功导入 {count} 个代理")

    def _toggle_proxy(self):
        self.proxy_pool.is_enabled = self.proxy_enabled_var.get()

    def _clear_task_state(self):
        save_dir = self.dir_var.get().strip()
        if save_dir:
            self.task_state.set_save_dir(save_dir)
        self.task_state.clear()
        self._update_task_status()
        messagebox.showinfo("提示", "任务记录已清除")

    def _save_rizhi_on_end(self, status):
        """任务结束后保存 rizhi 日志"""
        ct = self.crawler_task
        if ct is None:
            return
        cfg = self._crawl_config if hasattr(self, '_crawl_config') else {}
        data = {
            "url": cfg.get("url", ""),
            "username": cfg.get("username", ""),
            "save_dir": cfg.get("save_dir", ""),
            "start_page": cfg.get("start_page", ""),
            "end_page": cfg.get("end_page", ""),
            "max_workers": cfg.get("max_workers", 0),
            "delay_min": cfg.get("delay_min", ""),
            "delay_max": cfg.get("delay_max", ""),
            "speed_mode": cfg.get("speed_mode", ""),
            "processed_posts": ct.processed_posts,
            "total_images": ct.total_images,
            "downloaded_images": ct.downloaded_images,
            "failed_images": ct.failed_images,
            "status": status,
        }
        save_rizhi(data)

    def _restore_from_rizhi(self):
        """启动时恢复上次 rizhi 配置"""
        last = load_last_rizhi()
        if last is None:
            return
        # 恢复表单字段
        if last.get("url"):
            self.url_var.set(last["url"])
        if last.get("username"):
            self.user_var.set(last["username"])
        if last.get("save_dir"):
            self.dir_var.set(last["save_dir"])
        if last.get("start_page"):
            self.start_page_var.set(last["start_page"])
        if last.get("end_page"):
            self.end_page_var.set(last["end_page"])
        if last.get("max_workers"):
            self.workers_var.set(_safe_int(last["max_workers"]))
        if last.get("delay_min"):
            self.delay_min_var.set(last["delay_min"])
        if last.get("delay_max"):
            self.delay_max_var.set(last["delay_max"])
        if last.get("speed_mode"):
            self.speed_mode_var.set(last["speed_mode"])

    def _update_proxy_status(self):
        available = self.proxy_pool.available_count()
        total = self.proxy_pool.total_count()
        self.proxy_status_var.set(f"可用: {available} / 总计: {total}")

    def _update_task_status(self):
        save_dir = self.dir_var.get().strip()
        if save_dir:
            self.task_state.set_save_dir(save_dir)
        if self.task_state.is_resumable():
            self.task_status_var.set("可恢复")
        else:
            self.task_status_var.set("无记录")

    # ==================== 消息队列 ====================

    def _queue(self, tp, data):
        self._msg_queue.put((tp, data))

    def _poll_queue(self):
        try:
            while True:
                tp, data = self._msg_queue.get_nowait()
                self._handle(tp, data)
        except queue.Empty:
            pass
        finally:
            self.after(100, self._poll_queue)

    def _handle(self, tp, data):
        if tp == "log":
            level, msg = data
            self._add_post(msg)
            self._write_log(level, msg)

            # 检测验证码
            if "验证码" in msg or "captcha" in msg.lower():
                self._show_captcha_warning()

            # 检测下载失败
            if "下载失败" in msg:
                # 尝试提取 URL
                url_match = re.search(r'(https?://[^\s]+)', msg)
                if url_match:
                    failed_url = url_match.group(1)
                else:
                    failed_url = msg
                self._failed_images.append(failed_url)
                self._update_failed_text()
                # ★ 不在此更新 _stat_failed，进度回调中的 failed 值更准确

        elif tp == "progress":
            c, t, msg, downloaded, failed = data
            if t > 0:
                self.progress_var.set(min(int(c / t * 100), 100))
                self.progress_text_var.set(f"{c}/{t} ({min(int(c/t*100),100)}%) - {msg}")
                self._stat_posts.configure(text=str(c))
                self._stat_images.configure(text=str(downloaded))
                self._stat_failed.configure(text=str(failed))
                # ETA 计算
                if self._start_time:
                    elapsed = time.time() - self._start_time
                    if c > 0 and elapsed > 0:
                        speed = elapsed / c
                        eta = _calculate_eta(c, t, speed)
                        if eta > 0:
                            m, s = divmod(eta, 60)
                            self._eta_text_var.set(f"ETA: {m:02d}:{s:02d}")
                        elif c >= t:
                            self._eta_text_var.set("已完成")
            else:
                self.progress_var.set(0)
                self.progress_text_var.set("")

            # 更新耗时
            if self._start_time:
                elapsed = int(time.time() - self._start_time)
                m, s = divmod(elapsed, 60)
                self._stat_elapsed.configure(text=f"{m:02d}:{s:02d}")

        elif tp == "done":
            self._set_state(False)
            self.status_var.set("就绪")
            self._write_log("info", "爬取任务结束")

    def _show_captcha_warning(self):
        """显示验证码警告横幅 + 仪表盘红色边框闪烁"""
        if self._warning_banner.winfo_ismapped():
            return  # 已经显示，避免重复 pack
        self._warning_banner.pack(fill=tk.X, before=self._top_bar)
        self.after(60000, lambda: self._warning_banner.pack_forget())
        # 仪表盘红色边框闪烁 3 次
        self._flash_dashboard_border(3)

    def _flash_dashboard_border(self, count):
        """仪表盘红色边框闪烁"""
        if count <= 0:
            return
        # 设置红色边框
        self._dashboard.configure(style="Dashboard.TFrame")
        # 150ms 后恢复
        self.after(150, lambda: self._reset_dashboard_border(count - 1))

    def _reset_dashboard_border(self, count):
        """恢复仪表盘边框"""
        self._dashboard.configure(style="TFrame")
        if count > 0:
            self.after(150, lambda: self._flash_dashboard_border(count))

    def _update_failed_text(self):
        """更新失败列表 Tab"""
        self._failed_text.configure(state=tk.NORMAL)
        self._failed_text.delete("1.0", tk.END)
        for item in self._failed_images:
            self._failed_text.insert(tk.END, f"{item}\n")
        self._failed_text.configure(state=tk.DISABLED)

    def _add_post(self, msg):
        m = re.search(r'\[\d+/\d+\]\s+(.+)$', msg)
        if m:
            title = m.group(1).strip()
            existing = self.post_listbox.get(0, tk.END)
            if title not in existing:
                self.post_listbox.insert(tk.END, title)
                self.post_listbox.see(tk.END)
                # ★ 不在此更新 _stat_posts，进度回调中的 processed_posts 更准确（不受同标题去重影响）

    def _write_log(self, level, msg):
        self.log_text.configure(state=tk.NORMAL)
        self.log_text.insert(tk.END, f"[{time.strftime('%H:%M:%S')}] {msg}\n", level)
        self.log_text.see(tk.END)
        self.log_text.configure(state=tk.DISABLED)

    def _set_state(self, crawling):
        if crawling:
            self.start_btn.configure(state=tk.DISABLED)
            self.pause_btn.configure(state=tk.NORMAL, text="⏸ 暂停")
            self.stop_btn.configure(state=tk.NORMAL)
            self.status_var.set("正在爬取...")
        else:
            self.start_btn.configure(state=tk.NORMAL)
            self.pause_btn.configure(state=tk.DISABLED, text="⏸ 暂停")
            self.stop_btn.configure(state=tk.DISABLED)
            self.status_var.set("就绪")

    def _on_close(self):
        if self.crawler_task and not self.crawler_task.is_stopped():
            if messagebox.askyesno("确认", "爬取正在进行中，确定退出吗？"):
                self.crawler_task.stop()
                self._save_rizhi_on_end("stopped")
                self.destroy()
        else:
            self.destroy()