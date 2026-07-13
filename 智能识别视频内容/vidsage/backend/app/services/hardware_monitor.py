from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Optional

import psutil

logger = logging.getLogger(__name__)


@dataclass
class HardwareStats:
    gpu_available: bool = False
    gpu_name: str = ""
    gpu_memory_total_mb: int = 0
    gpu_memory_used_mb: int = 0
    gpu_memory_free_mb: int = 0
    gpu_utilization: int = 0
    gpu_temperature: int = 0
    cpu_percent: float = 0.0
    ram_total_mb: int = 0
    ram_used_mb: int = 0
    ram_free_mb: int = 0
    ram_percent: float = 0.0


class HardwareMonitor:
    def __init__(self):
        self._nvml_available = False
        self._nvml_handle = None
        self._init_nvml()

    def _init_nvml(self) -> None:
        try:
            import pynvml
            pynvml.nvmlInit()
            self._nvml_handle = pynvml.nvmlDeviceGetHandleByIndex(0)
            self._nvml_available = True
            logger.info("NVML initialized successfully")
        except ImportError:
            logger.warning("pynvml not installed, GPU monitoring disabled")
        except Exception as e:
            logger.warning(f"NVML initialization failed: {e}")

    def get_stats(self) -> HardwareStats:
        stats = HardwareStats()

        if self._nvml_available and self._nvml_handle is not None:
            try:
                import pynvml
                mem_info = pynvml.nvmlDeviceGetMemoryInfo(self._nvml_handle)
                util = pynvml.nvmlDeviceGetUtilizationRates(self._nvml_handle)
                stats.gpu_available = True
                stats.gpu_name = pynvml.nvmlDeviceGetName(self._nvml_handle) or ""
                stats.gpu_memory_total_mb = mem_info.total // (1024 * 1024)
                stats.gpu_memory_used_mb = mem_info.used // (1024 * 1024)
                stats.gpu_memory_free_mb = mem_info.free // (1024 * 1024)
                stats.gpu_utilization = util.gpu
                try:
                    stats.gpu_temperature = pynvml.nvmlDeviceGetTemperature(
                        self._nvml_handle, pynvml.NVML_TEMPERATURE_GPU
                    )
                except Exception:
                    stats.gpu_temperature = 0
            except Exception as e:
                logger.error(f"Error reading GPU stats: {e}")
                stats.gpu_available = False

        try:
            stats.cpu_percent = psutil.cpu_percent(interval=0.05)
            mem = psutil.virtual_memory()
            stats.ram_total_mb = mem.total // (1024 * 1024)
            stats.ram_used_mb = mem.used // (1024 * 1024)
            stats.ram_free_mb = mem.available // (1024 * 1024)
            stats.ram_percent = mem.percent
        except Exception as e:
            logger.error(f"Error reading system stats: {e}")

        return stats

    def get_optimal_batch_size(self, frame_memory_estimate_mb: int = 50) -> int:
        stats = self.get_stats()
        if not stats.gpu_available:
            return 1

        available_mb = stats.gpu_memory_free_mb
        reserved_mb = int(stats.gpu_memory_total_mb * 0.15)
        usable_mb = max(0, available_mb - reserved_mb)

        if usable_mb <= 0:
            return 1

        batch_size = usable_mb // frame_memory_estimate_mb
        return max(1, min(batch_size, 16))

    def get_gpu_memory_info(self) -> dict:
        stats = self.get_stats()
        return {
            "available": stats.gpu_available,
            "name": stats.gpu_name,
            "total_mb": stats.gpu_memory_total_mb,
            "used_mb": stats.gpu_memory_used_mb,
            "free_mb": stats.gpu_memory_free_mb,
            "utilization": stats.gpu_utilization,
            "temperature": stats.gpu_temperature,
        }


class AdaptiveScheduler:
    def __init__(self, monitor: HardwareMonitor, max_parallel: int = 12):
        self.monitor = monitor
        self.max_parallel = max_parallel
        self._semaphore = asyncio.Semaphore(max_parallel)
        self._current_parallel = max_parallel
        self._adjust_lock = asyncio.Lock()

    async def schedule(self, coro):
        async with self._semaphore:
            return await coro

    async def adjust_parallelism(self):
        async with self._adjust_lock:
            stats = self.monitor.get_stats()
            if not stats.gpu_available:
                self._current_parallel = 2
                return

            optimal_batch = self.monitor.get_optimal_batch_size(frame_memory_estimate_mb=60)
            new_parallel = max(1, min(optimal_batch, self.max_parallel))

            if new_parallel != self._current_parallel:
                diff = new_parallel - self._current_parallel
                if diff > 0:
                    for _ in range(diff):
                        self._semaphore.release()
                else:
                    for _ in range(abs(diff)):
                        acquired = self._semaphore.locked()
                        if not acquired:
                            await self._semaphore.acquire()
                self._current_parallel = new_parallel
                logger.info(f"Adjusted parallelism: {self._current_parallel}")

    async def run_with_adaptive_parallelism(self, coros: list):
        async def _worker(coro):
            await self.adjust_parallelism()
            return await coro

        tasks = [_worker(c) for c in coros]
        return await asyncio.gather(*tasks, return_exceptions=True)
