# -*- coding: utf-8 -*-
"""
全局配置常量模块
"""
import re

# ==================== 反爬策略配置 ====================

USER_AGENTS = [
    # Chrome on Windows (120-130)
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.92 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.6668.101 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.6613.138 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.6533.120 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.127 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.142 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.208 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.123 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.129 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.6167.185 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.130 Safari/537.36",
    # Chrome on Mac (120-130)
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.69 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.127 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.216 Safari/537.36",
    # Chrome on Linux (120-130)
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.6668.70 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.76 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.95 Safari/537.36",
    # Firefox on Windows (120-130)
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
    # Firefox on Mac (120-130)
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:129.0) Gecko/20100101 Firefox/129.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:123.0) Gecko/20100101 Firefox/123.0",
    # Firefox on Linux (120-130)
    "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0",
    "Mozilla/5.0 (X11; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0",
    "Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0",
    # Edge on Windows (120-130)
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.92 Safari/537.36 Edg/130.0.2849.68",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.127 Safari/537.36 Edg/126.0.2592.87",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.130 Safari/537.36 Edg/120.0.2210.133",
    # Safari on Mac (16-17)
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 13_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Safari/605.1.15",
    # Opera on Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.92 Safari/537.36 OPR/114.0.5282.185",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.142 Safari/537.36 OPR/110.0.5130.64",
]

REQUEST_TIMEOUT = 30
MAX_RETRIES = 3
RETRY_BASE_DELAY = 1.0
DELAY_MIN = 1.0
DELAY_MAX = 3.0

# ==================== 图片下载配置 ====================

IMAGE_DOWNLOAD_TIMEOUT = 60
IMAGE_CHUNK_SIZE = 8192

ALLOWED_IMAGE_TYPES = {
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "image/bmp", "image/svg+xml", "image/tiff", "image/x-icon",
}

CONTENT_TYPE_TO_EXT = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif",
    "image/webp": ".webp", "image/bmp": ".bmp",
    "image/svg+xml": ".svg", "image/tiff": ".tiff", "image/x-icon": ".ico",
}

# ==================== 文件名处理配置 ====================

ILLEGAL_FILENAME_CHARS_RE = re.compile(r'[\\/:*?"<>|]')
MAX_FILENAME_LENGTH = 200

# ==================== 编码检测配置 ====================

COMMON_CHINESE_ENCODINGS = ["utf-8", "gbk", "gb2312", "gb18030", "big5"]

# ==================== 分析器配置 ====================

MIN_CATEGORY_LINKS = 3

CATEGORY_KEYWORDS = [
    "forum", "board", "板块", "版块", "专区", "分类", "category",
    "fid", "gid", "forumdisplay", "forum-", "board-",
]

PAGINATION_KEYWORDS = [
    "page", "pager", "page=", "p=", "pn=", "&page", "?page",
    "下一页", "下一頁", "next", ">", ">>",
]

POST_KEYWORDS = [
    "thread", "topic", "post", "tid", "viewthread", "read",
    "thread-", "topic-", "post-", "tid=",
]

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".ico", ".tiff"}

# ==================== 登录配置 ====================

# Discuz 登录参数
DISCUZ_LOGIN_URL = "member.php?mod=logging&action=login"
DISCUZ_LOGIN_SUBMIT = "member.php?mod=logging&action=login&loginsubmit=yes"

# ==================== 代理池配置 ====================

PROXY_COOLDOWN_SECONDS = 300  # 代理失败后冷却时间（秒）

# ==================== Selenium 配置 ====================

SELENIUM_PAGE_LOAD_TIMEOUT = 30
SELENIUM_IMPLICIT_WAIT = 10

# ==================== 爬虫默认配置 ====================

DEFAULT_DELAY_MIN = 0.2  # 默认最小延时（秒）
DEFAULT_DELAY_MAX = 0.5  # 默认最大延时（秒）
DEFAULT_MAX_WORKERS = 20  # 默认并发线程数
RATE_LIMIT_RECOVERY_SECONDS = 30  # 429降级恢复时间（秒）
MAX_PROXY_RETRIES = 2  # 代理失败最大重试次数
CAPTCHA_AUTO_RESUME_SECONDS = 120  # 验证码自动恢复等待时间（秒），0=禁用自动恢复

# ==================== 速度模式配置 ====================
# 每个模式定义：并发数、延时范围、页面间延时、Selenium 页面加载等待时间

SPEED_PROFILES = {
    "slow": {
        "label": "慢速 / 稳定",
        "workers": 3,
        "delay_min": 1.0,
        "delay_max": 3.0,
        "page_delay": 3.0,          # 页面间额外等待（秒）
        "selenium_load_wait": 2.0,  # Selenium 页面加载后等待（秒）
    },
    "normal": {
        "label": "正常",
        "workers": 10,
        "delay_min": 0.3,
        "delay_max": 1.0,
        "page_delay": 1.5,
        "selenium_load_wait": 1.0,
    },
    "fast": {
        "label": "快速",
        "workers": 20,
        "delay_min": 0.1,
        "delay_max": 0.5,
        "page_delay": 0.5,
        "selenium_load_wait": 0.5,
    },
}

DEFAULT_SPEED_MODE = "normal"  # 默认速度模式
