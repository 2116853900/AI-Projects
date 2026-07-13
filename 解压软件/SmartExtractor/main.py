"""
SmartExtractor - 智能解压工具
程序入口点。

技术支持：
- Python 3.10 + PyQt5 GUI
- 7-Zip 后端命令行
- 多线程并行解压
- 密码库管理
- 分卷自动识别
- 日志导出
- Win11 Mica 材质 + 主题切换

用法: python main.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from PyQt5.QtWidgets import QApplication, QMessageBox
from PyQt5.QtCore import Qt
from PyQt5.QtGui import QFont

from core.config_manager import ConfigManager
from core.password_manager import PasswordManager
from core.archive_handler import ArchiveHandler
from core.queue_manager import QueueManager
from core.logger import Logger
from ui.main_window import MainWindow
from ui.theme_manager import ThemeManager
from ui.win11_effects import MicaWindowHelper

__version__ = "3.1.1"


def main():
    QApplication.setAttribute(Qt.AA_EnableHighDpiScaling, True)
    QApplication.setAttribute(Qt.AA_UseHighDpiPixmaps, True)

    app = QApplication(sys.argv)
    app.setApplicationName("SmartExtractor")
    app.setOrganizationName("SmartExtractor")

    font = QFont("Segoe UI Variable", 13)
    font.setHintingPreference(QFont.PreferNoHinting)
    app.setFont(font)

    config = ConfigManager()
    password_manager = PasswordManager()
    archive_handler = ArchiveHandler()
    logger = Logger(mask_passwords=config.get("log_mask_passwords", True))
    queue_manager = QueueManager(
        archive_handler, password_manager, config, logger)

    theme_manager = ThemeManager()
    mica_helper = MicaWindowHelper()

    if not archive_handler.is_available:
        QMessageBox.warning(
            None, "7-Zip 未找到",
            "未能找到 7z.exe/7za.exe。\n\n"
            "请确保以下任一位置存在 7z 可执行文件：\n"
            "1. 程序目录下的 resources/ 文件夹\n"
            "2. 系统 7-Zip 安装目录\n"
            "3. 系统 PATH 环境变量\n\n"
            "您仍可以启动程序，但解压功能将不可用。\n"
            "请将 7z.exe 和 7z.dll 放入程序 resources 目录后重新启动。"
        )
    window = MainWindow(
        config, password_manager, archive_handler, queue_manager, logger,
        theme_manager=theme_manager, mica_helper=mica_helper
    )
    window.show()

    try:
        mica_helper.apply_to_window(window)
    except Exception as e:
        print(f"[Main] Mica effect failed (non-critical): {e}")

    sys.exit(app.exec_())


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        import traceback
        traceback.print_exc()
        from PyQt5.QtWidgets import QMessageBox
        QMessageBox.critical(
            None, "严重错误",
            "程序发生未预期的错误，即将退出。\n请查看日志文件了解详情。"
        )
        sys.exit(1)
