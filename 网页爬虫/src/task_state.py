# -*- coding: utf-8 -*-
"""
任务状态持久化模块
负责爬虫进度的保存、加载与恢复
"""
import json
import os
import logging
import threading
from datetime import datetime, timezone

logger = logging.getLogger("task_state")

# 模块级锁，防止并发读写导致状态文件损坏
_state_lock = threading.Lock()


class TaskState:
    """管理爬虫进度的保存与恢复，状态数据以 JSON 文件形式存储。"""

    def __init__(self, save_dir: str | None = None):
        """
        初始化 TaskState 实例。

        Args:
            save_dir: 状态文件保存目录，默认为当前工作目录。
        """
        if save_dir is None:
            save_dir = os.getcwd()
        self._filepath = os.path.join(save_dir, "task_state.json")

    # ------------------------------------------------------------------
    # 公开接口
    # ------------------------------------------------------------------

    def save(self, state_dict: dict) -> None:
        """
        将爬虫状态字典写入 task_state.json。

        Args:
            state_dict: 包含爬虫进度信息的字典，应包含以下键：
                - url: 目标 URL
                - save_dir: 保存目录路径
                - start_page: 起始页码
                - end_page: 结束页码（0 表示全部）
                - current_page: 当前页码
                - completed_posts: 已完成帖子 URL 列表
                - total_images: 总图片数
                - downloaded_images: 已成功下载数
                - failed_images: 下载失败数
                - timestamp: 上次保存的 ISO 格式时间戳
        """
        state_dict["timestamp"] = datetime.now(timezone.utc).isoformat()
        try:
            with _state_lock:
                with open(self._filepath, "w", encoding="utf-8") as f:
                    json.dump(state_dict, f, ensure_ascii=False, indent=2)
            logger.debug("任务状态已保存至 %s", self._filepath)
        except (OSError, TypeError) as e:
            logger.warning("保存任务状态失败: %s", e)

    def load(self) -> dict | None:
        """
        从 task_state.json 读取并返回状态字典。

        Returns:
            状态字典；若文件不存在或内容损坏则返回 None。
        """
        if not os.path.isfile(self._filepath):
            logger.debug("状态文件不存在: %s", self._filepath)
            return None
        try:
            with _state_lock:
                with open(self._filepath, "r", encoding="utf-8") as f:
                    data = json.load(f)
            if not isinstance(data, dict):
                logger.warning("状态文件格式异常（非字典），已忽略")
                return None
            return data
        except (json.JSONDecodeError, OSError) as e:
            logger.warning("加载任务状态失败: %s", e)
            return None

    def clear(self) -> None:
        """删除 task_state.json 文件（如果存在）。"""
        if os.path.isfile(self._filepath):
            try:
                with _state_lock:
                    os.remove(self._filepath)
                logger.debug("任务状态文件已删除: %s", self._filepath)
            except OSError as e:
                logger.warning("删除任务状态文件失败: %s", e)

    def is_resumable(self) -> bool:
        """
        检查是否存在可恢复的任务状态。

        Returns:
            True 如果状态文件存在且包含有效 JSON，否则 False。
        """
        if not os.path.isfile(self._filepath):
            return False
        try:
            with _state_lock:
                with open(self._filepath, "r", encoding="utf-8") as f:
                    json.load(f)
            return True
        except (json.JSONDecodeError, OSError):
            return False

    def set_save_dir(self, save_dir: str) -> None:
        """更新状态文件保存目录。"""
        self._filepath = os.path.join(save_dir, "task_state.json")