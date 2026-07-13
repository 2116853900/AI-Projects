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
        from .utils import atomic_write_json
        os.makedirs(os.path.dirname(self._save_path), exist_ok=True)
        return atomic_write_json(self._save_path, data)

    def load(self):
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
        try:
            os.remove(self._save_path)
        except OSError:
            pass
