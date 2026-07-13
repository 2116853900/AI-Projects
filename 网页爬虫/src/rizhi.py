# -*- coding: utf-8 -*-
"""
任务日志模块 — 每次任务结束后保存用户填写的信息，
下次启动时自动恢复上次的配置。
"""
import os
import sys
import json
import logging
import threading
from datetime import datetime

logger = logging.getLogger("rizhi")

# 文件锁，防止多线程并发写入导致数据损坏
_rizhi_lock = threading.Lock()

# rizhi 文件路径（固定在项目根目录，兼容 PyInstaller 打包）
if getattr(sys, 'frozen', False):
    # PyInstaller 打包后，使用 exe 所在目录
    RIZHI_DIR = os.path.dirname(sys.executable)
else:
    RIZHI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RIZHI_FILE = os.path.join(RIZHI_DIR, "rizhi.json")


def save_rizhi(data: dict):
    """
    保存任务日志（追加模式，保留最近 10 条记录）

    data 应包含:
        url: 目标网址
        username: 用户名
        password: 密码（可选，不保存明文）
        save_dir: 保存目录
        start_page: 起始页
        end_page: 终止页
        max_workers: 并发数
        delay_min: 最小延时
        delay_max: 最大延时
        processed_posts: 处理帖子数
        total_images: 总图片数
        downloaded_images: 下载成功数
        failed_images: 下载失败数
        status: "completed" | "stopped" | "error"
    """
    # 加载已有记录
    records = load_rizhi_raw() or []
    if not isinstance(records, list):
        records = []

    # 添加新记录
    record = {
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        **data,
    }
    records.append(record)

    # 保留最近 10 条
    if len(records) > 10:
        records = records[-10:]

    try:
        with _rizhi_lock:
            with open(RIZHI_FILE, "w", encoding="utf-8") as f:
                json.dump(records, f, ensure_ascii=False, indent=2)
    except Exception as e:
        logger.warning(f"保存 rizhi 失败: {e}")


def load_rizhi_raw():
    """读取原始 rizhi 记录列表"""
    if not os.path.exists(RIZHI_FILE):
        return None
    try:
        with open(RIZHI_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def load_last_rizhi():
    """
    获取最近一次任务记录，用于恢复界面配置
    返回 dict 或 None
    """
    records = load_rizhi_raw()
    if records and isinstance(records, list) and len(records) > 0:
        return records[-1]
    return None


def get_all_records():
    """获取所有历史记录（最新在前）"""
    records = load_rizhi_raw()
    if records and isinstance(records, list):
        return list(reversed(records))
    return []