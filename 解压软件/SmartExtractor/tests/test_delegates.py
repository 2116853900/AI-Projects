# tests/test_delegates.py
import sys
import pytest
from PyQt5.QtCore import Qt, QModelIndex, QRect, QSize
from PyQt5.QtGui import QPainter, QPixmap
from PyQt5.QtWidgets import QApplication, QStyleOptionViewItem, QStyle

_app = QApplication.instance()
if _app is None:
    _app = QApplication(sys.argv)

from ui.delegates import QueueItemDelegate, FORMAT_COLORS, STATUS_COLORS


class TestQueueItemDelegate:

    def test_format_colors_covers_common_types(self):
        for fmt in ["ZIP", "RAR", "7Z", "TAR", "GZ", "BZ2", "XZ", "ISO", "UNKNOWN"]:
            assert fmt in FORMAT_COLORS, f"Missing format color: {fmt}"

    def test_status_colors_covers_all_statuses(self):
        for status in ["done", "failed", "extracting", "testing", "pending"]:
            assert status in STATUS_COLORS, f"Missing status color: {status}"

    def test_format_pixmaps_created(self):
        delegate = QueueItemDelegate()
        for fmt in ["ZIP", "RAR", "7Z", "UNKNOWN"]:
            assert fmt in delegate._format_pixmaps, f"Missing pixmap: {fmt}"
            assert not delegate._format_pixmaps[fmt].isNull()

    def test_size_hint_returns_row_height(self):
        delegate = QueueItemDelegate()
        option = QStyleOptionViewItem()
        option.rect = QRect(0, 0, 100, 20)
        index = QModelIndex()
        size = delegate.sizeHint(option, index)
        assert size.height() == 48

    def test_paint_does_not_throw(self):
        delegate = QueueItemDelegate()
        pixmap = QPixmap(400, 48)
        painter = QPainter(pixmap)
        option = QStyleOptionViewItem()
        option.rect = QRect(0, 0, 400, 48)
        option.state = QStyle.State_Enabled
        from PyQt5.QtCore import QAbstractTableModel
        # Create a minimal model with valid index
        class DummyModel(QAbstractTableModel):
            def rowCount(self, parent=QModelIndex()):
                return 1
            def columnCount(self, parent=QModelIndex()):
                return 7
        model = DummyModel()
        index = model.index(0, 1)  # Use column 1 (filename) which uses default paint
        try:
            delegate.paint(painter, option, index)
        except Exception as e:
            pytest.fail(f"paint() raised: {e}")
        finally:
            painter.end()

    def test_update_colors_changes_class_variables(self):
        originals = {}
        for k in ["_text_color", "_subtext_color", "_surface_color", "_base_color",
                   "_overlay_color", "_border_color", "_progress_bg", "_progress_chunk"]:
            originals[k] = getattr(QueueItemDelegate, k)
        QueueItemDelegate.update_colors({
            "text": Qt.red,
            "subtext": Qt.blue,
            "surface": Qt.green,
            "base": Qt.yellow,
            "overlay": Qt.cyan,
            "border": Qt.magenta,
            "progress_bg": Qt.gray,
            "progress_chunk": Qt.darkGray,
        })
        assert QueueItemDelegate._text_color == Qt.red
        for k, v in originals.items():
            setattr(QueueItemDelegate, k, v)
