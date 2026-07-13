"""
并发控制模块 - 为网页爬虫提供线程池管理和任务调度功能。
"""

import threading
import random
from concurrent.futures import ThreadPoolExecutor, as_completed, wait


class ConcurrencyManager:
    """并发管理器，封装 ThreadPoolExecutor 并提供线程安全的任务调度。"""

    def __init__(self, max_workers: int = 3):
        """初始化并发管理器。

        Args:
            max_workers: 线程池最大工作线程数，默认为 3。
        """
        self._max_workers = max_workers
        self._executor = ThreadPoolExecutor(max_workers=max_workers)
        self._futures: list = []
        self._old_executors: list = []  # 追踪旧线程池，避免 shutdown(wait=False) 取消排队任务
        self._lock = threading.Lock()

    def set_max_workers(self, n: int) -> None:
        """线程安全地设置最大工作线程数。

        如果 n 与当前值不同，则创建新的 ThreadPoolExecutor，
        旧执行器保留不关闭，待其排队任务自然完成后在 shutdown() 中统一清理，
        避免 shutdown(wait=False) 取消排队任务导致帖子丢失。

        Args:
            n: 新的最大工作线程数。
        """
        with self._lock:
            if n != self._max_workers:
                old_executor = self._executor
                self._executor = ThreadPoolExecutor(max_workers=n)
                self._max_workers = n
                self._old_executors.append(old_executor)

    def submit(self, func, *args, **kwargs):
        """线程安全地向当前执行器提交一个任务。

        Args:
            func: 要执行的可调用对象。
            *args: 传递给 func 的位置参数。
            **kwargs: 传递给 func 的关键字参数。

        Returns:
            提交任务后返回的 Future 对象。
        """
        with self._lock:
            future = self._executor.submit(func, *args, **kwargs)
            self._futures.append(future)
            return future

    def shutdown(self, wait: bool = True) -> None:
        """关闭所有执行器（当前及旧执行器）。

        Args:
            wait: 如果为 True，等待所有任务完成后再关闭；否则立即关闭。
        """
        self._executor.shutdown(wait=wait)
        for old_executor in self._old_executors:
            old_executor.shutdown(wait=wait)
        self._old_executors.clear()
        self._futures.clear()

    def wait_all(self) -> None:
        """等待所有已提交的 Future 完成，完成后清空 Future 列表。"""
        if self._futures:
            wait(self._futures)
            self._futures.clear()

    @staticmethod
    def randomize_posts(posts: list) -> list:
        """静态方法：对帖子列表进行随机打乱，返回新列表。

        Args:
            posts: 帖子列表。

        Returns:
            随机打乱后的新列表，原列表保持不变。
        """
        shuffled = list(posts)
        random.shuffle(shuffled)
        return shuffled

    def active_count(self) -> int:
        """返回当前正在运行（未完成）的 Future 数量。

        Returns:
            正在运行的任务数。
        """
        return sum(1 for f in self._futures if not f.done())

    @property
    def max_workers(self) -> int:
        """返回当前最大工作线程数。"""
        return self._max_workers