# -*- coding: utf-8 -*-
"""
限速与降级模块
负责管理请求速率限制、429 降级策略、验证码检测与暂停
"""

import time
from src.config import RATE_LIMIT_RECOVERY_SECONDS, CAPTCHA_AUTO_RESUME_SECONDS


class RateLimiter:
    """限速管理器，负责 429 降级策略和验证码暂停"""

    def __init__(self):
        """初始化限速器状态"""
        self._degraded = False              # 是否触发 429 降级
        self._degraded_at = None            # 触发 429 的时间戳
        self._delay_multiplier = 1.0        # 当前延时倍率
        self._paused_for_captcha = False    # 是否因验证码暂停
        self._captcha_paused_at = None      # 验证码暂停开始时间
        self._original_max_workers = 3      # 原始最大并发数
        self._current_max_workers = 3       # 当前最大并发数（降级时可能降低）
        self._log_callback = None           # 日志回调函数

    def set_log_callback(self, callback):
        """设置日志回调函数 callback(level, message)，用于记录降级事件"""
        self._log_callback = callback

    def _log(self, level, message):
        """内部日志方法，如果设置了回调则调用"""
        if self._log_callback:
            self._log_callback(level, message)

    def on_429(self):
        """触发 429 降级：降低并发、加倍延时，30 秒后尝试恢复"""
        self._degraded = True
        self._degraded_at = time.time()
        self._delay_multiplier = 2.0
        self._current_max_workers = 1
        message = "检测到 429 响应，已触发降级：并发降至1，延时加倍，30秒后尝试恢复"
        self._log("warning", message)
        return message

    def on_403(self, proxy_url=None):
        """处理 403 禁止访问响应"""
        suffix = f"，代理 {proxy_url} 已暂停" if proxy_url else ""
        message = f"检测到 403 禁止访问{suffix}"
        self._log("warning", message)
        return message

    @staticmethod
    def detect_captcha(html):
        """检测 HTML 内容是否包含验证码模式"""
        if not html:
            return False
        captcha_patterns = [
            "captcha", "验证码", "sec-cpt", "g-recaptcha",
            "h-captcha", "verify", "challenge",
        ]
        lower_html = html.lower()
        return any(pattern.lower() in lower_html for pattern in captcha_patterns)

    def on_captcha(self):
        """触发验证码暂停，所有任务暂停等待手动处理"""
        self._paused_for_captcha = True
        self._captcha_paused_at = time.time()
        message = "检测到验证码页面！所有任务已暂停，请手动处理验证码后点击继续"
        self._log("warning", message)
        return message

    def resume_from_captcha(self):
        """从验证码暂停状态恢复"""
        self._paused_for_captcha = False
        self._captcha_paused_at = None

    def should_auto_resume_captcha(self):
        """检查验证码暂停是否应该自动恢复（超时后自动继续）"""
        if not self._paused_for_captcha:
            return False
        if CAPTCHA_AUTO_RESUME_SECONDS <= 0:
            return False
        if self._captcha_paused_at is None:
            return False
        elapsed = time.time() - self._captcha_paused_at
        return elapsed >= CAPTCHA_AUTO_RESUME_SECONDS

    def auto_resume_captcha_if_ready(self):
        """如果验证码暂停超时，自动恢复"""
        if self.should_auto_resume_captcha():
            self.resume_from_captcha()
            self._log("info", f"验证码暂停已超时（{CAPTCHA_AUTO_RESUME_SECONDS}秒），自动恢复爬取")
            return True
        return False

    def should_recover(self):
        """检查 429 降级是否应该恢复：
        已降级 且 距离触发时间已超过 RATE_LIMIT_RECOVERY_SECONDS 秒"""
        if not self._degraded or self._degraded_at is None:
            return False
        return (time.time() - self._degraded_at) > RATE_LIMIT_RECOVERY_SECONDS

    def recover_if_ready(self):
        """如果满足恢复条件，则恢复降级状态"""
        if self.should_recover():
            self._degraded = False
            self._delay_multiplier = 1.0
            self._current_max_workers = self._original_max_workers
            message = "降级已恢复，并发和延时恢复正常"
            self._log("info", message)
            return True
        return False

    def get_current_delay_multiplier(self):
        """返回当前延时倍率"""
        return self._delay_multiplier

    def get_current_max_concurrency(self):
        """返回当前最大并发数"""
        return self._current_max_workers

    def set_original_max_workers(self, n):
        """设置原始最大并发数"""
        self._original_max_workers = n

    @property
    def is_paused_for_captcha(self):
        """是否因验证码暂停"""
        return self._paused_for_captcha