"""
SmartExtractor - 7-Zip 后端包装器
封装 7z.exe 命令行调用，支持格式检测、密码测试、解压操作。
"""
import os
import re
import locale
import subprocess
import sys
import time
from typing import Optional

from .utils import DEFAULT_EXTRACT_TIMEOUT, DEFAULT_TEST_TIMEOUT, DEFAULT_LIST_TIMEOUT
from .file_identifier import identify_format, is_split_volume, get_first_volume


class ArchiveHandler:
    """7-Zip 命令行包装器"""

    @staticmethod
    def _is_password_error(output: str) -> bool:
        """检测 7z 输出是否指示密码错误。"""
        if "Wrong password" in output:
            return True
        if "password" in output.lower() and "encrypted" in output.lower():
            return True
        if "Can not open" in output and "encrypted" in output.lower():
            return True
        return False

    # 7z 返回码含义
    EXIT_CODES = {
        0: "成功",
        1: "警告（非致命错误）",
        2: "致命错误",
        7: "命令行错误",
        8: "内存不足",
        255: "用户中断",
    }

    @staticmethod
    def _build_password_args(password: Optional[str]) -> list[str]:
        """构建 7z 密码参数。"""
        if password:
            return [f"-p{password}"]
        return ["-p-"]

    def __init__(self, seven_zip_path: Optional[str] = None):
        """
        初始化 Archive Handler。
        
        Args:
            seven_zip_path: 7z.exe 或 7zr.exe 的路径。为 None 时自动查找。
        """
        self._seven_zip = seven_zip_path or self._find_7z()
        self._found_7z = self._seven_zip is not None and os.path.exists(self._seven_zip)

    @staticmethod
    def _find_7z() -> Optional[str]:
        """自动查找 7z 可执行文件"""
        candidates = []

        # PyInstaller 打包后，二进制文件在 sys._MEIPASS
        if getattr(sys, 'frozen', False):
            meipass = getattr(sys, '_MEIPASS', None)
            if meipass:
                candidates.extend([
                    os.path.join(meipass, "7z.exe"),
                    os.path.join(meipass, "7za.exe"),
                    os.path.join(meipass, "7zr.exe"),
                ])
            # 也检查 exe 所在目录
            base = os.path.dirname(sys.executable)
            candidates.extend([
                os.path.join(base, "resources", "7z.exe"),
                os.path.join(base, "resources", "7za.exe"),
                os.path.join(base, "resources", "7zr.exe"),
                os.path.join(base, "7z.exe"),
                os.path.join(base, "7za.exe"),
            ])
        else:
            base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            candidates.extend([
                os.path.join(base, "resources", "7z.exe"),
                os.path.join(base, "resources", "7za.exe"),
                os.path.join(base, "resources", "7zr.exe"),
                os.path.join(base, "7z.exe"),
                os.path.join(base, "7za.exe"),
            ])

        for path in candidates:
            if os.path.exists(path):
                return path

        # 2. 检查 PATH 环境变量
        for exe_name in ["7z.exe", "7za.exe", "7zr.exe"]:
            for path_dir in os.environ.get("PATH", "").split(os.pathsep):
                exe_path = os.path.join(path_dir, exe_name)
                if os.path.exists(exe_path):
                    return exe_path

        # 3. 检查常见安装路径
        common_paths = [
            r"C:\Program Files\7-Zip\7z.exe",
            r"C:\Program Files (x86)\7-Zip\7z.exe",
        ]
        for path in common_paths:
            if os.path.exists(path):
                return path

        return None

    @property
    def is_available(self) -> bool:
        """7z 是否可用"""
        return self._found_7z

    def get_7z_path(self) -> Optional[str]:
        """获取 7z 路径"""
        return self._seven_zip

    def _run_7z(self, args: list[str], timeout: int = 300,
                capture_output: bool = True) -> tuple[int, str, str]:
        """
        运行 7z 命令。

        Returns:
            (exit_code, stdout, stderr)
        """
        if not self._found_7z:
            return (-1, "", "7z executable not found")

        cmd = [self._seven_zip] + args
        try:
            result = subprocess.run(
                cmd,
                capture_output=capture_output,
                timeout=timeout,
                encoding=locale.getpreferredencoding(),
                errors='replace',
                creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0,
            )
            return (result.returncode, result.stdout or "", result.stderr or "")
        except subprocess.TimeoutExpired:
            return (-2, "", "Timeout expired")
        except FileNotFoundError:
            return (-3, "", f"7z not found at: {self._seven_zip}")
        except Exception as e:
            return (-4, "", str(e))

    def test_archive(self, file_path: str, password: Optional[str] = None,
                     timeout: int = DEFAULT_TEST_TIMEOUT) -> tuple[bool, str]:
        """
        测试压缩包完整性（及密码正确性）。
        使用 `7z t` 命令。
        
        Returns:
            (success, error_message)
        """
        args = ["t", file_path, "-y"]
        args.extend(self._build_password_args(password))  # 无密码

        code, stdout, stderr = self._run_7z(args, timeout=timeout)
        output = stdout + stderr

        if code in (0, 1):
            return (True, "")
        elif code == 2:
            # 检查是否为密码错误
            if self._is_password_error(output):
                return (False, "密码错误")
            return (False, output[:500].strip() or "测试失败")
        elif code == -2:
            return (False, "操作超时")
        else:
            return (False, output[:500].strip() or f"错误代码: {code}")

    def extract_archive(self, file_path: str, output_dir: str,
                        password: Optional[str] = None,
                        timeout: int = DEFAULT_EXTRACT_TIMEOUT) -> tuple[bool, str, float]:
        """
        解压压缩包。
        使用 `7z x` 命令。
        
        Args:
            file_path: 压缩包路径
            output_dir: 输出目录
            password: 密码（None = 无密码）
            timeout: 超时时间（秒）
        
        Returns:
            (success, error_message, speed_mbps)
        """
        os.makedirs(output_dir, exist_ok=True)

        args = ["x", file_path, f"-o{output_dir}", "-y", "-aoa"]
        args.extend(self._build_password_args(password))

        start_time = time.time()
        code, stdout, stderr = self._run_7z(args, timeout=timeout)
        elapsed = time.time() - start_time

        output = stdout + stderr

        # 计算速度
        speed = 0.0
        try:
            file_size = os.path.getsize(file_path)
            if elapsed > 0:
                speed = (file_size / (1024 * 1024)) / elapsed
        except OSError:
            pass

        if code in (0, 1):
            return (True, output[:200].strip(), speed)
        elif code == 2:
            if self._is_password_error(output):
                return (False, "密码错误", speed)
            return (False, output[:500].strip() or "解压失败", speed)
        elif code == -2:
            return (False, "操作超时", speed)
        else:
            return (False, output[:500].strip() or f"错误代码: {code}", speed)

    def list_archive(self, file_path: str, password: Optional[str] = None,
                     timeout: int = DEFAULT_LIST_TIMEOUT) -> tuple[bool, str]:
        """
        列出压缩包内容。
        使用 `7z l` 命令。
        """
        args = ["l", file_path, "-y"]
        args.extend(self._build_password_args(password))

        code, stdout, stderr = self._run_7z(args, timeout=timeout)
        output = stdout + stderr

        if code == 0:
            return (True, output)
        return (False, output[:500].strip() or "列表获取失败")

    def is_encrypted(self, file_path: str) -> tuple[bool | None, str]:
        """
        检测压缩包是否加密。
        
        Returns:
            (is_encrypted, error_message)
            is_encrypted: True=加密, False=未加密, None=无法确定
        """
        args = ["l", file_path, "-slt", "-y", "-p-"]
        code, stdout, stderr = self._run_7z(args, timeout=30)
        output = stdout + stderr

        if code != 0:
            return (None, output[:200].strip() or "无法分析文件")

        # 检查输出中是否有加密标志
        if "Encrypted = +" in output:
            return (True, "")
        if "encrypted" in output.lower():
            if re.search(r'Encrypted\s*=\s*\+', output):
                return (True, "")

        return (False, "")

    def detect_format_with_7z(self, file_path: str) -> str:
        """使用 7z 检测压缩包类型"""
        args = ["l", file_path, "-slt", "-y", "-p-"]
        code, stdout, stderr = self._run_7z(args, timeout=15)
        output = stdout + stderr

        # 尝试从 7z 的输出中提取类型
        match = re.search(r'Type\s*=\s*(\w+)', output)
        if match:
            return match.group(1).upper()

        # 回退到魔数检测
        fmt, _ = identify_format(file_path)
        return fmt

    def try_passwords(self, file_path: str, passwords: list[str],
                      progress_callback=None) -> tuple[bool, Optional[str], int]:
        """
        依次尝试密码库中的所有密码。
        
        Args:
            file_path: 压缩包路径
            passwords: 密码列表
            progress_callback: 可选回调，参数为 (current_index, password)
        
        Returns:
            (success, correct_password, passwords_tried)
        """
        if not passwords:
            return (False, None, 0)

        for i, password in enumerate(passwords):
            if progress_callback:
                progress_callback(i, password)

            ok, err = self.test_archive(file_path, password, timeout=60)
            if ok:
                return (True, password, i + 1)

        return (False, None, len(passwords))

    def get_info(self, file_path: str) -> dict:
        """获取压缩包的详细信息"""
        info = {
            "type": "UNKNOWN",
            "is_encrypted": False,
            "files_count": 0,
            "total_size": 0,
            "compressed_size": 0,
            "method": "",
        }

        # 获取格式
        info["type"] = self.detect_format_with_7z(file_path)

        # 获取详细列表
        args = ["l", file_path, "-slt", "-y", "-p-"]
        code, stdout, stderr = self._run_7z(args, timeout=30)
        output = stdout + stderr

        if code == 0:
            # 解析输出
            for line in output.split('\n'):
                line = line.strip()
                if line.startswith("Files:"):
                    try:
                        info["files_count"] = int(line.split(":")[1].strip())
                    except (ValueError, IndexError):
                        pass
                elif line.startswith("Size:"):
                    try:
                        info["total_size"] = int(line.split(":")[1].strip())
                    except (ValueError, IndexError):
                        pass
                elif line.startswith("Compressed:"):
                    try:
                        info["compressed_size"] = int(line.split(":")[1].strip())
                    except (ValueError, IndexError):
                        pass
                elif line.startswith("Method:"):
                    info["method"] = line.split(":", 1)[1].strip()

        # 检查加密
        encrypted, _ = self.is_encrypted(file_path)
        info["is_encrypted"] = encrypted if encrypted is not None else True

        return info
