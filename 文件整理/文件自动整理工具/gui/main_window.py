"""
文件自动整理工具 - 主窗口 GUI

基于 tkinter 构建，采用现代暗色主题设计。
提供文件夹选择、参数配置、进度显示、日志查看、恢复功能。
"""

import os
import sys
import json
import threading
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
from pathlib import Path
from datetime import datetime

from core.organizer import (
    FileOrganizer, OperationMode, DuplicateStrategy, RecoveryManager
)
from gui.worker import OrganizerWorker


# ── 暗色主题色彩系统 ────────────────────────────────────────────
class Theme:
    """暗色主题色彩定义"""
    BG_DARK = "#1a1a2e"         # 最深背景
    BG_PANEL = "#16213e"        # 面板背景
    BG_CARD = "#0f3460"         # 卡片/输入框背景
    BG_INPUT = "#1c2541"        # 输入框背景
    BG_HOVER = "#1a3a6b"        # 悬停色
    BG_SELECT = "#533483"       # 选中色

    TEXT_PRIMARY = "#e8e8e8"    # 主文字
    TEXT_SECONDARY = "#a0a0b8"  # 次要文字
    TEXT_MUTED = "#6c6c8a"      # 更淡的文字
    TEXT_LOG_INFO = "#4ecca3"   # 日志信息色
    TEXT_LOG_WARN = "#f0a500"   # 日志警告色
    TEXT_LOG_ERROR = "#e23e57"  # 日志错误色

    ACCENT = "#e94560"          # 主强调色（红色系）
    ACCENT_SECONDARY = "#0f9b8e"  # 辅助强调色（青绿） - 开始按钮
    ACCENT_WARNING = "#f0a500"  # 警告色
    ACCENT_INFO = "#4ecca3"     # 信息色

    BORDER = "#2a2a4a"          # 边框色
    PROGRESS_BG = "#1c2541"     # 进度条背景
    PROGRESS_FILL = "#e94560"   # 进度条填充

    SCROLL_BG = "#1a1a2e"
    SCROLL_FG = "#3a3a5e"


theme = Theme()


def apply_theme(root: tk.Tk):
    """应用暗色主题到根窗口和 ttk 样式"""
    style = ttk.Style(root)

    # 尝试使用 clam 主题作为基础
    available = style.theme_names()
    if 'clam' in available:
        style.theme_use('clam')

    # 全局默认样式
    style.configure('.',
        background=theme.BG_PANEL,
        foreground=theme.TEXT_PRIMARY,
        fieldbackground=theme.BG_INPUT,
        borderwidth=0,
        relief='flat',
        font=('Microsoft YaHei UI', 9),
    )

    # 框架
    style.configure('Card.TFrame',
        background=theme.BG_CARD,
        relief='flat',
    )
    style.configure('Dark.TFrame',
        background=theme.BG_DARK,
    )
    style.configure('Panel.TFrame',
        background=theme.BG_PANEL,
    )

    # 标签
    style.configure('Title.TLabel',
        background=theme.BG_DARK,
        foreground=theme.TEXT_PRIMARY,
        font=('Microsoft YaHei UI', 20, 'bold'),
    )
    style.configure('Subtitle.TLabel',
        background=theme.BG_DARK,
        foreground=theme.TEXT_MUTED,
        font=('Microsoft YaHei UI', 10),
    )
    style.configure('Section.TLabel',
        background=theme.BG_PANEL,
        foreground=theme.ACCENT,
        font=('Microsoft YaHei UI', 11, 'bold'),
    )
    style.configure('Card.TLabel',
        background=theme.BG_CARD,
        foreground=theme.TEXT_PRIMARY,
        font=('Microsoft YaHei UI', 9),
    )
    style.configure('Small.TLabel',
        background=theme.BG_PANEL,
        foreground=theme.TEXT_MUTED,
        font=('Microsoft YaHei UI', 8),
    )
    style.configure('Status.TLabel',
        background=theme.BG_DARK,
        foreground=theme.ACCENT_INFO,
        font=('Microsoft YaHei UI', 9),
    )
    style.configure('LogInfo.TLabel',
        background=theme.BG_DARK,
        foreground=theme.TEXT_LOG_INFO,
        font=('Consolas', 9),
    )
    style.configure('LogWarn.TLabel',
        background=theme.BG_DARK,
        foreground=theme.TEXT_LOG_WARN,
        font=('Consolas', 9),
    )
    style.configure('LogError.TLabel',
        background=theme.BG_DARK,
        foreground=theme.TEXT_LOG_ERROR,
        font=('Consolas', 9),
    )

    # 按钮
    style.configure('Accent.TButton',
        background=theme.ACCENT_SECONDARY,
        foreground='white',
        borderwidth=0,
        focuscolor='none',
        font=('Microsoft YaHei UI', 11, 'bold'),
    )
    style.map('Accent.TButton',
        background=[('active', '#0d8a7e'), ('!disabled', theme.ACCENT_SECONDARY)],
    )

    style.configure('Danger.TButton',
        background=theme.ACCENT,
        foreground='white',
        borderwidth=0,
        focuscolor='none',
        font=('Microsoft YaHei UI', 9),
    )
    style.map('Danger.TButton',
        background=[('active', '#d1344e')],
    )

    style.configure('Outline.TButton',
        background=theme.BG_CARD,
        foreground=theme.TEXT_PRIMARY,
        borderwidth=0,
        focuscolor='none',
        font=('Microsoft YaHei UI', 9),
    )
    style.map('Outline.TButton',
        background=[('active', theme.BG_HOVER)],
    )

    # 输入框
    style.configure('Dark.TEntry',
        fieldbackground=theme.BG_INPUT,
        foreground=theme.TEXT_PRIMARY,
        insertcolor=theme.TEXT_PRIMARY,
        borderwidth=0,
        relief='flat',
    )

    # 标签页
    style.configure('TNotebook',
        background=theme.BG_PANEL,
        borderwidth=0,
    )
    style.configure('TNotebook.Tab',
        background=theme.BG_CARD,
        foreground=theme.TEXT_SECONDARY,
        padding=[20, 8],
        font=('Microsoft YaHei UI', 9),
        borderwidth=0,
    )
    style.map('TNotebook.Tab',
        background=[('selected', theme.BG_SELECT)],
        foreground=[('selected', theme.TEXT_PRIMARY)],
    )

    # 组合框
    style.configure('TCombobox',
        fieldbackground=theme.BG_INPUT,
        foreground=theme.TEXT_PRIMARY,
        background=theme.BG_INPUT,
        arrowcolor=theme.TEXT_PRIMARY,
    )

    # 滚动条
    style.configure('Vertical.TScrollbar',
        background=theme.SCROLL_FG,
        troughcolor=theme.SCROLL_BG,
        borderwidth=0,
        arrowcolor=theme.TEXT_MUTED,
    )

    # 进度条
    style.configure('Accent.Horizontal.TProgressbar',
        background=theme.PROGRESS_FILL,
        troughcolor=theme.PROGRESS_BG,
        borderwidth=0,
        thickness=8,
    )

    # 水平分隔线
    style.configure('Separator.TSeparator',
        background=theme.BORDER,
    )

    # 复选框
    style.configure('Card.TCheckbutton',
        background=theme.BG_CARD,
        foreground=theme.TEXT_PRIMARY,
    )
    style.map('Card.TCheckbutton',
        background=[('active', theme.BG_CARD)],
    )

    # 应用根窗口背景
    root.configure(bg=theme.BG_DARK)


class FileOrganizerApp:
    """文件整理器主应用"""

    def __init__(self):
        self.root = tk.Tk()
        self.root.title("文件自动整理工具")
        self.root.geometry("960x760")
        self.root.minsize(800, 660)

        # 设置应用图标（如果有）
        self._set_app_icon()

        apply_theme(self.root)

        self.worker = OrganizerWorker(self.root)
        self._setup_callbacks()

        self._build_ui()

        # 处理窗口关闭
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)

    def _set_app_icon(self):
        """设置应用图标"""
        try:
            # 尝试从打包路径加载
            if getattr(sys, 'frozen', False):
                base = sys._MEIPASS
            else:
                base = os.path.dirname(os.path.dirname(__file__))
            ico_path = os.path.join(base, 'icon.ico')
            if os.path.exists(ico_path):
                self.root.iconbitmap(ico_path)
        except Exception:
            pass

    def _setup_callbacks(self):
        """设置工作器回调"""
        self.worker.on_progress = self._on_progress
        self.worker.on_log = self._on_log
        self.worker.on_finished = self._on_finished
        self.worker.on_error = self._on_error

    # ── UI 构建 ──────────────────────────────────────────

    def _build_ui(self):
        """构建完整界面"""
        # 主容器
        self.main_frame = tk.Frame(self.root, bg=theme.BG_DARK)
        self.main_frame.pack(fill=tk.BOTH, expand=True, padx=0, pady=0)

        # 顶部标题栏
        self._build_header()

        # 中部内容区（带滚动）
        content_canvas = tk.Canvas(
            self.main_frame,
            bg=theme.BG_PANEL,
            highlightthickness=0,
        )
        content_scrollbar = ttk.Scrollbar(
            self.main_frame,
            orient=tk.VERTICAL,
            command=content_canvas.yview,
        )
        self.content_frame = tk.Frame(content_canvas, bg=theme.BG_PANEL)

        self.content_frame.bind(
            "<Configure>",
            lambda e: content_canvas.configure(scrollregion=content_canvas.bbox("all"))
        )

        content_canvas.create_window((0, 0), window=self.content_frame, anchor="nw")
        content_canvas.configure(yscrollcommand=content_scrollbar.set)

        content_canvas.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        content_scrollbar.pack(side=tk.RIGHT, fill=tk.Y)

        # 绑定鼠标滚轮到canvas和内容区域（仅当鼠标在可滚动区域内时生效）
        def _on_mousewheel(event):
            content_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
        content_canvas.bind("<MouseWheel>", _on_mousewheel)
        self.content_frame.bind("<MouseWheel>", _on_mousewheel)

        # 输入区
        self._build_input_section()

        # 设置区
        self._build_settings_section()

        # 控制区
        self._build_control_section()

        # 底部状态区
        self._build_status_section()

    def _build_header(self):
        """构建顶部标题栏"""
        header = tk.Frame(self.main_frame, bg=theme.BG_DARK, height=70)
        header.pack(fill=tk.X, padx=0, pady=0)
        header.pack_propagate(False)

        # 装饰线
        accent_line = tk.Frame(header, bg=theme.ACCENT, height=3)
        accent_line.pack(fill=tk.X, side=tk.TOP)

        inner = tk.Frame(header, bg=theme.BG_DARK)
        inner.pack(fill=tk.BOTH, expand=True, padx=24, pady=(10, 0))

        title = ttk.Label(
            inner, text="📁 文件自动整理工具",
            style='Title.TLabel',
        )
        title.pack(side=tk.LEFT)

        subtitle = ttk.Label(
            inner, text="智能分类 · 相似性聚类 · 安全操作",
            style='Subtitle.TLabel',
        )
        subtitle.pack(side=tk.LEFT, padx=(12, 0), pady=(6, 0))

    def _build_input_section(self):
        """构建文件夹选择区"""
        section = tk.Frame(self.content_frame, bg=theme.BG_PANEL)
        section.pack(fill=tk.X, padx=20, pady=(15, 5))

        # 标题
        ttk.Label(section, text="文件夹选择", style='Section.TLabel').pack(
            anchor=tk.W, pady=(0, 10)
        )

        # 卡片容器
        card = tk.Frame(section, bg=theme.BG_CARD)
        card.pack(fill=tk.X, ipady=10)

        # 源文件夹
        src_frame = tk.Frame(card, bg=theme.BG_CARD)
        src_frame.pack(fill=tk.X, padx=15, pady=(12, 5))

        ttk.Label(src_frame, text="源文件夹", style='Card.TLabel', width=10).pack(
            side=tk.LEFT
        )
        self.src_var = tk.StringVar()
        self.src_entry = tk.Entry(
            src_frame,
            textvariable=self.src_var,
            bg=theme.BG_INPUT,
            fg=theme.TEXT_PRIMARY,
            insertbackground=theme.TEXT_PRIMARY,
            relief=tk.FLAT,
            font=('Microsoft YaHei UI', 9),
            bd=0,
        )
        self.src_entry.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(8, 8), ipady=4)
        ttk.Button(
            src_frame, text="浏览...", style='Outline.TButton',
            command=self._browse_source,
        ).pack(side=tk.RIGHT)

        # 目标文件夹
        dst_frame = tk.Frame(card, bg=theme.BG_CARD)
        dst_frame.pack(fill=tk.X, padx=15, pady=(5, 12))

        ttk.Label(dst_frame, text="目标文件夹", style='Card.TLabel', width=10).pack(
            side=tk.LEFT
        )
        self.dst_var = tk.StringVar()
        self.dst_entry = tk.Entry(
            dst_frame,
            textvariable=self.dst_var,
            bg=theme.BG_INPUT,
            fg=theme.TEXT_PRIMARY,
            insertbackground=theme.TEXT_PRIMARY,
            relief=tk.FLAT,
            font=('Microsoft YaHei UI', 9),
            bd=0,
        )
        self.dst_entry.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(8, 8), ipady=4)
        ttk.Button(
            dst_frame, text="浏览...", style='Outline.TButton',
            command=self._browse_target,
        ).pack(side=tk.RIGHT)

    def _build_settings_section(self):
        """构建设置面板"""
        section = tk.Frame(self.content_frame, bg=theme.BG_PANEL)
        section.pack(fill=tk.X, padx=20, pady=(10, 5))

        ttk.Label(section, text="整理设置", style='Section.TLabel').pack(
            anchor=tk.W, pady=(0, 10)
        )

        card = tk.Frame(section, bg=theme.BG_CARD)
        card.pack(fill=tk.X, ipady=5)

        # 使用网格布局
        grid = tk.Frame(card, bg=theme.BG_CARD)
        grid.pack(fill=tk.X, padx=15, pady=10)

        row = 0

        # --- 是否递归 ---
        self.recursive_var = tk.BooleanVar(value=True)
        cb = ttk.Checkbutton(
            grid, text="递归扫描子文件夹",
            variable=self.recursive_var,
            style='Card.TCheckbutton',
        )
        cb.grid(row=row, column=0, columnspan=4, sticky=tk.W, pady=(0, 8))
        row += 1

        # --- 时间聚类阈值 ---
        ttk.Label(
            grid, text="时间聚类阈值（小时）",
            style='Card.TLabel',
        ).grid(row=row, column=0, sticky=tk.W, pady=4)

        self.time_threshold_var = tk.StringVar(value="1.0")
        time_spin = tk.Spinbox(
            grid,
            textvariable=self.time_threshold_var,
            from_=0.1, to=168.0, increment=0.5,
            format="%.1f",
            bg=theme.BG_INPUT,
            fg=theme.TEXT_PRIMARY,
            relief=tk.FLAT,
            font=('Microsoft YaHei UI', 9),
            width=8,
            bd=0,
            highlightthickness=0,
        )
        time_spin.grid(row=row, column=1, sticky=tk.W, padx=(10, 0), pady=4)

        ttk.Label(
            grid, text="（相邻文件间隔小于此值即归为同一组）",
            style='Small.TLabel',
        ).grid(row=row, column=2, columnspan=2, sticky=tk.W, padx=(10, 0))
        row += 1

        # --- 分隔线 ---
        sep = ttk.Separator(grid, orient=tk.HORIZONTAL)
        sep.grid(row=row, column=0, columnspan=4, sticky=tk.EW, pady=8)
        row += 1

        # --- 内容相似度 ---
        self.similarity_enabled_var = tk.BooleanVar(value=False)
        cb_sim = ttk.Checkbutton(
            grid, text="启用内容相似度分析（基于 dHash 感知哈希）",
            variable=self.similarity_enabled_var,
            style='Card.TCheckbutton',
            command=self._toggle_similarity_options,
        )
        cb_sim.grid(row=row, column=0, columnspan=4, sticky=tk.W, pady=(0, 4))
        row += 1

        # 相似度阈值滑动条
        sim_thresh_frame = tk.Frame(grid, bg=theme.BG_CARD)
        sim_thresh_frame.grid(row=row, column=0, columnspan=4, sticky=tk.W, pady=2)

        ttk.Label(
            sim_thresh_frame, text="dHash 汉明距离阈值",
            style='Card.TLabel',
        ).pack(side=tk.LEFT, padx=(0, 8))

        self.similarity_threshold_var = tk.IntVar(value=10)

        self.sim_slider = tk.Scale(
            sim_thresh_frame,
            from_=0, to=64,
            orient=tk.HORIZONTAL,
            variable=self.similarity_threshold_var,
            bg=theme.BG_CARD,
            fg=theme.TEXT_PRIMARY,
            troughcolor=theme.PROGRESS_BG,
            highlightbackground=theme.BG_CARD,
            activebackground=theme.ACCENT,
            length=180,
            relief=tk.FLAT,
            bd=0,
            font=('Microsoft YaHei UI', 8),
        )
        self.sim_slider.pack(side=tk.LEFT)

        self.sim_value_label = ttk.Label(
            sim_thresh_frame, text="10",
            style='Card.TLabel',
        )
        self.sim_value_label.pack(side=tk.LEFT, padx=(8, 0))

        ttk.Label(
            sim_thresh_frame,
            text="（越小越严格，0=完全相同）",
            style='Small.TLabel',
        ).pack(side=tk.LEFT, padx=(10, 0))

        # 初始化时禁用内容相似度选项
        self.sim_slider.configure(state=tk.DISABLED)
        row += 1

        # --- 分隔线 ---
        sep2 = ttk.Separator(grid, orient=tk.HORIZONTAL)
        sep2.grid(row=row, column=0, columnspan=4, sticky=tk.EW, pady=8)
        row += 1

        # --- 图片视频合集父文件夹 ---
        self.media_parent_var = tk.BooleanVar(value=True)
        cb_mp = ttk.Checkbutton(
            grid,
            text=f'图片/视频合集使用统一父文件夹 "图片视频合集"',
            variable=self.media_parent_var,
            style='Card.TCheckbutton',
        )
        cb_mp.grid(row=row, column=0, columnspan=4, sticky=tk.W, pady=(0, 4))
        row += 1

        # --- 操作模式 ---
        ttk.Label(
            grid, text="操作模式",
            style='Card.TLabel',
        ).grid(row=row, column=0, sticky=tk.W, pady=4)

        self.mode_var = tk.StringVar(value="simulate")
        mode_frame = tk.Frame(grid, bg=theme.BG_CARD)
        mode_frame.grid(row=row, column=1, columnspan=3, sticky=tk.W, pady=4)

        modes = [
            ("模拟模式（仅预览）", "simulate"),
            ("复制模式（保留原文件）", "copy"),
            ("移动模式（删除原文件）", "move"),
        ]
        for text, val in modes:
            rb = tk.Radiobutton(
                mode_frame,
                text=text,
                variable=self.mode_var,
                value=val,
                bg=theme.BG_CARD,
                fg=theme.TEXT_PRIMARY,
                selectcolor=theme.BG_SELECT,
                activebackground=theme.BG_CARD,
                activeforeground=theme.TEXT_PRIMARY,
                font=('Microsoft YaHei UI', 9),
                relief=tk.FLAT,
            )
            rb.pack(side=tk.LEFT, padx=(0, 15))
        row += 1

        # --- 重复文件策略 ---
        ttk.Label(
            grid, text="重复文件处理",
            style='Card.TLabel',
        ).grid(row=row, column=0, sticky=tk.W, pady=4)

        self.dup_strategy_var = tk.StringVar(value="move_dup")
        dup_frame = tk.Frame(grid, bg=theme.BG_CARD)
        dup_frame.grid(row=row, column=1, columnspan=3, sticky=tk.W, pady=4)

        dup_options = [
            ('移至"重复文件"文件夹', "move_dup"),
            ("保留原处并记录", "keep_log"),
        ]
        for text, val in dup_options:
            rb = tk.Radiobutton(
                dup_frame,
                text=text,
                variable=self.dup_strategy_var,
                value=val,
                bg=theme.BG_CARD,
                fg=theme.TEXT_PRIMARY,
                selectcolor=theme.BG_SELECT,
                activebackground=theme.BG_CARD,
                activeforeground=theme.TEXT_PRIMARY,
                font=('Microsoft YaHei UI', 9),
                relief=tk.FLAT,
            )
            rb.pack(side=tk.LEFT, padx=(0, 15))
        row += 1

        # 绑定滑块更新
        self.similarity_threshold_var.trace_add('write', self._on_slider_change)

    def _build_control_section(self):
        """构建操作控制区"""
        section = tk.Frame(self.content_frame, bg=theme.BG_PANEL)
        section.pack(fill=tk.X, padx=20, pady=(10, 5))

        # 按钮行
        btn_frame = tk.Frame(section, bg=theme.BG_PANEL)
        btn_frame.pack(fill=tk.X)

        # 开始按钮 - 大尺寸
        self.start_btn = ttk.Button(
            btn_frame,
            text="▶  开始整理",
            style='Accent.TButton',
            command=self._start_organize,
        )
        self.start_btn.pack(side=tk.LEFT, ipadx=20, ipady=4)

        # 暂停/恢复按钮
        self.pause_btn = ttk.Button(
            btn_frame,
            text="⏸ 暂停",
            style='Outline.TButton',
            command=self._toggle_pause,
            state=tk.DISABLED,
        )
        self.pause_btn.pack(side=tk.LEFT, padx=(8, 0), ipadx=10)

        # 取消按钮
        self.cancel_btn = ttk.Button(
            btn_frame,
            text="✕ 取消",
            style='Danger.TButton',
            command=self._cancel_organize,
            state=tk.DISABLED,
        )
        self.cancel_btn.pack(side=tk.LEFT, padx=(8, 0), ipadx=10)

        # 恢复按钮
        self.recover_btn = ttk.Button(
            btn_frame,
            text="↩ 恢复上次整理",
            style='Outline.TButton',
            command=self._recover_last,
        )
        self.recover_btn.pack(side=tk.RIGHT, ipadx=10)

        # 进度区域
        progress_frame = tk.Frame(section, bg=theme.BG_PANEL)
        progress_frame.pack(fill=tk.X, pady=(12, 0))

        self.progress_var = tk.DoubleVar(value=0)
        self.progress_bar = ttk.Progressbar(
            progress_frame,
            variable=self.progress_var,
            style='Accent.Horizontal.TProgressbar',
            length=100,
            mode='determinate',
        )
        self.progress_bar.pack(fill=tk.X)

        self.progress_label = ttk.Label(
            progress_frame,
            text="就绪",
            style='Small.TLabel',
        )
        self.progress_label.pack(anchor=tk.W, pady=(4, 0))

        self.file_label = ttk.Label(
            progress_frame,
            text="",
            style='Small.TLabel',
        )
        self.file_label.pack(anchor=tk.W)

    def _build_status_section(self):
        """构建底部日志和状态区"""
        section = tk.Frame(self.content_frame, bg=theme.BG_PANEL)
        section.pack(fill=tk.BOTH, expand=True, padx=20, pady=(10, 15))

        # 日志标题行
        log_header = tk.Frame(section, bg=theme.BG_PANEL)
        log_header.pack(fill=tk.X)

        ttk.Label(log_header, text="操作日志", style='Section.TLabel').pack(
            side=tk.LEFT
        )
        ttk.Button(
            log_header, text="清空日志", style='Outline.TButton',
            command=self._clear_log,
        ).pack(side=tk.RIGHT)

        # 日志文本框
        log_frame = tk.Frame(section, bg=theme.BG_DARK)
        log_frame.pack(fill=tk.BOTH, expand=True, pady=(8, 0))

        self.log_text = tk.Text(
            log_frame,
            bg=theme.BG_DARK,
            fg=theme.TEXT_PRIMARY,
            insertbackground=theme.TEXT_PRIMARY,
            relief=tk.FLAT,
            font=('Consolas', 9),
            wrap=tk.WORD,
            state=tk.DISABLED,
            bd=0,
            padx=10,
            pady=8,
            highlightthickness=0,
        )
        self.log_text.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)

        log_scroll = ttk.Scrollbar(
            log_frame,
            orient=tk.VERTICAL,
            command=self.log_text.yview,
        )
        log_scroll.pack(side=tk.RIGHT, fill=tk.Y)
        self.log_text.configure(yscrollcommand=log_scroll.set)

        # 配置日志文本标签（用于颜色）
        self.log_text.tag_configure("info", foreground=theme.TEXT_LOG_INFO)
        self.log_text.tag_configure("warn", foreground=theme.TEXT_LOG_WARN)
        self.log_text.tag_configure("error", foreground=theme.TEXT_LOG_ERROR)
        self.log_text.tag_configure("default", foreground=theme.TEXT_PRIMARY)

        # 底部状态栏
        status_frame = tk.Frame(self.main_frame, bg=theme.BG_DARK, height=28)
        status_frame.pack(fill=tk.X, side=tk.BOTTOM)
        status_frame.pack_propagate(False)

        self.status_label = ttk.Label(
            status_frame,
            text="● 就绪",
            style='Status.TLabel',
        )
        self.status_label.pack(side=tk.LEFT, padx=15)

    # ── 事件处理 ─────────────────────────────────────────

    def _toggle_similarity_options(self):
        """切换内容相似度选项的启用/禁用状态"""
        if self.similarity_enabled_var.get():
            self.sim_slider.configure(state=tk.NORMAL)
        else:
            self.sim_slider.configure(state=tk.DISABLED)

    def _on_slider_change(self, *args):
        """滑块值变化时更新标签"""
        val = self.similarity_threshold_var.get()
        self.sim_value_label.configure(text=str(val))

    def _browse_source(self):
        """浏览源文件夹"""
        path = filedialog.askdirectory(title="选择源文件夹")
        if path:
            self.src_var.set(path)

    def _browse_target(self):
        """浏览目标文件夹"""
        path = filedialog.askdirectory(title="选择目标文件夹")
        if path:
            self.dst_var.set(path)

    def _validate_inputs(self) -> bool:
        """验证用户输入"""
        if not self.src_var.get().strip():
            messagebox.showwarning("输入错误", "请选择源文件夹。")
            return False
        if not self.dst_var.get().strip():
            messagebox.showwarning("输入错误", "请选择目标文件夹。")
            return False
        if not os.path.isdir(self.src_var.get()):
            messagebox.showwarning("路径错误", f"源文件夹不存在或无法访问:\n{self.src_var.get()}")
            return False

        try:
            th = float(self.time_threshold_var.get())
            if th <= 0:
                raise ValueError
        except ValueError:
            messagebox.showwarning("输入错误", "时间阈值必须是一个正数。")
            return False

        if os.path.normcase(self.src_var.get().strip()) == os.path.normcase(self.dst_var.get().strip()):
            result = messagebox.askyesno(
                "确认操作",
                "源文件夹和目标文件夹相同。如果您选择'移动模式'，可能会出现问题。\n\n"
                "是否继续？"
            )
            if not result:
                return False

        # 移动模式确认
        if self.mode_var.get() == OperationMode.MOVE:
            result = messagebox.askyesno(
                "⚠ 移动模式确认",
                "移动模式将从源位置删除文件！\n\n"
                "程序会生成恢复映射文件（JSON格式），"
                "可在整理完成后使用'恢复上次整理'按钮还原。\n\n"
                "确定要继续吗？"
            )
            if not result:
                return False

        return True

    def _start_organize(self):
        """开始整理"""
        if not self._validate_inputs():
            return

        # 设置 UI 状态
        self._set_ui_state(running=True)

        # 清空日志
        self._clear_log()

        self._append_log("=== 开始文件整理 ===\n", "default")

        # 启动工作线程
        self.worker.start(
            source_dir=self.src_var.get().strip(),
            target_dir=self.dst_var.get().strip(),
            recursive=self.recursive_var.get(),
            time_threshold_hours=float(self.time_threshold_var.get()),
            enable_content_similarity=self.similarity_enabled_var.get(),
            similarity_threshold=self.similarity_threshold_var.get(),
            use_media_parent_folder=self.media_parent_var.get(),
            operation_mode=self.mode_var.get(),
            duplicate_strategy=self.dup_strategy_var.get(),
        )

    def _toggle_pause(self):
        """切换暂停/恢复"""
        if self.worker.is_paused:
            self.worker.resume()
            self.pause_btn.configure(text="⏸ 暂停")
            self.status_label.configure(text="● 运行中")
            self._append_log("恢复执行", "warn")
        else:
            self.worker.pause()
            self.pause_btn.configure(text="▶ 继续")
            self.status_label.configure(text="⏸ 已暂停")
            self._append_log("暂停中...", "warn")

    def _cancel_organize(self):
        """取消整理"""
        result = messagebox.askyesno(
            "确认取消",
            "确定要取消当前操作吗？\n\n"
            "已完成的文件操作不会被回滚。"
        )
        if result:
            self.worker.cancel()
            self._append_log("用户取消了操作", "warn")
            self._set_ui_state(running=False)

    def _recover_last(self):
        """恢复上次整理"""
        target_dir = self.dst_var.get().strip()
        if not target_dir:
            messagebox.showwarning("恢复失败", "请先选择目标文件夹。")
            return

        recovery = RecoveryManager()
        map_path = recovery.find_latest_map(target_dir)

        if not map_path:
            messagebox.showinfo(
                "未找到映射文件",
                f"在目标文件夹中没有找到映射文件（整理映射_*.json）。"
            )
            return

        map_name = os.path.basename(map_path)
        result = messagebox.askyesno(
            "确认恢复",
            f"将根据以下映射文件恢复文件位置:\n\n{map_name}\n\n"
            f"文件将被移回原始位置。确定要继续吗？"
        )

        if not result:
            return

        self._clear_log()
        self._append_log(f"开始恢复: {map_name}", "default")
        self._set_ui_state(running=True)

        def _do_recover():
            success, recovered, failed, errors = recovery.recover(map_path)
            self.root.after(0, lambda: self._on_recover_done(success, recovered, failed, errors))

        threading.Thread(target=_do_recover, daemon=True).start()

    def _on_recover_done(self, success: bool, recovered: int, failed: int, errors: list):
        """恢复完成回调"""
        self._set_ui_state(running=False)
        if success:
            self._append_log(f"恢复完成: {recovered} 个文件恢复成功", "info")
            messagebox.showinfo("恢复完成", f"成功恢复 {recovered} 个文件。")
        else:
            self._append_log(f"恢复完成，但有 {failed} 个文件失败", "error")
            for e in errors[:10]:
                self._append_log(f"  {e}", "error")
            if len(errors) > 10:
                self._append_log(f"  ... 还有 {len(errors) - 10} 个错误", "error")

    def _set_ui_state(self, running: bool):
        """设置UI控件的启用/禁用状态"""
        state = tk.DISABLED if running else tk.NORMAL
        self.start_btn.configure(state=state)
        self.recover_btn.configure(state=state)
        self.src_entry.configure(state='disabled' if running else 'normal')
        self.dst_entry.configure(state='disabled' if running else 'normal')

        if running:
            self.cancel_btn.configure(state=tk.NORMAL)
            self.pause_btn.configure(state=tk.NORMAL)
            self.status_label.configure(text="● 运行中")
        else:
            self.cancel_btn.configure(state=tk.DISABLED)
            self.pause_btn.configure(state=tk.DISABLED)
            self.pause_btn.configure(text="⏸ 暂停")
            self.status_label.configure(text="● 就绪")
            self.progress_var.set(0)
            self.progress_label.configure(text="就绪")
            self.file_label.configure(text="")

    # ── 回调处理 ─────────────────────────────────────────

    def _on_progress(self, current: int, total: int, description: str):
        """进度回调（来自工作线程，需调度到主线程）"""
        def _update():
            if total > 0:
                pct = (current / total) * 100
                self.progress_var.set(pct)
            self.progress_label.configure(
                text=f"进度: {current}/{total}" if total > 0 else description
            )
            if description:
                self.file_label.configure(text=description)
        self.root.after(0, _update)

    def _on_log(self, message: str, level: str):
        """日志回调"""
        self.root.after(0, lambda: self._append_log(message, level))

    def _on_finished(self, success: bool):
        """完成回调"""
        def _done():
            self._set_ui_state(running=False)

            log_path, map_path = self.worker.get_log_paths()

            if success:
                self.status_label.configure(text="✔ 整理完成")
                self._append_log("", "default")
                self._append_log("=== 整理完成 ===", "info")
                if log_path:
                    self._append_log(f"日志文件: {log_path}", "info")
                if map_path:
                    self._append_log(f"映射文件: {map_path}", "info")
            else:
                self.status_label.configure(text="✘ 整理被中断")
                self._append_log("整理未完成或出错", "error")

        self.root.after(0, _done)

    def _on_error(self, error_msg: str):
        """错误回调"""
        self.root.after(0, lambda: self._append_log(error_msg, "error"))

    def _append_log(self, message: str, level: str = "default"):
        """向日志文本区追加消息"""
        self.log_text.configure(state=tk.NORMAL)
        ts = datetime.now().strftime("%H:%M:%S")
        line = f"[{ts}] {message}\n"
        self.log_text.insert(tk.END, line, level)
        self.log_text.see(tk.END)
        self.log_text.configure(state=tk.DISABLED)

    def _clear_log(self):
        """清空日志"""
        self.log_text.configure(state=tk.NORMAL)
        self.log_text.delete('1.0', tk.END)
        self.log_text.configure(state=tk.DISABLED)

    def _on_close(self):
        """窗口关闭处理"""
        if self.worker.is_running:
            result = messagebox.askyesno(
                "确认退出",
                "整理任务正在运行中。确定要退出吗？\n\n"
                "正在进行的操作将被中断。"
            )
            if not result:
                return
            self.worker.cancel()

        self.root.destroy()

    # ── 运行 ──────────────────────────────────────────────

    def run(self):
        """启动应用"""
        # 居中显示
        self.root.update_idletasks()
        w = self.root.winfo_width()
        h = self.root.winfo_height()
        sw = self.root.winfo_screenwidth()
        sh = self.root.winfo_screenheight()
        x = (sw - w) // 2
        y = (sh - h) // 2
        self.root.geometry(f"+{x}+{y}")

        self.root.mainloop()
