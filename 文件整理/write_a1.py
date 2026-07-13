import os

base = r'C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor'

# Write test_models.py
test_content = r'''# tests/test_models.py
import sys
import pytest
from unittest.mock import MagicMock
from PyQt5.QtCore import Qt, QModelIndex
from PyQt5.QtWidgets import QApplication

_app = QApplication.instance()
if _app is None:
    _app = QApplication(sys.argv)

from ui.models import QueueTableModel


class MockQueueItem:
    def __init__(self, file_name, file_path, file_size, size_str,
                 format_type, status, progress, current_password=None,
                 error_message=None, speed_mbps=0.0, status_cn=""):
        self.file_name = file_name
        self.file_path = file_path
        self.file_size = file_size
        self.size_str = size_str
        self.format_type = format_type
        self.status = status
        self.progress = progress
        self.current_password = current_password
        self.error_message = error_message
        self.speed_mbps = speed_mbps
        self.status_cn = status_cn


class MockQueueManager:
    def __init__(self, items):
        self.queue = list(items)
        self.total_count = len(items)


def make_item(name="test.zip", status="pending", progress=0, fmt="ZIP"):
    return MockQueueItem(
        file_name=name,
        file_path=f"C:\\test\\{name}",
        file_size=1024 * 1024,
        size_str="1.0 MB",
        format_type=fmt,
        status=status,
        progress=progress,
        status_cn={"pending": "等待中", "done": "已完成", "extracting": "解压中",
                    "failed": "失败", "testing": "测试密码"}.get(status, status),
    )


class TestQueueTableModel:

    def test_row_count_matches_queue(self):
        items = [make_item(f"file{i}.zip") for i in range(3)]
        qm = MockQueueManager(items)
        model = QueueTableModel(qm)
        assert model.rowCount() == 3

    def test_column_count_is_7(self):
        qm = MockQueueManager([])
        model = QueueTableModel(qm)
        assert model.columnCount() == 7

    def test_data_display_role_file_name(self):
        item = make_item("archive.rar", fmt="RAR")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 1)
        assert model.data(idx, Qt.DisplayRole) == "archive.rar"

    def test_data_display_role_size(self):
        item = make_item("big.7z", fmt="7Z")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 2)
        assert model.data(idx, Qt.DisplayRole) == "1.0 MB"

    def test_data_display_role_format(self):
        item = make_item("data.tar", fmt="TAR")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 3)
        assert model.data(idx, Qt.DisplayRole) == "TAR"

    def test_data_display_role_unknown_format(self):
        item = make_item("data.xyz", fmt="UNKNOWN")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 3)
        assert model.data(idx, Qt.DisplayRole) == "?"

    def test_data_user_role_returns_item(self):
        item = make_item("test.zip")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 0)
        assert model.data(idx, Qt.UserRole) is item

    def test_data_user_role_1_format_type(self):
        item = make_item("test.rar", fmt="RAR")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 0)
        assert model.data(idx, Qt.UserRole + 1) == "RAR"

    def test_data_user_role_2_progress(self):
        item = make_item("test.zip", progress=75)
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 0)
        assert model.data(idx, Qt.UserRole + 2) == 75

    def test_data_user_role_3_status(self):
        item = make_item("test.zip", status="extracting")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 0)
        assert model.data(idx, Qt.UserRole + 3) == "extracting"

    def test_tooltip_role_returns_file_path(self):
        item = make_item("test.zip")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 1)
        assert model.data(idx, Qt.ToolTipRole) == "C:\\test\\test.zip"

    def test_header_data_labels(self):
        qm = MockQueueManager([])
        model = QueueTableModel(qm)
        assert model.headerData(1, Qt.Horizontal, Qt.DisplayRole) == "文件名"
        assert model.headerData(2, Qt.Horizontal, Qt.DisplayRole) == "大小"
        assert model.headerData(3, Qt.Horizontal, Qt.DisplayRole) == "格式"

    def test_detail_text_testing(self):
        item = make_item("locked.zip", status="testing")
        item.current_password = "123456"
        item.passwords_tried = 3
        qm = MockQueueManager([item])
        qm.password_manager = MagicMock()
        qm.password_manager.count.return_value = 8
        model = QueueTableModel(qm)
        idx = model.index(0, 6)
        result = model.data(idx, Qt.DisplayRole)
        assert "123456" in result
        assert "3/8" in result

    def test_detail_text_done(self):
        item = make_item("done.zip", status="done")
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 6)
        assert model.data(idx, Qt.DisplayRole) == "\u2713"

    def test_detail_text_failed(self):
        item = make_item("bad.zip", status="failed")
        item.error_message = "密码错误"
        qm = MockQueueManager([item])
        model = QueueTableModel(qm)
        idx = model.index(0, 6)
        assert "密码错误" in model.data(idx, Qt.DisplayRole)

    def test_refresh_row_emits_data_changed(self):
        items = [make_item("test.zip")]
        qm = MockQueueManager(items)
        model = QueueTableModel(qm)
        signals_received = []
        model.dataChanged.connect(
            lambda top_left, bottom_right: signals_received.append((top_left.row(), bottom_right.row())))
        model.refresh_row(0)
        assert len(signals_received) == 1
        assert signals_received[0] == (0, 6)

    def test_refresh_all_emits_model_reset(self):
        qm = MockQueueManager([])
        model = QueueTableModel(qm)
        reset_flag = {"called": False}
        model.modelReset.connect(lambda: reset_flag.update({"called": True}))
        model.refresh_all()
        assert reset_flag["called"]

    def test_invalid_index_returns_none(self):
        qm = MockQueueManager([])
        model = QueueTableModel(qm)
        idx = model.index(999, 0)
        assert model.data(idx, Qt.DisplayRole) is None
'''

with open(os.path.join(base, 'tests', 'test_models.py'), 'w', encoding='utf-8') as f:
    f.write(test_content)
print('test_models.py written OK')