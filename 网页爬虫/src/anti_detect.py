# -*- coding: utf-8 -*-
"""
反检测模块
负责 UA 轮换、请求头伪装和随机延迟，降低被目标网站识别为爬虫的概率
"""

import random
import time
import logging

from src.config import USER_AGENTS, DEFAULT_DELAY_MIN, DEFAULT_DELAY_MAX

logger = logging.getLogger("crawler")


class AntiDetect:
    """反检测类，封装 UA 轮换、请求头伪装和随机延迟"""

    # 常用的 Accept 请求头，模拟不同浏览器版本
    _ACCEPT_HEADERS = [
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    ]

    # 常用的 Accept-Language 请求头，覆盖不同中文区域偏好
    _ACCEPT_LANGUAGE_HEADERS = [
        "zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6",
        "zh-CN,zh;q=0.9",
        "zh-CN,zh;q=0.8,zh-TW;q=0.7,zh-HK;q=0.5,en-US;q=0.3,en;q=0.2",
    ]

    # 常用的 Accept-Encoding 请求头
    _ACCEPT_ENCODING_HEADERS = [
        "gzip, deflate, br",
        "gzip, deflate",
    ]

    # 常用的 Cache-Control 请求头
    _CACHE_CONTROL_HEADERS = [
        "max-age=0",
        "no-cache",
    ]

    # 常用的 Connection 请求头
    _CONNECTION_HEADERS = [
        "keep-alive",
        "close",
    ]

    @staticmethod
    def get_random_ua():
        """从配置的 UA 列表中随机返回一个 User-Agent 字符串"""
        return random.choice(USER_AGENTS)

    @staticmethod
    def random_headers(referer=None):
        """返回一组随机生成的请求头，模拟真实浏览器行为

        参数:
            referer: 可选的 Referer 地址

        返回:
            dict: 包含随机请求头的字典
        """
        headers = {
            "User-Agent": random.choice(USER_AGENTS),
            "Accept": random.choice(AntiDetect._ACCEPT_HEADERS),
            "Accept-Language": random.choice(AntiDetect._ACCEPT_LANGUAGE_HEADERS),
            "Accept-Encoding": random.choice(AntiDetect._ACCEPT_ENCODING_HEADERS),
            "Cache-Control": random.choice(AntiDetect._CACHE_CONTROL_HEADERS),
            "Connection": random.choice(AntiDetect._CONNECTION_HEADERS),
            "DNT": "1",
            "Upgrade-Insecure-Requests": "1",
        }

        if referer:
            headers["Referer"] = referer

        return headers

    @staticmethod
    def random_delay(min_s=None, max_s=None):
        """随机休眠一段时间，模拟人类浏览间隔

        参数:
            min_s: 最小延迟秒数，默认使用配置中的 DEFAULT_DELAY_MIN
            max_s: 最大延迟秒数，默认使用配置中的 DEFAULT_DELAY_MAX
        """
        if min_s is None:
            min_s = DEFAULT_DELAY_MIN
        if max_s is None:
            max_s = DEFAULT_DELAY_MAX

        delay = random.uniform(min_s, max_s)
        logger.debug(f"随机延迟 {delay:.2f} 秒")
        time.sleep(delay)