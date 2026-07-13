"""
相似性引擎：时间聚类 + 内容相似度（dHash）分析

支持：
- 基于文件时间戳的聚类（可配置阈值）
- 图片 dHash 感知哈希计算
- 视频关键帧抽取与 dHash 计算
- 时间 + 内容双重相似分组
"""

import os
import time
import json
from pathlib import Path
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional, Set, Tuple

from .file_scanner import FileInfo


@dataclass
class MediaGroup:
    """一组图片/视频合集"""
    files: List[FileInfo] = field(default_factory=list)
    start_time: float = 0.0
    end_time: float = 0.0
    common_keyword: str = ""
    sub_groups: List[List[FileInfo]] = field(default_factory=list)  # 内容相似度子组

    @property
    def start_date_str(self) -> str:
        """起始日期字符串 YYYY-MM-DD"""
        if self.start_time <= 0:
            return "unknown"
        return time.strftime("%Y-%m-%d", time.localtime(self.start_time))

    @property
    def end_date_str(self) -> str:
        """结束日期字符串 YYYY-MM-DD"""
        if self.end_time <= 0:
            return "unknown"
        return time.strftime("%Y-%m-%d", time.localtime(self.end_time))


class ImageHasher:
    """图片感知哈希计算器（dHash）"""

    def __init__(self):
        self._pil_available = False
        self._ihash_available = False
        try:
            from PIL import Image
            self.Image = Image
            self._pil_available = True

            try:
                # 使用 imagehash 库（更准确的 dHash）
                import imagehash
                self.imagehash = imagehash
                self._ihash_available = True
            except ImportError:
                self._ihash_available = False
        except ImportError:
            self._pil_available = False

    def is_available(self) -> bool:
        return self._pil_available

    def compute_dhash(self, image_path: str) -> Optional[str]:
        """
        计算图片的 dHash 感知哈希值

        Returns:
            16进制哈希字符串，或 None（失败时）
        """
        if not self._pil_available:
            return None

        try:
            if self._ihash_available:
                img = self.Image.open(image_path)
                # 转换为灰度以加快处理
                if img.mode != 'L':
                    img = img.convert('L')
                hash_val = self.imagehash.dhash(img, hash_size=8)
                return str(hash_val)
            else:
                # 备用实现：简单的基于像素差异的哈希
                return self._simple_dhash(image_path)
        except Exception:
            return None

    def _simple_dhash(self, image_path: str) -> Optional[str]:
        """简单的 dHash 备用实现"""
        try:
            img = self.Image.open(image_path)
            img = img.convert('L').resize((9, 8), self.Image.LANCZOS)
            pixels = list(img.getdata())

            hash_bits = []
            for row in range(8):
                for col in range(8):
                    idx = row * 9 + col
                    hash_bits.append('1' if pixels[idx] > pixels[idx + 1] else '0')

            hash_int = int(''.join(hash_bits), 2)
            return format(hash_int, '016x')
        except Exception:
            return None

    @staticmethod
    def hamming_distance(hash1: str, hash2: str) -> int:
        """计算两个哈希值之间的汉明距离"""
        if not hash1 or not hash2 or len(hash1) != len(hash2):
            return 9999
        try:
            int1 = int(hash1, 16)
            int2 = int(hash2, 16)
            xor = int1 ^ int2
            return bin(xor).count('1')
        except ValueError:
            return 9999


class VideoKeyframeExtractor:
    """视频关键帧抽取器"""

    def __init__(self):
        self._cv2_available = False
        try:
            import cv2
            self.cv2 = cv2
            self._cv2_available = True
        except ImportError:
            self._cv2_available = False

    def is_available(self) -> bool:
        return self._cv2_available

    def extract_keyframes(
        self,
        video_path: str,
        interval_seconds: int = 5,
        max_frames: int = 5
    ) -> List[str]:
        """
        从视频中每隔 N 秒抽取关键帧

        Args:
            video_path: 视频文件路径
            interval_seconds: 抽取间隔（秒）
            max_frames: 最多抽取帧数

        Returns:
            抽取的帧临时文件路径列表（调用者负责清理）
        """
        if not self._cv2_available:
            return []

        keyframe_paths: List[str] = []
        cap = None

        try:
            cap = self.cv2.VideoCapture(video_path)
            if not cap.isOpened():
                return []

            fps = cap.get(self.cv2.CAP_PROP_FPS)
            if fps <= 0:
                fps = 30  # 默认帧率

            total_frames = int(cap.get(self.cv2.CAP_PROP_FRAME_COUNT))
            duration = total_frames / fps if fps > 0 else 0

            # 计算抽取时间点
            extract_times = []
            current_time = max(interval_seconds, duration * 0.1)  # 从10%处开始
            while current_time < duration * 0.9 and len(extract_times) < max_frames:
                extract_times.append(current_time)
                current_time += interval_seconds

            import tempfile

            for i, t in enumerate(extract_times):
                frame_idx = int(t * fps)
                cap.set(self.cv2.CAP_PROP_POS_FRAMES, frame_idx)
                ret, frame = cap.read()

                if ret:
                    # 缩放到合理大小
                    h, w = frame.shape[:2]
                    if max(h, w) > 512:
                        scale = 512.0 / max(h, w)
                        new_w, new_h = int(w * scale), int(h * scale)
                        frame = self.cv2.resize(frame, (new_w, new_h))

                    # 保存临时文件
                    tmpfd, tmppath = tempfile.mkstemp(
                        suffix='.jpg',
                        prefix=f'vf_{Path(video_path).stem}_'
                    )
                    os.close(tmpfd)
                    self.cv2.imwrite(tmppath, frame)
                    keyframe_paths.append(tmppath)

        except Exception:
            # Clean up temp files created before the exception to prevent
            # resource leaks.  Without this, temp files created by mkstemp()
            # would accumulate in the system temp directory on every failure.
            for kf_path in keyframe_paths:
                try:
                    os.unlink(kf_path)
                except OSError:
                    pass
            keyframe_paths = []
        finally:
            if cap is not None:
                cap.release()

        return keyframe_paths

    def compute_video_hash(self, video_path: str, image_hasher: ImageHasher,
                           interval: int = 5, max_frames: int = 5) -> Optional[str]:
        """
        为视频计算综合感知哈希（取所有关键帧 hash 的主导）

        Returns:
            综合哈希字符串，或 None（失败时）
        """
        keyframe_paths = self.extract_keyframes(
            video_path, interval_seconds=interval, max_frames=max_frames
        )

        if not keyframe_paths:
            return None

        frame_hashes = []
        for kf_path in keyframe_paths:
            h = image_hasher.compute_dhash(kf_path)
            if h:
                frame_hashes.append(h)

        # 清理临时文件
        for kf_path in keyframe_paths:
            try:
                os.unlink(kf_path)
            except OSError:
                pass

        if not frame_hashes:
            return None

        # 使用所有帧哈希的 XOR 组合，而非简单拼接截断
        combined = 0
        for h in frame_hashes:
            try:
                combined ^= int(h, 16)
            except ValueError:
                continue
        return format(combined, '016x')


class TimeClusterer:
    """基于时间的聚类器"""

    def __init__(self, threshold_hours: float = 1.0):
        """
        Args:
            threshold_hours: 时间阈值（小时），小于此间隔的文件视为同一组
        """
        self.threshold_seconds = threshold_hours * 3600

    def get_file_time(self, file_info: FileInfo) -> float:
        """
        获取文件的时间戳，优先使用修改时间

        尝试读取 EXIF 拍摄时间（如果是图片），否则使用修改时间
        """
        # 尝试读 EXIF（轻量尝试，失败则用文件时间）
        if file_info.category == "图片":
            try:
                exif_time = self._read_exif_time(file_info.path)
                if exif_time:
                    return exif_time
            except Exception:
                pass

        return max(file_info.modified_time, file_info.created_time)

    @staticmethod
    def _read_exif_time(filepath: str) -> Optional[float]:
        """尝试读取图片的 EXIF 拍摄时间"""
        try:
            from PIL import Image
            img = Image.open(filepath)
            try:
                exif = img.getexif()
                if exif:
                    # DateTimeOriginal tag ID: 36867
                    for tag_id, value in exif.items():
                        if tag_id == 36867:
                            t = time.strptime(str(value), "%Y:%m:%d %H:%M:%S")
                            return time.mktime(t)
            finally:
                img.close()
        except Exception:
            pass
        return None

    def cluster(self, file_infos: List[FileInfo]) -> List[MediaGroup]:
        """
        按时间间隔进行聚类

        算法：按时间排序后，相邻文件时间差 < 阈值则归为同一组

        Args:
            file_infos: 文件信息列表

        Returns:
            MediaGroup 列表（按时间排序）
        """
        if not file_infos:
            return []

        # 获取每个文件的时间并排序
        timed_files = []
        for info in file_infos:
            t = self.get_file_time(info)
            timed_files.append((t, info))

        timed_files.sort(key=lambda x: x[0])

        # 聚类
        groups: List[MediaGroup] = []
        current_group = MediaGroup()
        current_group.files = [timed_files[0][1]]
        current_group.start_time = timed_files[0][0]
        current_group.end_time = timed_files[0][0]

        for i in range(1, len(timed_files)):
            t, info = timed_files[i]
            prev_t = timed_files[i - 1][0]

            gap = t - prev_t

            if gap <= self.threshold_seconds:
                # 同一组
                current_group.files.append(info)
                current_group.end_time = max(current_group.end_time, t)
            else:
                # 新组
                groups.append(current_group)
                current_group = MediaGroup()
                current_group.files = [info]
                current_group.start_time = t
                current_group.end_time = t

        groups.append(current_group)
        return groups


class ContentSimilarityAnalyzer:
    """内容相似度分析器（基于 dHash）"""

    MAX_HASH_CACHE_SIZE = 10000  # Prevent unbounded cache growth

    def __init__(self, hash_threshold: int = 10):
        """
        Args:
            hash_threshold: dHash 汉明距离阈值（0-64），小于此值视为相似
        """
        self.hash_threshold = hash_threshold
        self.image_hasher = ImageHasher()
        self.video_extractor = VideoKeyframeExtractor()
        self._hash_cache: Dict[str, Optional[str]] = {}

    def is_image_available(self) -> bool:
        return self.image_hasher.is_available()

    def is_video_available(self) -> bool:
        return self.video_extractor.is_available()

    def get_hash(self, file_info: FileInfo) -> Optional[str]:
        """获取文件的感知哈希（带缓存，有大小限制）"""
        path = file_info.path
        if path in self._hash_cache:
            return self._hash_cache[path]

        # Evict oldest entries if cache exceeds limit
        if len(self._hash_cache) >= self.MAX_HASH_CACHE_SIZE:
            # Remove oldest 20% of entries
            remove_count = self.MAX_HASH_CACHE_SIZE // 5
            keys_to_remove = list(self._hash_cache.keys())[:remove_count]
            for key in keys_to_remove:
                del self._hash_cache[key]

        h = None
        if file_info.category == "图片":
            h = self.image_hasher.compute_dhash(path)
        elif file_info.category == "视频" and self.video_extractor.is_available():
            h = self.video_extractor.compute_video_hash(path, self.image_hasher)

        self._hash_cache[path] = h
        return h

    def sub_cluster_by_content(self, group: MediaGroup) -> List[List[FileInfo]]:
        """
        在时间组内按内容相似度进一步细分

        使用简单的 greedy clustering：依次取文件，与已有子组中任一个哈希距离 < 阈值即加入该子组

        Args:
            group: 一个时间组

        Returns:
            子组列表
        """
        files = group.files
        if len(files) <= 1:
            return [files] if files else []

        # 为所有文件计算哈希
        file_hashes = []
        for info in files:
            h = self.get_hash(info)
            file_hashes.append((info, h))

        # Greedy sub-clustering
        sub_groups: List[List[FileInfo]] = []

        for info, h in file_hashes:
            placed = False
            for sub in sub_groups:
                # 检查是否与子组中任意一个文件相似
                for existing_info in sub:
                    existing_h = self.get_hash(existing_info)
                    if existing_h and h:
                        dist = ImageHasher.hamming_distance(h, existing_h)
                        if dist <= self.hash_threshold:
                            sub.append(info)
                            placed = True
                            break
                if placed:
                    break

            if not placed:
                sub_groups.append([info])

        return sub_groups

    def extract_common_keyword(self, group: MediaGroup) -> str:
        """
        从文件名中提取公共关键词

        简单策略：对文件名进行分词，找出出现频率最高的有意义的词
        """
        import re
        from collections import Counter

        all_words = []
        for info in group.files:
            # 去除扩展名和数字/日期，提取中文或英文词
            stem = Path(info.name).stem
            # 提取中文字符序列和英文字母序列
            words = re.findall(r'[\u4e00-\u9fff]{2,}|[a-zA-Z]{3,}', stem)
            all_words.extend([w.lower() for w in words])

        if not all_words:
            return ""

        # 过滤过于通用的词
        stop_words = {
            'img', 'image', 'photo', 'pic', 'video', 'vid', 'dsc', 'mov',
            'screen', 'shot', 'screenshot', 'capture', 'record', 'rec',
            'img_', 'vid_', 'tmp', 'temp', 'copy', 'untitled', 'new'
        }
        filtered = [w for w in all_words if w.lower() not in stop_words]

        if not filtered:
            return ""

        counter = Counter(filtered)
        # 返回出现次数最多的词（至少出现2次）
        if counter:
            most_common = counter.most_common(1)[0]
            if most_common[1] >= 2:
                return most_common[0]

        return ""
