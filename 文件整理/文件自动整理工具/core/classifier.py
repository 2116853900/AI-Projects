"""
文件分类器：按扩展名将非媒体文件分入概括性文件夹

处理文档、表格、压缩包、音频、代码等类型文件的归类。
图片和视频文件由 similarity_engine 单独处理。
"""

import os
from pathlib import Path
from typing import Dict, List, Optional

from .file_scanner import FileInfo


# 扩展名 → 目标子文件夹名 映射
CATEGORY_FOLDER_MAP: Dict[str, str] = {
    "文档": "文档",
    "表格": "表格",
    "压缩包": "压缩包",
    "音频": "音频",
    "代码": "代码",
    "其他": "其他",
}


def classify_and_group(
    file_infos: List[FileInfo],
    include_duplicates: bool = False
) -> Dict[str, List[FileInfo]]:
    """
    将非媒体文件按扩展名分入概括性文件夹

    Args:
        file_infos: 文件信息列表
        include_duplicates: 是否包含被标记为重复的文件

    Returns:
        {分类文件夹名: [文件列表], ...}
    """
    groups: Dict[str, List[FileInfo]] = {}

    for info in file_infos:
        if not include_duplicates and info.is_duplicate:
            continue

        # 图片/视频由 similarity_engine 处理
        if info.category in ("图片", "视频"):
            continue

        folder_name = CATEGORY_FOLDER_MAP.get(info.category, "其他")

        if folder_name not in groups:
            groups[folder_name] = []
        groups[folder_name].append(info)

    return groups


def generate_target_path(
    file_info: FileInfo,
    target_root: str,
    category_folder: str
) -> str:
    """
    为分类文件生成目标路径

    Args:
        file_info: 文件信息
        target_root: 目标根目录
        category_folder: 分类文件夹名

    Returns:
        目标绝对路径
    """
    base_name = file_info.name
    target_dir = Path(target_root) / category_folder
    target_path = target_dir / base_name

    # 如果同名文件已存在，添加序号
    counter = 1
    stem = Path(base_name).stem
    ext = Path(base_name).suffix
    max_conflicts = 1000
    while target_path.exists() and counter <= max_conflicts:
        new_name = f"{stem}_{counter}{ext}"
        target_path = target_dir / new_name
        counter += 1

    # Truncate if path exceeds Windows MAX_PATH (260)
    result = str(target_path.resolve())
    if len(result) > 260:
        short_name = stem[:50] + '...' + ext if len(stem) > 53 else stem + ext
        result = str((target_dir / short_name).resolve())
        counter = 1
        while (Path(result).exists() or len(result) > 260) and counter <= max_conflicts:
            short_name = f"{stem[:40]}_{counter}{ext}"
            result = str((target_dir / short_name).resolve())
            counter += 1
    return result
