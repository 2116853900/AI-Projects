"""
SmartExtractor - 日志系统
记录每个文件的操作详情，支持导出为 txt/csv。
"""
import csv
import os
import time
from datetime import datetime
from typing import Optional

from .utils import STATUS_CN_MAP, KB, MB, GB, MAX_LOG_ENTRIES, LOG_TRIM_SIZE


class LogEntry:
    """单条日志记录"""

    def __init__(self, file_path: str):
        self.timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.file_path = file_path
        self.file_name = os.path.basename(file_path)
        self.file_size = 0
        self.format_detected = ""
        self.status = "pending"           # pending/testing/extracting/done/failed
        self.passwords_tried = 0           # 尝试的密码数量
        self.password_used = ""            # 成功使用的密码（可脱敏）
        self.error_message = ""            # 失败原因
        self.start_time: Optional[float] = None
        self.end_time: Optional[float] = None
        self.extract_speed = 0.0           # MB/s

    @property
    def duration(self) -> float:
        """耗时（秒）"""
        if self.start_time and self.end_time:
            return self.end_time - self.start_time
        return 0.0

    @property
    def duration_str(self) -> str:
        d = self.duration
        if d < 60:
            return f"{d:.1f}s"
        elif d < 3600:
            return f"{d / 60:.1f}m"
        return f"{d / 3600:.1f}h"

    @property
    def status_cn(self) -> str:
        return STATUS_CN_MAP.get(self.status, self.status)

    def to_dict(self, mask_password: bool = True) -> dict:
        return {
            "时间": self.timestamp,
            "文件名": self.file_name,
            "完整路径": self.file_path,
            "大小(MB)": f"{self.file_size / MB:.2f}",
            "格式": self.format_detected,
            "状态": self.status_cn,
            "尝试密码数": self.passwords_tried,
            "使用密码": "***" if (mask_password and self.password_used) else self.password_used,
            "错误信息": self.error_message,
            "耗时": self.duration_str,
            "速度(MB/s)": f"{self.extract_speed:.2f}",
        }


class Logger:
    """日志管理器"""

    def __init__(self, mask_passwords: bool = True):
        self._entries: list[LogEntry] = []
        self._info_entries: list[str] = []
        self._mask_passwords = mask_passwords
        self._session_start = datetime.now()

    def info(self, message: str) -> None:
        """记录一条简单信息日志（用于UI日志）。"""
        ts = datetime.now().strftime("%H:%M:%S")
        entry = f"[{ts}] {message}"
        self._info_entries.append(entry)
        # 限制缓存
        if len(self._info_entries) > MAX_LOG_ENTRIES:
            self._info_entries = self._info_entries[-LOG_TRIM_SIZE:]

    def get_info_entries(self) -> list[str]:
        """获取所有 info 日志条目。"""
        return list(self._info_entries)

    def create_entry(self, file_path: str) -> LogEntry:
        """为文件创建日志条目"""
        entry = LogEntry(file_path)
        self._entries.append(entry)
        return entry

    def get_entries(self) -> list[LogEntry]:
        return self._entries

    def get_summary(self) -> str:
        """生成摘要统计"""
        total = len(self._entries)
        done = sum(1 for e in self._entries if e.status == "done")
        failed = sum(1 for e in self._entries if e.status == "failed")
        pending = total - done - failed
        total_time = sum(e.duration for e in self._entries)
        return (
            f"===== 解压任务摘要 =====\n"
            f"会话开始: {self._session_start.strftime('%Y-%m-%d %H:%M:%S')}\n"
            f"总文件数: {total}\n"
            f"已完成: {done}\n"
            f"失败: {failed}\n"
            f"等待/进行中: {pending}\n"
            f"总耗时: {total_time:.1f}秒 ({total_time / 60:.1f}分钟)\n"
            f"=========================="
        )

    def export_txt(self, file_path: str) -> bool:
        """导出为文本日志"""
        try:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(self.get_summary() + "\n\n")
                f.write("=" * 80 + "\n")
                f.write("详细日志\n")
                f.write("=" * 80 + "\n\n")
                for entry in self._entries:
                    f.write(f"[{entry.timestamp}] [{entry.status_cn}] {entry.file_name}\n")
                    f.write(f"  路径: {entry.file_path}\n")
                    f.write(f"  大小: {entry.file_size / MB:.2f} MB\n")
                    f.write(f"  格式: {entry.format_detected}\n")
                    f.write(f"  尝试密码: {entry.passwords_tried}次\n")
                    if entry.password_used:
                        pw = "***" if self._mask_passwords else entry.password_used
                        f.write(f"  成功密码: {pw}\n")
                    if entry.error_message:
                        f.write(f"  错误: {entry.error_message}\n")
                    f.write(f"  耗时: {entry.duration_str}\n")
                    if entry.extract_speed > 0:
                        f.write(f"  速度: {entry.extract_speed:.2f} MB/s\n")
                    f.write("\n")
            return True
        except IOError as e:
            print(f"[Logger] Export TXT failed: {e}")
            return False

    def export_csv(self, file_path: str) -> bool:
        """导出为CSV文件"""
        try:
            if not self._entries:
                return False
            fieldnames = list(self._entries[0].to_dict(self._mask_passwords).keys())
            with open(file_path, 'w', encoding='utf-8-sig', newline='') as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                for entry in self._entries:
                    writer.writerow(entry.to_dict(self._mask_passwords))
            return True
        except IOError as e:
            print(f"[Logger] Export CSV failed: {e}")
            return False

    def clear(self) -> None:
        """清空日志"""
        self._entries.clear()
        self._session_start = datetime.now()
