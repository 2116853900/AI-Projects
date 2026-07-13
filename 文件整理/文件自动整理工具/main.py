"""
文件自动整理工具 - 主入口

使用方法:
    python main.py          # 启动GUI界面
    python main.py --cli    # 命令行模式（预留）
"""

import sys
import os


def main():
    """程序入口"""
    # 确保当前目录在路径中
    base_dir = os.path.dirname(os.path.abspath(__file__))
    if base_dir not in sys.path:
        sys.path.insert(0, base_dir)

    # 导入并启动GUI
    from gui.main_window import FileOrganizerApp

    app = FileOrganizerApp()
    app.run()


if __name__ == "__main__":
    main()
