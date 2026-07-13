"""
SmartExtractor - 队列数据模型
QAbstractTableModel 实现，为 QTableView 提供队列数据。
"""
from PyQt5.QtCore import QAbstractTableModel, Qt, QModelIndex

from core.utils import mask_password


class QueueTableModel(QAbstractTableModel):
    """队列数据模型，提供对 QueueManager.queue 的接口。"""

    COLUMNS = [
        ("", None),
        ("文件名", None),
        ("大小", None),
        ("格式", None),
        ("状态", None),
        ("进度", None),
        ("详情", None),
    ]

    COL_FORMAT_ICON = 0
    COL_FILENAME = 1
    COL_SIZE = 2
    COL_FORMAT = 3
    COL_STATUS = 4
    COL_PROGRESS = 5
    COL_DETAIL = 6

    def __init__(self, queue_manager, parent=None):
        super().__init__(parent)
        self._qm = queue_manager

    def rowCount(self, parent=QModelIndex()):
        if parent.isValid():
            return 0
        return self._qm.total_count

    def columnCount(self, parent=QModelIndex()):
        if parent.isValid():
            return 0
        return len(self.COLUMNS)

    def data(self, index, role=Qt.DisplayRole):
        if not index.isValid() or index.row() >= self._qm.total_count:
            return None

        item = self._qm.queue[index.row()]

        if role == Qt.DisplayRole:
            return self._display_data(index.column(), item)

        if role == Qt.ToolTipRole and index.column() == self.COL_FILENAME:
            return item.file_path

        if role == Qt.UserRole:
            return item

        if role == Qt.UserRole + 1:
            return item.format_type

        if role == Qt.UserRole + 2:
            return item.progress

        if role == Qt.UserRole + 3:
            return item.status

        return None

    def _display_data(self, col, item):
        if col == self.COL_FILENAME:
            return item.file_name
        if col == self.COL_SIZE:
            return item.size_str
        if col == self.COL_FORMAT:
            return item.format_type if item.format_type != "UNKNOWN" else "?"
        if col == self.COL_STATUS:
            return item.status_cn
        if col == self.COL_PROGRESS:
            return item.progress
        if col == self.COL_DETAIL:
            return self._detail_text(item)
        return ""

    def _detail_text(self, item):
        if item.status == "testing":
            if item.current_password:
                log_entry = getattr(item, '_log_entry', None)
                tried = getattr(log_entry, 'passwords_tried', 0) if log_entry else 0
                total = self._qm.password_count
                return f"尝试密码 {tried}/{total}: {mask_password(item.current_password)}"
            return "正在测试密码..."
        if item.status == "extracting" and item.current_password:
            return f"密码: {mask_password(item.current_password)} | {getattr(item, 'speed_mbps', 0):.1f} MB/s"
        if item.status == "failed" and item.error_message:
            return item.error_message[:50]
        if item.status == "done":
            return "✓"
        return ""

    def headerData(self, section, orientation, role=Qt.DisplayRole):
        if orientation == Qt.Horizontal and role == Qt.DisplayRole:
            if 0 <= section < len(self.COLUMNS):
                return self.COLUMNS[section][0]
        return None

    def refresh_row(self, row):
        if 0 <= row < self.rowCount():
            self.dataChanged.emit(
                self.index(row, 0),
                self.index(row, self.columnCount() - 1)
            )

    def refresh_all(self):
        self.beginResetModel()
        self.endResetModel()
