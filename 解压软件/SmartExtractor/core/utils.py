"""
SmartExtractor - 共享工具函数与常量
提供原子写入、路径解析、状态映射等公共基础设施。
"""
import os
import sys
import json
import tempfile
from typing import Any, Optional


# ==================== 文件大小常量 ====================
KB = 1024
MB = 1024 ** 2
GB = 1024 ** 3

# ==================== 文件头读取常量 ====================
HEADER_READ_SIZE = 64 * KB
TAR_BLOCK_SIZE = 512

# ==================== 日志/UI 缓存常量 ====================
MAX_LOG_ENTRIES = 10000
LOG_TRIM_SIZE = 5000
MAX_DISPLAY_LOG_LINES = 500

# ==================== 窗口默认尺寸 ====================
DEFAULT_WINDOW_WIDTH = 1400
DEFAULT_WINDOW_HEIGHT = 850
MIN_WINDOW_WIDTH = 1000
MIN_WINDOW_HEIGHT = 600

# ==================== 状态中文映射（唯一来源） ====================
STATUS_CN_MAP: dict[str, str] = {
    "pending": "等待中",
    "testing": "测试密码",
    "extracting": "解压中",
    "done": "已完成",
    "failed": "失败",
}

STATUS_LIST: list[str] = ["等待中", "测试密码", "解压中", "已完成", "失败"]

# ==================== 解压超时配置 ====================
DEFAULT_EXTRACT_TIMEOUT = 600
DEFAULT_TEST_TIMEOUT = 30
DEFAULT_LIST_TIMEOUT = 60
DEFAULT_INFO_TIMEOUT = 120


def get_app_base_dir() -> str:
    """获取应用基础目录（兼容 PyInstaller 打包和开发模式）。"""
    if getattr(sys, 'frozen', False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def get_config_dir() -> str:
    """获取配置目录路径。"""
    base = get_app_base_dir()
    config_dir = os.path.join(base, "config")
    os.makedirs(config_dir, exist_ok=True)
    return config_dir


def atomic_write_json(filepath: str, data: Any) -> bool:
    """原子写入 JSON 文件（使用随机临时文件名 + os.replace）。"""
    try:
        dirname = os.path.dirname(filepath) or "."
        fd, tmp_path = tempfile.mkstemp(suffix=".tmp", dir=dirname)
        os.close(fd)
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        os.replace(tmp_path, filepath)
        return True
    except (IOError, OSError) as e:
        print(f"[atomic_write] 写入失败: {filepath} - {e}")
        # 清理可能残留的临时文件
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except Exception:
            pass
        return False


def mask_password(pwd: Optional[str], visible_chars: int = 0) -> str:
    """脱敏密码：仅显示前 visible_chars 个字符，其余用 * 替代。"""
    if not pwd:
        return ""
    if visible_chars <= 0:
        return "*" * min(len(pwd), 8)
    return pwd[:visible_chars] + "*" * (len(pwd) - visible_chars)
