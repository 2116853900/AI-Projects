"""
SmartExtractor - Win11 原生效果助手
通过 ctypes 封装 DwmSetWindowAttribute 实现 Mica 材质、暗色标题栏、圆角。
"""
import ctypes
import sys
import platform
from ctypes import wintypes

DWMWA_USE_IMMERSIVE_DARK_MODE = 20
DWMWA_SYSTEMBACKDROP_TYPE = 38
DWMWA_WINDOW_CORNER_PREFERENCE = 33

DWMSBT_AUTO = 0
DWMSBT_NONE = 1
DWMSBT_MAINWINDOW = 2
DWMSBT_TRANSIENTWINDOW = 3
DWMSBT_TABBEDWINDOW = 4

DWMWCP_DEFAULT = 0
DWMWCP_DONOTROUND = 1
DWMWCP_ROUND = 2
DWMWCP_ROUNDSMALL = 3

_dwmapi = None

def _get_dwmapi():
    """延迟获取 dwmapi 句柄，避免非 Windows 平台导入崩溃。"""
    global _dwmapi
    if _dwmapi is None:
        try:
            _dwmapi = ctypes.windll.dwmapi
        except AttributeError:
            return None
    return _dwmapi


def _set_dwm_attribute(hwnd, attr, value):
    dwmapi = _get_dwmapi()
    if dwmapi is None:
        return False
    data = ctypes.c_int(value)
    result = dwmapi.DwmSetWindowAttribute(
        wintypes.HWND(hwnd),
        ctypes.c_uint(attr),
        ctypes.byref(data),
        ctypes.sizeof(data)
    )
    return result == 0


def is_win11_build_22621_or_later():
    if sys.platform != "win32":
        return False
    try:
        version = platform.version()
        parts = version.split(".")
        if len(parts) >= 3:
            return int(parts[2]) >= 22621
    except (ValueError, IndexError):
        pass
    return False


class MicaWindowHelper:
    """管理 Win11 原生窗口效果的助手类。"""

    def __init__(self):
        self._supports_backdrop = is_win11_build_22621_or_later()

    @property
    def supports_mica(self):
        return self._supports_backdrop

    def apply_to_window(self, window):
        hwnd = int(window.winId())
        if not hwnd or not self._supports_backdrop:
            return
        _set_dwm_attribute(hwnd, DWMWA_SYSTEMBACKDROP_TYPE, DWMSBT_MAINWINDOW)
        _set_dwm_attribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, 1)
        _set_dwm_attribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND)

    def update_theme(self, window, dark):
        hwnd = int(window.winId())
        if hwnd and self._supports_backdrop:
            _set_dwm_attribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, 1 if dark else 0)
