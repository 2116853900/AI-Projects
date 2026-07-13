# -*- coding: utf-8 -*-
"""
文件名处理模块
负责：非法字符清理、图片文件名生成、重名冲突解决
"""

import os
import re

from src.config import (
    ILLEGAL_FILENAME_CHARS_RE,
    MAX_FILENAME_LENGTH,
)


def sanitize_filename(name):
    """
    清理文件名中的 Windows 非法字符
    将反斜杠、冒号等非法字符替换为下划线，去除首尾空格和点号
    """
    if name is None:
        return "未命名"
    name = ILLEGAL_FILENAME_CHARS_RE.sub("_", name)
    name = name.strip()
    # 去除首尾的点号和空格（Windows 不允许以点结尾）
    name = name.strip(". ")
    # 限制长度
    if len(name) > MAX_FILENAME_LENGTH:
        name = name[:MAX_FILENAME_LENGTH].rstrip(". ")
    # 空文件名保护
    if not name:
        name = "未命名"
    return name


def generate_image_filename(post_title, index, total_count, ext):
    """
    根据帖子标题生成图片文件名

    参数:
        post_title: 已清理的帖子标题
        index: 当前图片索引（从 0 开始）
        total_count: 该帖子的图片总数
        ext: 扩展名（含点号，如 ".jpg"）

    返回:
        文件名（不含路径，含扩展名）
    """
    base = sanitize_filename(post_title)
    if total_count == 1:
        # 单图：帖子标题.jpg
        return f"{base}{ext}"
    else:
        # 多图：帖子标题_1.jpg, 帖子标题_2.jpg, ...
        num = index + 1  # 从 1 开始编号
        return f"{base}_{num}{ext}"


def _try_exclusive_create(path):
    """
    用 O_CREAT | O_EXCL 原子抢占一个文件路径；成功返回 True，
    失败（FileExistsError 或 不可恢复的 OSError）返回 False。
    """
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o644)
        os.close(fd)
        return True
    except FileExistsError:
        return False
    except OSError:
        # 某些挂载 / 权限下 O_EXCL 不可用，退化到存在性检查（依然是 best-effort）
        if not os.path.exists(path):
            return True
        return False


def resolve_conflict(filepath):
    """
    解决文件名冲突。

    **关键修复（TOCTOU）**：
    旧实现为 `while os.path.exists(new_path): counter += 1` — 检查与打开之间
    的时间窗口在并发下载场景下会被另一个线程抢占，导致双方都认为
    同一个 "xxx(3).jpg" 可用，随后互相覆盖、破坏文件。

    新实现用 open(O_CREAT | O_EXCL) 把 "检查是否存在并创建" 合并为
    单个原子系统调用。失败则递增计数器并再次尝试。
    """
    directory = os.path.dirname(filepath)
    if directory and not os.path.isdir(directory):
        os.makedirs(directory, exist_ok=True)

    if _try_exclusive_create(filepath):
        return filepath

    filename = os.path.basename(filepath)
    name, ext = os.path.splitext(filename)

    counter = 1
    max_retries = 1000  # 防止极端情况下无限循环
    while counter <= max_retries:
        new_path = os.path.join(directory, f"{name}({counter}){ext}")
        if _try_exclusive_create(new_path):
            return new_path
        counter += 1
    raise OSError(f"无法解决文件名冲突，已达最大重试次数 ({max_retries}): {filepath}")


def get_extension_from_url(url):
    """从 URL 中提取图片扩展名"""
    parsed = os.path.splitext(url.split("?")[0].split("#")[0])
    ext = parsed[1].lower()
    if ext in {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".ico", ".tiff"}:
        return ".jpg" if ext == ".jpeg" else ext
    return None


def get_extension_from_content_type(content_type):
    """根据 Content-Type 获取文件扩展名"""
    from src.config import CONTENT_TYPE_TO_EXT
    return CONTENT_TYPE_TO_EXT.get(content_type)
