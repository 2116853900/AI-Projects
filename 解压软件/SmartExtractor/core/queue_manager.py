"""
SmartExtractor - 解压队列管理器
管理文件队列，多线程并行解压调度，进度跟踪。
"""
import os
import shutil
import time
from typing import Optional, Callable

from PyQt5.QtCore import QObject, QThread, pyqtSignal, QMutex, QMutexLocker

from .archive_handler import ArchiveHandler
from .file_identifier import identify_format, is_split_volume, get_first_volume, get_all_volumes
from .password_manager import PasswordManager
from .logger import Logger, LogEntry
from .utils import STATUS_CN_MAP, KB, MB, GB, DEFAULT_EXTRACT_TIMEOUT


class QueueItem:
    """队列中的单个项目"""

    def __init__(self, file_path: str):
        self.file_path = file_path
        self.file_name = os.path.basename(file_path)
        self.file_size = 0
        self.format_type = "UNKNOWN"
        self.status = "pending"  # pending/testing/extracting/done/failed
        self.progress = 0        # 0-100
        self.current_password = ""
        self.speed_mbps = 0.0
        self.error_message = ""
        self._log_entry: Optional[LogEntry] = None

        # 获取文件大小
        try:
            self.file_size = os.path.getsize(file_path)
        except OSError:
            self.file_size = 0

    @property
    def size_str(self) -> str:
        """格式化文件大小"""
        size = self.file_size
        if size < KB:
            return f"{size} B"
        elif size < MB:
            return f"{size / KB:.1f} KB"
        elif size < GB:
            return f"{size / MB:.1f} MB"
        return f"{size / GB:.2f} GB"

    @property
    def status_cn(self) -> str:
        return STATUS_CN_MAP.get(self.status, self.status)


class ExtractWorker(QThread):
    """解压工作线程"""

    # 信号
    status_changed = pyqtSignal(int, str)        # (index, new_status)
    progress_changed = pyqtSignal(int, int, float, str)  # (index, progress, speed, current_password)
    extraction_done = pyqtSignal(int, bool, str)  # (index, success, error_message)
    password_try = pyqtSignal(int, str)           # (index, password_trying)

    def __init__(self, index: int, item: QueueItem, archive_handler: ArchiveHandler,
                 password_manager: PasswordManager, output_dir: str, failed_dir: str,
                 logger: Logger):
        super().__init__()
        self.index = index
        self.item = item
        self.archive_handler = archive_handler
        self.password_manager = password_manager
        self.output_dir = output_dir
        self.failed_dir = failed_dir
        self.logger = logger
        self._cancelled = False
        self._mutex = QMutex()

    def cancel(self):
        with QMutexLocker(self._mutex):
            self._cancelled = True

    def is_cancelled(self) -> bool:
        with QMutexLocker(self._mutex):
            return self._cancelled

    def run(self):
        """执行解压流程"""
        item = self.item
        log_entry = self.logger.create_entry(item.file_path)
        item._log_entry = log_entry

        log_entry.file_size = item.file_size
        log_entry.start_time = time.time()

        # 1. 格式识别
        fmt, desc = identify_format(item.file_path)
        item.format_type = fmt
        log_entry.format_detected = fmt

        if self.is_cancelled():
            return

        # 检查是否分卷
        first_vol = get_first_volume(item.file_path)
        if first_vol != item.file_path:
            # 是分卷，使用第一个卷
            log_entry.file_path = first_vol
            item.file_path = first_vol
            item.file_name = os.path.basename(first_vol)
            log_entry.file_name = item.file_name

        if fmt in ("UNKNOWN", "ERROR"):
            self._mark_failed(item, log_entry, f"不支持的格式: {desc}")
            return

        # 2. 检测是否加密
        self.status_changed.emit(self.index, "testing")
        item.status = "testing"
        log_entry.status = "testing"

        if self.is_cancelled():
            return

        is_enc, _ = self.archive_handler.is_encrypted(item.file_path)
        if is_enc is None:
            is_enc = True  # 无法检测时假定加密，以尝试密码

        # 3. 尝试密码
        if is_enc:
            passwords = self.password_manager.get_passwords()
            if passwords:
                ok, correct_pw, tried = self.archive_handler.try_passwords(
                    item.file_path, passwords,
                    progress_callback=lambda i, pw: self.password_try.emit(self.index, pw)
                )
                log_entry.passwords_tried = tried
                if not ok:
                    self._mark_failed(item, log_entry, f"密码错误（已尝试 {tried} 个密码）")
                    return
                password = correct_pw
                log_entry.password_used = password or ""
            else:
                # 密码库为空且有加密 -> 需要用户输入密码
                self._mark_failed(item, log_entry, "文件已加密，密码库为空")
                return
        else:
            password = None

        if self.is_cancelled():
            return

        # 4. 解压
        item.status = "extracting"
        log_entry.status = "extracting"
        self.status_changed.emit(self.index, "extracting")

        # 每个压缩包解压到同名子文件夹
        base_name = os.path.splitext(os.path.basename(item.file_path))[0]
        # 处理双重扩展名 (.tar.gz 等)
        if base_name.endswith(".tar"):
            base_name = base_name[:-4]
        extract_dir = os.path.join(self.output_dir, base_name)

        success, error_msg, speed = self.archive_handler.extract_archive(
            item.file_path, extract_dir, password=password, timeout=DEFAULT_EXTRACT_TIMEOUT
        )

        log_entry.extract_speed = speed
        item.speed_mbps = speed

        if self.is_cancelled():
            return

        if success:
            # 解压成功
            item.progress = 100
            item.status = "done"
            log_entry.status = "done"
            log_entry.end_time = time.time()
            self.progress_changed.emit(self.index, 100, speed, "")
            self.extraction_done.emit(self.index, True, "")
        else:
            self._mark_failed(item, log_entry, f"解压失败: {error_msg}")

    def _mark_failed(self, item: QueueItem, log_entry: LogEntry, error_msg: str):
        """标记失败并移动到问题文件夹"""
        item.status = "failed"
        item.error_message = error_msg
        log_entry.status = "failed"
        log_entry.error_message = error_msg
        log_entry.end_time = time.time()

        # 移动文件到问题文件夹
        try:
            os.makedirs(self.failed_dir, exist_ok=True)
            dest = os.path.join(self.failed_dir, os.path.basename(item.file_path))
            # 如果目标已存在，加序号
            if os.path.exists(dest):
                name, ext = os.path.splitext(os.path.basename(item.file_path))
                counter = 1
                while os.path.exists(os.path.join(self.failed_dir, f"{name}_{counter}{ext}")):
                    counter += 1
                dest = os.path.join(self.failed_dir, f"{name}_{counter}{ext}")
            shutil.move(item.file_path, dest)
            log_entry.file_path = dest  # 更新为新路径
        except (IOError, PermissionError, shutil.Error) as e:
            log_entry.error_message += f" | 移动失败: {e}"

        self.extraction_done.emit(self.index, False, error_msg)


class QueueManager(QObject):
    """队列管理器 - 协调多个解压线程"""

    # 信号
    item_added = pyqtSignal(int)               # 项目添加 (index)
    item_removed = pyqtSignal(int)              # 项目移除 (index)
    item_updated = pyqtSignal(int)              # 项目更新 (index)
    status_changed = pyqtSignal(int, str)       # (index, new_status)
    progress_changed = pyqtSignal(int, int, float, str)  # (index, progress, speed, pwd)
    extraction_done = pyqtSignal(int, bool, str)  # (index, success, error)
    password_try = pyqtSignal(int, str)         # (index, password)
    all_done = pyqtSignal()                    # 全部完成
    error_occurred = pyqtSignal(str)            # 全局错误

    def __init__(self, archive_handler: ArchiveHandler,
                 password_manager: PasswordManager,
                 config_manager,
                 logger: Logger):
        super().__init__()
        self.archive_handler = archive_handler
        self.password_manager = password_manager
        self.config_manager = config_manager
        self.logger = logger

        self._queue: list[QueueItem] = []
        self._workers: dict[int, ExtractWorker] = {}
        self._paused = False
        self._stopped = False
        self._active_count = 0
        self._next_index = 0
        self._mutex = QMutex()

        # 输出目录和问题文件夹
        self._output_dir = ""
        self._failed_dir = ""

    @property
    def queue(self) -> list[QueueItem]:
        return self._queue

    @property
    def active_count(self) -> int:
        return self._active_count

    @property
    def total_count(self) -> int:
        return len(self._queue)

    @property
    def done_count(self) -> int:
        return sum(1 for item in self._queue if item.status == "done")

    @property
    def failed_count(self) -> int:
        return sum(1 for item in self._queue if item.status == "failed")

    @property
    def password_count(self) -> int:
        """密码库中的密码数量"""
        return self.password_manager.count() if self.password_manager else 0

    @property 
    def total_progress(self) -> int:
        """总进度百分比"""
        if not self._queue:
            return 0
        total = 0
        for item in self._queue:
            if item.status == "done":
                total += 100
            elif item.status == "extracting":
                total += item.progress
            elif item.status == "failed":
                total += 100  # 失败也算完成了处理
        return min(total // len(self._queue), 100)

    def set_output_dir(self, path: str):
        self._output_dir = path

    def set_failed_dir(self, path: str):
        self._failed_dir = path

    def add_file(self, file_path: str) -> int:
        """添加单个文件到队列，返回索引"""
        if not os.path.isfile(file_path):
            return -1

        # 去重
        for item in self._queue:
            if item.file_path == file_path:
                return -1

        with QMutexLocker(self._mutex):
            queue_item = QueueItem(file_path)
            self._queue.append(queue_item)
            idx = len(self._queue) - 1

        self.item_added.emit(idx)
        return idx

    def add_files(self, file_paths: list[str]) -> int:
        """批量添加文件，返回添加数量"""
        count = 0
        existing = {item.file_path for item in self._queue}
        for fp in file_paths:
            if os.path.isfile(fp) and fp not in existing:
                with QMutexLocker(self._mutex):
                    self._queue.append(QueueItem(fp))
                existing.add(fp)
                self.item_added.emit(len(self._queue) - 1)
                count += 1
        return count

    def add_folder(self, folder_path: str, recursive: bool = True) -> int:
        """添加文件夹中的所有压缩文件，返回添加数量"""
        supported_exts = {
            '.zip', '.rar', '.7z', '.tar', '.gz', '.tgz', '.bz2', '.tbz2',
            '.xz', '.txz', '.z', '.arj', '.cab', '.iso', '.lzh', '.lha',
            '.zst', '.zstd', '.wim', '.001', '.part1.rar', '.r00',
        }
        files = []
        if recursive:
            for root, dirs, filenames in os.walk(folder_path):
                for fname in filenames:
                    ext = os.path.splitext(fname)[1].lower()
                    # 也检查分卷文件名
                    if ext in supported_exts or \
                       fname.lower().endswith('.7z.001') or \
                       fname.lower().endswith('.zip.001'):
                        files.append(os.path.join(root, fname))
        else:
            for fname in os.listdir(folder_path):
                fp = os.path.join(folder_path, fname)
                if os.path.isfile(fp):
                    ext = os.path.splitext(fname)[1].lower()
                    if ext in supported_exts or \
                       fname.lower().endswith('.7z.001') or \
                       fname.lower().endswith('.zip.001'):
                        files.append(fp)

        # 过滤掉分卷压缩包的非首卷，避免重复解压
        filtered = []
        for fp in files:
            first = get_first_volume(fp)
            if first == fp or first is None:
                filtered.append(fp)
        return self.add_files(filtered)

    def remove_item(self, index: int) -> bool:
        """移除队列中的项目"""
        worker_to_wait = None
        removed = False
        with QMutexLocker(self._mutex):
            if 0 <= index < len(self._queue):
                item = self._queue[index]
                if item.status in ("testing", "extracting"):
                    if index in self._workers:
                        self._workers[index].cancel()
                        worker_to_wait = self._workers.pop(index)
                self._queue.pop(index)
                new_workers = {}
                for idx, worker in self._workers.items():
                    if idx > index:
                        worker.index = idx - 1
                        new_workers[idx - 1] = worker
                    elif idx < index:
                        new_workers[idx] = worker
                self._workers = new_workers
                if index < self._next_index:
                    self._next_index = max(0, self._next_index - 1)
                self.item_removed.emit(index)
                removed = True
        if worker_to_wait:
            worker_to_wait.wait(1000)
        return removed
    def remove_items(self, indices: list[int]) -> int:
        """批量移除（从大到小排序以避免索引偏移）"""
        count = 0
        for idx in sorted(indices, reverse=True):
            if self.remove_item(idx):
                count += 1
        return count

    def move_item(self, index: int, direction: int) -> bool:
        """上移(-1)或下移(+1)队列中的项目"""
        new_idx = index + direction
        with QMutexLocker(self._mutex):
            if 0 <= index < len(self._queue) and 0 <= new_idx < len(self._queue):
                # 只能移动等待中的项目
                if self._queue[index].status == "pending" and \
                   self._queue[new_idx].status == "pending":
                    self._queue[index], self._queue[new_idx] = \
                        self._queue[new_idx], self._queue[index]
                    self.item_updated.emit(index)
                    self.item_updated.emit(new_idx)
                    return True
        return False

    def sort_queue(self, mode: str = "mtime"):
        """排序队列 (mtime/ctime/name)"""
        if self._active_count > 0:
            return  # 处理期间不允许排序，避免索引混乱
        pending = [item for item in self._queue if item.status == "pending"]
        active = [item for item in self._queue if item.status != "pending"]

        if mode == "mtime":
            pending.sort(key=lambda x: os.path.getmtime(x.file_path))
        elif mode == "ctime":
            pending.sort(key=lambda x: os.path.getctime(x.file_path))
        elif mode == "name":
            pending.sort(key=lambda x: x.file_name.lower())

        with QMutexLocker(self._mutex):
            self._queue = pending + active
        # 通知所有项更新
        for i in range(len(self._queue)):
            self.item_updated.emit(i)

    def clear_completed(self):
        """清除已完成的项"""
        with QMutexLocker(self._mutex):
            self._queue = [item for item in self._queue if item.status not in ("done", "failed")]
        # 重建信号
        for i in range(len(self._queue)):
            self.item_updated.emit(i)

    def clear_all(self):
        """清空队列（取消所有进行中的任务）"""
        self._stopped = True
        with QMutexLocker(self._mutex):
            for worker in self._workers.values():
                worker.cancel()
                worker.wait(2000)
            self._workers.clear()
            self._queue.clear()
            self._active_count = 0
            self._next_index = 0

    def start(self):
        """开始/恢复处理队列"""
        self._paused = False
        self._stopped = False
        self._process_queue()

    def pause(self):
        """暂停处理"""
        self._paused = True

    def stop(self):
        """停止所有处理"""
        self._stopped = True
        self._paused = False
        with QMutexLocker(self._mutex):
            for worker in self._workers.values():
                worker.cancel()
            self._workers.clear()
            self._active_count = 0

    def _process_queue(self):
        """处理队列 - 启动新的 worker"""
        if self._stopped or self._paused:
            return

        parallel_count = self.config_manager.get_parallel_count()

        with QMutexLocker(self._mutex):
            while self._active_count < parallel_count and self._next_index < len(self._queue):
                item = self._queue[self._next_index]
                if item.status == "pending":
                    # 确保输出目录已设置
                    if not self._output_dir:
                        self._output_dir = os.path.join(
                            os.path.dirname(item.file_path), "Extracted"
                        )

                    # 确保问题文件夹已设置
                    if not self._failed_dir:
                        self._failed_dir = self.config_manager.get_failed_dir(self._output_dir)

                    worker = ExtractWorker(
                        self._next_index, item, self.archive_handler,
                        self.password_manager, self._output_dir,
                        self._failed_dir, self.logger
                    )
                    # 连接信号
                    worker.status_changed.connect(self._on_status_changed)
                    worker.progress_changed.connect(self._on_progress_changed)
                    worker.extraction_done.connect(self._on_extraction_done)
                    worker.password_try.connect(self._on_password_try)
                    worker.finished.connect(lambda w=worker: self._on_worker_finished(w.index))

                    self._workers[self._next_index] = worker
                    self._active_count += 1
                    worker.start()
                    self._next_index += 1

                elif self._queue[self._next_index].status != "pending":
                    self._next_index += 1
                    continue

            # 检查是否全部完成
            if self._next_index >= len(self._queue) and self._active_count == 0:
                self.all_done.emit()

    def _on_status_changed(self, index: int, status: str):
        """worker 状态变更"""
        if 0 <= index < len(self._queue):
            self._queue[index].status = status
        self.status_changed.emit(index, status)

    def _on_progress_changed(self, index: int, progress: int, speed: float, pwd: str):
        """worker 进度更新"""
        if 0 <= index < len(self._queue):
            item = self._queue[index]
            item.progress = progress
            item.speed_mbps = speed
            item.current_password = pwd
        self.progress_changed.emit(index, progress, speed, pwd)

    def _on_password_try(self, index: int, pwd: str):
        """worker 正在尝试密码"""
        if 0 <= index < len(self._queue):
            self._queue[index].current_password = pwd
        self.password_try.emit(index, pwd)

    def _on_extraction_done(self, index: int, success: bool, error_msg: str):
        """worker 完成任务"""
        if 0 <= index < len(self._queue):
            item = self._queue[index]
            if success:
                item.status = "done"
                item.progress = 100
            else:
                item.status = "failed"
                item.error_message = error_msg

        self.extraction_done.emit(index, success, error_msg)

    def _on_worker_finished(self, index: int):
        """worker 线程结束"""
        should_process = False
        with QMutexLocker(self._mutex):
            if index in self._workers:
                del self._workers[index]
            self._active_count = max(0, self._active_count - 1)
            if not self._stopped and not self._paused:
                should_process = True

        # 在锁外调用 _process_queue 以避免死锁
        if should_process:
            self._process_queue()
