# SmartExtractor Win11 UI 优化 —— 剩余任务实现计划

> **For agentic workers:** 使用 TDD 红-绿-重构循环实现每个任务。步骤使用 checkbox (`- [ ]`) 语法跟踪进度。

**Goal:** 在已完成的基础设施（QueueTableModel、QueueItemDelegate、SidePanel、ThemeManager、MicaWindowHelper、QueuePersistence）之上，重构 MainWindow 为三区布局，集成主题系统和 Win11 原生特效，并实现所有交互增强功能。

**Architecture:** 采用 QSplitter 70/30 可调左右面板，左侧 QTableView + Model/Delegate 架构，右侧 SidePanel 三标签页。ThemeManager 集中管理 QSS 动态生成，MicaWindowHelper 通过 ctypes 调用 Win32 API 实现 Mica 材质。

**Tech Stack:** Python 3.10 + PyQt5 + 7-Zip 23.01 + ctypes (Win32 API) + pytest

---

## 已完成工作摘要

| 任务 | 文件 | 测试 | 状态 |
|------|------|------|------|
| A1 QueueTableModel | `ui/models.py` | 18/18 pass | ✅ |
| A2 QueueItemDelegate | `ui/delegates.py` | 5/6 pass (1 需修复) | ⚠️ |
| A3 SidePanel | `ui/side_panel.py` | 无测试 | ✅ |
| B1 MicaWindowHelper | `ui/win11_effects.py` | 7/7 pass | ✅ |
| B2 ThemeManager | `ui/theme_manager.py` | 8/8 pass | ✅ |
| C2 QueuePersistence | `core/queue_persistence.py` | 5/5 pass | ✅ |

## 待修复问题

**Task A2 遗留：`test_paint_does_not_throw` 失败**

文件：`tests/test_delegates.py` 第 45 行

原因：`QStyleOptionViewItem.State_Enabled` 不存在，正确写法是 `QStyle.State_Enabled`。

修复：将 `option.state = QStyleOptionViewItem.State_Enabled` 改为 `option.state = QStyle.State_Enabled`。

---

## 依赖关系

```
A4 (MainWindow重构) ← 依赖 A1/A2/A3（已完成）
  │
  ├── B3 (main.py + 主题集成) ← 依赖 A4
  │
  ├── C1 (右键菜单) ← 依赖 A4
  ├── C3 (拖拽反馈) ← 依赖 A4
  ├── C4 (关机倒计时) ← 依赖 A4
  └── C5 (搜索过滤) ← 依赖 A4
  │
  └── C6 (PyInstaller) ← 可独立，建议在 A4+B3 之后
```

**建议执行顺序：A4 → B3 → C1/C3/C4/C5（可并行）→ C6**

---

## Task A4: 重构 MainWindow 布局为三区结构

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

**目标：** 将当前单窗口堆叠式 QTableWidget + setCellWidget 架构替换为 QSplitter 三区布局 + QTableView + Model/Delegate 架构。

### 当前 main_window.py 结构分析

当前 `_setup_central()` 使用垂直堆叠布局：
- `output_layout`：目标目录 + 浏览按钮
- `QTableWidget`（`self._table`），7 列，`setCellWidget` 嵌入进度条
- 底部控制栏（开始/暂停/停止按钮）

`_rebuild_table()` 每次全量重建表格，`_update_table_row()` 逐行更新。

### Step 1: 重新设计 `_setup_central()`

用 QSplitter 三区布局替换旧布局：

```python
def _setup_central(self):
    """初始化三区布局：操作栏 + 表格 + 侧边面板。"""
    central = QWidget()
    self.setCentralWidget(central)
    main_layout = QVBoxLayout(central)
    main_layout.setContentsMargins(0, 0, 0, 0)
    main_layout.setSpacing(0)

    # 顶部操作栏
    self._setup_action_bar(main_layout)

    # 搜索过滤栏
    self._setup_search_bar(main_layout)

    # 水平分割器：表格 + 侧边面板
    self._splitter = QSplitter(Qt.Horizontal)
    self._splitter.setHandleWidth(1)

    self._setup_queue_table(self._splitter)
    self._setup_side_panel(self._splitter)

    self._splitter.setStretchFactor(0, 7)  # 表格 70%
    self._splitter.setStretchFactor(1, 3)  # 面板 30%
    self._splitter.setSizes([980, 420])
    main_layout.addWidget(self._splitter, 1)

    # 底部控制栏
    self._setup_bottom_bar(main_layout)

    # 拖拽反馈覆盖层
    self._drag_overlay = DragOverlay(central)
    self._drag_overlay.hide()
```

### Step 2: 新增 `_setup_action_bar(parent_layout)`

```python
def _setup_action_bar(self, parent_layout):
    """顶部极简操作区：添加文件/文件夹 + 目标目录 + 控制按钮。"""
    bar = QWidget()
    bar_layout = QHBoxLayout(bar)
    bar_layout.setContentsMargins(16, 12, 16, 8)

    # 添加文件按钮
    self._btn_add_files = QPushButton("添加文件")
    self._btn_add_files.clicked.connect(self._on_add_files)
    bar_layout.addWidget(self._btn_add_files)

    # 添加文件夹按钮
    self._btn_add_folder = QPushButton("添加文件夹")
    self._btn_add_folder.clicked.connect(self._on_add_folder)
    bar_layout.addWidget(self._btn_add_folder)

    bar_layout.addSpacing(12)

    # 目标目录
    bar_layout.addWidget(QLabel("目标目录:"))
    self._output_dir_edit = QLineEdit()
    output_dir = self._config.get("output_dir", "")
    self._output_dir_edit.setText(output_dir)
    self._output_dir_edit.setPlaceholderText("选择解压目标目录...")
    bar_layout.addWidget(self._output_dir_edit, 1)

    btn_browse = QPushButton("...")
    btn_browse.setFixedWidth(36)
    btn_browse.clicked.connect(self._on_browse_output)
    bar_layout.addWidget(btn_browse)

    bar_layout.addSpacing(12)

    # 控制按钮
    self._btn_start = QPushButton("开始")
    self._btn_start.clicked.connect(self._on_start)
    bar_layout.addWidget(self._btn_start)

    self._btn_pause = QPushButton("暂停")
    self._btn_pause.clicked.connect(self._on_pause)
    self._btn_pause.setEnabled(False)
    bar_layout.addWidget(self._btn_pause)

    self._btn_stop = QPushButton("停止")
    self._btn_stop.clicked.connect(self._on_stop)
    self._btn_stop.setEnabled(False)
    bar_layout.addWidget(self._btn_stop)

    parent_layout.addWidget(bar)
```

### Step 3: 新增 `_setup_queue_table(parent_splitter)`

```python
def _setup_queue_table(self, parent):
    """创建 QTableView + QueueTableModel + QueueItemDelegate。"""
    self._table = QTableView()
    self._table.setShowGrid(False)
    self._table.setAlternatingRowColors(True)
    self._table.setSelectionBehavior(QAbstractItemView.SelectRows)
    self._table.setSelectionMode(QAbstractItemView.ExtendedSelection)
    self._table.setContextMenuPolicy(Qt.CustomContextMenu)
    self._table.customContextMenuRequested.connect(self._table_context_menu)
    self._table.setMouseTracking(True)
    self._table.setUniformRowHeights(True)
    self._table.verticalHeader().setDefaultSectionSize(48)
    self._table.verticalHeader().setVisible(False)
    self._table.setAcceptDrops(True)
    self._table.dragEnterEvent = self._drag_enter_event
    self._table.dragLeaveEvent = self._drag_leave_event
    self._table.dropEvent = self._drop_event

    # 模型
    self._model = QueueTableModel(self._qm)
    self._table.setModel(self._model)

    # 委托
    self._delegate = QueueItemDelegate()
    self._table.setItemDelegate(self._delegate)

    # 列宽
    self._table.setColumnWidth(0, 48)   # 格式图标
    header = self._table.horizontalHeader()
    header.setSectionResizeMode(1, QHeaderView.Stretch)         # 文件名
    header.setSectionResizeMode(2, QHeaderView.ResizeToContents) # 大小
    header.setSectionResizeMode(3, QHeaderView.ResizeToContents) # 格式
    header.setSectionResizeMode(4, QHeaderView.ResizeToContents) # 状态
    self._table.setColumnWidth(5, 180)                          # 进度
    header.setSectionResizeMode(6, QHeaderView.ResizeToContents) # 详情

    parent.addWidget(self._table)
```

### Step 4: 新增 `_setup_side_panel(parent_splitter)`

```python
def _setup_side_panel(self, parent):
    """创建右侧侧边面板。"""
    self._side_panel = SidePanel(self._qm, self._logger, self._pm)
    self._side_panel.setMinimumWidth(280)
    parent.addWidget(self._side_panel)
```

### Step 5: 新增 `_setup_bottom_bar(parent_layout)`

```python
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
```

### Step 6: 更新信号处理（事件驱动替代轮询）

删除以下方法/属性：
- `_setup_timer()` 
- `_refresh_ui()`
- `self._refresh_timer`
- `_rebuild_table()`
- `_update_table_row()`

新增信号处理方法：

```python
def _on_item_added(self, item):
    """队列项添加时刷新模型。"""
    self._model.refresh_all()
    self._update_status_bar()

def _on_item_updated(self, index):
    """队列项状态更新时刷新对应行。"""
    self._model.refresh_row(index)
    self._update_status_bar()

def _on_item_removed(self, index):
    """队列项移除时刷新模型。"""
    self._model.refresh_all()
    self._update_status_bar()

def _update_status_bar(self):
    """更新底部状态栏摘要。"""
    total = self._qm.total_count
    done = sum(1 for item in self._qm.queue if item.status == "done")
    failed = sum(1 for item in self._qm.queue if item.status == "failed")
    self._status_label.setText(f"队列 {total} 项 | 已完成 {done} | 失败 {failed}")

    # 更新总进度
    if total > 0:
        overall = int((done + failed) / total * 100)
        self._total_progress.setValue(overall)

    # 更新侧边面板统计
    self._side_panel.update_stats(self._qm)
```

### Step 7: 更新 `_setup_connections()` 中的 QueueManager 信号连接

```python
def _setup_connections(self):
    # QueueManager 信号
    self._qm.item_added.connect(self._on_item_added)
    self._qm.item_updated.connect(self._on_item_updated)
    self._qm.item_removed.connect(self._on_item_removed)
    self._qm.all_done.connect(self._on_all_done)
```

### Step 8: 保留不变的部分

- `_setup_menu()`、`_setup_toolbar()`、`_setup_statusbar()` 基本结构保留
- `_on_start()`、`_on_pause()`、`_on_stop()` 逻辑保留
- `_on_add_files()`、`_on_add_folder()`、`_on_browse_output()` 逻辑保留
- 审核菜单、关于对话框等保留

---

## Task B3: 更新 main.py 入口 + MainWindow 集成主题/Mica

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\main.py`
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

### Step 1: 更新 `main.py`

```python
# main.py
import sys
import os
from PyQt5.QtWidgets import QApplication
from PyQt5.QtGui import QFont, QFontDatabase

from ui.main_window import MainWindow
from ui.theme_manager import ThemeManager
from ui.win11_effects import MicaWindowHelper


def main():
    # 高 DPI 支持
    QApplication.setAttribute(Qt.AA_EnableHighDpiScaling, True)
    QApplication.setAttribute(Qt.AA_UseHighDpiPixmaps, True)

    app = QApplication(sys.argv)

    # 字体设置
    font = QFont("Segoe UI Variable", 13)
    font.setHintingPreference(QFont.PreferNoHinting)
    app.setFont(font)

    # 主题管理器和 Mica 助手
    theme_manager = ThemeManager()
    mica_helper = MicaWindowHelper()

    # 创建主窗口
    window = MainWindow(theme_manager=theme_manager, mica_helper=mica_helper)
    window.show()

    # 应用 Mica 效果
    mica_helper.apply_to_window(window)

    sys.exit(app.exec_())


if __name__ == "__main__":
    main()
```

### Step 2: 更新 `MainWindow.__init__` 签名

```python
class MainWindow(QMainWindow):
    def __init__(self, theme_manager=None, mica_helper=None):
        super().__init__()
        self._theme = theme_manager
        self._mica = mica_helper
        # ... 其余初始化 ...
```

### Step 3: 替换硬编码 QSS 为动态主题系统

删除 `_setup_window()` 中的硬编码样式表（约 200 行），替换为：

```python
def _setup_window(self):
    self.setWindowTitle("SmartExtractor")
    self.resize(1400, 850)
    self.setMinimumSize(1000, 600)
    self.setAcceptDrops(True)
    self._apply_theme()

def _apply_theme(self):
    """应用主题样式表。"""
    if self._theme:
        qss = self._theme.generate_qss()
        self.setStyleSheet(qss)

        # 同步颜色给委托
        colors = self._theme.colors
        delegate_colors = {
            "text": QColor(colors.text),
            "subtext": QColor(colors.subtext),
            "surface": QColor(colors.surface),
            "base": QColor(colors.base),
            "overlay": QColor(colors.overlay),
            "border": QColor(colors.border),
            "progress_bg": QColor(colors.progress_bg),
            "progress_chunk": QColor(colors.progress_chunk),
        }
        if hasattr(self, '_delegate'):
            QueueItemDelegate.update_colors(delegate_colors)
            self._table.viewport().update()
```

### Step 4: 添加主题切换菜单

在设置菜单中添加主题子菜单：

```python
def _setup_menu(self):
    # ... 现有菜单项 ...

    # 主题子菜单
    theme_menu = settings_menu.addMenu("主题")
    self._theme_group = QActionGroup(self)

    def make_theme_action(text, mode):
        action = QAction(text, self, checkable=True)
        action.setData(mode)
        action.triggered.connect(lambda: self._on_theme_changed(mode))
        self._theme_group.addAction(action)
        theme_menu.addAction(action)
        return action

    self._action_theme_system = make_theme_action("跟随系统", "system")
    self._action_theme_dark = make_theme_action("深色", "dark")
    self._action_theme_light = make_theme_action("浅色", "light")
    self._action_theme_dark.setChecked(True)

def _on_theme_changed(self, mode):
    """切换主题模式。"""
    self._theme.set_mode(mode)
    self._apply_theme()
    if self._mica:
        self._mica.apply_to_window(self)
```

---

## Task C1: 增强右键菜单

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

### Step 1: 替换 `_table_context_menu` 方法

```python
def _table_context_menu(self, pos):
    """增强右键菜单（8 项）。"""
    index = self._table.indexAt(pos)
    if not index.isValid():
        return

    item = self._qm.queue[index.row()]
    menu = QMenu(self)

    # 重新解压
    action_re_extract = menu.addAction("重新解压")
    action_re_extract.triggered.connect(lambda: self._re_extract_item(item))

    # 定位文件
    action_locate = menu.addAction("打开文件所在位置")
    action_locate.triggered.connect(lambda: self._locate_file(item.file_path))

    # 复制路径
    action_copy = menu.addAction("复制解压路径")
    action_copy.triggered.connect(lambda: self._copy_path(
        self._output_dir_edit.text()))

    menu.addSeparator()

    # 将密码加入密码库
    if item.current_password and item.status == "failed":
        action_add_pwd = menu.addAction(f"将密码加入密码库: {item.current_password}")
        action_add_pwd.triggered.connect(
            lambda: self._add_password_to_library(item.current_password))

    menu.addSeparator()

    # 预览压缩包内容
    action_preview = menu.addAction("预览压缩包内容")
    action_preview.triggered.connect(lambda: self._preview_archive(item))

    menu.addSeparator()

    # 上移/下移
    if item.status == "pending":
        action_up = menu.addAction("上移")
        action_up.triggered.connect(lambda: self._move_item(index.row(), -1))
        action_down = menu.addAction("下移")
        action_down.triggered.connect(lambda: self._move_item(index.row(), 1))

    menu.addSeparator()

    # 移除
    action_remove = menu.addAction("移除")
    action_remove.triggered.connect(lambda: self._remove_item(index.row()))

    menu.exec_(self._table.viewport().mapToGlobal(pos))
```

### Step 2: 新增辅助方法

```python
def _re_extract_item(self, item):
    """重新解压：重置状态并开始。"""
    row = self._qm.queue.index(item)
    item.status = "pending"
    item.progress = 0
    item.error_message = ""
    item.status_cn = "等待中"
    self._model.refresh_row(row)
    self._qm.start()

def _locate_file(self, file_path):
    """在资源管理器中定位文件。"""
    import subprocess
    subprocess.Popen(['explorer', '/select,', file_path])

def _copy_path(self, path):
    """复制路径到剪贴板。"""
    QApplication.clipboard().setText(path)

def _add_password_to_library(self, password):
    """将密码添加到密码库。"""
    self._pm.add(password)
    self._side_panel._password._refresh_list()

def _preview_archive(self, item):
    """预览压缩包内容。"""
    result = self._ah.list_archive(item.file_path)
    if result:
        self._side_panel.show_preview(item.file_name, result)
    else:
        QMessageBox.warning(self, "预览失败", "无法读取压缩包内容。")

def _remove_item(self, row):
    """移除指定行。"""
    item = self._qm.queue[row]
    self._qm.remove_item(item)
    self._model.refresh_all()
    self._update_status_bar()

def _move_item(self, row, direction):
    """移动队列项（上移 -1，下移 1）。"""
    new_row = row + direction
    if 0 <= new_row < len(self._qm.queue):
        self._qm.queue[row], self._qm.queue[new_row] = \
            self._qm.queue[new_row], self._qm.queue[row]
        self._model.refresh_all()
        self._table.selectRow(new_row)
```

---

## Task C3: 实现拖拽反馈动画

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

### Step 1: 新增 DragOverlay 内部类

在 `main_window.py` 的 `MainWindow` 类定义之前添加：

```python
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

        # 半透明背景
        painter.fillRect(self.rect(), QColor(30, 30, 46, 200))

        # 虚线边框
        pen = QPen(QColor("#89b4fa"), 2, Qt.DashLine)
        painter.setPen(pen)
        margin = 20
        painter.drawRoundedRect(
            QRectF(margin, margin,
                   self.width() - 2 * margin,
                   self.height() - 2 * margin),
            12, 12
        )

        # 居中提示文字
        font = QFont("Segoe UI Variable", 18, QFont.Bold)
        painter.setFont(font)
        painter.setPen(QColor("#89b4fa"))
        painter.drawText(self.rect(), Qt.AlignCenter, "释放文件以添加到解压队列")
```

### Step 2: 更新拖放事件

```python
def dragEnterEvent(self, event):
    if event.mimeData().hasUrls():
        event.acceptProposedAction()
        if hasattr(self, '_drag_overlay'):
            self._drag_overlay.show_overlay()

def dragLeaveEvent(self, event):
    if hasattr(self, '_drag_overlay'):
        self._drag_overlay.hide_overlay()

def dropEvent(self, event):
    if hasattr(self, '_drag_overlay'):
        self._drag_overlay.hide_overlay()

    urls = event.mimeData().urls()
    for url in urls:
        file_path = url.toLocalFile()
        if os.path.isdir(file_path):
            self._add_folder_contents(file_path)
        elif os.path.isfile(file_path):
            self._add_file(file_path)

    event.acceptProposedAction()
```

---

## Task C4: 实现完成后关机倒计时

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

### Step 1: 新增 ShutdownCountdownDialog 内部类

```python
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
```

### Step 2: 替换 `_on_all_done` 方法

```python
def _on_all_done(self):
    """所有任务完成后的处理。"""
    self._btn_start.setEnabled(True)
    self._btn_pause.setEnabled(False)
    self._btn_stop.setEnabled(False)

    if self._config.get("shutdown_after_done", False):
        countdown = self._config.get("shutdown_countdown", 60)
        dialog = ShutdownCountdownDialog(countdown, self)
        if dialog.exec_() == QDialog.Accepted and not dialog.is_cancelled:
            import subprocess
            subprocess.Popen(["shutdown", "/s", "/t", "0"])
```

---

## Task C5: 实现搜索过滤栏

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\ui\main_window.py`

### Step 1: 新增 `_setup_search_bar(parent_layout)`

```python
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
    self._status_filter.addItems(
        ["全部状态", "等待中", "解压中", "已完成", "失败"])
    self._status_filter.setItemData(0, "all")
    self._status_filter.setItemData(1, "pending")
    self._status_filter.setItemData(2, "extracting")
    self._status_filter.setItemData(3, "done")
    self._status_filter.setItemData(4, "failed")
    self._status_filter.currentIndexChanged.connect(
        self._on_search_changed)
    bar_layout.addWidget(self._status_filter)

    parent_layout.addWidget(bar)
```

### Step 2: 新增 `_on_search_changed()`

```python
def _on_search_changed(self):
    """根据搜索文本和状态过滤表格行。"""
    search_text = self._search_input.text().lower()
    status_filter = self._status_filter.currentData()

    for row in range(self._model.rowCount()):
        item = self._qm.queue[row]
        name_match = search_text in item.file_name.lower() if search_text else True
        status_match = (status_filter == "all" or
                        item.status == status_filter)
        self._table.setRowHidden(row, not (name_match and status_match))
```

---

## Task C6: 更新 PyInstaller 规范 + config

**Files:**
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\SmartExtractor.spec`
- Modify: `C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor\core\config_manager.py`

### Step 1: 更新 `SmartExtractor.spec` 的 hiddenimports

在现有 `hiddenimports` 列表末尾追加：

```python
'core.queue_persistence',
'ui.models',
'ui.delegates',
'ui.side_panel',
'ui.win11_effects',
'ui.theme_manager',
'dataclasses',
```

### Step 2: 更新 `config_manager.py` 的 DEFAULT_CONFIG

在现有 `DEFAULT_CONFIG` 字典中追加：

```python
"theme_mode": "dark",
"queue_auto_restore": True,
"shutdown_after_done": False,
"shutdown_countdown": 60,
"splitter_sizes": [980, 420],
```

---

## 验证步骤

完成所有任务后，按以下顺序验证：

1. **单元测试回归**：`cd C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor && python -m pytest tests/ -v`，确保所有测试通过（包括修复后的 test_delegates.py）

2. **功能验证**：
   - 启动程序，确认三区布局正确显示
   - 添加文件，确认表格正确渲染（格式图标、进度条、状态颜色）
   - 拖拽文件到窗口，确认覆盖层动画显示
   - 右键菜单所有 8 项功能正常
   - 搜索过滤功能正常
   - 主题切换（深色/浅色/跟随系统）正常
   - 侧边面板统计/日志/密码库功能正常
   - 完成后关机倒计时对话框正常
   - 关闭程序后重新打开，队列恢复正常

3. **打包验证**：`python -m PyInstaller SmartExtractor.spec`，确认打包成功且 EXE 正常运行