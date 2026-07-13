# SmartExtractor Win11 设计规范 + 2K 屏幕 UI 优化实现计划

> **For agentic workers:** 使用 TDD 红-绿-重构循环实现每个任务。步骤使用 checkbox (`- [ ]`) 语法跟踪进度。

**Goal:** 将 SmartExtractor 从单窗口堆叠式布局重构为三区 Model/View/Delegate 架构，全面适配 Win11 设计规范（Mica 材质、Segoe UI Variable 字体、Fluent 图标、圆角、深色/浅色主题），并针对 2K 屏幕（2560×1440）优化布局。

**Architecture:** 采用 QTableView + QAbstractTableModel + QStyledItemDelegate 替代 QTableWidget + setCellWidget，使用 QSplitter 实现 70/30 可调左右面板，右侧面板通过 QTabWidget 集成统计/日志/密码库。主题系统通过 ThemeManager 集中管理 QSS 动态生成，Mica 材质通过 ctypes 调用 DwmSetWindowAttribute API 实现。

**Tech Stack:** Python 3.10 + PyQt5 + 7-Zip 23.01 + ctypes (Win32 API) + QtAwesome (Fluent 图标) + pytest

---

## 当前状态分析

### 现有架构问题

| 问题 | 影响 | 计划修复 |
|------|------|----------|
| `setCellWidget` 嵌入进度条 | 100+ 条目时渲染性能急剧下降 | 改为 QStyledItemDelegate 自定义绘制 |
| Catppuccin Mocha QSS 硬编码 | 无法切换主题，无浅色模式 | 改为 ThemeManager 动态生成 QSS |
| QTableWidget 无模型/视图分离 | `_rebuild_table()` 每次全量重建 | 改为 QTableView + QAbstractTableModel |
| QTimer 200ms 轮询 `_refresh_ui()` | 无变化时持续触发重绘，浪费资源 | 改为事件驱动更新（QueueManager 信号） |
| 无 Win11 原生 API 集成 | 纯色背景，无 Mica 材质/圆角/暗色标题栏 | 通过 ctypes 调用 DwmSetWindowAttribute |
| 右键菜单仅 3 项（上移/下移/移除） | 交互功能不足 | 扩展为 8 项（重新解压/定位/复制/密码库/预览） |
| 模态对话框（密码库/设置） | 信息跳出主窗口 | 改为侧边栏 QTabWidget 面板 |
| 无队列持久化 | 关闭窗口丢失队列 | 添加 JSON 自动保存/恢复 |
| 拖拽无视觉反馈 | 用户不确定是否可接受文件 | 添加半透明 DragOverlay 动画 |

### 现有文件清单

| 文件 | 行数 | 职责 | 变更类型 |
|------|------|------|----------|
| `main.py` | 74 | 入口，字体，初始化 | 修改 |
| `ui/main_window.py` | 855 | 主窗口布局，信号连接，QSS | 大幅重构 |
| `ui/dialogs.py` | 294 | PasswordDialog, SettingsDialog | 修改（部分功能迁移） |
| `core/queue_manager.py` | 549 | QueueItem, ExtractWorker, QueueManager | 修改（添加字段） |
| `core/config_manager.py` | 94 | JSON 配置持久化 | 修改（添加配置键） |
| `core/logger.py` | 154 | 日志系统 | 修改（添加结构化接口） |
| `SmartExtractor.spec` | - | PyInstaller 打包规范 | 修改 |

---

## 关键技术研究

### Win11 Mica 材质实现

Windows 11 Build 22621+ 引入 `DWMWA_SYSTEMBACKDROP_TYPE`（值 38），枚举：

| 常量 | 值 | 效果 |
|------|-----|------|
| `DWMSBT_MAINWINDOW` | 2 | Mica（默认变体） |
| `DWMSBT_TRANSIENTWINDOW` | 3 | Acrylic（桌面） |
| `DWMSBT_TABBEDWINDOW` | 4 | Mica Alt |

通过 ctypes 直接调用 `dwmapi.dll` 的 `DwmSetWindowAttribute`，无需 `pywin32` 依赖。检测 `platform.version()` 构建号 ≥ 22621 判断是否支持，不支持时回退纯色背景。

### QStyledItemDelegate 性能最佳实践

1. 使用 QPainter 直接绘制，零控件开销
2. 缓存 QColor/QFont/QPen 实例，不在 paint() 内创建
3. 使用 `painter.save()`/`painter.restore()` + `setClipRect`
4. `sizeHint()` 返回缓存值，不动态计算
5. `setUniformRowHeights(True)` 大幅提升性能
6. 所有数据预加载到模型，paint() 内不做 I/O

---

## 文件结构设计

```
SmartExtractor/
├── main.py                          # [修改] 入口，字体，Mica 初始化
├── SmartExtractor.spec              # [修改] PyInstaller 规范
├── config/
│   ├── config.json                  # [现有]
│   ├── passwords.json               # [现有]
│   └── queue_state.json             # [新增] 队列持久化
├── core/
│   ├── config_manager.py            # [修改] 添加 theme_mode 等配置键
│   ├── queue_manager.py             # [修改] QueueItem 添加 passwords_tried
│   ├── queue_persistence.py         # [新增] 队列 JSON 保存/加载
│   └── logger.py                    # [修改] 添加结构化日志接口
├── ui/
│   ├── main_window.py               # [大幅重构] 三区布局，QTableView
│   ├── models.py                    # [新增] QueueTableModel
│   ├── delegates.py                 # [新增] QueueItemDelegate
│   ├── side_panel.py                # [新增] 统计/日志/密码面板
│   ├── win11_effects.py             # [新增] MicaWindowHelper
│   └── theme_manager.py             # [新增] ThemeManager + QSS 生成器
└── tests/
    ├── test_models.py               # [新增]
    ├── test_delegates.py            # [新增]
    ├── test_theme_manager.py         # [新增]
    ├── test_win11_effects.py         # [新增]
    └── test_queue_persistence.py     # [新增]
```

---

## 阶段 A: 架构重构（核心）

### Task A1: 创建 QueueTableModel (QAbstractTableModel)

**Files:**
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\models.py`
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\tests\test_models.py`

- [ ] **Step 1: 编写测试文件**

```python
# tests/test_models.py
import sys
import pytest
from unittest.mock import MagicMock
from PyQt5.QtCore import Qt, QModelIndex
from PyQt5.QtWidgets import QApplication

# 确保 QApplication 存在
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
        assert model.data(idx, Qt.DisplayRole) == "✓"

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
        reset_called = False
        model.modelReset.connect(lambda: setattr(sys.modules[__name__], 'reset_flag', True))
        model.refresh_all()
        # refresh_all() 调用 beginResetModel/endResetModel

    def test_invalid_index_returns_none(self):
        qm = MockQueueManager([])
        model = QueueTableModel(qm)
        idx = model.index(999, 0)
        assert model.data(idx, Qt.DisplayRole) is None
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor
python -m pytest tests/test_models.py -v
```

Expected: 全部 FAIL（QueueTableModel 尚未定义）

- [ ] **Step 3: 实现 QueueTableModel**

```python
# ui/models.py
"""
SmartExtractor - 队列数据模型
QAbstractTableModel 实现，为 QTableView 提供队列数据。
"""
from PyQt5.QtCore import QAbstractTableModel, Qt, QModelIndex, QVariant


class QueueTableModel(QAbstractTableModel):
    """队列数据模型，提供对 QueueManager.queue 的接口。"""

    COLUMNS = [
        ("", None),          # 0: 格式图标（装饰）
        ("文件名", None),     # 1: 文件名
        ("大小", None),       # 2: 格式化文件大小
        ("格式", None),       # 3: 格式类型字符串
        ("状态", None),       # 4: 状态字符串
        ("进度", None),       # 5: 进度百分比 (0-100)
        ("详情", None),       # 6: 密码/速度/错误详情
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
                return f"尝试密码 {tried}/{total}: {item.current_password}"
            return "正在测试密码..."
        if item.status == "extracting" and item.current_password:
            return f"密码: {item.current_password} | {item.speed_mbps:.1f} MB/s"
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
        """通知视图指定行已更改。"""
        if 0 <= row < self.rowCount():
            self.dataChanged.emit(
                self.index(row, 0),
                self.index(row, self.columnCount() - 1)
            )

    def refresh_all(self):
        """通知视图整个模型已更改。"""
        self.beginResetModel()
        self.endResetModel()
```

- [ ] **Step 4: 运行测试确认通过**

```bash
python -m pytest tests/test_models.py -v
```

Expected: 全部 PASS

- [ ] **Step 5: 提交**

```bash
git add ui/models.py tests/test_models.py
git commit -m "feat: add QueueTableModel with QAbstractTableModel for queue data"
```

---

### Task A2: 创建 QueueItemDelegate (QStyledItemDelegate)

**Files:**
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\delegates.py`
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\tests\test_delegates.py`

- [ ] **Step 1: 编写测试文件**

```python
# tests/test_delegates.py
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
        # 不应抛出异常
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
        # 恢复
        QueueItemDelegate._text_color = old_text
```

- [ ] **Step 2: 运行测试确认失败**

```bash
python -m pytest tests/test_delegates.py -v
```

Expected: FAIL（QueueItemDelegate 尚未定义）

- [ ] **Step 3: 实现 QueueItemDelegate**

```python
# ui/delegates.py
"""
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
```

- [ ] **Step 4: 运行测试确认通过**

```bash
python -m pytest tests/test_delegates.py -v
```

Expected: 全部 PASS

- [ ] **Step 5: 提交**

```bash
git add ui/delegates.py tests/test_delegates.py
git commit -m "feat: add QueueItemDelegate with custom progress bar and format icon rendering"
```

---

### Task A3: 创建侧边面板组件

**Files:**
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\side_panel.py`

- [ ] **Step 1: 实现 StatsPanel**

```python
# ui/side_panel.py (部分)
"""
SmartExtractor - 侧边面板组件
包含统计面板、日志面板和密码库管理面板。
"""
from PyQt5.QtWidgets import (
    QWidget, QVBoxLayout, QHBoxLayout, QLabel, QTabWidget,
    QTableView, QHeaderView, QListWidget, QListWidgetItem,
    QPushButton, QLineEdit, QComboBox, QMessageBox, QFileDialog,
    QAbstractItemView, QCheckBox
)
from PyQt5.QtCore import Qt, QAbstractTableModel, QModelIndex, QVariant, pyqtSignal
from PyQt5.QtGui import QColor, QPainter, QPen, QFont, QBrush


class StatsPanel(QWidget):
    """统计面板：饼图 + 摘要卡片。"""

    def __init__(self, parent=None):
        super().__init__(parent)
        self._stats = {"done": 0, "failed": 0, "extracting": 0, "testing": 0, "pending": 0}
        self._avg_speed = 0.0
        self._elapsed = "00:00:00"
        self._password_hit_rate = 0.0
        self._setup_ui()

    def _setup_ui(self):
        layout = QVBoxLayout(self)
        layout.setContentsMargins(16, 16, 16, 16)

        # 完成/失败 卡片
        cards_layout = QHBoxLayout()
        self._done_card = self._make_card("完成", "0", "#a6e3a1")
        self._fail_card = self._make_card("失败", "0", "#f38ba8")
        cards_layout.addWidget(self._done_card)
        cards_layout.addWidget(self._fail_card)
        layout.addLayout(cards_layout)

        # 饼图区域
        self._chart = PieChartWidget()
        self._chart.setFixedHeight(180)
        layout.addWidget(self._chart)

        # 摘要信息
        self._avg_speed_label = QLabel("平均速度: -- MB/s")
        self._avg_speed_label.setStyleSheet("font-size: 13px; color: #a6adc8;")
        layout.addWidget(self._avg_speed_label)

        self._elapsed_label = QLabel("耗时: 00:00:00")
        self._elapsed_label.setStyleSheet("font-size: 13px; color: #a6adc8;")
        layout.addWidget(self._elapsed_label)

        self._hit_rate_label = QLabel("密码命中率: --%")
        self._hit_rate_label.setStyleSheet("font-size: 13px; color: #a6adc8;")
        layout.addWidget(self._hit_rate_label)

        layout.addStretch()

    def _make_card(self, title, value, color):
        """创建统计卡片。"""
        card = QWidget()
        card.setStyleSheet(
            f"background-color: #313244; border-radius: 8px; padding: 12px;")
        card_layout = QVBoxLayout(card)
        card_layout.setSpacing(4)
        title_label = QLabel(title)
        title_label.setStyleSheet("font-size: 12px; color: #a6adc8;")
        title_label.setAlignment(Qt.AlignCenter)
        value_label = QLabel(value)
        value_label.setStyleSheet(
            f"font-size: 28px; font-weight: bold; color: {color};")
        value_label.setAlignment(Qt.AlignCenter)
        card_layout.addWidget(title_label)
        card_layout.addWidget(value_label)
        return card

    def update_stats(self, queue_items):
        """从队列项更新统计数据。"""
        self._stats = {"done": 0, "failed": 0, "extracting": 0, "testing": 0, "pending": 0}
        for item in queue_items:
            if item.status in self._stats:
                self._stats[item.status] += 1

        # 更新卡片
        done_label = self._done_card.findChildren(QLabel)[1]
        done_label.setText(str(self._stats["done"]))
        fail_label = self._fail_card.findChildren(QLabel)[1]
        fail_label.setText(str(self._stats["failed"]))

        # 更新饼图
        self._chart.set_data(self._stats)

        # 更新摘要
        self._avg_speed_label.setText(f"平均速度: {self._avg_speed:.1f} MB/s")
        self._elapsed_label.setText(f"耗时: {self._elapsed}")
        total_attempts = self._stats["done"] + self._stats["failed"]
        if total_attempts > 0:
            rate = self._stats["done"] / total_attempts * 100
            self._hit_rate_label.setText(f"密码命中率: {rate:.0f}%")


class PieChartWidget(QWidget):
    """简单的饼图控件（QPainter 绘制，无需 matplotlib）。"""

    COLORS = [
        QColor("#a6e3a1"),  # done - green
        QColor("#f38ba8"),  # failed - red
        QColor("#89b4fa"),  # extracting - blue
        QColor("#f9e2af"),  # testing - yellow
        QColor("#a6adc8"),  # pending - gray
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

        start_angle = 90 * 16  # 从顶部开始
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

        # 图例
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
```

- [ ] **Step 2: 实现 LogPanel**

```python
# ui/side_panel.py (继续)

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
        entries = self._get_filtered()
        return len(entries)

    def columnCount(self, parent=QModelIndex()):
        return 3

    def _get_filtered(self):
        if self._filter_level == "all":
            return self._logger.entries[-500:]  # 限制 500 条
        return [e for e in self._logger.entries[-500:]
                if e.get("level", "INFO") == self._filter_level]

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

        # 过滤栏
        filter_layout = QHBoxLayout()
        self._filter_combo = QComboBox()
        self._filter_combo.addItems(["全部", "ERROR", "SUCCESS", "WARNING", "INFO"])
        self._filter_combo.currentTextChanged.connect(self._on_filter_changed)
        filter_layout.addWidget(QLabel("级别:"))
        filter_layout.addWidget(self._filter_combo)
        filter_layout.addStretch()
        layout.addLayout(filter_layout)

        # 日志表格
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
```

- [ ] **Step 3: 实现 PasswordPanel**

```python
# ui/side_panel.py (继续)

class PasswordPanel(QWidget):
    """密码库管理面板：搜索、添加、删除、导入/导出。"""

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

        # 搜索
        self._search_input = QLineEdit()
        self._search_input.setPlaceholderText("搜索密码...")
        self._search_input.textChanged.connect(self._on_search)
        layout.addWidget(self._search_input)

        # 密码列表
        self._list = QListWidget()
        self._list.setSelectionMode(QAbstractItemView.ExtendedSelection)
        layout.addWidget(self._list)

        # 按钮栏
        btn_layout = QHBoxLayout()
        add_btn = QPushButton("添加")
        add_btn.clicked.connect(self._add_password)
        del_btn = QPushButton("删除")
        del_btn.clicked.connect(self._remove_selected)
        import_btn = QPushButton("导入")
        import_btn.clicked.connect(self._import_passwords)
        export_btn = QPushButton("导出")
        export_btn.clicked.connect(self._export_passwords)
        btn_layout.addWidget(add_btn)
        btn_layout.addWidget(del_btn)
        btn_layout.addWidget(import_btn)
        btn_layout.addWidget(export_btn)
        layout.addLayout(btn_layout)

        # 密码统计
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
        path, _ = QFileDialog.getOpenFileName(
            self, "导入密码", "", "文本文件 (*.txt);;所有文件 (*)")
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
        path, _ = QFileDialog.getSaveFileName(
            self, "导出密码", "passwords.txt", "文本文件 (*.txt)")
        if path:
            try:
                self._pm.export_to_file(path)
            except Exception as e:
                QMessageBox.warning(self, "导出失败", str(e))
```

- [ ] **Step 4: 实现 SidePanel 容器**

```python
# ui/side_panel.py (继续)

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
        """在日志面板中显示压缩包预览内容。"""
        # 在日志面板中显示预览
        self.setCurrentWidget(self._log)
        self._logger.add(
            level="INFO",
            message=f"预览: {filename}\n{content[:2000]}"
        )
        self._log.refresh()
```

- [ ] **Step 5: 提交**

```bash
git add ui/side_panel.py
git commit -m "feat: add SidePanel with StatsPanel, LogPanel, and PasswordPanel"
```

---

### Task A4: 重构 MainWindow 布局 —— 三区结构

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

- [ ] **Step 1: 读取当前 main_window.py 完整内容**

- [ ] **Step 2: 替换 `_setup_central()` 方法**

将现有的单窗口堆叠布局替换为三区 QSplitter 架构。在 `_setup_central` 方法中：

```python
def _setup_central(self):
    """设置三区布局：顶部操作区 + QSplitter(表格 + 侧边栏) + 底部控制栏。"""
    central = QWidget()
    self.setCentralWidget(central)
    main_layout = QVBoxLayout(central)
    main_layout.setContentsMargins(0, 0, 0, 0)
    main_layout.setSpacing(0)

    # 1. 顶部操作区
    self._setup_action_bar(main_layout)

    # 2. 搜索过滤栏
    self._setup_search_bar(main_layout)

    # 3. QSplitter: 表格 + 侧边栏
    self._splitter = QSplitter(Qt.Horizontal)
    self._setup_queue_table(self._splitter)
    self._setup_side_panel(self._splitter)
    self._splitter.setStretchFactor(0, 7)
    self._splitter.setStretchFactor(1, 3)
    self._splitter.setSizes([980, 420])
    main_layout.addWidget(self._splitter, 1)

    # 4. 底部控制栏
    self._setup_bottom_bar(main_layout)
```

- [ ] **Step 3: 添加 `_setup_action_bar()` 方法**

```python
def _setup_action_bar(self, parent_layout):
    """顶部极简操作区。"""
    bar = QWidget()
    bar_layout = QHBoxLayout(bar)
    bar_layout.setContentsMargins(16, 8, 16, 8)

    # 添加文件/文件夹按钮
    self._add_files_btn = QPushButton("添加文件")
    self._add_files_btn.clicked.connect(self._on_add_files)
    bar_layout.addWidget(self._add_files_btn)

    self._add_folder_btn = QPushButton("添加文件夹")
    self._add_folder_btn.clicked.connect(self._on_add_folder)
    bar_layout.addWidget(self._add_folder_btn)

    bar_layout.addSpacing(16)

    # 目标目录
    bar_layout.addWidget(QLabel("目标目录:"))
    self._output_dir_input = QLineEdit()
    self._output_dir_input.setText(self._config.get("output_dir", ""))
    self._output_dir_input.setMinimumWidth(200)
    bar_layout.addWidget(self._output_dir_input)

    browse_btn = QPushButton("...")
    browse_btn.setFixedWidth(36)
    browse_btn.clicked.connect(self._on_browse_output)
    bar_layout.addWidget(browse_btn)

    bar_layout.addStretch()

    parent_layout.addWidget(bar)
```

- [ ] **Step 4: 添加 `_setup_queue_table()` 方法**

```python
def _setup_queue_table(self, parent):
    """左侧：QTableView 带 QueueTableModel 和 QueueItemDelegate。"""
    self._model = QueueTableModel(self._qm)
    self._table = QTableView()
    self._table.setModel(self._model)
    self._delegate = QueueItemDelegate(self._table)
    self._table.setItemDelegate(self._delegate)
    self._table.setSelectionBehavior(QTableView.SelectRows)
    self._table.setSelectionMode(QTableView.ExtendedSelection)
    self._table.setEditTriggers(QTableView.NoEditTriggers)
    self._table.setShowGrid(False)
    self._table.setAlternatingRowColors(True)
    self._table.verticalHeader().setVisible(False)
    self._table.setUniformRowHeights(True)
    self._table.verticalHeader().setDefaultSectionSize(48)

    # 列宽
    header = self._table.horizontalHeader()
    header.setSectionResizeMode(0, QHeaderView.Fixed)
    header.resizeSection(0, 48)
    header.setSectionResizeMode(1, QHeaderView.Stretch)
    header.setSectionResizeMode(2, QHeaderView.ResizeToContents)
    header.setSectionResizeMode(3, QHeaderView.ResizeToContents)
    header.setSectionResizeMode(4, QHeaderView.ResizeToContents)
    header.setSectionResizeMode(5, QHeaderView.Fixed)
    header.resizeSection(5, 180)
    header.setSectionResizeMode(6, QHeaderView.ResizeToContents)

    # 右键菜单
    self._table.setContextMenuPolicy(Qt.CustomContextMenu)
    self._table.customContextMenuRequested.connect(self._table_context_menu)

    parent.addWidget(self._table)
```

- [ ] **Step 5: 添加 `_setup_side_panel()` 方法**

```python
def _setup_side_panel(self, parent):
    """右侧：SidePanel 容器。"""
    self._side_panel = SidePanel(self._qm, self._logger, self._pm)
    parent.addWidget(self._side_panel)
```

- [ ] **Step 6: 更新信号连接 —— 基于模型，而非基于表格**

将所有 `_on_item_*` 信号处理从 `_rebuild_table()` 改为基于模型的刷新：

```python
@pyqtSlot(int)
def _on_item_added(self, index):
    self._model.refresh_all()
    self._side_panel.update_stats()

@pyqtSlot(int)
def _on_item_updated(self, index):
    self._model.refresh_row(index)

@pyqtSlot(int)
def _on_item_removed(self, index):
    self._model.refresh_all()
    self._side_panel.update_stats()
```

- [ ] **Step 7: 移除 QTimer 轮询**

删除 `_setup_timer()`、`_refresh_ui()` 方法及 `self._refresh_timer` 属性。所有 UI 更新现在由 QueueManager 信号驱动。

- [ ] **Step 8: 运行现有测试确认无回归**

```bash
python -m pytest tests/ -v --ignore=tests/test_models.py --ignore=tests/test_delegates.py
```

- [ ] **Step 9: 提交**

```bash
git add ui/main_window.py
git commit -m "refactor: three-area layout with QTableView, model, delegate, and side panel"
```

---

## 阶段 B: Win11 视觉规范

### Task B1: 创建 MicaWindowHelper

**Files:**
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\win11_effects.py`
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\tests\test_win11_effects.py`

- [ ] **Step 1: 编写测试**

```python
# tests/test_win11_effects.py
import sys
import pytest
from unittest.mock import patch, MagicMock
import platform

from ui.win11_effects import (
    is_win11_build_22621_or_later,
    MicaWindowHelper,
    DWMSBT_MAINWINDOW,
    DWMSBT_TABBEDWINDOW,
    DWMSBT_TRANSIENTWINDOW,
)


class TestWin11Detection:
    def test_is_win11_build_22621_returns_true(self):
        with patch.object(platform, 'version', return_value='10.0.22621.0'):
            assert is_win11_build_22621_or_later() is True

    def test_is_win11_build_22000_returns_false(self):
        with patch.object(platform, 'version', return_value='10.0.22000.0'):
            assert is_win11_build_22621_or_later() is False

    def test_not_windows_returns_false(self):
        with patch('sys.platform', 'linux'):
            assert is_win11_build_22621_or_later() is False


class TestMicaWindowHelper:
    def test_supports_mica_true_on_win11(self):
        with patch.object(platform, 'version', return_value='10.0.22621.0'):
            helper = MicaWindowHelper()
            assert helper.supports_mica is True

    def test_supports_mica_false_on_old_windows(self):
        with patch.object(platform, 'version', return_value='10.0.22000.0'):
            helper = MicaWindowHelper()
            assert helper.supports_mica is False

    def test_apply_to_window_handles_invalid_hwnd(self):
        helper = MicaWindowHelper()
        mock_window = MagicMock()
        mock_window.winId.return_value = 0
        # 不应抛出异常
        helper.apply_to_window(mock_window)

    def test_constants_defined(self):
        assert DWMSBT_MAINWINDOW == 2
        assert DWMSBT_TRANSIENTWINDOW == 3
        assert DWMSBT_TABBEDWINDOW == 4
```

- [ ] **Step 2: 运行测试确认失败**

```bash
python -m pytest tests/test_win11_effects.py -v
```

- [ ] **Step 3: 实现 win11_effects.py**

```python
# ui/win11_effects.py
"""
SmartExtractor - Win11 原生效果助手
通过 ctypes 封装 DwmSetWindowAttribute 实现 Mica 材质、暗色标题栏、圆角。
"""
import ctypes
import sys
import platform
from ctypes import wintypes

# === DWM 常量 ===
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
    """通过 ctypes 调用 DwmSetWindowAttribute。"""
    data = ctypes.c_int(value)
    result = _dwmapi.DwmSetWindowAttribute(
        wintypes.HWND(hwnd),
        ctypes.c_uint(attr),
        ctypes.byref(data),
        ctypes.sizeof(data)
    )
    return result == 0


def is_win11_build_22621_or_later():
    """检查当前 Windows 版本是否支持 Mica 材质。"""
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
        """应用所有 Win11 效果到窗口。"""
        hwnd = int(window.winId())
        if not hwnd or not self._supports_backdrop:
            return
        _set_dwm_attribute(hwnd, DWMWA_SYSTEMBACKDROP_TYPE, DWMSBT_MAINWINDOW)
        _set_dwm_attribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, 1)
        _set_dwm_attribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND)

    def update_theme(self, window, dark):
        """切换暗色/亮色模式（仅影响标题栏）。"""
        hwnd = int(window.winId())
        if hwnd and self._supports_backdrop:
            _set_dwm_attribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, 1 if dark else 0)
```

- [ ] **Step 4: 运行测试确认通过**

```bash
python -m pytest tests/test_win11_effects.py -v
```

- [ ] **Step 5: 提交**

```bash
git add ui/win11_effects.py tests/test_win11_effects.py
git commit -m "feat: add MicaWindowHelper for Win11 Mica, dark titlebar, rounded corners"
```

---

### Task B2: 创建 ThemeManager

**Files:**
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\theme_manager.py`
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\tests\test_theme_manager.py`

- [ ] **Step 1: 编写测试**

```python
# tests/test_theme_manager.py
import pytest
from ui.theme_manager import ThemeManager, ThemeColors, DARK_THEME, LIGHT_THEME


class TestThemeColors:
    def test_dark_theme_has_all_fields(self):
        for field in ["bg_window", "bg_surface", "text_primary", "accent",
                      "success", "error", "warning", "border"]:
            assert hasattr(DARK_THEME, field)

    def test_light_theme_has_all_fields(self):
        for field in ["bg_window", "bg_surface", "text_primary", "accent",
                      "success", "error", "warning", "border"]:
            assert hasattr(LIGHT_THEME, field)

    def test_dark_and_light_differ(self):
        assert DARK_THEME.bg_window != LIGHT_THEME.bg_window
        assert DARK_THEME.text_primary != LIGHT_THEME.text_primary


class TestThemeManager:
    def test_default_mode_is_dark(self):
        tm = ThemeManager()
        assert tm.is_dark is True

    def test_set_light_mode(self):
        tm = ThemeManager()
        tm.set_mode("light")
        assert tm.is_dark is False
        assert tm.colors.bg_window == LIGHT_THEME.bg_window

    def test_set_dark_mode(self):
        tm = ThemeManager()
        tm.set_mode("light")
        tm.set_mode("dark")
        assert tm.is_dark is True
        assert tm.colors.bg_window == DARK_THEME.bg_window

    def test_generate_qss_returns_non_empty(self):
        tm = ThemeManager()
        qss = tm.generate_qss()
        assert len(qss) > 100
        assert "QMainWindow" in qss
        assert "QTableView" in qss
        assert "QPushButton" in qss

    def test_generate_qss_contains_theme_colors(self):
        tm = ThemeManager()
        qss = tm.generate_qss()
        assert DARK_THEME.bg_window in qss
        assert DARK_THEME.text_primary in qss
```

- [ ] **Step 2: 运行测试确认失败**

```bash
python -m pytest tests/test_theme_manager.py -v
```

- [ ] **Step 3: 实现 theme_manager.py**

```python
# ui/theme_manager.py
"""
SmartExtractor - 主题管理器
管理深色/浅色/跟随系统主题切换，生成动态 QSS。
"""
from dataclasses import dataclass
import winreg


@dataclass
class ThemeColors:
    """语义颜色令牌。"""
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
    """管理应用主题状态并生成 QSS。"""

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
                r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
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
        cr = 6  # 控件圆角半径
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
```

- [ ] **Step 4: 运行测试确认通过**

```bash
python -m pytest tests/test_theme_manager.py -v
```

- [ ] **Step 5: 提交**

```bash
git add ui/theme_manager.py tests/test_theme_manager.py
git commit -m "feat: add ThemeManager with dark/light/system theme support and dynamic QSS generation"
```

---

### Task B3: 更新 main.py 入口

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\main.py`

- [ ] **Step 1: 读取当前 main.py**

- [ ] **Step 2: 应用修改**

```python
# main.py 关键变更
from PyQt5.QtGui import QFont

# 字体改为 Segoe UI Variable 13pt
font = QFont("Segoe UI Variable", 13)
font.setHintingPreference(QFont.PreferNoHinting)
app.setFont(font)

# 初始化主题和 Mica
from ui.theme_manager import ThemeManager
from ui.win11_effects import MicaWindowHelper

theme_manager = ThemeManager()
mica_helper = MicaWindowHelper()

# 传递新实例到 MainWindow
window = MainWindow(
    config, password_manager, archive_handler, queue_manager, logger,
    theme_manager, mica_helper
)
window.show()

# show() 之后应用 Mica
mica_helper.apply_to_window(window)
```

- [ ] **Step 3: 更新 MainWindow 构造函数签名**

在 `main_window.py` 中更新 `__init__`：

```python
def __init__(self, config_manager, password_manager, archive_handler,
             queue_manager, logger, theme_manager, mica_helper):
    super().__init__()
    self._config = config_manager
    self._pm = password_manager
    self._ah = archive_handler
    self._qm = queue_manager
    self._logger = logger
    self._theme = theme_manager
    self._mica = mica_helper
    # ...
```

- [ ] **Step 4: 替换 `_setup_window()` 中的硬编码 QSS**

将 `_setup_window()` 中的 Catppuccin 硬编码 QSS 替换为：

```python
def _setup_window(self):
    self.setWindowTitle("SmartExtractor")
    self.setMinimumSize(1100, 700)
    self.resize(1400, 850)
    self.setAcceptDrops(True)
    self._apply_theme()

def _apply_theme(self):
    """应用当前主题样式表。"""
    self.setStyleSheet(self._theme.generate_qss())
    colors = self._theme.colors
    from PyQt5.QtGui import QColor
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
    QueueItemDelegate.update_colors(delegate_colors)
    if hasattr(self, '_table') and self._table.itemDelegate():
        self._table.viewport().update()
```

- [ ] **Step 5: 添加主题切换菜单**

在设置菜单中添加主题子菜单：

```python
# 在 _setup_menus() 中
theme_menu = settings_menu.addMenu("主题")
for mode_id, mode_label in [
    ("system", "跟随系统"),
    ("dark", "深色"),
    ("light", "浅色"),
]:
    action = theme_menu.addAction(mode_label)
    action.setCheckable(True)
    action.setData(mode_id)
    action.triggered.connect(lambda checked, m=mode_id: self._on_theme_changed(m))

def _on_theme_changed(self, mode):
    self._theme.set_mode(mode)
    self._apply_theme()
    if self._mica:
        self._mica.apply_to_window(self)
```

- [ ] **Step 6: 提交**

```bash
git add main.py ui/main_window.py
git commit -m "feat: integrate ThemeManager and MicaWindowHelper into main entry"
```

---

## 阶段 C: 交互增强

### Task C1: 增强右键菜单

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

- [ ] **Step 1: 替换 `_table_context_menu` 方法**

```python
def _table_context_menu(self, pos):
    index = self._table.indexAt(pos)
    if not index.isValid():
        return

    item = index.data(Qt.UserRole)
    if not item:
        return

    menu = QMenu(self)

    # 重新解压
    re_extract = menu.addAction("重新解压")
    re_extract.triggered.connect(lambda: self._re_extract_item(item))

    # 定位文件
    locate = menu.addAction("定位文件")
    locate.triggered.connect(lambda: self._locate_file(item.file_path))

    # 复制路径
    copy_path = menu.addAction("复制路径")
    copy_path.triggered.connect(lambda: self._copy_path(item.file_path))

    menu.addSeparator()

    # 加入密码库
    if item.current_password:
        add_pw = menu.addAction("将密码加入密码库")
        add_pw.triggered.connect(
            lambda: self._add_password_to_library(item.current_password))

    menu.addSeparator()

    # 预览压缩包
    preview = menu.addAction("预览压缩包内容")
    preview.triggered.connect(lambda: self._preview_archive(item))

    menu.addSeparator()

    # 上移/下移（仅限等待中的项）
    if item.status == "pending":
        menu.addAction("上移").triggered.connect(
            lambda: self._move_item(index.row(), -1))
        menu.addAction("下移").triggered.connect(
            lambda: self._move_item(index.row(), 1))
        menu.addSeparator()

    # 移除
    menu.addAction("移除").triggered.connect(
        lambda: self._remove_selected({index.row()}))

    menu.exec_(self._table.viewport().mapToGlobal(pos))
```

- [ ] **Step 2: 添加辅助方法**

```python
def _re_extract_item(self, item):
    """重新解压指定项。"""
    item.status = "pending"
    item.progress = 0
    item.error_message = ""
    row = self._qm.queue.index(item)
    self._model.refresh_row(row)
    self._qm.start()

def _locate_file(self, file_path):
    """在文件资源管理器中定位文件。"""
    import subprocess
    subprocess.Popen(['explorer', '/select,', file_path])

def _copy_path(self, file_path):
    """复制路径到剪贴板。"""
    QApplication.clipboard().setText(file_path)

def _add_password_to_library(self, password):
    """将密码添加到密码库。"""
    self._pm.add(password)
    self._side_panel._password._refresh_list()

def _preview_archive(self, item):
    """预览压缩包内容。"""
    success, output = self._ah.list_archive(item.file_path)
    if success:
        self._side_panel.show_preview(item.file_name, output)
    else:
        QMessageBox.warning(self, "预览失败", output)
```

- [ ] **Step 3: 提交**

```bash
git add ui/main_window.py
git commit -m "feat: enhanced context menu with re-extract, locate, copy, preview, password library"
```

---

### Task C2: 实现队列 JSON 持久化

**Files:**
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\core\queue_persistence.py`
- Create: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\tests\test_queue_persistence.py`
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

- [ ] **Step 1: 编写测试**

```python
# tests/test_queue_persistence.py
import os
import json
import tempfile
from unittest.mock import MagicMock
from core.queue_persistence import QueuePersistence


class MockQueueItem:
    def __init__(self, file_path, file_name, file_size, format_type):
        self.file_path = file_path
        self.file_name = file_name
        self.file_size = file_size
        self.format_type = format_type


class TestQueuePersistence:
    def setup_method(self):
        self.tmpdir = tempfile.mkdtemp()

    def teardown_method(self):
        import shutil
        shutil.rmtree(self.tmpdir, ignore_errors=True)

    def test_save_creates_file(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\test.zip", "test.zip", 1024, "ZIP")]
        persistence.save(items)
        assert os.path.exists(persistence._save_path)

    def test_save_contains_items(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\a.zip", "a.zip", 100, "ZIP"),
                 MockQueueItem("C:\\b.rar", "b.rar", 200, "RAR")]
        persistence.save(items)
        with open(persistence._save_path, 'r') as f:
            data = json.load(f)
        assert len(data["items"]) == 2
        assert data["items"][0]["file_path"] == "C:\\a.zip"

    def test_load_returns_file_paths(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\existing.zip", "existing.zip", 100, "ZIP")]
        persistence.save(items)
        paths = persistence.load()
        assert paths == ["C:\\existing.zip"]

    def test_load_nonexistent_returns_empty(self):
        persistence = QueuePersistence(self.tmpdir)
        paths = persistence.load()
        assert paths == []

    def test_clear_removes_file(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\test.zip", "test.zip", 100, "ZIP")]
        persistence.save(items)
        persistence.clear()
        assert not os.path.exists(persistence._save_path)
```

- [ ] **Step 2: 运行测试确认失败**

```bash
python -m pytest tests/test_queue_persistence.py -v
```

- [ ] **Step 3: 实现 queue_persistence.py**

```python
# core/queue_persistence.py
"""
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
        """将队列保存为 JSON。"""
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
        """加载保存的队列文件路径。"""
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
        """删除保存的队列状态。"""
        if os.path.exists(self._save_path):
            os.remove(self._save_path)
```

- [ ] **Step 4: 运行测试确认通过**

- [ ] **Step 5: 集成到 MainWindow**

在 `main_window.py` 的 `closeEvent` 中添加保存逻辑，在 `__init__` 中添加恢复逻辑：

```python
# closeEvent
def closeEvent(self, event):
    self._save_window_state()
    self._persistence.save(self._qm.queue)
    self._qm.stop()
    super().closeEvent(event)

# 恢复逻辑（在 __init__ 末尾）
def _restore_queue(self):
    file_paths = self._persistence.load()
    if file_paths:
        reply = QMessageBox.question(
            self, "恢复队列",
            f"发现上次未完成的队列（{len(file_paths)} 个文件）。是否恢复？",
            QMessageBox.Yes | QMessageBox.No
        )
        if reply == QMessageBox.Yes:
            self._qm.add_files(file_paths)
```

- [ ] **Step 6: 提交**

```bash
git add core/queue_persistence.py tests/test_queue_persistence.py ui/main_window.py
git commit -m "feat: add queue JSON persistence with auto-save and restore on startup"
```

---

### Task C3: 实现拖拽反馈动画

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

- [ ] **Step 1: 添加 DragOverlay 内部类**

```python
class DragOverlay(QWidget):
    """拖拽操作期间的半透明覆盖层。"""

    def __init__(self, parent):
        super().__init__(parent)
        self.setAttribute(Qt.WA_TransparentForMouseEvents, False)
        self.setVisible(False)

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing)
        painter.fillRect(self.rect(), QColor(30, 30, 46, 200))
        painter.setPen(QColor("#89b4fa"))
        font = QFont("Segoe UI Variable", 18, QFont.Bold)
        painter.setFont(font)
        painter.drawText(self.rect(), Qt.AlignCenter,
                        "释放文件以添加到解压队列")
        pen = QPen(QColor("#89b4fa"), 2, Qt.DashLine)
        painter.setPen(pen)
        painter.drawRoundedRect(
            self.rect().adjusted(20, 20, -20, -20), 12, 12)

    def show_overlay(self):
        self.setGeometry(self.parent().rect())
        self.setVisible(True)

    def hide_overlay(self):
        self.setVisible(False)
```

- [ ] **Step 2: 更新 dragEnterEvent/dragLeaveEvent/dropEvent**

```python
def dragEnterEvent(self, event):
    if event.mimeData().hasUrls():
        event.acceptProposedAction()
        self._drag_overlay.show_overlay()

def dragLeaveEvent(self, event):
    self._drag_overlay.hide_overlay()

def dropEvent(self, event):
    self._drag_overlay.hide_overlay()
    files = []
    for url in event.mimeData().urls():
        path = url.toLocalFile()
        if os.path.isfile(path):
            files.append(path)
    if files:
        self._qm.add_files(files)
```

- [ ] **Step 3: 在 _setup_central 中初始化 DragOverlay**

```python
self._drag_overlay = DragOverlay(central)
```

- [ ] **Step 4: 提交**

```bash
git add ui/main_window.py
git commit -m "feat: add drag-and-drop visual feedback overlay"
```

---

### Task C4: 实现完成后关机倒计时

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

- [ ] **Step 1: 添加 ShutdownCountdownDialog 内部类**

```python
class ShutdownCountdownDialog(QDialog):
    """关机倒计时对话框。"""

    def __init__(self, seconds=60, parent=None):
        super().__init__(parent)
        self._remaining = seconds
        self._cancelled = False
        self.setWindowTitle("即将关机")
        self.setFixedSize(350, 150)
        self.setWindowFlags(Qt.Dialog | Qt.WindowStaysOnTopHint)

        layout = QVBoxLayout(self)
        self._label = QLabel(
            f"所有任务已完成。\n系统将在 {self._remaining} 秒后关机。")
        self._label.setAlignment(Qt.AlignCenter)
        self._label.setWordWrap(True)
        layout.addWidget(self._label)

        cancel_btn = QPushButton("取消关机")
        cancel_btn.clicked.connect(self._cancel)
        layout.addWidget(cancel_btn, 0, Qt.AlignCenter)

        self._timer = QTimer(self)
        self._timer.timeout.connect(self._tick)
        self._timer.start(1000)

    def _tick(self):
        self._remaining -= 1
        if self._remaining <= 0:
            self._timer.stop()
            self.accept()
        else:
            self._label.setText(
                f"所有任务已完成。\n系统将在 {self._remaining} 秒后关机。")

    def _cancel(self):
        self._cancelled = True
        self._timer.stop()
        self.reject()

    @property
    def is_cancelled(self):
        return self._cancelled
```

- [ ] **Step 2: 更新 _on_all_done 方法**

```python
def _on_all_done(self):
    self._update_bottom_progress()
    if self._config.get("shutdown_after_done", False):
        dialog = ShutdownCountdownDialog(
            self._config.get("shutdown_countdown", 60), self)
        if dialog.exec_() == QDialog.Accepted and not dialog.is_cancelled:
            import subprocess
            subprocess.Popen(["shutdown", "/s", "/t", "0"])
```

- [ ] **Step 3: 提交**

```bash
git add ui/main_window.py
git commit -m "feat: add shutdown countdown dialog after all tasks complete"
```

---

### Task C5: 实现搜索过滤

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

- [ ] **Step 1: 添加 `_setup_search_bar()` 方法**

```python
def _setup_search_bar(self, parent_layout):
    bar = QWidget()
    bar_layout = QHBoxLayout(bar)
    bar_layout.setContentsMargins(12, 6, 12, 6)

    self._search_input = QLineEdit()
    self._search_input.setPlaceholderText("搜索队列中的文件...")
    self._search_input.setClearButtonEnabled(True)
    self._search_input.textChanged.connect(self._on_search_changed)
    bar_layout.addWidget(self._search_input)

    self._status_filter = QComboBox()
    self._status_filter.addItem("全部状态", "all")
    self._status_filter.addItem("等待中", "pending")
    self._status_filter.addItem("解压中", "extracting")
    self._status_filter.addItem("已完成", "done")
    self._status_filter.addItem("失败", "failed")
    self._status_filter.currentIndexChanged.connect(self._on_search_changed)
    bar_layout.addWidget(self._status_filter)

    parent_layout.addWidget(bar)
```

- [ ] **Step 2: 添加 `_on_search_changed()` 方法**

```python
def _on_search_changed(self):
    search_text = self._search_input.text().lower()
    status_filter = self._status_filter.currentData()

    for row in range(self._model.rowCount()):
        item = self._qm.queue[row]
        match_name = search_text in item.file_name.lower() if search_text else True
        match_status = status_filter == "all" or item.status == status_filter
        self._table.setRowHidden(row, not (match_name and match_status))
```

- [ ] **Step 3: 提交**

```bash
git add ui/main_window.py
git commit -m "feat: add search and status filter bar for queue table"
```

---

### Task C6: 更新 PyInstaller 规范

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\SmartExtractor.spec`

- [ ] **Step 1: 更新 hiddenimports**

```python
hiddenimports=[
    'PyQt5', 'core', 'core.config_manager', 'core.file_identifier',
    'core.password_manager', 'core.archive_handler', 'core.queue_manager',
    'core.logger', 'core.queue_persistence',
    'ui', 'ui.main_window', 'ui.dialogs',
    'ui.models', 'ui.delegates', 'ui.side_panel',
    'ui.win11_effects', 'ui.theme_manager',
    'dataclasses',
],
```

- [ ] **Step 2: 更新 config_manager.py 添加新配置键**

```python
DEFAULT_CONFIG = {
    # ... existing keys ...
    "theme_mode": "dark",
    "queue_auto_restore": True,
    "shutdown_countdown": 60,
    "shutdown_after_done": False,
    "window_geometry": "",
    "splitter_sizes": [980, 420],
}
```

- [ ] **Step 3: 提交**

```bash
git add SmartExtractor.spec core/config_manager.py
git commit -m "chore: update PyInstaller spec and config with new modules and keys"
```

---

## 任务依赖图

```
阶段 A (架构):
  A1 (QueueTableModel) ──┬──> A2 (QueueItemDelegate)
                          │
                          ├──> A3 (SidePanel)
                          │
                          └──> A4 (MainWindow 三区重构)
                                  │
                                  └──> A5 (信号更新 + 移除轮询)

阶段 B (视觉):
  B1 (MicaWindowHelper) ──┬──> B3 (main.py + MainWindow 集成)
  B2 (ThemeManager) ──────┤

阶段 C (交互):
  C1 (增强右键菜单) ────> C2 (队列持久化)
  C3 (拖拽反馈) ── 独立
  C4 (关机倒计时) ── 独立
  C5 (搜索过滤) ── 独立
  C6 (PyInstaller) ── 依赖所有上述任务
```

---

## 关键技术风险与缓解

| 风险 | 缓解措施 |
|------|----------|
| Windows 10 或旧版 Win11 上 Mica 被静默忽略 | 版本检测 + 回退纯色背景 |
| QTableView 在 1000+ 行时性能下降 | `setUniformRowHeights(True)` + 预计算颜色 + `setRowHidden` 过滤 |
| 主题切换期间 QSS 重绘闪烁 | `setUpdatesEnabled(False)` / `setUpdatesEnabled(True)` 包裹 |
| 队列持久化文件损坏 | 先写临时文件，`os.replace` 原子替换 |
| `winId()` 在 `show()` 前返回 0 | `QTimer.singleShot(0, ...)` 延迟 Mica 应用 |

---

## 验证步骤

### 功能验证

1. 启动应用，确认窗口尺寸为 1400×850
2. 添加多个压缩文件，确认 QTableView 正确显示 7 列（格式图标 + 文件名 + 大小 + 格式 + 状态 + 进度 + 详情）
3. 开始解压，确认进度条通过委托渲染（无控件嵌入），滚动流畅
4. 拖拽文件到窗口，确认半透明覆盖层显示
5. 右键点击队列项，确认 8 项菜单（重新解压/定位/复制/密码库/预览/上移/下移/移除）
6. 切换主题（深色/浅色/跟随系统），确认 QSS 即时更新
7. 查看右侧面板，确认统计（饼图+卡片）、日志（表格+过滤）、密码库（搜索+增删+导入导出）
8. 关闭窗口，重新打开，确认队列恢复提示
9. 所有任务完成后，确认关机倒计时对话框显示

### 测试验证

```bash
cd C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor
python -m pytest tests/ -v
```

预期：全部测试通过（包括新的 5 个测试文件和现有测试）

### 打包验证

```bash
cd C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor
python -m PyInstaller SmartExtractor.spec --clean
```

预期：无错误，生成新的 `SmartExtractor.exe`

---

## 假设与决策

1. **ctypes 优于 pywin32**：Mica API 调用使用 ctypes 直接调用 `dwmapi.dll`，避免引入 `pywin32` 依赖。仅当需要 `win32gui.FindWindow` 时考虑 pywin32。
2. **保留 Catppuccin 调色板**：深色主题沿用 Catppuccin Mocha 色值（用户认可），浅色主题使用 Catppuccin Latte。同时支持"跟随系统"选项读取注册表。
3. **QPainter 饼图优于 matplotlib**：统计面板使用 QPainter 绘制简单饼图，避免引入 matplotlib 依赖（约 30MB），保持 EXE 体积可控。
4. **QTableView + setRowHidden 过滤**：搜索过滤使用 `setRowHidden` 而非模型过滤，避免重建模型，保持选中状态和滚动位置。
5. **QtAwesome 为可选依赖**：Fluent 图标可先使用 Unicode 字符或简单文本替代，QtAwesome 作为后续增强项。
6. **Win11 Build 22621 为 Mica 最低要求**：旧版 Windows 上静默回退到纯色背景，不弹出警告。