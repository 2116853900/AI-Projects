# -*- coding: utf-8 -*-
"""
网页爬虫 GUI 程序入口
启动 Tkinter 主窗口
"""

import sys
import os
import logging
import traceback
import tkinter as tk
from tkinter import messagebox

from src.task_state import TaskState

# 确保项目根目录在 sys.path 中
if getattr(sys, 'frozen', False):
    # PyInstaller 打包后的路径
    base_dir = sys._MEIPASS
else:
    base_dir = os.path.dirname(os.path.abspath(__file__))
    # 将父目录（项目根目录）加入 path
    parent_dir = os.path.dirname(base_dir)
    if parent_dir not in sys.path:
        sys.path.insert(0, parent_dir)

# 配置 logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.StreamHandler(sys.stdout),
    ]
)

logger = logging.getLogger("crawler")


def main():
    """程序主入口"""
    try:
        from src.gui import App

        app = App()

        # 检查是否有可恢复的任务
        task_state = TaskState()
        if task_state.is_resumable():
            if messagebox.askyesno("恢复任务", "检测到上次未完成的爬取任务，是否恢复？"):
                resume_data = task_state.load()
                if resume_data:
                    app._resume_data = resume_data

        # 设置 Windows 任务栏图标（如有需要）
        try:
            if sys.platform == "win32":
                app.iconbitmap(default=None)
        except Exception:
            pass

        logger.info("程序启动成功")
        app.mainloop()

    except ImportError as e:
        messagebox.showerror(
            "依赖缺失",
            f"缺少必要的模块: {e}\n\n请先安装依赖:\npip install -r requirements.txt"
        )
    except Exception as e:
        error_msg = f"程序启动失败:\n{e}\n\n{traceback.format_exc()}"
        logger.error(error_msg)
        try:
            messagebox.showerror("启动错误", error_msg)
        except Exception:
            print(error_msg, file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
