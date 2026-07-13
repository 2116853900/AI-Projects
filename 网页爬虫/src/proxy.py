# -*- coding: utf-8 -*-
"""
代理池管理模块
提供代理的添加、删除、查询、失败冷却等功能
"""
import random
import time
import threading
import logging

from src.config import PROXY_COOLDOWN_SECONDS

logger = logging.getLogger("crawler")


class ProxyPool:
    """代理池管理类，维护可用代理和失败代理的冷却机制"""

    def __init__(self):
        """初始化空的代理列表和失败代理字典"""
        self._proxies = []                      # 可用代理列表（代理 URL 字符串）
        self._failed_proxies = {}               # 失败代理字典 {proxy_url: cooldown_end_timestamp}
        self._enabled = False                   # 代理是否启用
        self._lock = threading.Lock()           # 线程安全锁

    # ==================== 属性 ====================

    @property
    def is_enabled(self):
        """代理是否启用"""
        return self._enabled

    @is_enabled.setter
    def is_enabled(self, value):
        self._enabled = bool(value)

    # ==================== 代理加载 ====================

    def load_from_file(self, filepath):
        """
        从 txt 文件加载代理列表。

        每行格式: 协议://IP:端口，例如 http://1.2.3.4:8080
        自动跳过空行和以 # 开头的注释行。

        返回: 成功加载的代理数量
        """
        count = 0
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                lines = f.readlines()
        except FileNotFoundError:
            logger.error(f"代理文件不存在: {filepath}")
            return 0
        except Exception as e:
            logger.error(f"加载代理文件失败: {e}")
            return 0

        with self._lock:
            for line in lines:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                if "://" in line and ":" in line.split("://")[-1]:
                    if line not in self._proxies:
                        self._proxies.append(line)
                        count += 1
                else:
                    logger.warning(f"代理格式无效，已跳过: {line}")
        logger.info(f"从文件 {filepath} 加载了 {count} 个代理")
        return count

    # ==================== 代理获取 ====================

    def get_proxy(self):
        """
        随机获取一个可用代理。

        先恢复已冷却的失败代理，再从可用池中随机选取。
        返回 requests 库兼容的代理字典格式，无可用代理时返回 None。

        返回格式:
            HTTP 代理: {"http": "http://1.2.3.4:8080", "https": "http://1.2.3.4:8080"}
            SOCKS5 代理: {"http": "socks5://1.2.3.4:1080", "https": "socks5://1.2.3.4:1080"}
        """
        with self._lock:
            self._recover_expired_locked()
            if not self._proxies:
                return None
            proxy_url = random.choice(self._proxies)
        if proxy_url.startswith("socks5://"):
            return {"http": proxy_url, "https": proxy_url}
        else:
            return {"http": proxy_url, "https": proxy_url}

    # ==================== 代理状态管理 ====================

    def mark_failed(self, proxy_url):
        """
        将代理标记为失败，移入冷却池。

        从可用列表中移除，加入失败字典并记录冷却结束时间戳。
        """
        with self._lock:
            if proxy_url in self._proxies:
                self._proxies.remove(proxy_url)
                self._failed_proxies[proxy_url] = time.time() + PROXY_COOLDOWN_SECONDS
                logger.info(f"代理 {proxy_url} 已标记为失败，冷却 {PROXY_COOLDOWN_SECONDS} 秒")
            elif proxy_url not in self._failed_proxies:
                self._failed_proxies[proxy_url] = time.time() + PROXY_COOLDOWN_SECONDS
                logger.info(f"未知代理 {proxy_url} 已加入失败冷却池")

    def _recover_expired_locked(self):
        """
        检查失败代理冷却时间，将已过期的代理移回可用列表。
        调用前必须持有 self._lock。
        """
        now = time.time()
        expired = [url for url, end_time in self._failed_proxies.items() if now >= end_time]
        for url in expired:
            del self._failed_proxies[url]
            if url not in self._proxies:
                self._proxies.append(url)
                logger.info(f"代理 {url} 冷却已结束，已恢复到可用池")

    def recover_expired(self):
        """
        检查失败代理冷却时间，将已过期的代理移回可用列表。
        公开接口，自动加锁。
        """
        with self._lock:
            self._recover_expired_locked()

    # ==================== 统计查询 ====================

    def available_count(self):
        """返回当前可用代理数量"""
        with self._lock:
            return len(self._proxies)

    def total_count(self):
        """返回代理总数（可用 + 失败冷却中）"""
        with self._lock:
            return len(self._proxies) + len(self._failed_proxies)

    # ==================== 清理 ====================

    def clear(self):
        """清空所有代理（可用池和失败池）"""
        with self._lock:
            self._proxies.clear()
            self._failed_proxies.clear()
        logger.info("代理池已清空")