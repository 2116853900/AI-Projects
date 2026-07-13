import os

base = r'C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor'

# ===== delegates.py =====
delegates_content = '''"""
SmartExtractor - 自定义项委托
QStyledItemDelegate 实现，处理进度条、格式图标和状态颜色。
"""
from PyQt5.QtWidgets import QStyledItemDelegate, QStyle, QApplication, QStyleOptionProgressBar
from PyQt5.QtCore import Qt, QRect, QRectF
from PyQt5.QtGui import QColor, QPainter, QPen, QFont, QPixmap

FORMAT_COLORS = {
    "ZIP": QColor("#e5c890"),
    "RAR": QColor("#d20f39"),
    "RAR5": QColor("#d20f39"),
    "7Z": QColor("#1e66f5"),
    "TAR": QColor("#40a02b"),
    "GZ": QColor("#df8e1d"),
    "BZ2": QColor("#fe640b"),
    "XZ": QColor("#209fb5"),
    "Z": QColor("#7287fd"),
    "ARJ": QColor("#dd7878"),
    "CAB": QColor("#8839ef"),
    "ISO": QColor("#179299"),
    "LZH": QColor("#ea76cb"),
    "ZSTD": QColor("#a6e3a1"),
    "WIM": QColor("#89b4fa"),
    "UNKNOWN": QColor("#6c7086"),
}

STATUS_COLORS = {
    "done": QColor("#a6e3a1"),
    "failed": QColor("#f38ba8"),
    "extracting": QColor("#89b4fa"),
    "testing": QColor("#f9e2af"),
    "pending": QColor("#a6adc8"),
}

STATUS_BG_COLORS = {
    "done": QColor(166, 227, 161, 30),
    "failed": QColor(243, 139, 168, 30),
    "extracting": QColor(137, 180, 250, 30),
    "testing": QColor(249, 226, 175, 30),
}


class QueueItemDelegate(QStyledItemDelegate):
    """QueueTableModel 的自定义委托，处理进度条绘制和格式图标。"""

    _text_color = QColor(205, 214, 244)
    _subtext_color = QColor(166, 173, 200)
    _surface_color = QColor(49, 50, 68)
    _base_color = QColor(30, 30, 46)
    _overlay_color = QColor(69, 71, 90)
    _border_color = QColor(58, 58, 85)
    _progress_bg = QColor(49, 50, 68)
    _progress_chunk = QColor(137, 180, 250)
    _row_height = 48

    def __init__(self, parent=None):
        super().__init__(parent)
        self._format_pixmaps = {}
        self._build_format_icons()

    def _build_format_icons(self):
        """预渲染格式色块图标（32x32 圆角矩形，带 2 字符标签）。"""
        for fmt, color in FORMAT_COLORS.items():
            pixmap = QPixmap(32, 32)
            pixmap.fill(Qt.transparent)
            painter = QPainter(pixmap)
            painter.setRenderHint(QPainter.Antialiasing)
            painter.setBrush(color)
            painter.setPen(Qt.NoPen)
            painter.drawRoundedRect(QRectF(0, 0, 32, 32), 6, 6)
            label = fmt[:2] if len(fmt) >= 2 else fmt
            painter.setPen(QColor("white"))
            font = QFont("Segoe UI Variable", 9, QFont.Bold)
            painter.setFont(font)
            painter.drawText(QRectF(0, 0, 32, 32), Qt.AlignCenter, label)
            painter.end()
            self._format_pixmaps[fmt] = pixmap

    @classmethod
    def update_colors(cls, theme_colors):
        """更新主题颜色（用于深色/浅色切换）。"""
        cls._text_color = theme_colors.get("text", cls._text_color)
        cls._subtext_color = theme_colors.get("subtext", cls._subtext_color)
        cls._surface_color = theme_colors.get("surface", cls._surface_color)
        cls._base_color = theme_colors.get("base", cls._base_color)
        cls._overlay_color = theme_colors.get("overlay", cls._overlay_color)
        cls._border_color = theme_colors.get("border", cls._border_color)
        cls._progress_bg = theme_colors.get("progress_bg", cls._progress_bg)
        cls._progress_chunk = theme_colors.get("progress_chunk", cls._progress_chunk)

    def paint(self, painter, option, index):
        painter.save()
        painter.setClipRect(option.rect)

        col = index.column()
        if col == 0:
            self._paint_format_icon(painter, option, index)
        elif col == 4:
            self._paint_status(painter, option, index)
        elif col == 5:
            self._paint_progress(painter, option, index)
        else:
            super().paint(painter, option, index)

        painter.restore()

    def _paint_format_icon(self, painter, option, index):
        fmt = index.data(Qt.UserRole + 1) or "UNKNOWN"
        pixmap = self._format_pixmaps.get(fmt, self._format_pixmaps["UNKNOWN"])
        if pixmap:
            x = option.rect.center().x() - pixmap.width() // 2
            y = option.rect.center().y() - pixmap.height() // 2
            painter.drawPixmap(x, y, pixmap)

    def _paint_status(self, painter, option, index):
        status = index.data(Qt.UserRole + 3) or "pending"
        status_text = index.data(Qt.DisplayRole) or ""
        bg_color = STATUS_BG_COLORS.get(status, STATUS_BG_COLORS["pending"])
        fg_color = STATUS_COLORS.get(status, STATUS_COLORS["pending"])
        painter.setRenderHint(QPainter.Antialiasing)
        painter.setBrush(bg_color)
        painter.setPen(Qt.NoPen)
        badge_rect = QRectF(option.rect).adjusted(4, 6, -4, -6)
        painter.drawRoundedRect(badge_rect, 4, 4)
        painter.setPen(fg_color)
        font = QFont("Segoe UI Variable", 12)
        painter.setFont(font)
        painter.drawText(badge_rect, Qt.AlignCenter, status_text)

    def _paint_progress(self, painter, option, index):
        progress = index.data(Qt.UserRole + 2) or 0
        status = index.data(Qt.UserRole + 3) or "pending"
        painter.fillRect(option.rect, self._surface_color)
        progress_option = QStyleOptionProgressBar()
        progress_option.rect = QRect(option.rect).adjusted(8, 10, -8, -10)
        progress_option.minimum = 0
        progress_option.maximum = 100
        progress_option.progress = progress
        progress_option.textVisible = True
        progress_option.text = f"{progress}%"
        progress_option.textAlignment = Qt.AlignCenter
        if status == "done":
            progress_option.palette.setColor(
                progress_option.palette.Highlight, QColor("#a6e3a1"))
        elif status == "failed":
            progress_option.palette.setColor(
                progress_option.palette.Highlight, QColor("#f38ba8"))
        QApplication.style().drawControl(
            QStyle.CE_ProgressBar, progress_option, painter)

    def sizeHint(self, option, index):
        return option.rect.adjusted(0, 0, 0, self._row_height - option.rect.height()).size()
'''

with open(os.path.join(base, 'ui', 'delegates.py'), 'w', encoding='utf-8') as f:
    f.write(delegates_content)
print('delegates.py written')

# ===== test_delegates.py =====
test_delegates_content = '''# tests/test_delegates.py
import sys
import pytest
from PyQt5.QtCore import Qt, QModelIndex, QRect, QSize
from PyQt5.QtGui import QPainter, QPixmap
from PyQt5.QtWidgets import QApplication, QStyleOptionViewItem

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
        option.state = QStyleOptionViewItem.State_Enabled
        index = QModelIndex()
        try:
            delegate.paint(painter, option, index)
        except Exception as e:
            pytest.fail(f"paint() raised: {e}")
        finally:
            painter.end()

    def test_update_colors_changes_class_variables(self):
        old_text = QueueItemDelegate._text_color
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
        QueueItemDelegate._text_color = old_text
'''

with open(os.path.join(base, 'tests', 'test_delegates.py'), 'w', encoding='utf-8') as f:
    f.write(test_delegates_content)
print('test_delegates.py written')

print('All A2 files written OK')