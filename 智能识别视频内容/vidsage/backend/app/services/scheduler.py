from __future__ import annotations

import asyncio
import logging
import uuid
from dataclasses import dataclass, field
from enum import Enum
from typing import Optional

from app.core.config import settings
from app.core.database import (
    async_session,
    get_all_tasks,
    update_task_status,
    get_rename_logs_by_session,
)

logger = logging.getLogger(__name__)


class TaskState(Enum):
    IDLE = "idle"
    RUNNING = "running"
    PAUSED = "paused"
    STOPPED = "stopped"


@dataclass
class TaskItem:
    id: int
    video_path: str
    video_name: str
    status: str
    retry_count: int = 0
    priority: int = 0
    session_id: str = ""


@dataclass
class TaskProgress:
    task_id: int
    video_name: str
    progress: float
    status: str


@dataclass
class QueueStats:
    total: int = 0
    pending: int = 0
    processing: int = 0
    completed: int = 0
    failed: int = 0
    skipped: int = 0
    is_paused: bool = False
    is_stopped: bool = False


class TaskScheduler:
    MAX_RETRY_COUNT: int = 3
    RETRY_DELAY_SECONDS: float = 2.0

    def __init__(self):
        self.state = TaskState.IDLE
        self.current_task: Optional[TaskItem] = None
        self.session_id = uuid.uuid4().hex[:12]
        self._stop_flag = asyncio.Event()
        self._pause_flag = asyncio.Event()
        self._pause_flag.set()  # Start in "not paused" state
        self._skip_flag = asyncio.Event()
        self._task_count_lock = asyncio.Lock()
        self._completed_count = 0
        self._total_count = 0
        self._progress_callbacks: list[callable] = []

    def on_progress(self, callback: callable):
        self._progress_callbacks.append(callback)

    async def _notify_progress(self, task_id: int, video_name: str, progress: float, status: str):
        for cb in self._progress_callbacks:
            try:
                if asyncio.iscoroutinefunction(cb):
                    await cb(task_id, video_name, progress, status)
                else:
                    cb(task_id, video_name, progress, status)
            except Exception as e:
                logger.error(f"Progress callback error: {e}")

    async def resume_from_checkpoint(self) -> list[dict]:
        completed_paths: list[dict] = []

        async with async_session() as session:
            tasks = await get_all_tasks(session)
            for task in tasks:
                if task.status in ("completed", "skipped"):
                    completed_paths.append({
                        "id": task.id,
                        "video_path": task.video_path,
                        "video_name": task.video_name,
                        "status": task.status,
                    })

        logger.info(
            f"Resume checkpoint: {len(completed_paths)} already completed, "
            f"session={self.session_id}"
        )
        return completed_paths

    async def process_queue(
        self,
        task_list: list[TaskItem],
        process_func: callable = None,
    ):
        self.state = TaskState.RUNNING
        self._stop_flag.clear()
        self._pause_flag.clear()
        self._skip_flag.clear()
        self._completed_count = 0
        self._total_count = len(task_list)

        if not process_func:

            async def _default_process(task: TaskItem):
                await asyncio.sleep(1)
                return {"status": "completed"}

            process_func = _default_process

        sorted_tasks = sorted(task_list, key=lambda t: (-t.priority, t.id))

        for task in sorted_tasks:
            if self._stop_flag.is_set():
                logger.info("Scheduler stopped by user")
                break

            if not self._pause_flag.is_set():
                logger.info("Scheduler paused, waiting for resume...")
                await self._pause_flag.wait()
                logger.info("Scheduler resumed")

            if task.status in ("completed", "skipped"):
                async with self._task_count_lock:
                    self._completed_count += 1
                continue

            self.current_task = task
            await self._notify_progress(task.id, task.video_name, 0.0, "processing")

            retry_count = task.retry_count
            success = False

            while retry_count <= self.MAX_RETRY_COUNT and not success:
                if self._stop_flag.is_set():
                    break

                if self._skip_flag.is_set():
                    self._skip_flag.clear()
                    await self._update_task_status(task.id, "skipped", retry_count)
                    async with self._task_count_lock:
                        self._completed_count += 1
                    await self._notify_progress(task.id, task.video_name, 1.0, "skipped")
                    success = True
                    break

                try:
                    result = await process_func(task)
                    status = result.get("status", "completed")

                    async with async_session() as session:
                        await update_task_status(
                            session, task.id, status, retry_count=retry_count
                        )

                    await self._notify_progress(task.id, task.video_name, 1.0, status)
                    async with self._task_count_lock:
                        self._completed_count += 1
                    success = True
                    logger.info(f"Task {task.id} ({task.video_name}): {status}")

                except Exception as e:
                    retry_count += 1
                    logger.error(
                        f"Task {task.id} ({task.video_name}) failed "
                        f"(attempt {retry_count}/{self.MAX_RETRY_COUNT + 1}): {e}"
                    )

                    if retry_count > self.MAX_RETRY_COUNT:
                        await self._update_task_status(task.id, "failed", retry_count)
                        await self._notify_progress(task.id, task.video_name, 1.0, "failed")
                        async with self._task_count_lock:
                            self._completed_count += 1
                    else:
                        await self._update_task_status(task.id, "pending", retry_count)
                        await asyncio.sleep(self.RETRY_DELAY_SECONDS)

        self.current_task = None
        self.state = TaskState.STOPPED if self._stop_flag.is_set() else TaskState.IDLE
        await self._notify_progress(-1, "", 1.0, "all_complete")
        logger.info(
            f"Queue processing finished. Completed/Skipped/Failed: "
            f"{self._completed_count}/{self._total_count}"
        )

    async def _update_task_status(self, task_id: int, status: str, retry_count: int = 0):
        try:
            async with async_session() as session:
                await update_task_status(session, task_id, status, retry_count=retry_count)
        except Exception as e:
            logger.error(f"Failed to update task {task_id} status: {e}")

    async def get_queue_stats(self) -> QueueStats:
        stats = QueueStats()

        async with async_session() as session:
            tasks = await get_all_tasks(session)
            stats.total = len(tasks)

            for task in tasks:
                if task.status == "pending":
                    stats.pending += 1
                elif task.status == "processing":
                    stats.processing += 1
                elif task.status == "completed":
                    stats.completed += 1
                elif task.status == "failed":
                    stats.failed += 1
                elif task.status == "skipped":
                    stats.skipped += 1

        stats.is_paused = self.state == TaskState.PAUSED
        stats.is_stopped = self.state == TaskState.STOPPED
        return stats

    async def pause(self):
        self.state = TaskState.PAUSED
        self._pause_flag.clear()
        logger.info("Scheduler paused")

    async def resume(self):
        self.state = TaskState.RUNNING
        self._pause_flag.set()
        logger.info("Scheduler resumed")

    async def stop(self):
        self.state = TaskState.STOPPED
        self._stop_flag.set()
        self._pause_flag.set()  # Unblock pause wait so the loop can exit
        self._skip_flag.set()   # Unblock any in-progress task
        logger.info("Scheduler stopped")

    async def skip_current(self):
        self._skip_flag.set()
        logger.info(f"Skipping current task: {self.current_task.video_name if self.current_task else 'None'}")

    async def reset(self):
        self.state = TaskState.IDLE
        self.current_task = None
        self._stop_flag.clear()
        self._pause_flag.set()
        self._skip_flag.clear()
        self._completed_count = 0
        self._total_count = 0
        self.session_id = uuid.uuid4().hex[:12]
        logger.info(f"Scheduler reset, new session: {self.session_id}")

    async def get_progress(self) -> float:
        async with self._task_count_lock:
            if self._total_count == 0:
                return 0.0
            return self._completed_count / self._total_count

    def get_current_session_id(self) -> str:
        return self.session_id
