"""
文件整理编排器：串联扫描、分析、分类、执行全流程

支持三种操作模式：模拟（仅生成报告）、复制、移动
"""

import os
import shutil
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Callable, Dict, List, Optional, Set, Tuple

from .file_scanner import FileScanner, FileInfo
from .similarity_engine import (
    MediaGroup,
    TimeClusterer,
    ContentSimilarityAnalyzer,
)
from .classifier import classify_and_group, generate_target_path, CATEGORY_FOLDER_MAP
from .logger import OrganizeLogger, RecoveryManager


# 操作模式
class OperationMode:
    SIMULATE = "simulate"   # 仅生成报告
    COPY = "copy"           # 复制文件
    MOVE = "move"           # 移动文件


# 重复文件处理策略
class DuplicateStrategy:
    MOVE_TO_DUP_FOLDER = "move_dup"  # 移至"重复文件"文件夹
    KEEP_AND_LOG = "keep_log"        # 保留原处并记录


DUP_FOLDER_NAME = "重复文件"
MEDIA_PARENT_FOLDER = "图片视频合集"


# Windows MAX_PATH is 260, reserve 50 chars for filename + separator
MAX_PATH = 260
MAX_DIR_LENGTH = MAX_PATH - 50

def _truncate_path_component(name: str, max_len: int = 80) -> str:
    """Truncate a path component to stay within Windows MAX_PATH limits."""
    if len(name) <= max_len:
        return name
    return name[:max_len - 4] + '...' + name[-4:] if '.' in name else name[:max_len - 3] + '...'


class FileOrganizer:
    """文件整理编排器"""

    def __init__(
        self,
        source_dir: str,
        target_dir: str,
        *,
        recursive: bool = True,
        time_threshold_hours: float = 1.0,
        enable_content_similarity: bool = False,
        similarity_threshold: int = 10,
        use_media_parent_folder: bool = True,
        operation_mode: str = OperationMode.SIMULATE,
        duplicate_strategy: str = DuplicateStrategy.MOVE_TO_DUP_FOLDER,
        progress_callback: Optional[Callable[[int, int, str], None]] = None,
        log_callback: Optional[Callable[[str, str], None]] = None,
    ):
        """
        Args:
            source_dir: 源文件夹
            target_dir: 目标文件夹
            recursive: 是否递归子文件夹
            time_threshold_hours: 时间聚类阈值（小时）
            enable_content_similarity: 是否启用内容相似度分析
            similarity_threshold: dHash 汉明距离阈值 (0-64)
            use_media_parent_folder: 图片视频合集是否使用统一父文件夹
            operation_mode: 操作模式 (simulate/copy/move)
            duplicate_strategy: 重复文件处理策略
            progress_callback: 进度回调 (current, total, desc)
            log_callback: 日志回调 (message, level)
        """
        # 规范化路径（解决不同分隔符、大小写、尾空格等问题）
        self.source_dir = os.path.abspath(os.path.normpath(str(source_dir).strip()))
        self.target_dir = os.path.abspath(os.path.normpath(str(target_dir).strip()))
        self.recursive = recursive
        self.time_threshold_hours = time_threshold_hours
        self.enable_content_similarity = enable_content_similarity
        self.similarity_threshold = similarity_threshold
        self.use_media_parent_folder = use_media_parent_folder
        self.operation_mode = operation_mode
        self.duplicate_strategy = duplicate_strategy
        self.progress_callback = progress_callback
        self.log_callback = log_callback

        self._cancel_flag = threading.Event()
        self._pause_flag = threading.Event()
        self._pause_flag.set()

        self.logger = OrganizeLogger(target_dir)
        self.scanner = FileScanner(progress_callback=self._scanner_progress)
        self.clusterer = TimeClusterer(threshold_hours=time_threshold_hours)
        self.content_analyzer = ContentSimilarityAnalyzer(
            hash_threshold=similarity_threshold
        )

        # 结果统计
        self.stats = {
            "total_files": 0,
            "duplicates_found": 0,
            "media_groups": 0,
            "files_processed": 0,
            "errors": 0,
        }

    def _log(self, message: str, level: str = "INFO"):
        """内部日志方法"""
        self.logger.log(message, level)
        if self.log_callback:
            self.log_callback(message, level)

    def _update_progress(self, current: int, total: int, description: str = ""):
        """内部进度回调"""
        if self.progress_callback:
            self.progress_callback(current, total, description)

    def _scanner_progress(self, current: int, total: int, filename: str):
        """扫描进度回调"""
        if self.progress_callback:
            self.progress_callback(current, total, f"扫描: {filename}")

    def cancel(self):
        """取消操作"""
        self._cancel_flag.set()
        self.scanner.cancel()

    def pause(self):
        """暂停操作"""
        self._pause_flag.clear()
        self._log("操作已暂停", "WARNING")

    def resume(self):
        """恢复操作"""
        self._pause_flag.set()
        self._log("操作已恢复", "INFO")

    def _check_pause(self):
        """检查暂停状态（阻塞直到恢复）"""
        self._pause_flag.wait()

    def _is_cancelled(self) -> bool:
        return self._cancel_flag.is_set()

    def run(self) -> bool:
        """
        执行完整的文件整理流程

        Returns:
            是否成功完成
        """
        try:
            self._cancel_flag.clear()
            self._pause_flag.set()

            # 验证路径
            self._log(f"源文件夹: {self.source_dir}")
            self._log(f"目标文件夹: {self.target_dir}")
            self._log(f"操作模式: {self.operation_mode}")
            self._log(f"递归: {self.recursive}, 时间阈值: {self.time_threshold_hours}h")
            self._log(f"内容相似度: {'启用' if self.enable_content_similarity else '禁用'}")

            if not os.path.isdir(self.source_dir):
                self._log(f"源文件夹不存在或无权限访问: {self.source_dir}", "ERROR")
                self._finalize()
                return False

            # 验证路径合法性：拒绝控制字符和目录遍历
            for path in [self.source_dir, self.target_dir]:
                if any(ord(c) < 0x20 for c in path):
                    self._log(f"路径包含非法控制字符: {path}", "ERROR")
                    self._finalize()
                    return False
                segments = os.path.normpath(path).split(os.path.sep)
                if '..' in segments:
                    self._log(f"路径包含目录遍历: {path}", "ERROR")
                    self._finalize()
                    return False

            # 验证目标目录：尝试创建并写入测试
            try:
                os.makedirs(self.target_dir, exist_ok=True)
                test_file = os.path.join(self.target_dir, ".write_test")
                with open(test_file, 'w') as _:
                    pass
                os.remove(test_file)
            except Exception as e:
                self._log(f"目标文件夹不可写: {self.target_dir} ({e})", "ERROR")
                self._finalize()
                return False

            # 规范化后的路径不应相同
            if os.path.normcase(self.source_dir) == os.path.normcase(self.target_dir):
                self._log("源文件夹和目标文件夹不能相同", "ERROR")
                self._finalize()
                return False

            # === 第1步：扫描文件 ===
            self._log("--- 第1步：扫描源文件夹 ---")
            file_infos = self.scanner.scan_files(
                self.source_dir, recursive=self.recursive
            )

            if self._is_cancelled():
                self._log("操作被取消", "WARNING")
                self._finalize()
                return False

            self.stats["total_files"] = len(file_infos)
            self._log(f"找到 {len(file_infos)} 个文件")

            if not file_infos:
                self._log("源文件夹中没有文件", "WARNING")
                self._finalize()
                return True

            # === 第2步：计算MD5 + 检测重复 ===
            self._log("--- 第2步：计算文件指纹 (MD5) ---")
            self.scanner.compute_all_md5(file_infos)

            if self._is_cancelled():
                self._log("操作被取消", "WARNING")
                self._finalize()
                return False

            self._log("检测重复文件...")
            duplicate_map = self.scanner.detect_duplicates(file_infos)
            dup_count = sum(len(g) - 1 for g in duplicate_map.values())
            self.stats["duplicates_found"] = dup_count
            self._log(f"发现 {dup_count} 个重复文件（{len(duplicate_map)} 组）")

            if self._is_cancelled():
                self._log("操作被取消", "WARNING")
                self._finalize()
                return False

            # === 第3步：处理重复文件 ===
            if self.duplicate_strategy == DuplicateStrategy.MOVE_TO_DUP_FOLDER:
                self._log("--- 第3步：移动重复文件 ---")
                self._process_duplicates(file_infos)

            if self._is_cancelled():
                self._log("操作被取消", "WARNING")
                self._finalize()
                return False

            # === 第4步：图片/视频相似性聚类 ===
            media_files = self.scanner.get_media_files(file_infos)
            self._log(f"--- 第4步：分析 {len(media_files)} 个图片/视频文件 ---")

            media_groups: List[MediaGroup] = []

            if media_files:
                self._log("正在执行时间聚类...")
                media_groups = self.clusterer.cluster(media_files)
                self.stats["media_groups"] = len(media_groups)
                self._log(f"时间聚类完成：{len(media_groups)} 个合集组")

                # 提取关键词并生成合集名称
                for group in media_groups:
                    group.common_keyword = self.content_analyzer.extract_common_keyword(group)

                # 内容相似度分析
                if self.enable_content_similarity:
                    if self.content_analyzer.is_image_available():
                        self._log("正在进行内容相似度分析...")
                        for i, group in enumerate(media_groups):
                            if self._is_cancelled():
                                break
                            self._check_pause()
                            sub_groups = self.content_analyzer.sub_cluster_by_content(group)
                            group.sub_groups = sub_groups
                            self._update_progress(
                                i + 1, len(media_groups),
                                f"内容分析: 组 {i + 1}/{len(media_groups)}"
                            )

                        # 将有子组的合集拆分为多个合集
                        new_groups = []
                        for group in media_groups:
                            if group.sub_groups and len(group.sub_groups) > 1:
                                for sub in group.sub_groups:
                                    if len(sub) > 0:
                                        sub_group = MediaGroup()
                                        sub_group.files = sub
                                        sub_group.start_time = group.start_time
                                        sub_group.end_time = group.end_time
                                        sub_group.common_keyword = group.common_keyword
                                        new_groups.append(sub_group)
                            else:
                                new_groups.append(group)
                        media_groups = new_groups
                        self._log(f"内容相似度分析后：{len(media_groups)} 个合集组")
                    else:
                        self._log("内容相似度分析不可用（需要 Pillow 和 imagehash）", "WARNING")

            if self._is_cancelled():
                self._log("操作被取消", "WARNING")
                self._finalize()
                return False

            # === 第5步：处理媒体文件合集 ===
            self._log("--- 第5步：处理图片/视频合集 ---")
            self._process_media_groups(media_groups)

            if self._is_cancelled():
                self._log("操作被取消", "WARNING")
                self._finalize()
                return False

            # === 第6步：处理非媒体文件 ===
            non_media = self.scanner.get_non_media_files(file_infos)
            self._log(f"--- 第6步：分类 {len(non_media)} 个非媒体文件 ---")
            self._process_non_media(non_media)

            if self._is_cancelled():
                self._log("操作被取消", "WARNING")
                self._finalize()
                return False

            # === 第7步：完成 ===
            self._log(f"--- 整理完成！---")
            self._log(f"总文件: {self.stats['total_files']}")
            self._log(f"重复文件: {self.stats['duplicates_found']}")
            self._log(f"合集组: {self.stats['media_groups']}")
            self._log(f"已处理: {self.stats['files_processed']}")

            self._finalize()
            return True

        except Exception as e:
            self._log(f"严重错误: {e}", "ERROR")
            self._finalize()
            return False

    def _finalize(self):
        """完成整理，写入日志和映射文件"""
        self._log("正在生成日志和映射文件...")
        for writer, name, attr in [
            (self.logger.write_log, "日志文件", "log_path"),
            (self.logger.write_map, "映射文件", "map_path"),
        ]:
            try:
                writer()
                self._log(f"{name}: {os.path.abspath(str(getattr(self.logger, attr)))}")
            except OSError as e:
                self._log(f"写入{name}失败 (OS错误): {e}", "ERROR")
                self.stats["errors"] += 1
            except Exception as e:
                self._log(f"写入{name}失败: {type(e).__name__}: {e}", "ERROR")
                self.stats["errors"] += 1

    def _process_duplicates(self, file_infos: List[FileInfo]):
        """处理重复文件：移至目标目录下的"重复文件"文件夹"""
        dup_folder = Path(self.target_dir) / DUP_FOLDER_NAME
        dup_files = self.scanner.get_duplicate_files(file_infos)

        if not dup_files:
            return

        self._log(f"正在处理 {len(dup_files)} 个重复文件...")

        for i, info in enumerate(dup_files):
            self._check_pause()
            if self._is_cancelled():
                break

            # 保留原始目录结构
            rel_dir = os.path.dirname(info.rel_path)
            target_dup_dir = dup_folder / rel_dir

            if self.operation_mode != OperationMode.SIMULATE:
                target_dup_dir.mkdir(parents=True, exist_ok=True)

            target_path = str((target_dup_dir / info.name).resolve())

            # 避免同名冲突
            counter = 1
            stem = Path(info.name).stem
            ext = Path(info.name).suffix
            max_conflicts = 1000
            while os.path.exists(target_path) and counter <= max_conflicts:
                new_name = f"{stem}_{counter}{ext}"
                target_path = str((target_dup_dir / new_name).resolve())
                counter += 1

            self._execute_file_op(info.path, target_path, info.size, "重复文件")

            self._update_progress(
                i + 1, len(dup_files), f"重复文件: {info.name}"
            )

    def _process_media_groups(self, media_groups: List[MediaGroup]):
        """处理图片/视频合集，创建合集文件夹并复制/移动文件"""
        total_groups = len(media_groups)
        counter = 0

        for group_idx, group in enumerate(media_groups):
            self._check_pause()
            if self._is_cancelled():
                break

            folder_name = self._generate_collection_name(group, group_idx, media_groups)

            # 确定父目录
            if self.use_media_parent_folder:
                parent = Path(self.target_dir) / MEDIA_PARENT_FOLDER
            else:
                parent = Path(self.target_dir)

            collection_dir = parent / folder_name

            if self.operation_mode != OperationMode.SIMULATE:
                collection_dir.mkdir(parents=True, exist_ok=True)

            self._log(f"创建合集: {folder_name} ({len(group.files)} 个文件)")

            for file_idx, info in enumerate(group.files):
                self._check_pause()
                if self._is_cancelled():
                    break

                target_path = str((collection_dir / info.name).resolve())

                # 避免同名冲突
                stem = Path(info.name).stem
                ext = Path(info.name).suffix
                conflict_counter = 1
                max_conflicts = 1000
                while os.path.exists(target_path) and conflict_counter <= max_conflicts:
                    new_name = f"{stem}_{conflict_counter}{ext}"
                    target_path = str((collection_dir / new_name).resolve())
                    conflict_counter += 1

                self._execute_file_op(info.path, target_path, info.size, folder_name)
                counter += 1

            self._update_progress(
                group_idx + 1, total_groups,
                f"合集: {folder_name}"
            )

    def _process_non_media(self, non_media_files: List[FileInfo]):
        """处理非媒体文件的分类存放"""
        groups = classify_and_group(non_media_files)

        total_files = sum(len(v) for v in groups.values())
        processed = 0

        for category, files in sorted(groups.items()):
            self._check_pause()
            if self._is_cancelled():
                break

            category_dir_name = CATEGORY_FOLDER_MAP.get(category, category)
            self._log(f"分类 '{category_dir_name}': {len(files)} 个文件")

            for info in files:
                self._check_pause()
                if self._is_cancelled():
                    break

                target_path = generate_target_path(info, self.target_dir, category_dir_name)

                # 确保目标目录存在
                target_dir_path = os.path.dirname(target_path)
                if self.operation_mode != OperationMode.SIMULATE:
                    os.makedirs(target_dir_path, exist_ok=True)

                self._execute_file_op(info.path, target_path, info.size, category_dir_name)

                processed += 1
                self._update_progress(
                    processed, total_files,
                    f"文件: {info.name}"
                )

    def _execute_file_op(self, source: str, target: str, size: int, category: str):
        """执行单个文件操作"""
        self.stats["files_processed"] += 1

        # Validate target path length against Windows MAX_PATH
        if len(target) > MAX_PATH:
            self._log(f"目标路径过长 ({len(target)} chars), 已跳过: {os.path.basename(source)}", "ERROR")
            self.stats["errors"] += 1
            return

        op = self.operation_mode

        if op == OperationMode.SIMULATE:
            self._log(f"[模拟] {os.path.basename(source)} → {target}")
            self.logger.add_mapping(source, target, "simulated", size, category)
            return

        # 创建目标目录（仅在非模拟模式下）
        try:
            os.makedirs(os.path.dirname(target), exist_ok=True)
        except OSError as e:
            self._log(f"无法创建目标目录: {os.path.dirname(target)} - {e}", "ERROR")
            self.stats["errors"] += 1
            return

        try:
            if op == OperationMode.COPY:
                shutil.copy2(source, target)
                self._log(f"[复制] {os.path.basename(source)}")
                self.logger.add_mapping(source, target, "copy", size, category)

            elif op == OperationMode.MOVE:
                # 先尝试 rename（同驱动器快速移动），失败则用 copy+delete（跨驱动器）
                try:
                    os.rename(source, target)
                except OSError:
                    shutil.copy2(source, target)
                    os.unlink(source)
                self._log(f"[移动] {os.path.basename(source)}")
                self.logger.add_mapping(source, target, "move", size, category)

        except PermissionError as e:
            self._log(f"权限错误: {source} - {e}", "ERROR")
            self.stats["errors"] += 1
        except OSError as e:
            self._log(f"文件操作失败 {source}: {e}", "ERROR")
            self.stats["errors"] += 1
        except Exception as e:
            self._log(f"未知错误 {source}: {e}", "ERROR")
            self.stats["errors"] += 1

    def _generate_collection_name(
        self, group: MediaGroup, idx: int, all_groups: List[MediaGroup]
    ) -> str:
        """
        生成合集文件夹名称

        格式: 合集_起始日期_结束日期_公共关键词
        或   合集_起始日期_N（无关键词时）
        """
        start_d = group.start_date_str
        end_d = group.end_date_str

        if start_d == "unknown":
            start_d = datetime.now().strftime("%Y-%m-%d")
        if end_d == "unknown":
            end_d = start_d

        base = f"合集_{start_d}"

        if end_d != start_d:
            base += f"_{end_d}"

        if group.common_keyword:
            base += f"_{group.common_keyword}"
        else:
            base += f"_{idx + 1}"

        # 确保名称唯一
        if self.use_media_parent_folder:
            parent = Path(self.target_dir) / MEDIA_PARENT_FOLDER
        else:
            parent = Path(self.target_dir)

        final_name = base
        suffix = 1
        # Truncate to avoid MAX_PATH overflow
        final_name = _truncate_path_component(final_name, 80)
        while (parent / final_name).exists():
            final_name = f"{_truncate_path_component(base, 70)}_{suffix}"
            suffix += 1

        return final_name
