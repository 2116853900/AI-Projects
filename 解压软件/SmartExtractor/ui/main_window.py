
"""
SmartExtractor - 主窗口（Win11 三区布局重构版）
图形化界面主体，包含队列管理、进度显示、菜单栏、侧边面板等。
"""
import os
import sys
import subprocess

from PyQt5.QtWidgets import (
    QMainWindow, QWidget, QVBoxLayout, QHBoxLayout, QPushButton,
    QProgressBar, QLabel, QMenuBar, QMenu, QAction, QFileDialog,
    QMessageBox, QHeaderView, QStatusBar, QSplitter, QToolBar,
    QApplication, QLineEdit, QTableView, QComboBox, QDialog,
    QAbstractItemView, QActionGroup,
)
from PyQt5.QtCore import Qt, QTimer, pyqtSlot, QRectF
from PyQt5.QtGui import (
    QFont, QColor, QDragEnterEvent, QDropEvent, QPainter, QPen,
)

from core.utils import mask_password, STATUS_LIST, DEFAULT_WINDOW_WIDTH, DEFAULT_WINDOW_HEIGHT, MIN_WINDOW_WIDTH, MIN_WINDOW_HEIGHT

from .models import QueueTableModel
from .delegates import QueueItemDelegate
from .side_panel import SidePanel
from .dialogs import SettingsDialog


# ==================== DragOverlay ====================

class DragOverlay(QWidget):
    """拖拽时的半透明覆盖层，提供视觉反馈。"""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setAttribute(Qt.WA_TransparentForMouseEvents, True)
        self.hide()

    def show_overlay(self):
        """显示覆盖层，覆盖整个父窗口。"""
        if self.parent():
            self.setGeometry(self.parent().rect())
        self.show()
        self.raise_()

    def hide_overlay(self):
        """隐藏覆盖层。"""
        self.hide()

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing)

        painter.fillRect(self.rect(), QColor(30, 30, 46, 200))

        pen = QPen(QColor("#89b4fa"), 2, Qt.DashLine)
        painter.setPen(pen)
        margin = 20
        painter.drawRoundedRect(
            QRectF(margin, margin,
                   self.width() - 2 * margin,
                   self.height() - 2 * margin),
            12, 12
        )

        font = QFont("Segoe UI Variable", 18, QFont.Bold)
        painter.setFont(font)
        painter.setPen(QColor("#89b4fa"))
        painter.drawText(self.rect(), Qt.AlignCenter,
                         "释放文件以添加到解压队列")


# ==================== ShutdownCountdownDialog ====================

class ShutdownCountdownDialog(QDialog):
    """完成后关机倒计时对话框。"""

    def __init__(self, countdown_seconds=60, parent=None):
        super().__init__(parent)
        self._remaining = countdown_seconds
        self._cancelled = False
        self.setWindowTitle("任务完成")
        self.setFixedSize(350, 150)
        self.setWindowFlags(self.windowFlags() | Qt.WindowStaysOnTopHint)
        self._setup_ui()
        self._start_countdown()

    @property
    def is_cancelled(self):
        return self._cancelled

    def _setup_ui(self):
        layout = QVBoxLayout(self)
        layout.setContentsMargins(24, 24, 24, 24)
        layout.setSpacing(16)

        self._label = QLabel(
            f"所有任务已完成，将在 {self._remaining} 秒后自动关机。")
        self._label.setWordWrap(True)
        self._label.setAlignment(Qt.AlignCenter)
        layout.addWidget(self._label)

        btn_layout = QHBoxLayout()
        btn_layout.addStretch()

        self._btn_cancel = QPushButton("取消关机")
        self._btn_cancel.clicked.connect(self._on_cancel)
        btn_layout.addWidget(self._btn_cancel)

        self._btn_shutdown = QPushButton("立即关机")
        self._btn_shutdown.clicked.connect(self.accept)
        btn_layout.addWidget(self._btn_shutdown)

        btn_layout.addStretch()
        layout.addLayout(btn_layout)

    def _start_countdown(self):
        self._timer = QTimer(self)
        self._timer.timeout.connect(self._on_tick)
        self._timer.start(1000)

    def _on_tick(self):
        self._remaining -= 1
        if self._remaining <= 0:
            self._timer.stop()
            self.accept()
        else:
            self._label.setText(
                f"所有任务已完成，将在 {self._remaining} 秒后自动关机。")

    def _on_cancel(self):
        self._timer.stop()
        self._cancelled = True
        self.reject()


# ==================== MainWindow ====================

class MainWindow(QMainWindow):
    """SmartExtractor 主窗口（Win11 三区布局版）"""

    def __init__(self, config_manager, password_manager, archive_handler,
                 queue_manager, logger, theme_manager=None, mica_helper=None):
        super().__init__()
        self._config = config_manager
        self._pm = password_manager
        self._ah = archive_handler
        self._qm = queue_manager
        self._logger = logger
        self._theme = theme_manager
        self._mica = mica_helper

        self._setup_window()
        self._setup_menu()
        self._setup_toolbar()
        self._setup_central()
        self._setup_statusbar()
        self._setup_connections()

        self._restore_window_state()

    # ===================== 窗口初始化 =====================

    def _setup_window(self):
        """窗口基本设置。"""
        self.setWindowTitle("SmartExtractor - 智能解压工具")
        self.resize(DEFAULT_WINDOW_WIDTH, DEFAULT_WINDOW_HEIGHT)
        self.setMinimumSize(MIN_WINDOW_WIDTH, MIN_WINDOW_HEIGHT)
        self.setAcceptDrops(True)
        self._apply_theme()

    def _apply_theme(self):
        """应用主题样式表。"""
        if self._theme:
            qss = self._theme.generate_qss()
            self.setStyleSheet(qss)

            colors = self._theme.colors
            delegate_colors = {
                "text": QColor(colors.text_primary),
                "subtext": QColor(colors.text_secondary),
                "surface": QColor(colors.bg_surface),
                "base": QColor(colors.bg_window),
                "overlay": QColor(colors.bg_elevated),
                "border": QColor(colors.border),
                "progress_bg": QColor(colors.progress_bg),
                "progress_chunk": QColor(colors.progress_chunk),
            }
            if hasattr(self, "_delegate"):
                QueueItemDelegate.update_colors(delegate_colors)
                self._table.viewport().update()
            if hasattr(self, "_7z_status"):
                self._update_7z_status_style()

    # ===================== 菜单栏 =====================

    def _setup_menu(self):
        """菜单栏。"""
        menubar = self.menuBar()

        file_menu = menubar.addMenu("文件(&F)")
        add_file_action = QAction("添加文件...", self)
        add_file_action.triggered.connect(self._on_add_files)
        file_menu.addAction(add_file_action)

        add_folder_action = QAction("添加文件夹...", self)
        add_folder_action.triggered.connect(self._on_add_folder)
        file_menu.addAction(add_folder_action)

        file_menu.addSeparator()

        clear_done_action = QAction("清除已完成/失败项", self)
        clear_done_action.triggered.connect(self._qm.clear_completed)
        file_menu.addAction(clear_done_action)

        clear_all_action = QAction("清空队列", self)
        clear_all_action.triggered.connect(self._clear_all)
        file_menu.addAction(clear_all_action)

        file_menu.addSeparator()

        export_log_txt = QAction("导出日志 (TXT)...", self)
        export_log_txt.triggered.connect(self._export_log_txt)
        file_menu.addAction(export_log_txt)

        export_log_csv = QAction("导出日志 (CSV)...", self)
        export_log_csv.triggered.connect(self._export_log_csv)
        file_menu.addAction(export_log_csv)

        file_menu.addSeparator()

        exit_action = QAction("退出(&X)", self)
        exit_action.triggered.connect(self.close)
        file_menu.addAction(exit_action)

        settings_menu = menubar.addMenu("设置(&S)")
        settings_action = QAction("选项...", self)
        settings_action.triggered.connect(self._open_settings)
        settings_menu.addAction(settings_action)

        theme_menu = settings_menu.addMenu("主题")
        self._theme_group = QActionGroup(self)

        def make_theme_action(text, mode):
            action = QAction(text, self, checkable=True)
            action.setData(mode)
            action.triggered.connect(
                lambda checked, m=mode: self._on_theme_changed(m))
            self._theme_group.addAction(action)
            theme_menu.addAction(action)
            return action

        self._action_theme_system = make_theme_action("跟随系统", "system")
        self._action_theme_dark = make_theme_action("深色", "dark")
        self._action_theme_light = make_theme_action("浅色", "light")
        self._action_theme_dark.setChecked(True)

        password_menu = menubar.addMenu("密码(&P)")
        pw_mgr_action = QAction("密码库管理...", self)
        pw_mgr_action.triggered.connect(self._open_password_dialog)
        password_menu.addAction(pw_mgr_action)

        help_menu = menubar.addMenu("帮助(&H)")
        about_action = QAction("关于...", self)
        about_action.triggered.connect(self._show_about)
        help_menu.addAction(about_action)

    def _on_theme_changed(self, mode):
        """切换主题模式。"""
        if self._theme:
            self._theme.set_mode(mode)
            self._apply_theme()
        if self._mica:
            self._mica.apply_to_window(self)

    # ===================== 工具栏 =====================

    def _setup_toolbar(self):
        """工具栏。"""
        toolbar = QToolBar("主工具栏")
        toolbar.setMovable(False)
        self.addToolBar(toolbar)

        add_file_btn = QPushButton("添加文件")
        add_file_btn.clicked.connect(self._on_add_files)
        toolbar.addWidget(add_file_btn)

        add_folder_btn = QPushButton("添加文件夹")
        add_folder_btn.clicked.connect(self._on_add_folder)
        toolbar.addWidget(add_folder_btn)

        toolbar.addSeparator()

        clear_btn = QPushButton("清除已完成")
        clear_btn.clicked.connect(self._qm.clear_completed)
        toolbar.addWidget(clear_btn)

        toolbar.addSeparator()

        settings_btn = QPushButton("设置")
        settings_btn.clicked.connect(self._open_settings)
        toolbar.addWidget(settings_btn)

        pw_btn = QPushButton("密码库")
        pw_btn.clicked.connect(self._open_password_dialog)
        toolbar.addWidget(pw_btn)

        toolbar.addSeparator()

        sort_label = QLabel("排序: ")
        toolbar.addWidget(sort_label)
        self._sort_combo = QComboBox()
        self._sort_combo.addItem("修改时间", "mtime")
        self._sort_combo.addItem("创建时间", "ctime")
        self._sort_combo.addItem("文件名", "name")
        sm = self._config.get("sort_mode", "mtime")
        for i in range(self._sort_combo.count()):
            if self._sort_combo.itemData(i) == sm:
                self._sort_combo.setCurrentIndex(i)
                break
        self._sort_combo.currentIndexChanged.connect(self._on_sort_changed)
        toolbar.addWidget(self._sort_combo)

    # ===================== 中央区域（三区布局） =====================

    def _setup_central(self):
        """初始化三区布局：操作栏 + 搜索栏 + 表格/面板 + 底部栏。"""
        central = QWidget()
        self.setCentralWidget(central)
        main_layout = QVBoxLayout(central)
        main_layout.setContentsMargins(0, 0, 0, 0)
        main_layout.setSpacing(0)

        self._setup_action_bar(main_layout)
        self._setup_search_bar(main_layout)

        self._splitter = QSplitter(Qt.Horizontal)
        self._splitter.setHandleWidth(1)

        self._setup_queue_table(self._splitter)
        self._setup_side_panel(self._splitter)

        self._splitter.setStretchFactor(0, 7)
        self._splitter.setStretchFactor(1, 3)
        self._splitter.setSizes([980, 420])
        main_layout.addWidget(self._splitter, 1)

        self._setup_bottom_bar(main_layout)

        self._drag_overlay = DragOverlay(central)
        self._drag_overlay.hide()

    def _setup_action_bar(self, parent_layout):
        """顶部极简操作区：添加文件/文件夹 + 目标目录 + 控制按钮。"""
        bar = QWidget()
        bar_layout = QHBoxLayout(bar)
        bar_layout.setContentsMargins(16, 12, 16, 8)

        self._btn_add_files = QPushButton("添加文件")
        self._btn_add_files.clicked.connect(self._on_add_files)
        bar_layout.addWidget(self._btn_add_files)

        self._btn_add_folder = QPushButton("添加文件夹")
        self._btn_add_folder.clicked.connect(self._on_add_folder)
        bar_layout.addWidget(self._btn_add_folder)

        bar_layout.addSpacing(12)

        bar_layout.addWidget(QLabel("目标目录:"))
        self._output_dir_edit = QLineEdit()
        target = self._config.get("extract_target_dir", "")
        self._output_dir_edit.setText(target)
        self._output_dir_edit.setPlaceholderText("选择解压目标目录...")
        self._output_dir_edit.editingFinished.connect(self._on_output_dir_changed)
        bar_layout.addWidget(self._output_dir_edit, 1)

        btn_browse = QPushButton("...")
        btn_browse.setFixedWidth(36)
        btn_browse.clicked.connect(self._browse_output)
        bar_layout.addWidget(btn_browse)

        bar_layout.addSpacing(12)

        self._btn_start = QPushButton("开始")
        self._btn_start.setObjectName("startBtn")
        self._btn_start.clicked.connect(self._on_start)
        bar_layout.addWidget(self._btn_start)

        self._btn_pause = QPushButton("暂停")
        self._btn_pause.setEnabled(False)
        self._btn_pause.clicked.connect(self._on_pause)
        bar_layout.addWidget(self._btn_pause)

        self._btn_stop = QPushButton("停止")
        self._btn_stop.setObjectName("stopBtn")
        self._btn_stop.setEnabled(False)
        self._btn_stop.clicked.connect(self._on_stop)
        bar_layout.addWidget(self._btn_stop)

        parent_layout.addWidget(bar)

    def _setup_search_bar(self, parent_layout):
        """搜索过滤栏：文本搜索 + 状态过滤下拉。"""
        bar = QWidget()
        bar_layout = QHBoxLayout(bar)
        bar_layout.setContentsMargins(16, 4, 16, 4)

        self._search_input = QLineEdit()
        self._search_input.setPlaceholderText("搜索队列中的文件...")
        self._search_input.setClearButtonEnabled(True)
        self._search_input.textChanged.connect(self._on_search_changed)
        bar_layout.addWidget(self._search_input, 1)

        self._status_filter = QComboBox()
        self._status_filter.addItems(["全部状态"] + STATUS_LIST)
        self._status_filter.setItemData(0, "all")
        self._status_filter.setItemData(1, "pending")
        self._status_filter.setItemData(2, "testing")
        self._status_filter.setItemData(3, "extracting")
        self._status_filter.setItemData(4, "done")
        self._status_filter.setItemData(5, "failed")
        self._status_filter.currentIndexChanged.connect(
            self._on_search_changed)
        bar_layout.addWidget(self._status_filter)

        parent_layout.addWidget(bar)

    def _setup_queue_table(self, parent):
        """创建 QTableView + QueueTableModel + QueueItemDelegate。"""
        self._table = QTableView()
        self._table.setShowGrid(False)
        self._table.setAlternatingRowColors(True)
        self._table.setSelectionBehavior(QAbstractItemView.SelectRows)
        self._table.setSelectionMode(QAbstractItemView.ExtendedSelection)
        self._table.setContextMenuPolicy(Qt.CustomContextMenu)
        self._table.customContextMenuRequested.connect(
            self._table_context_menu)
        self._table.setMouseTracking(True)
        self._table.setUniformRowHeights(True)
        self._table.verticalHeader().setDefaultSectionSize(48)
        self._table.verticalHeader().setVisible(False)
        self._table.setAcceptDrops(True)

        self._model = QueueTableModel(self._qm)
        self._table.setModel(self._model)

        self._delegate = QueueItemDelegate()
        self._table.setItemDelegate(self._delegate)

        self._table.setColumnWidth(0, 48)
        header = self._table.horizontalHeader()
        header.setSectionResizeMode(1, QHeaderView.Stretch)
        header.setSectionResizeMode(2, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(3, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(4, QHeaderView.ResizeToContents)
        self._table.setColumnWidth(5, 180)
        header.setSectionResizeMode(6, QHeaderView.ResizeToContents)

        parent.addWidget(self._table)

    def _setup_side_panel(self, parent):
        """创建右侧侧边面板。"""
        self._side_panel = SidePanel(self._qm, self._logger, self._pm)
        self._side_panel.setMinimumWidth(280)
        parent.addWidget(self._side_panel)

    def _setup_bottom_bar(self, parent_layout):
        """底部状态栏：总进度条 + 状态摘要。"""
        bar = QWidget()
        bar_layout = QHBoxLayout(bar)
        bar_layout.setContentsMargins(16, 4, 16, 8)

        self._total_progress = QProgressBar()
        self._total_progress.setFixedHeight(6)
        self._total_progress.setRange(0, 100)
        self._total_progress.setValue(0)
        self._total_progress.setTextVisible(False)
        bar_layout.addWidget(self._total_progress, 1)

        self._status_label = QLabel("队列 0 项 | 已完成 0 | 失败 0")
        bar_layout.addWidget(self._status_label)

        parent_layout.addWidget(bar)

    def _setup_statusbar(self):
        """状态栏。"""
        self._statusbar = QStatusBar()
        self.setStatusBar(self._statusbar)
        self._statusbar_label = QLabel("就绪")
        self._statusbar.addWidget(self._statusbar_label, 1)
        self._7z_status = QLabel("")
        self._statusbar.addPermanentWidget(self._7z_status)

        self._update_7z_status_style()

    def _update_7z_status_style(self):
        """更新 7z 状态标签样式（主题感知）。"""
        if self._ah.is_available:
            self._7z_status.setText(
                f"7z: {os.path.basename(self._ah.get_7z_path())}"
            )
        else:
            self._7z_status.setText("7z: 未找到")
        if self._theme:
            colors = self._theme.colors
            ok_color = colors.success if hasattr(colors, 'success') else "#a6e3a1"
            err_color = colors.error if hasattr(colors, 'error') else "#f38ba8"
        else:
            ok_color = "#a6e3a1"
            err_color = "#f38ba8"
        self._7z_status.setStyleSheet(
            f"color: {ok_color};" if self._ah.is_available else f"color: {err_color};"
        )

    # ===================== 信号连接 =====================

    def _setup_connections(self):
        """连接信号槽。"""
        self._qm.item_added.connect(self._on_item_added)
        self._qm.item_removed.connect(self._on_item_removed)
        self._qm.item_updated.connect(self._on_item_updated)
        self._qm.status_changed.connect(self._on_status_changed)
        self._qm.progress_changed.connect(self._on_progress_changed)
        self._qm.extraction_done.connect(self._on_extraction_done)
        self._qm.password_try.connect(self._on_password_try)
        self._qm.all_done.connect(self._on_all_done)
        self._qm.error_occurred.connect(self._on_error)

    # ===================== 窗口状态持久化 =====================

    def _restore_window_state(self):
        """恢复窗口状态。"""
        geo = self._config.get("window_geometry", "")
        if geo:
            try:
                self.restoreGeometry(bytes.fromhex(geo))
            except Exception:
                pass

    def _save_window_state(self):
        """保存窗口状态。"""
        self._config.set("window_geometry", self.saveGeometry().hex())

    def closeEvent(self, event):
        """关闭窗口时保存状态并清理。"""
        self._save_window_state()
        self._qm.stop()
        super().closeEvent(event)

    # ===================== 拖放支持 =====================

    def dragEnterEvent(self, event: QDragEnterEvent):
        if event.mimeData().hasUrls():
            event.acceptProposedAction()
            if hasattr(self, "_drag_overlay"):
                self._drag_overlay.show_overlay()

    def dragLeaveEvent(self, event):
        if hasattr(self, "_drag_overlay"):
            self._drag_overlay.hide_overlay()

    def dropEvent(self, event: QDropEvent):
        if hasattr(self, "_drag_overlay"):
            self._drag_overlay.hide_overlay()

        files = []
        for url in event.mimeData().urls():
            path = url.toLocalFile()
            if os.path.isfile(path):
                files.append(path)
            elif os.path.isdir(path):
                for root, dirs, filenames in os.walk(path):
                    for fn in filenames:
                        files.append(os.path.join(root, fn))
        if files:
            self._qm.add_files(files)

    # ===================== 菜单/工具栏操作 =====================

    def _on_add_files(self):
        """添加文件。"""
        file_paths, _ = QFileDialog.getOpenFileNames(
            self, "选择压缩文件", "",
            "压缩文件 (*.zip *.rar *.7z *.tar *.gz *.tgz *.bz2 *.tbz2 *.xz *.txz *.z *.arj *.cab *.iso *.lzh *.lha *.zst *.zstd *.wim *.001);;所有文件 (*.*)"
        )
        if file_paths:
            self._qm.add_files(file_paths)

    def _on_add_folder(self):
        """添加文件夹。"""
        folder = QFileDialog.getExistingDirectory(
            self, "选择包含压缩文件的文件夹")
        if folder:
            count = self._qm.add_folder(folder)
            self._statusbar_label.setText(f"从文件夹添加了 {count} 个文件")

    def _clear_all(self):
        """清空队列。"""
        if self._qm.total_count == 0:
            return
        reply = QMessageBox.question(
            self, "确认",
            f"确定要清空队列（共 {self._qm.total_count} 个任务）吗？",
            QMessageBox.Yes | QMessageBox.No
        )
        if reply == QMessageBox.Yes:
            self._qm.stop()
            self._qm.clear_all()
            self._model.refresh_all()
            self._on_search_changed()
            self._update_status_bar()

    def _browse_output(self):
        """浏览解压输出目录。"""
        d = QFileDialog.getExistingDirectory(self, "选择解压目标目录")
        if d:
            self._output_dir_edit.setText(d)
            self._config.set("extract_target_dir", d)

    def _open_settings(self):
        """打开设置对话框。"""
        dlg = SettingsDialog(self._config, self)
        if dlg.exec_():
            sm = self._config.get("sort_mode", "mtime")
            for i in range(self._sort_combo.count()):
                if self._sort_combo.itemData(i) == sm:
                    self._sort_combo.setCurrentIndex(i)
                    break

    def _open_password_dialog(self):
        """打开密码库管理（使用侧边面板）。"""
        if self._side_panel:
            self._side_panel.setCurrentWidget(self._side_panel._password)

    def _export_log_txt(self):
        """导出日志为TXT。"""
        file_path, _ = QFileDialog.getSaveFileName(
            self, "导出日志", "extraction_log.txt", "文本文件 (*.txt)"
        )
        if file_path:
            if self._logger.export_txt(file_path):
                QMessageBox.information(
                    self, "导出成功", f"日志已导出到：\n{file_path}")
            else:
                QMessageBox.warning(self, "导出失败", "导出日志失败。")

    def _export_log_csv(self):
        """导出日志为CSV。"""
        file_path, _ = QFileDialog.getSaveFileName(
            self, "导出日志", "extraction_log.csv", "CSV文件 (*.csv)"
        )
        if file_path:
            if self._logger.export_csv(file_path):
                QMessageBox.information(
                    self, "导出成功", f"日志已导出到：\n{file_path}")
            else:
                QMessageBox.warning(
                    self, "导出失败", "导出日志失败或无日志记录。")

    def _on_output_dir_changed(self):
        """目标目录手动输入后持久化。"""
        self._config.set("extract_target_dir", self._output_dir_edit.text().strip())

    def _show_about(self):
        """关于对话框。"""
        QMessageBox.about(
            self, "关于 SmartExtractor",
            "<h2>SmartExtractor v3.1.1</h2>"
            "<p>智能多格式解压工具</p>"
            "<p>支持 ZIP, RAR, 7z, TAR, GZ, BZ2, XZ, Z, ARJ, CAB, ISO 等格式</p>"
            "<p>基于 7-Zip 后端 | 使用 PyQt5 构建</p>"
        )

    def _on_sort_changed(self):
        """排序方式更改。"""
        mode = self._sort_combo.currentData()
        self._config.set("sort_mode", mode)
        self._qm.sort_queue(mode)
        self._model.refresh_all()
        self._on_search_changed()

    # ===================== 右键菜单 =====================

    def _table_context_menu(self, pos):
        """增强右键菜单（8 项）。"""
        index = self._table.indexAt(pos)
        if not index.isValid():
            return

        item = self._qm.queue[index.row()]
        menu = QMenu(self)

        action_re = menu.addAction("重新解压")
        action_re.triggered.connect(lambda: self._re_extract_item(item))

        action_locate = menu.addAction("打开文件所在位置")
        action_locate.triggered.connect(
            lambda: self._locate_file(item.file_path))

        action_copy = menu.addAction("复制解压路径")
        action_copy.triggered.connect(
            lambda: self._copy_path(self._output_dir_edit.text()))

        menu.addSeparator()

        if item.current_password and item.status == "failed":
            action_add_pwd = menu.addAction(
                f"将密码加入密码库: {mask_password(item.current_password)}")
            action_add_pwd.triggered.connect(
                lambda: self._add_password_to_library(item.current_password))

        menu.addSeparator()

        action_preview = menu.addAction("预览压缩包内容")
        action_preview.triggered.connect(
            lambda: self._preview_archive(item))

        menu.addSeparator()

        if item.status == "pending":
            action_up = menu.addAction("上移")
            action_up.triggered.connect(
                lambda: self._move_item(index.row(), -1))
            action_down = menu.addAction("下移")
            action_down.triggered.connect(
                lambda: self._move_item(index.row(), 1))

        menu.addSeparator()

        action_remove = menu.addAction("移除")
        action_remove.triggered.connect(
            lambda: self._remove_item(index.row()))

        menu.exec_(self._table.viewport().mapToGlobal(pos))

    def _re_extract_item(self, item):
        """重新解压：重置状态并开始。"""
        try:
            row = self._qm.queue.index(item)
        except ValueError:
            return
        item.status = "pending"
        item.progress = 0
        item.error_message = ""

        self._model.refresh_row(row)
        self._update_status_bar()
        self._qm.start()

    def _locate_file(self, file_path):
        """在资源管理器中定位文件。"""
        subprocess.Popen(["explorer", "/select,", file_path])

    def _copy_path(self, path):
        """复制路径到剪贴板。"""
        QApplication.clipboard().setText(path)

    def _add_password_to_library(self, password):
        """将密码添加到密码库。"""
        self._pm.add_password(password)
        if self._side_panel and hasattr(self._side_panel, "_password"):
            self._side_panel.refresh_password_list()

    def _preview_archive(self, item):
        """预览压缩包内容。"""
        success, content = self._ah.list_archive(
            item.file_path, item.current_password)
        if success:
            self._side_panel.show_preview(item.file_name, content)
        else:
            QMessageBox.warning(self, "预览失败", "无法读取压缩包内容。")

    def _remove_item(self, row):
        """移除指定行。"""
        self._qm.remove_item(row)
        self._model.refresh_all()
        self._update_status_bar()

    def _move_item(self, row, direction):
        """移动队列项（上移 -1，下移 1）。"""
        if self._qm.move_item(row, direction):
            self._model.refresh_all()
            self._table.selectRow(row + direction)

    # ===================== 按钮操作 =====================

    def _on_start(self):
        """开始解压。"""
        if self._qm.total_count == 0:
            QMessageBox.information(self, "提示", "请先添加压缩文件到队列。")
            return

        output_dir = self._output_dir_edit.text().strip()
        if not output_dir:
            if self._qm.queue:
                first_file = self._qm.queue[0].file_path
                output_dir = os.path.join(
                    os.path.dirname(first_file), "Extracted")
            else:
                output_dir = os.path.join(
                    os.path.expanduser("~"), "SmartExtractor_Output")
        self._output_dir_edit.setText(output_dir)
        self._config.set("extract_target_dir", output_dir)

        failed_dir = self._config.get_failed_dir(output_dir)

        self._qm.set_output_dir(output_dir)
        self._qm.set_failed_dir(failed_dir)

        self._on_sort_changed()

        self._btn_start.setEnabled(False)
        self._btn_pause.setEnabled(True)
        self._btn_stop.setEnabled(True)
        self._statusbar_label.setText("正在解压...")

        self._qm.start()

    def _on_pause(self):
        """暂停/继续。"""
        if self._btn_pause.text() == "暂停":
            self._qm.pause()
            self._btn_pause.setText("继续")
            self._statusbar_label.setText("已暂停")
        else:
            self._qm.start()
            self._btn_pause.setText("暂停")
            self._statusbar_label.setText("正在解压...")

    def _on_stop(self):
        """停止。"""
        self._qm.stop()
        self._btn_start.setEnabled(True)
        self._btn_pause.setEnabled(False)
        self._btn_pause.setText("暂停")
        self._btn_stop.setEnabled(False)
        self._statusbar_label.setText("已停止")
        self._model.refresh_all()

    # ===================== 信号处理 =====================

    @pyqtSlot(int)
    def _on_item_added(self, index: int):
        """项目添加到队列。"""
        self._model.refresh_all()
        self._on_search_changed()
        self._update_status_bar()
        if 0 <= index < len(self._qm.queue):
            item = self._qm.queue[index]
            self._log(f"添加: {item.file_name}")

    @pyqtSlot(int)
    def _on_item_removed(self, index: int):
        """项目从队列移除。"""
        self._model.refresh_all()
        self._on_search_changed()
        self._update_status_bar()

    @pyqtSlot(int)
    def _on_item_updated(self, index: int):
        """项目更新。"""
        if 0 <= index < len(self._qm.queue):
            self._model.refresh_row(index)
            self._update_status_bar()

    @pyqtSlot(int, str)
    def _on_status_changed(self, index: int, status: str):
        """状态变更。"""
        if 0 <= index < len(self._qm.queue):
            self._model.refresh_row(index)
            self._update_status_bar()
            item = self._qm.queue[index]
            self._log(f"[{item.file_name}] {item.status_cn}")

    @pyqtSlot(int, int, float, str)
    def _on_progress_changed(self, index: int, progress: int,
                             speed: float, pwd: str):
        """进度更新。"""
        if 0 <= index < len(self._qm.queue):
            self._model.refresh_row(index)
            self._update_status_bar()

    @pyqtSlot(int, bool, str)
    def _on_extraction_done(self, index: int, success: bool, error_msg: str):
        """任务完成。"""
        if 0 <= index < len(self._qm.queue):
            self._model.refresh_row(index)
            self._update_status_bar()
            item = self._qm.queue[index]
            if success:
                self._log(f"完成: {item.file_name}")
            else:
                self._log(f"失败: {item.file_name} - {error_msg[:80]}")

    @pyqtSlot(int, str)
    def _on_password_try(self, index: int, pwd: str):
        """尝试密码。"""
        if 0 <= index < len(self._qm.queue):
            self._model.refresh_row(index)

    @pyqtSlot()
    def _on_all_done(self):
        """全部完成。"""
        self._btn_start.setEnabled(True)
        self._btn_pause.setEnabled(False)
        self._btn_pause.setText("暂停")
        self._btn_stop.setEnabled(False)

        total = self._qm.total_count
        done = self._qm.done_count
        failed = self._qm.failed_count
        self._statusbar_label.setText(f"全部完成！成功: {done}, 失败: {failed}")
        self._log("===== 全部完成 =====")
        self._log(self._logger.get_summary())

        auto_shutdown = self._config.get("auto_shutdown", "none")
        if auto_shutdown == "shutdown":
            countdown = self._config.get("shutdown_countdown", 60)
            dialog = ShutdownCountdownDialog(countdown, self)
            if dialog.exec_() == QDialog.Accepted and not dialog.is_cancelled:
                subprocess.Popen(["shutdown", "/s", "/t", "0"])
        elif auto_shutdown == "hibernate":
            countdown = self._config.get("shutdown_countdown", 60)
            dialog = ShutdownCountdownDialog(countdown, self)
            if dialog.exec_() == QDialog.Accepted and not dialog.is_cancelled:
                subprocess.Popen(["shutdown", "/h"])

    @pyqtSlot(str)
    def _on_error(self, error_msg: str):
        """错误。"""
        self._log(f"错误: {error_msg}")

    def _update_status_bar(self):
        """更新底部状态栏摘要。"""
        total = self._qm.total_count
        done = self._qm.done_count
        failed = self._qm.failed_count
        self._status_label.setText(
            f"队列 {total} 项 | 已完成 {done} | 失败 {failed}")

        if total > 0:
            overall = int((done + failed) / total * 100)
            self._total_progress.setValue(overall)

        if self._side_panel:
            self._side_panel.update_stats()

    def _log(self, message: str):
        """写入日志到 logger 并刷新侧边面板。"""
        self._logger.info(message)
        if self._side_panel:
            self._side_panel.refresh_log()

    # ===================== 搜索过滤 =====================

    def _on_search_changed(self):
        """根据搜索文本和状态过滤表格行。"""
        search_text = self._search_input.text().lower()
        status_filter = self._status_filter.currentData()

        for row in range(self._model.rowCount()):
            item = self._qm.queue[row]
            name_match = (
                search_text in item.file_name.lower()
                if search_text else True
            )
            status_match = (
                status_filter == "all" or
                item.status == status_filter
            )
            self._table.setRowHidden(
                row, not (name_match and status_match))
