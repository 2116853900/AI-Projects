"""
文件扫描模块：递归扫描、MD5哈希计算、重复文件检测

FileScanner 负责遍历源目录，收集所有文件信息，
计算MD5哈希用于重复检测，并支持进度回调。
"""

import os
import hashlib
import threading
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor, as_completed
from pathlib import Path
from dataclasses import dataclass, field
from typing import Callable, Optional, Dict, List, Set

# 图片和视频扩展名（小写）
IMAGE_EXTENSIONS: Set[str] = {
    '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif',
    '.webp', '.heic', '.heif', '.raw', '.cr2', '.nef', '.arw',
    '.svg', '.ico', '.jfif', '.pjpeg', '.pjp'
}

VIDEO_EXTENSIONS: Set[str] = {
    '.mp4', '.avi', '.mov', '.mkv', '.wmv', '.flv', '.webm',
    '.m4v', '.mpg', '.mpeg', '.3gp', '.3g2', '.ogv', '.ts',
    '.vob', '.mts', '.m2ts', '.rm', '.rmvb', '.asf', '.divx'
}

# 已知文档/表格扩展名
DOCUMENT_EXTENSIONS: Set[str] = {
    '.pdf', '.doc', '.docx', '.txt', '.md', '.rtf', '.odt',
    '.xls', '.xlsx', '.csv', '.ods', '.ppt', '.pptx', '.odp',
    '.odg', '.pages', '.numbers', '.key', '.wps', '.wpt', '.et', '.dps',
    '.epub', '.mobi', '.chm', '.djvu'
}

ARCHIVE_EXTENSIONS: Set[str] = {
    '.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz',
    '.iso', '.cab', '.arj', '.lzh', '.tar.gz', '.tar.bz2', '.tar.xz'
}

AUDIO_EXTENSIONS: Set[str] = {
    '.mp3', '.wav', '.flac', '.aac', '.ogg', '.wma', '.m4a',
    '.opus', '.ape', '.aiff', '.alac', '.ac3', '.dts', '.mid', '.midi'
}

CODE_EXTENSIONS: Set[str] = {
    '.py', '.js', '.ts', '.html', '.css', '.cpp', '.c', '.h',
    '.java', '.go', '.rs', '.rb', '.php', '.swift', '.kt',
    '.sh', '.bat', '.ps1', '.sql', '.r', '.lua', '.dart',
    '.json', '.xml', '.yaml', '.yml', '.toml', '.ini', '.cfg'
}


@dataclass
class FileInfo:
    """单个文件的元信息"""
    path: str                    # 绝对路径
    rel_path: str                # 相对于源文件夹的路径
    name: str                    # 文件名（含扩展名）
    size: int                    # 文件大小（字节）
    modified_time: float         # 修改时间戳
    created_time: float          # 创建时间戳
    extension: str               # 扩展名（小写，含点号）
    md5: str = ""                # MD5哈希（延迟计算）
    is_duplicate: bool = False   # 是否为重复文件
    duplicate_of: str = ""       # 如果是重复文件，指向原始文件路径
    category: str = "其他"       # 文件分类


def _compute_file_md5(file_path: str) -> str:
    """进程级MD5计算函数（用于 ProcessPoolExecutor）"""
    hash_md5 = hashlib.md5()
    try:
        with open(file_path, "rb") as f:
            for chunk in iter(lambda: f.read(8192), b""):
                hash_md5.update(chunk)
        return hash_md5.hexdigest()
    except Exception:
        return ""


class FileScanner:
    """文件扫描器：递归扫描目录，收集文件信息，检测重复"""

    def __init__(self, progress_callback: Optional[Callable[[int, int, str], None]] = None):
        """
        Args:
            progress_callback: 进度回调 (current, total, current_filename)
        """
        self.progress_callback = progress_callback
        self._cancel_flag = threading.Event()
        self._pause_flag = threading.Event()
        self._pause_flag.set()  # 初始状态为"未暂停"

    def cancel(self):
        """取消扫描"""
        self._cancel_flag.set()

    def pause(self):
        """暂停扫描"""
        self._pause_flag.clear()

    def resume(self):
        """恢复扫描"""
        self._pause_flag.set()

    def is_cancelled(self) -> bool:
        return self._cancel_flag.is_set()

    @staticmethod
    def classify_extension(ext: str) -> str:
        """根据扩展名返回文件分类"""
        ext = ext.lower()
        if ext in IMAGE_EXTENSIONS:
            return "图片"
        elif ext in VIDEO_EXTENSIONS:
            return "视频"
        elif ext in DOCUMENT_EXTENSIONS:
            return "文档"
        elif ext in ARCHIVE_EXTENSIONS:
            return "压缩包"
        elif ext in AUDIO_EXTENSIONS:
            return "音频"
        elif ext in CODE_EXTENSIONS:
            return "代码"
        else:
            return "其他"

    @staticmethod
    def compute_md5(filepath: str, chunk_size: int = 8192) -> str:
        """计算文件的MD5哈希值，大文件分块读取，失败返回空字符串。委托给进程级函数。"""
        return _compute_file_md5(filepath)

    def scan_files(self, source_dir: str, recursive: bool = True) -> List[FileInfo]:
        """
        递归扫描源目录中的所有文件

        Args:
            source_dir: 源文件夹路径
            recursive: 是否递归子文件夹

        Returns:
            FileInfo 列表
        """
        self._cancel_flag.clear()
        self._pause_flag.set()

        source_path = Path(source_dir).resolve()
        if not source_path.exists():
            raise FileNotFoundError(f"源文件夹不存在: {source_dir}")

        # 第一步：收集所有文件路径
        all_file_paths: List[Path] = []
        if recursive:
            for root, dirs, files in os.walk(source_path):
                # 跳过隐藏文件夹
                dirs[:] = [d for d in dirs if not d.startswith('.')]
                for fname in files:
                    fpath = Path(root) / fname
                    # 跳过隐藏文件
                    if not fname.startswith('.'):
                        all_file_paths.append(fpath)
        else:
            for item in source_path.iterdir():
                if item.is_file() and not item.name.startswith('.'):
                    all_file_paths.append(item)

        total = len(all_file_paths)
        file_infos: List[FileInfo] = []

        for idx, fpath in enumerate(all_file_paths):
            # 检查取消
            if self.is_cancelled():
                break

            # 检查暂停
            self._pause_flag.wait()

            try:
                stat = fpath.stat()
                ext = fpath.suffix.lower()
                # 处理 .tar.gz 等双扩展名
                if fpath.name.lower().endswith(('.tar.gz', '.tar.bz2', '.tar.xz')):
                    ext = '.' + '.'.join(fpath.name.lower().split('.')[-2:])
                elif ext == '' and '.' in fpath.name:
                    # 无扩展名但有多个点号的情况
                    ext = f'.{fpath.name.rsplit(".", 1)[-1].lower()}'

                file_info = FileInfo(
                    path=str(fpath.resolve()),
                    rel_path=str(fpath.relative_to(source_path)),
                    name=fpath.name,
                    size=stat.st_size,
                    modified_time=stat.st_mtime,
                    created_time=stat.st_ctime,
                    extension=ext,
                    category=self.classify_extension(ext),
                )
                file_infos.append(file_info)

            except (IOError, OSError, PermissionError) as e:
                # 记录但跳过无法访问的文件
                file_info = FileInfo(
                    path=str(fpath.resolve()),
                    rel_path=str(fpath.relative_to(source_path)) if source_path in fpath.parents else fpath.name,
                    name=fpath.name,
                    size=0,
                    modified_time=0,
                    created_time=0,
                    extension=fpath.suffix.lower(),
                    category="错误",
                    md5="",
                )
                file_infos.append(file_info)

            # 进度回调
            if self.progress_callback:
                self.progress_callback(idx + 1, total, fpath.name)

        return file_infos

    def compute_all_md5(self, file_infos: List[FileInfo], max_workers: int = 8) -> None:
        """
        为所有文件计算MD5哈希值（更新 FileInfo.md5 字段），使用进程池并行处理。

        MD5计算是CPU密集型操作，使用 ProcessPoolExecutor 避免 GIL 瓶颈。

        Args:
            file_infos: 文件信息列表
            max_workers: 并行进程数
        """
        self._cancel_flag.clear()
        self._pause_flag.set()

        files_to_hash = [(info.name, info.path) for info in file_infos if not info.md5]
        total = len(files_to_hash)

        if total == 0:
            return

        # 构建 path -> info 索引
        path_to_info = {info.path: info for info in file_infos}

        completed = 0
        with ProcessPoolExecutor(max_workers=max_workers) as executor:
            future_to_path = {
                executor.submit(_compute_file_md5, path): (name, path)
                for name, path in files_to_hash
            }
            for future in as_completed(future_to_path):
                if self.is_cancelled():
                    executor.shutdown(wait=False, cancel_futures=True)
                    break
                self._pause_flag.wait()
                name, path = future_to_path[future]
                try:
                    md5_hash = future.result()
                    if path in path_to_info:
                        path_to_info[path].md5 = md5_hash
                except Exception:
                    if path in path_to_info:
                        path_to_info[path].md5 = ""
                completed += 1
                if self.progress_callback:
                    self.progress_callback(completed, total, f"MD5: {name}")

    def detect_duplicates(self, file_infos: List[FileInfo]) -> Dict[str, List[FileInfo]]:
        """
        检测内容完全相同的重复文件（通过MD5）

        Args:
            file_infos: 文件信息列表

        Returns:
            按MD5分组的字典，仅包含有重复的组（每组至少2个文件）
        """
        md5_groups: Dict[str, List[FileInfo]] = {}
        duplicates: Dict[str, List[FileInfo]] = {}

        for info in file_infos:
            # 跳过无法计算MD5的文件
            if not info.md5:
                continue
            if info.md5 not in md5_groups:
                md5_groups[info.md5] = []
            md5_groups[info.md5].append(info)

        for md5, group in md5_groups.items():
            if len(group) > 1:
                duplicates[md5] = group
                # 保留第一个文件为"原始"，其余标记为重复
                group[0].is_duplicate = False
                for dup in group[1:]:
                    dup.is_duplicate = True
                    dup.duplicate_of = group[0].path

        return duplicates

    @staticmethod
    def get_duplicate_files(file_infos: List[FileInfo]) -> List[FileInfo]:
        """返回所有被标记为重复的文件"""
        return [info for info in file_infos if info.is_duplicate]

    @staticmethod
    def get_media_files(file_infos: List[FileInfo]) -> List[FileInfo]:
        """返回所有图片和视频文件（非重复）"""
        return [
            info for info in file_infos
            if not info.is_duplicate and info.category in ("图片", "视频")
        ]

    @staticmethod
    def get_non_media_files(file_infos: List[FileInfo]) -> List[FileInfo]:
        """返回所有非图片/视频的文件（非重复）"""
        return [
            info for info in file_infos
            if not info.is_duplicate and info.category not in ("图片", "视频")
        ]
