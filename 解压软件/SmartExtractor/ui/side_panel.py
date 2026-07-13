"""
SmartExtractor - 侧边面板组件
包含统计面板、日志面板和密码库管理面板。
"""
from PyQt5.QtWidgets import (
    QWidget, QVBoxLayout, QHBoxLayout, QLabel, QTabWidget,
    QTableView, QHeaderView, QListWidget, QListWidgetItem,
    QPushButton, QLineEdit, QComboBox, QMessageBox, QFileDialog,
    QAbstractItemView
)
from PyQt5.QtCore import Qt, QAbstractTableModel, QModelIndex, pyqtSignal, QRect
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
        value_label.setObjectName(title + "_value")
        card_layout.addWidget(title_label)
        card_layout.addWidget(value_label)
        return card

    def update_stats(self, queue_items):
        self._stats = {"done": 0, "failed": 0, "extracting": 0, "testing": 0, "pending": 0}
        for item in queue_items:
            if item.status in self._stats:
                self._stats[item.status] += 1

        done_label = self._done_card.findChild(QLabel, "完成_value")
        done_label.setText(str(self._stats["done"]))
        fail_label = self._fail_card.findChild(QLabel, "失败_value")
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
        entries = self._logger.get_info_entries()[-500:]
        if self._filter_level == "all":
            return entries
        if self._filter_level == "ERROR":
            return [e for e in entries if "[ERROR]" in e or "错误" in e or "失败" in e]
        if self._filter_level == "SUCCESS":
            return [e for e in entries if "完成" in e or "成功" in e]
        if self._filter_level == "WARNING":
            return [e for e in entries if "WARNING" in e or "警告" in e]
        if self._filter_level == "INFO":
            return [e for e in entries if "[ERROR]" not in e and "错误" not in e and "失败" not in e]
        return entries

    def data(self, index, role=Qt.DisplayRole):
        if not index.isValid():
            return None
        entries = self._get_filtered()
        if index.row() >= len(entries):
            return None
        entry = entries[index.row()]
        if role == Qt.DisplayRole:
            if index.column() == 0:
                # 提取时间戳
                return entry[:8] if len(entry) >= 8 else entry
            if index.column() == 1:
                if "[ERROR]" in entry or "错误" in entry or "失败" in entry:
                    return "ERROR"
                return "INFO"
            if index.column() == 2:
                return entry
        if role == Qt.ForegroundRole:
            if "[ERROR]" in entry or "错误" in entry or "失败" in entry:
                return QBrush(QColor("#f38ba8"))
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
        passwords = self._pm.get_passwords()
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
            self._pm.add_password(text)
            self.password_added.emit(text)
            self._refresh_list()

    def _remove_selected(self):
        for item in self._list.selectedItems():
            self._pm.remove_password(item.text())
            self.password_removed.emit(item.text())
        self._refresh_list()

    def _import_passwords(self):
        path, _ = QFileDialog.getOpenFileName(self, "导入密码", "", "文本文件 (*.txt);;所有文件 (*)")
        if path:
            count = self._pm.import_from_file(path)
            if count > 0:
                self._refresh_list()
                QMessageBox.information(self, "导入完成", f"成功导入 {count} 个密码。")
            else:
                QMessageBox.warning(self, "导入失败", "没有找到有效密码或格式错误。")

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

    def show_preview(self, filename, content):
        self.setCurrentWidget(self._log)
        self._logger.info(f"预览: {filename}\n{content[:2000]}")
        self._log.refresh()

    def refresh_password_list(self):
        """刷新密码库列表（供 MainWindow 调用）。"""
        if hasattr(self, '_password'):
            self._password._refresh_list()

    def refresh_log(self):
        """刷新日志面板（供 MainWindow 调用）。"""
        if hasattr(self, '_log'):
            self._log.refresh()
