"""Hardware stats collection with caching to avoid re-initializing NVML on every call."""

import asyncio
import logging
import atexit

logger = logging.getLogger(__name__)

_hw_stats_cache: dict | None = None
_hw_stats_lock = asyncio.Lock()
HW_STATS_CACHE_TTL = 2.0  # seconds

# NVML module-level init - only initialized once per process lifetime
_nvml_initialized = False
_nvml_handle = None


def _ensure_nvml_init() -> bool:
    global _nvml_initialized, _nvml_handle
    if _nvml_initialized:
        return True
    try:
        import pynvml
        pynvml.nvmlInit()
        _nvml_handle = pynvml.nvmlDeviceGetHandleByIndex(0)
        _nvml_initialized = True
        return True
    except Exception:
        return False


def _shutdown_nvml():
    global _nvml_initialized, _nvml_handle
    if _nvml_initialized:
        try:
            import pynvml
            pynvml.nvmlShutdown()
        except Exception:
            pass
        _nvml_initialized = False
        _nvml_handle = None


atexit.register(_shutdown_nvml)


async def get_hardware_stats() -> dict:
    """Get hardware stats with short-lived cache to avoid re-initializing NVML every call."""
    global _hw_stats_cache
    now = asyncio.get_event_loop().time()
    async with _hw_stats_lock:
        if _hw_stats_cache is not None and _hw_stats_cache.get("_ts", 0) > now - HW_STATS_CACHE_TTL:
            return {k: v for k, v in _hw_stats_cache.items() if k != "_ts"}

    stats = {
        "gpu_name": "",
        "gpu_available": False,
        "gpu_memory_total": 0,
        "gpu_memory_used": 0,
        "gpu_memory_free": 0,
        "gpu_utilization": 0,
        "gpu_temperature": 0,
        "cpu_percent": 0.0,
        "ram_total": 0,
        "ram_used": 0,
        "ram_free": 0,
        "ram_percent": 0.0,
    }

    if _ensure_nvml_init() and _nvml_handle is not None:
        try:
            import pynvml
            info = pynvml.nvmlDeviceGetMemoryInfo(_nvml_handle)
            utilization = pynvml.nvmlDeviceGetUtilizationRates(_nvml_handle)
            stats["gpu_available"] = True
            stats["gpu_name"] = pynvml.nvmlDeviceGetName(_nvml_handle) or ""
            stats["gpu_memory_total"] = info.total // (1024 * 1024)
            stats["gpu_memory_used"] = info.used // (1024 * 1024)
            stats["gpu_memory_free"] = info.free // (1024 * 1024)
            stats["gpu_utilization"] = utilization.gpu
            try:
                stats["gpu_temperature"] = pynvml.nvmlDeviceGetTemperature(
                    _nvml_handle, pynvml.NVML_TEMPERATURE_GPU
                )
            except Exception:
                pass
        except Exception:
            pass

    try:
        import psutil
        stats["cpu_percent"] = psutil.cpu_percent(interval=0.1)
        mem = psutil.virtual_memory()
        stats["ram_total"] = mem.total // (1024 * 1024)
        stats["ram_used"] = mem.used // (1024 * 1024)
        stats["ram_free"] = mem.available // (1024 * 1024)
        stats["ram_percent"] = mem.percent
    except ImportError:
        pass

    async with _hw_stats_lock:
        stats["_ts"] = now
        _hw_stats_cache = dict(stats)

    return stats