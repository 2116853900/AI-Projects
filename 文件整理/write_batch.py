import os

base = r'C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor'

# ===== side_panel.py =====
side_panel = '''"""
SmartExtractor - 侧边面板组件
包含统计面板、日志面板和密码库管理面板。
"""
from PyQt5.QtWidgets import (
    QWidget, QVBoxLayout, QHBoxLayout, QLabel, QTabWidget,
    QTableView, QHeaderView, QListWidget, QListWidgetItem,
    QPushButton, QLineEdit, QComboBox, QMessageBox, QFileDialog,
    QAbstractItemView
)
from PyQt5.QtCore import Qt, QAbstractTableModel, QModelIndex, QVariant, pyqtSignal, QRect
from PyQt5.QtGui import QColor, QPainter, QPen, QFont, QBrush


class StatsPanel(QWidget):
    """统计面板：饼图 + 摘要卡片。"""

    def __init__(self, parent=None):
        super().__init__(parent)
        self._stats = {"done": 0, "failed": 0, "extracting": 0, "testing": 0, "pending": 0}
        self._avg_speed = 0.0
        self._elapsed = "00:00:00"
        self._setup_ui()

    def _setup_ui(self):
        layout = QVBoxLayout(self)
        layout.setContentsMargins(16, 16, 16, 16)

        cards_layout = QHBoxLayout()
        self._done_card = self._make_card("完成", "0", "#a6e3a1")
        self._fail_card = self._make_card("失败", "0", "#f38ba8")
        cards_layout.addWidget(self._done_card)
        cards_layout.addWidget(self._fail_card)
        layout.addLayout(cards_layout)

        self._chart = PieChartWidget()
        self._chart.setFixedHeight(180)
        layout.addWidget(self._chart)

        self._avg_speed_label = QLabel("平均速度: -- MB/s")
        self._avg_speed_label.setStyleSheet("font-size: 13px; color: #a6adc8;")
        layout.addWidget(self._avg_speed_label)

        self._elapsed_label = QLabel("耗时: 00:00:00")
        self._elapsed_label.setStyleSheet("font-size: 13px; color: #a6adc8;")
        layout.addWidget(self._elapsed_label)

        layout.addStretch()

    def _make_card(self, title, value, color):
        card = QWidget()
        card.setStyleSheet(f"background-color: #313244; border-radius: 8px; padding: 12px;")
        card_layout = QVBoxLayout(card)
        card_layout.setSpacing(4)
        title_label = QLabel(title)
        title_label.setStyleSheet("font-size: 12px; color: #a6adc8;")
        title_label.setAlignment(Qt.AlignCenter)
        value_label = QLabel(value)
        value_label.setStyleSheet(f"font-size: 28px; font-weight: bold; color: {color};")
        value_label.setAlignment(Qt.AlignCenter)
        card_layout.addWidget(title_label)
        card_layout.addWidget(value_label)
        return card

    def update_stats(self, queue_items):
        self._stats = {"done": 0, "failed": 0, "extracting": 0, "testing": 0, "pending": 0}
        for item in queue_items:
            if item.status in self._stats:
                self._stats[item.status] += 1

        done_label = self._done_card.findChildren(QLabel)[1]
        done_label.setText(str(self._stats["done"]))
        fail_label = self._fail_card.findChildren(QLabel)[1]
        fail_label.setText(str(self._stats["failed"]))

        self._chart.set_data(self._stats)
        self._avg_speed_label.setText(f"平均速度: {self._avg_speed:.1f} MB/s")
        self._elapsed_label.setText(f"耗时: {self._elapsed}")


class PieChartWidget(QWidget):
    """简单的饼图控件（QPainter 绘制，无需 matplotlib）。"""

    COLORS = [
        QColor("#a6e3a1"),
        QColor("#f38ba8"),
        QColor("#89b4fa"),
        QColor("#f9e2af"),
        QColor("#a6adc8"),
    ]
    LABELS = ["完成", "失败", "解压中", "测试密码", "等待中"]

    def __init__(self, parent=None):
        super().__init__(parent)
        self._data = {"done": 0, "failed": 0, "extracting": 0, "testing": 0, "pending": 0}

    def set_data(self, data):
        self._data = data
        self.update()

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing)
        total = sum(self._data.values())
        if total == 0:
            painter.setPen(QColor("#a6adc8"))
            painter.drawText(self.rect(), Qt.AlignCenter, "无数据")
            return

        rect = self.rect().adjusted(10, 10, -10, -10)
        diameter = min(rect.width(), rect.height())
        pie_rect = QRect(rect.x(), rect.y(), diameter, diameter)

        start_angle = 90 * 16
        statuses = ["done", "failed", "extracting", "testing", "pending"]
        for i, status in enumerate(statuses):
            count = self._data[status]
            if count == 0:
                continue
            span_angle = int(count / total * 360 * 16)
            painter.setBrush(self.COLORS[i])
            painter.setPen(Qt.NoPen)
            painter.drawPie(pie_rect, start_angle, span_angle)
            start_angle += span_angle

        legend_x = pie_rect.right() + 20
        legend_y = pie_rect.top() + 10
        for i, (status, label) in enumerate(zip(statuses, self.LABELS)):
            count = self._data[status]
            if count == 0:
                continue
            painter.setBrush(self.COLORS[i])
            painter.setPen(Qt.NoPen)
            painter.drawRect(legend_x, legend_y + i * 22, 12, 12)
            painter.setPen(QColor("#cdd6f4"))
            font = QFont("Segoe UI Variable", 11)
            painter.setFont(font)
            painter.drawText(legend_x + 18, legend_y + i * 22 + 12, f"{label} ({count})")


class LogTableModel(QAbstractTableModel):
    """日志表格模型。"""
    COLUMNS = ["时间", "级别", "消息"]

    def __init__(self, logger, parent=None):
        super().__init__(parent)
        self._logger = logger
        self._filter_level = "all"

    def rowCount(self, parent=QModelIndex()):
        if parent.isValid():
            return 0
        return len(self._get_filtered())

    def columnCount(self, parent=QModelIndex()):
        return 3

    def _get_filtered(self):
        entries = self._logger.entries[-500:]
        if self._filter_level == "all":
            return entries
        return [e for e in entries if e.get("level", "INFO") == self._filter_level]

    def data(self, index, role=Qt.DisplayRole):
        if not index.isValid():
            return None
        entries = self._get_filtered()
        if index.row() >= len(entries):
            return None
        entry = entries[index.row()]
        if role == Qt.DisplayRole:
            if index.column() == 0:
                return entry.get("time", "")
            if index.column() == 1:
                return entry.get("level", "INFO")
            if index.column() == 2:
                return entry.get("message", "")
        if role == Qt.ForegroundRole:
            level = entry.get("level", "INFO")
            if level == "ERROR":
                return QBrush(QColor("#f38ba8"))
            if level == "SUCCESS":
                return QBrush(QColor("#a6e3a1"))
            if level == "WARNING":
                return QBrush(QColor("#f9e2af"))
        return None

    def headerData(self, section, orientation, role=Qt.DisplayRole):
        if orientation == Qt.Horizontal and role == Qt.DisplayRole:
            return self.COLUMNS[section]
        return None

    def set_filter(self, level):
        self._filter_level = level
        self.beginResetModel()
        self.endResetModel()


class LogPanel(QWidget):
    """日志面板：表格化日志查看器，带级别过滤。"""

    def __init__(self, logger, parent=None):
        super().__init__(parent)
        self._logger = logger
        self._setup_ui()

    def _setup_ui(self):
        layout = QVBoxLayout(self)
        layout.setContentsMargins(8, 8, 8, 8)

        filter_layout = QHBoxLayout()
        self._filter_combo = QComboBox()
        self._filter_combo.addItems(["全部", "ERROR", "SUCCESS", "WARNING", "INFO"])
        self._filter_combo.currentTextChanged.connect(self._on_filter_changed)
        filter_layout.addWidget(QLabel("级别:"))
        filter_layout.addWidget(self._filter_combo)
        filter_layout.addStretch()
        layout.addLayout(filter_layout)

        self._model = LogTableModel(self._logger)
        self._table = QTableView()
        self._table.setModel(self._model)
        self._table.setSelectionBehavior(QTableView.SelectRows)
        self._table.setEditTriggers(QTableView.NoEditTriggers)
        self._table.setShowGrid(False)
        self._table.verticalHeader().setVisible(False)
        header = self._table.horizontalHeader()
        header.setSectionResizeMode(0, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(1, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(2, QHeaderView.Stretch)
        layout.addWidget(self._table)

    def _on_filter_changed(self, text):
        level_map = {"全部": "all", "ERROR": "ERROR", "SUCCESS": "SUCCESS",
                     "WARNING": "WARNING", "INFO": "INFO"}
        self._model.set_filter(level_map.get(text, "all"))

    def refresh(self):
        self._model.beginResetModel()
        self._model.endResetModel()
        self._table.scrollToBottom()


class PasswordPanel(QWidget):
    """密码库管理面板。"""

    password_added = pyqtSignal(str)
    password_removed = pyqtSignal(str)
    passwords_imported = pyqtSignal(list)

    def __init__(self, password_manager, parent=None):
        super().__init__(parent)
        self._pm = password_manager
        self._setup_ui()
        self._refresh_list()

    def _setup_ui(self):
        layout = QVBoxLayout(self)
        layout.setContentsMargins(8, 8, 8, 8)

        self._search_input = QLineEdit()
        self._search_input.setPlaceholderText("搜索密码...")
        self._search_input.textChanged.connect(self._on_search)
        layout.addWidget(self._search_input)

        self._list = QListWidget()
        self._list.setSelectionMode(QAbstractItemView.ExtendedSelection)
        layout.addWidget(self._list)

        btn_layout = QHBoxLayout()
        add_btn = QPushButton("添加")
        add_btn.clicked.connect(self._add_password)
        del_btn = QPushButton("删除")
        del_btn.clicked.connect(self._remove_selected)
        import_btn = QPushButton("导入")
        import_btn.clicked.connect(self._import_passwords)
        export_btn = QPushButton("导出")
        export_btn.clicked.connect(self._export_passwords)
        for b in [add_btn, del_btn, import_btn, export_btn]:
            btn_layout.addWidget(b)
        layout.addLayout(btn_layout)

        self._count_label = QLabel()
        self._count_label.setStyleSheet("font-size: 12px; color: #a6adc8;")
        layout.addWidget(self._count_label)

    def _refresh_list(self, filter_text=""):
        self._list.clear()
        passwords = self._pm.get_all()
        for pw in passwords:
            if filter_text and filter_text.lower() not in pw.lower():
                continue
            item = QListWidgetItem(pw)
            item.setCheckState(Qt.Unchecked)
            self._list.addItem(item)
        self._count_label.setText(f"共 {self._list.count()} 个密码")

    def _on_search(self, text):
        self._refresh_list(text)

    def _add_password(self):
        text = self._search_input.text().strip()
        if text:
            self._pm.add(text)
            self.password_added.emit(text)
            self._refresh_list()

    def _remove_selected(self):
        for item in self._list.selectedItems():
            self._pm.remove(item.text())
            self.password_removed.emit(item.text())
        self._refresh_list()

    def _import_passwords(self):
        path, _ = QFileDialog.getOpenFileName(self, "导入密码", "", "文本文件 (*.txt);;所有文件 (*)")
        if path:
            try:
                with open(path, 'r', encoding='utf-8') as f:
                    passwords = [line.strip() for line in f if line.strip()]
                self._pm.import_from_list(passwords)
                self.passwords_imported.emit(passwords)
                self._refresh_list()
            except Exception as e:
                QMessageBox.warning(self, "导入失败", str(e))

    def _export_passwords(self):
        path, _ = QFileDialog.getSaveFileName(self, "导出密码", "passwords.txt", "文本文件 (*.txt)")
        if path:
            try:
                self._pm.export_to_file(path)
            except Exception as e:
                QMessageBox.warning(self, "导出失败", str(e))


class SidePanel(QTabWidget):
    """侧边面板容器：统计 + 日志 + 密码库。"""

    def __init__(self, queue_manager, logger, password_manager, parent=None):
        super().__init__(parent)
        self._qm = queue_manager
        self._logger = logger
        self._pm = password_manager

        self._stats = StatsPanel()
        self._log = LogPanel(logger)
        self._password = PasswordPanel(password_manager)

        self.addTab(self._stats, "统计")
        self.addTab(self._log, "日志")
        self.addTab(self._password, "密码库")

        self.setMinimumWidth(250)
        self.setMaximumWidth(600)

    def update_stats(self):
        self._stats.update_stats(self._qm.queue)

    def refresh_log(self):
        self._log.refresh()

    def show_preview(self, filename, content):
        self.setCurrentWidget(self._log)
        self._logger.add(level="INFO", message=f"预览: {filename}\\n{content[:2000]}")
        self._log.refresh()
'''

with open(os.path.join(base, 'ui', 'side_panel.py'), 'w', encoding='utf-8') as f:
    f.write(side_panel)
print('side_panel.py written')

# ===== win11_effects.py =====
win11_effects = '''"""
SmartExtractor - Win11 原生效果助手
通过 ctypes 封装 DwmSetWindowAttribute 实现 Mica 材质、暗色标题栏、圆角。
"""
import ctypes
import sys
import platform
from ctypes import wintypes

DWMWA_USE_IMMERSIVE_DARK_MODE = 20
DWMWA_SYSTEMBACKDROP_TYPE = 38
DWMWA_WINDOW_CORNER_PREFERENCE = 33

DWMSBT_AUTO = 0
DWMSBT_NONE = 1
DWMSBT_MAINWINDOW = 2
DWMSBT_TRANSIENTWINDOW = 3
DWMSBT_TABBEDWINDOW = 4

DWMWCP_DEFAULT = 0
DWMWCP_DONOTROUND = 1
DWMWCP_ROUND = 2
DWMWCP_ROUNDSMALL = 3

_dwmapi = ctypes.windll.dwmapi


def _set_dwm_attribute(hwnd, attr, value):
    data = ctypes.c_int(value)
    result = _dwmapi.DwmSetWindowAttribute(
        wintypes.HWND(hwnd),
        ctypes.c_uint(attr),
        ctypes.byref(data),
        ctypes.sizeof(data)
    )
    return result == 0


def is_win11_build_22621_or_later():
    if sys.platform != "win32":
        return False
    try:
        version = platform.version()
        parts = version.split(".")
        if len(parts) >= 3:
            return int(parts[2]) >= 22621
    except (ValueError, IndexError):
        pass
    return False


class MicaWindowHelper:
    """管理 Win11 原生窗口效果的助手类。"""

    def __init__(self):
        self._supports_backdrop = is_win11_build_22621_or_later()

    @property
    def supports_mica(self):
        return self._supports_backdrop

    def apply_to_window(self, window):
        hwnd = int(window.winId())
        if not hwnd or not self._supports_backdrop:
            return
        _set_dwm_attribute(hwnd, DWMWA_SYSTEMBACKDROP_TYPE, DWMSBT_MAINWINDOW)
        _set_dwm_attribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, 1)
        _set_dwm_attribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND)

    def update_theme(self, window, dark):
        hwnd = int(window.winId())
        if hwnd and self._supports_backdrop:
            _set_dwm_attribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, 1 if dark else 0)
'''

with open(os.path.join(base, 'ui', 'win11_effects.py'), 'w', encoding='utf-8') as f:
    f.write(win11_effects)
print('win11_effects.py written')

# ===== theme_manager.py =====
theme_manager = '''"""
SmartExtractor - 主题管理器
管理深色/浅色/跟随系统主题切换，生成动态 QSS。
"""
from dataclasses import dataclass
import winreg


@dataclass
class ThemeColors:
    bg_window: str = "#1e1e2e"
    bg_surface: str = "#252536"
    bg_surface_hover: str = "#313244"
    bg_elevated: str = "#45475a"
    bg_input: str = "#313244"
    text_primary: str = "#cdd6f4"
    text_secondary: str = "#bac2de"
    text_tertiary: str = "#a6adc8"
    text_disabled: str = "#6c7086"
    accent: str = "#89b4fa"
    accent_hover: str = "#74c7ec"
    accent_text: str = "#1e1e2e"
    success: str = "#a6e3a1"
    warning: str = "#f9e2af"
    error: str = "#f38ba8"
    info: str = "#89b4fa"
    border: str = "#3a3a55"
    border_focus: str = "#89b4fa"
    progress_bg: str = "#313244"
    progress_chunk: str = "#89b4fa"
    scrollbar_bg: str = "#1e1e2e"
    scrollbar_handle: str = "#45475a"
    scrollbar_handle_hover: str = "#585b70"


DARK_THEME = ThemeColors()

LIGHT_THEME = ThemeColors(
    bg_window="#eff1f5",
    bg_surface="#e6e9ef",
    bg_surface_hover="#ccd0da",
    bg_elevated="#bcc0cc",
    bg_input="#ccd0da",
    text_primary="#4c4f69",
    text_secondary="#5c5f77",
    text_tertiary="#6c6f85",
    text_disabled="#9ca0b0",
    accent="#1e66f5",
    accent_hover="#2a7bff",
    accent_text="#eff1f5",
    success="#40a02b",
    warning="#df8e1d",
    error="#d20f39",
    info="#1e66f5",
    border="#ccd0da",
    border_focus="#1e66f5",
    progress_bg="#ccd0da",
    progress_chunk="#1e66f5",
    scrollbar_bg="#eff1f5",
    scrollbar_handle="#bcc0cc",
    scrollbar_handle_hover="#9ca0b0",
)


class ThemeManager:
    MODE_SYSTEM = "system"
    MODE_DARK = "dark"
    MODE_LIGHT = "light"

    def __init__(self):
        self._mode = self.MODE_DARK
        self._colors = DARK_THEME
        self._system_is_dark = self._detect_system_dark_mode()

    @staticmethod
    def _detect_system_dark_mode():
        try:
            key = winreg.OpenKey(
                winreg.HKEY_CURRENT_USER,
                r"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"
            )
            value, _ = winreg.QueryValueEx(key, "AppsUseLightTheme")
            winreg.CloseKey(key)
            return value == 0
        except (OSError, FileNotFoundError):
            return False

    @property
    def colors(self):
        return self._colors

    @property
    def is_dark(self):
        if self._mode == self.MODE_SYSTEM:
            return self._system_is_dark
        return self._mode == self.MODE_DARK

    def set_mode(self, mode):
        self._mode = mode
        if mode == self.MODE_SYSTEM:
            self._system_is_dark = self._detect_system_dark_mode()
            self._colors = DARK_THEME if self._system_is_dark else LIGHT_THEME
        elif mode == self.MODE_DARK:
            self._colors = DARK_THEME
        else:
            self._colors = LIGHT_THEME

    def generate_qss(self):
        c = self._colors
        cr = 6
        return f"""
            QMainWindow {{ background-color: {c.bg_window}; }}
            QTableView {{
                background-color: {c.bg_surface};
                alternate-background-color: {c.bg_surface_hover};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                font-size: 13px;
                gridline-color: transparent;
            }}
            QTableView::item {{
                padding: 6px 10px;
                border-bottom: 1px solid {c.border};
            }}
            QTableView::item:selected {{
                background-color: {c.bg_elevated};
                color: {c.text_primary};
            }}
            QHeaderView::section {{
                background-color: {c.bg_surface_hover};
                color: {c.text_secondary};
                padding: 8px 10px;
                border: none;
                border-bottom: 2px solid {c.border};
                font-weight: bold;
                font-size: 12px;
            }}
            QPushButton {{
                background-color: {c.bg_elevated};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                padding: 8px 18px;
                font-size: 13px;
                font-weight: 600;
            }}
            QPushButton:hover {{
                background-color: {c.bg_surface_hover};
                border-color: {c.accent};
            }}
            QPushButton:pressed {{ background-color: {c.bg_input}; }}
            QPushButton:disabled {{
                background-color: {c.bg_input};
                color: {c.text_disabled};
                border-color: {c.border};
            }}
            QPushButton#startBtn {{
                background-color: {c.success};
                border-color: {c.success};
                color: {c.accent_text};
                font-weight: bold;
            }}
            QPushButton#startBtn:hover {{ background-color: {c.accent}; }}
            QPushButton#stopBtn {{
                background-color: {c.error};
                border-color: {c.error};
                color: white;
                font-weight: bold;
            }}
            QProgressBar {{
                border: 2px solid {c.border};
                border-radius: {cr}px;
                background-color: {c.progress_bg};
                text-align: center;
                color: {c.text_primary};
                font-weight: bold;
                font-size: 12px;
                height: 22px;
            }}
            QProgressBar::chunk {{
                background-color: {c.progress_chunk};
                border-radius: 4px;
            }}
            QLabel {{ color: {c.text_primary}; font-size: 13px; }}
            QLineEdit {{
                background-color: {c.bg_input};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                padding: 8px 12px;
                font-size: 13px;
            }}
            QLineEdit:focus {{ border-color: {c.accent}; }}
            QTextEdit {{
                background-color: {c.bg_surface};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                font-size: 12px;
                font-family: "Cascadia Code", "Consolas", monospace;
            }}
            QMenuBar {{
                background-color: {c.bg_window};
                color: {c.text_primary};
                border-bottom: 1px solid {c.border};
                padding: 2px;
            }}
            QMenuBar::item:selected {{
                background-color: {c.bg_elevated};
                border-radius: 4px;
            }}
            QMenu {{
                background-color: {c.bg_elevated};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                padding: 4px;
            }}
            QMenu::item:selected {{
                background-color: {c.bg_surface_hover};
                border-radius: 4px;
            }}
            QStatusBar {{
                background-color: {c.bg_window};
                color: {c.text_tertiary};
                border-top: 1px solid {c.border};
                font-size: 12px;
            }}
            QSplitter::handle {{
                background-color: {c.border};
                width: 1px;
            }}
            QTabWidget::pane {{
                border: 1px solid {c.border};
                border-radius: {cr}px;
                background-color: {c.bg_surface};
            }}
            QTabBar::tab {{
                background-color: {c.bg_window};
                color: {c.text_secondary};
                padding: 8px 16px;
                border: none;
                border-bottom: 2px solid transparent;
                font-size: 13px;
            }}
            QTabBar::tab:selected {{
                color: {c.accent};
                border-bottom: 2px solid {c.accent};
            }}
            QTabBar::tab:hover {{
                color: {c.text_primary};
                background-color: {c.bg_surface_hover};
            }}
            QScrollBar:vertical {{
                background-color: {c.scrollbar_bg};
                width: 10px;
                border-radius: 5px;
            }}
            QScrollBar::handle:vertical {{
                background-color: {c.scrollbar_handle};
                border-radius: 5px;
                min-height: 30px;
            }}
            QScrollBar::handle:vertical:hover {{
                background-color: {c.scrollbar_handle_hover};
            }}
            QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {{
                height: 0px;
            }}
        """
'''

with open(os.path.join(base, 'ui', 'theme_manager.py'), 'w', encoding='utf-8') as f:
    f.write(theme_manager)
print('theme_manager.py written')

# ===== queue_persistence.py =====
queue_persistence = '''"""
SmartExtractor - 队列持久化
将队列状态保存到 JSON 并在启动时恢复。
"""
import json
import os
from datetime import datetime


class QueuePersistence:
    """处理队列状态的保存和加载。"""

    def __init__(self, config_dir):
        self._save_path = os.path.join(config_dir, "queue_state.json")

    def save(self, queue_items):
        data = {
            "saved_at": datetime.now().isoformat(),
            "items": [
                {
                    "file_path": item.file_path,
                    "file_name": item.file_name,
                    "file_size": item.file_size,
                    "format_type": item.format_type,
                    "status": "pending",
                }
                for item in queue_items
            ]
        }
        try:
            os.makedirs(os.path.dirname(self._save_path), exist_ok=True)
            tmp_path = self._save_path + ".tmp"
            with open(tmp_path, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
            os.replace(tmp_path, self._save_path)
            return True
        except (IOError, OSError):
            return False

    def load(self):
        if not os.path.exists(self._save_path):
            return []
        try:
            with open(self._save_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return [
                item["file_path"] for item in data.get("items", [])
                if os.path.exists(item.get("file_path", ""))
            ]
        except (json.JSONDecodeError, IOError, KeyError):
            return []

    def clear(self):
        if os.path.exists(self._save_path):
            os.remove(self._save_path)
'''

with open(os.path.join(base, 'core', 'queue_persistence.py'), 'w', encoding='utf-8') as f:
    f.write(queue_persistence)
print('queue_persistence.py written')

print('All batch files written OK')