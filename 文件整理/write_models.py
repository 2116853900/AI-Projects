import os, subprocess

base = r'C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor'

model_content = '''"""
SmartExtractor - 队列数据模型
QAbstractTableModel 实现，为 QTableView 提供队列数据。
"""
from PyQt5.QtCore import QAbstractTableModel, Qt, QModelIndex, QVariant


class QueueTableModel(QAbstractTableModel):
    """队列数据模型，提供对 QueueManager.queue 的接口。"""

    COLUMNS = [
        ("", None),
        ("\u6587\u4ef6\u540d", None),
        ("\u5927\u5c0f", None),
        ("\u683c\u5f0f", None),
        ("\u72b6\u6001", None),
        ("\u8fdb\u5ea6", None),
        ("\u8be6\u60c5", None),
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
                tried = getattr(item, 'passwords_tried', 0)
                total = getattr(self._qm, 'password_manager', None)
                total = total.count() if total else 0
                return f"\u5c1d\u8bd5\u5bc6\u7801 {tried}/{total}: {item.current_password}"
            return "\u6b63\u5728\u6d4b\u8bd5\u5bc6\u7801..."
        if item.status == "extracting" and item.current_password:
            return f"\u5bc6\u7801: {item.current_password} | {item.speed_mbps:.1f} MB/s"
        if item.status == "failed" and item.error_message:
            return item.error_message[:50]
        if item.status == "done":
            return "\u2713"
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
'''

with open(os.path.join(base, 'ui', 'models.py'), 'w', encoding='utf-8') as f:
    f.write(model_content)
print('models.py written OK')

result = subprocess.run(
    ['python', '-m', 'pytest', 'tests/test_models.py', '-v', '--tb=short'],
    cwd=base, capture_output=True, text=True, timeout=30
)
print(result.stdout)
if result.stderr:
    print("STDERR:", result.stderr[-500:])