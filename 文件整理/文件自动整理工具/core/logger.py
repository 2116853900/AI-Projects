"""
日志与恢复模块：生成整理日志和JSON映射文件，支持一键恢复

- 每次整理生成 整理日志_时间戳.txt 和 整理映射_时间戳.json
- JSON映射记录每个文件的原始路径到新路径
- 支持根据映射文件将文件移回原位
"""

import os
import json
import shutil
import time
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple


class OrganizeLogger:
    """整理操作日志记录器"""

    def __init__(self, target_dir: str):
        """
        Args:
            target_dir: 目标根目录，日志和映射文件将保存在此
        """
        # 使用原始字符串路径，避免 pathlib Path 编码问题
        self.target_dir = os.path.abspath(str(target_dir))
        self.timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

        # 使用 os.path.join 构建路径（Windows 上更稳定）
        self.log_path = os.path.join(
            self.target_dir, f"整理日志_{self.timestamp}.txt"
        )
        self.map_path = os.path.join(
            self.target_dir, f"整理映射_{self.timestamp}.json"
        )

        self._log_lines: List[str] = []
        self._file_mappings: List[Dict] = []
        self._warnings: List[str] = []
        self._errors: List[str] = []

        # 确保目标目录存在
        os.makedirs(self.target_dir, exist_ok=True)

    def log(self, message: str, level: str = "INFO"):
        """记录一行日志"""
        ts = datetime.now().strftime("%H:%M:%S")
        line = f"[{ts}] [{level}] {message}"
        self._log_lines.append(line)

        # 同时分类记录警告和错误
        if level == "WARNING":
            self._warnings.append(message)
        elif level == "ERROR":
            self._errors.append(message)

    def add_mapping(self, original_path: str, new_path: str, operation: str,
                    file_size: int = 0, category: str = ""):
        """添加文件映射记录"""
        self._file_mappings.append({
            "original_path": str(original_path),
            "new_path": str(new_path),
            "operation": operation,  # "copy" | "move" | "simulated"
            "file_size": file_size,
            "category": category,
        })

    def write_log(self):
        """将日志写入文件"""
        # 确保目录存在（防御性）
        try:
            os.makedirs(self.target_dir, exist_ok=True)
        except Exception:
            pass

        # 使用原始字符串路径打开文件
        with open(str(self.log_path), 'w', encoding='utf-8', errors='replace') as f:
            f.write(f"文件整理日志 - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n")
            f.write("=" * 60 + "\n\n")

            # 统计
            total = len(self._file_mappings)
            copies = sum(1 for m in self._file_mappings if m['operation'] == 'copy')
            moves = sum(1 for m in self._file_mappings if m['operation'] == 'move')
            simulated = sum(1 for m in self._file_mappings if m['operation'] == 'simulated')
            total_size = sum(m['file_size'] for m in self._file_mappings)

            f.write(f"总文件数: {total}\n")
            f.write(f"复制: {copies} | 移动: {moves} | 模拟: {simulated}\n")
            f.write(f"总大小: {self._format_size(total_size)}\n")
            f.write(f"警告: {len(self._warnings)} | 错误: {len(self._errors)}\n\n")

            f.write("--- 详细日志 ---\n\n")
            for line in self._log_lines:
                f.write(line + "\n")

            if self._warnings:
                f.write(f"\n--- 警告 ({len(self._warnings)}) ---\n")
                for w in self._warnings:
                    f.write(f"  - {w}\n")

            if self._errors:
                f.write(f"\n--- 错误 ({len(self._errors)}) ---\n")
                for e in self._errors:
                    f.write(f"  - {e}\n")

    def write_map(self):
        """将映射数据写入JSON文件"""
        # 确保目录存在（防御性）
        try:
            os.makedirs(self.target_dir, exist_ok=True)
        except Exception:
            pass

        map_data = {
            "timestamp": self.timestamp,
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "total_files": len(self._file_mappings),
            "operations_summary": {
                "copy": sum(1 for m in self._file_mappings if m['operation'] == 'copy'),
                "move": sum(1 for m in self._file_mappings if m['operation'] == 'move'),
                "simulated": sum(1 for m in self._file_mappings if m['operation'] == 'simulated'),
            },
            "mappings": self._file_mappings,
        }

        with open(str(self.map_path), 'w', encoding='utf-8', errors='replace') as f:
            json.dump(map_data, f, ensure_ascii=False, indent=2)

    @staticmethod
    def _format_size(size_bytes: int) -> str:
        """格式化文件大小"""
        for unit in ['B', 'KB', 'MB', 'GB', 'TB']:
            if size_bytes < 1024:
                return f"{size_bytes:.1f} {unit}"
            size_bytes /= 1024
        return f"{size_bytes:.1f} PB"


class RecoveryManager:
    """恢复管理器：根据JSON映射文件恢复文件位置"""

    def __init__(self, progress_callback=None):
        self.progress_callback = progress_callback
        self._cancel_flag = False

    def cancel(self):
        self._cancel_flag = True

    def load_map_file(self, map_file_path: str) -> Optional[List[Dict]]:
        """
        加载JSON映射文件

        Returns:
            映射列表，或 None（失败时）
        """
        try:
            with open(str(map_file_path), 'r', encoding='utf-8') as f:
                data = json.load(f)
            return data.get("mappings", [])
        except Exception as e:
            return None

    def find_latest_map(self, target_dir: str) -> Optional[str]:
        """
        在目标目录查找最新的映射文件

        Returns:
            最新的映射文件路径，或 None
        """
        target = str(target_dir)
        if not os.path.isdir(target):
            return None

        try:
            map_files = [
                os.path.join(target, f) for f in os.listdir(target)
                if f.startswith("整理映射_") and f.endswith(".json")
            ]
            return max(map_files, key=os.path.getmtime) if map_files else None
        except Exception:
            return None

    def recover(self, map_file_path: str) -> Tuple[bool, int, int, List[str]]:
        """
        根据映射文件恢复文件到原位

        Args:
            map_file_path: 映射JSON文件路径

        Returns:
            (成功与否, 恢复数, 失败数, 错误列表)
        """
        mappings = self.load_map_file(map_file_path)
        if mappings is None:
            return False, 0, 0, ["无法加载映射文件"]

        self._cancel_flag = False
        recovered = 0
        failed = 0
        errors: List[str] = []
        total = len(mappings)

        for i, m in enumerate(mappings):
            if self._cancel_flag:
                errors.append("操作被用户取消")
                break

            op = m.get("operation", "")
            new_path = m.get("new_path", "")
            original_path = m.get("original_path", "")

            # 模拟操作不需要恢复
            if op == "simulated":
                continue

            try:
                if os.path.exists(str(new_path)):
                    # 确保原目录存在
                    original_dir = os.path.dirname(str(original_path))
                    os.makedirs(original_dir, exist_ok=True)

                    # 如果原位置已有文件，先备份
                    if os.path.exists(str(original_path)):
                        backup = str(original_path) + ".recovery_backup"
                        shutil.move(str(original_path), backup)

                    shutil.move(str(new_path), str(original_path))
                    recovered += 1
                else:
                    failed += 1
                    errors.append(f"文件不存在: {new_path}")
            except Exception as e:
                failed += 1
                errors.append(f"恢复失败 {new_path}: {e}")

            if self.progress_callback:
                self.progress_callback(i + 1, total, f"恢复: {os.path.basename(str(new_path))}")

        return failed == 0, recovered, failed, errors

    def recover_file(self, original_path: str, new_path: str) -> bool:
        """
        恢复单个文件

        Args:
            original_path: 原始路径
            new_path: 当前位置

        Returns:
            是否成功
        """
        try:
            op = str(original_path)
            np = str(new_path)
            if not os.path.exists(np):
                return False

            original_dir = os.path.dirname(op)
            os.makedirs(original_dir, exist_ok=True)

            if os.path.exists(op):
                backup = op + ".recovery_backup"
                shutil.move(op, backup)

            shutil.move(np, op)
            return True
        except Exception:
            return False
