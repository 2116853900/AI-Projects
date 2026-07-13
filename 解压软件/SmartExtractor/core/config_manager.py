"""
SmartExtractor - 配置管理器
负责持久化存储所有用户设置到 JSON 配置文件。
"""
import json
import os
from typing import Any, Optional


class ConfigManager:
    """管理应用配置的持久化存储"""

    DEFAULT_CONFIG = {
        "extract_target_dir": "",           # 默认解压目标目录
        "failed_dir": "",                   # 问题文件夹路径（空=使用默认 __Failed__）
        "sort_mode": "mtime",               # 排序方式: mtime, ctime, name
        "parallel_count": 4,                # 并行任务数 1-32
        "log_mask_passwords": True,         # 日志中脱敏密码
        "log_save_enabled": True,           # 是否保存日志
        "auto_shutdown": "none",            # none, shutdown, hibernate
        "auto_clear_completed": False,      # 完成后自动清除
        "window_geometry": "",              # 窗口大小位置
        "window_state": "",                 # 窗口状态
        "last_extract_dir": "",             # 上次解压目录
        "theme_mode": "dark",               # 主题模式: dark, light, system
        "queue_auto_restore": True,         # 启动时是否自动恢复队列
        "shutdown_countdown": 60,           # 关机倒计时秒数
        "splitter_sizes": [980, 420],       # 分割器初始尺寸
    }

    def __init__(self):
        self._config_dir = self._get_config_dir()
        self._config_path = os.path.join(self._config_dir, "config.json")
        self._data: dict = {}
        self.load()

    @staticmethod
    def _get_config_dir() -> str:
        """获取配置目录路径"""
        from .utils import get_config_dir
        return get_config_dir()

    def load(self) -> None:
        """从文件加载配置"""
        try:
            if os.path.exists(self._config_path):
                with open(self._config_path, 'r', encoding='utf-8') as f:
                    self._data = json.load(f)
            else:
                self._data = {}
        except (json.JSONDecodeError, IOError):
            self._data = {}
        # 合并默认值
        for key, value in self.DEFAULT_CONFIG.items():
            if key not in self._data:
                self._data[key] = value

    def save(self) -> None:
        """保存配置到文件"""
        from .utils import atomic_write_json
        os.makedirs(self._config_dir, exist_ok=True)
        atomic_write_json(self._config_path, self._data)

    def get(self, key: str, default: Any = None) -> Any:
        """获取配置项"""
        return self._data.get(key, self.DEFAULT_CONFIG.get(key, default))

    def set(self, key: str, value: Any) -> None:
        """设置配置项并保存"""
        self._data[key] = value
        self.save()

    def set_batch(self, updates: dict[str, Any]) -> None:
        """批量设置配置（仅写入一次磁盘）。"""
        self._data.update(updates)
        self.save()

    def get_all(self) -> dict:
        """获取所有配置"""
        return dict(self._data)

    def get_parallel_count(self) -> int:
        """获取并行任务数 (1-32)"""
        count = self.get("parallel_count", 4)
        return max(1, min(32, int(count)))

    def get_failed_dir(self, extract_target: str = "") -> str:
        """获取问题文件夹路径"""
        fd = self.get("failed_dir", "")
        if fd and os.path.isdir(fd):
            return fd
        if extract_target:
            return os.path.join(extract_target, "__Failed__")
        return os.path.join(os.path.expanduser("~"), "SmartExtractor_Failed")
