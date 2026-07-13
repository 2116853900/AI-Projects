"""
GUI 后台工作线程：在独立线程中运行整理任务，防止界面冻结

支持暂停、取消、进度回调和日志回传
"""

import threading
import traceback
import tkinter as tk
from typing import Callable, Optional

from core.organizer import FileOrganizer


class OrganizerWorker:
    """在后台线程中执行整理任务的工作器"""

    def __init__(self, root: tk.Tk):
        self._root = root
        self._thread: Optional[threading.Thread] = None
        self._organizer: Optional[FileOrganizer] = None

        # 回调
        self.on_progress: Optional[Callable[[int, int, str], None]] = None
        self.on_log: Optional[Callable[[str, str], None]] = None
        self.on_finished: Optional[Callable[[bool], None]] = None
        self.on_error: Optional[Callable[[str], None]] = None

        self._running = False
        self._paused = False

    @property
    def is_running(self) -> bool:
        return self._running

    @property
    def is_paused(self) -> bool:
        return self._paused

    def start(self, **kwargs):
        """
        启动整理任务

        Args:
            **kwargs: 传递给 FileOrganizer 的所有参数
        """
        if self._running:
            return

        self._running = True
        self._paused = False

        self._organizer = FileOrganizer(
            progress_callback=self._on_progress,
            log_callback=self._on_log,
            **kwargs
        )

        self._thread = threading.Thread(
            target=self._run_task,
            daemon=True,
        )
        self._thread.start()

    def _run_task(self):
        """线程执行体"""
        try:
            success = self._organizer.run()
            if self.on_finished:
                self._root.after(0, self.on_finished, success)
        except Exception as e:
            traceback.print_exc()
            if self.on_error:
                self._root.after(0, self.on_error, f"执行错误: {e}\n{traceback.format_exc()}")
            if self.on_finished:
                self._root.after(0, self.on_finished, False)
        finally:
            self._running = False

    def _on_progress(self, current: int, total: int, description: str):
        """内部进度回调（线程安全地转发到主线程）"""
        if self.on_progress:
            self._root.after(0, self.on_progress, current, total, description)

    def _on_log(self, message: str, level: str):
        """内部日志回调（线程安全地转发到主线程）"""
        if self.on_log:
            self._root.after(0, self.on_log, message, level)

    def pause(self):
        """暂停"""
        if self._organizer:
            self._organizer.pause()
            self._paused = True

    def resume(self):
        """恢复"""
        if self._organizer:
            self._organizer.resume()
            self._paused = False

    def cancel(self):
        """取消"""
        if self._organizer:
            self._organizer.cancel()
        self._running = False

    def get_log_paths(self):
        """获取日志文件路径"""
        if self._organizer and self._organizer.logger:
            return str(self._organizer.logger.log_path), str(self._organizer.logger.map_path)
        return None, None
