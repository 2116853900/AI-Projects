# -*- coding: utf-8 -*-
"""UI 样式常量 — Windows 11 设计规范"""

# 浅色主题
LIGHT_THEME = {
    "bg": "#F3F3F3",
    "surface": "#FFFFFF",
    "text": "#1A1A1A",
    "text_secondary": "#666666",
    "accent": "#60CDFF",
    "success": "#0F7B0F",
    "warning": "#E8A020",
    "error": "#C42B1C",
    "border": "#E0E0E0",
}

# 深色主题
DARK_THEME = {
    "bg": "#1E1E1E",
    "surface": "#2D2D2D",
    "text": "#E0E0E0",
    "text_secondary": "#999999",
    "accent": "#60CDFF",
    "success": "#6CCB6C",
    "warning": "#F0C040",
    "error": "#FF6B6B",
    "border": "#404040",
}

# 间距栅格（4px 基础）
SPACING = {
    "xs": 4,
    "sm": 8,
    "md": 12,
    "lg": 16,
    "xl": 24,
    "xxl": 32,
}

# 字体层级
FONTS = {
    "heading": {"family": "Segoe UI Variable", "size": 20, "weight": "bold"},
    "body": {"family": "Segoe UI Variable", "size": 14, "weight": "normal"},
    "caption": {"family": "Segoe UI Variable", "size": 12, "weight": "normal"},
    "mono": {"family": "Consolas", "size": 12, "weight": "normal"},
}

# 圆角
CORNER_RADIUS = {
    "container": 8,
    "control": 6,
    "small": 4,
}

# 动画时长（ms）
ANIMATION = {
    "fast": 150,
    "normal": 250,
    "slow": 400,
}

# 窗口尺寸
WINDOW_SIZE = {
    "default": (1200, 800),
    "min": (900, 600),
}

# 左侧导航栏
NAV_WIDTH = 56