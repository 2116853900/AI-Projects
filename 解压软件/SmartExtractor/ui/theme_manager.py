"""
SmartExtractor - 主题管理器
管理深色/浅色/跟随系统主题切换，生成动态 QSS。
"""
from dataclasses import dataclass
try:
    import winreg
except ImportError:
    winreg = None  # 非 Windows 平台


@dataclass
class ThemeColors:
    bg_window: str = "#1e1e2e"
    bg_surface: str = "#252536"
    bg_surface_hover: str = "#313244"
    bg_elevated: str = "#45475a"
    bg_input: str = "#313244"
    text_primary: str = "#cdd6f4"
    text_secondary: str = "#bac2de"
    text_tertiary: str = "#a6adc8"
    text_disabled: str = "#6c7086"
    accent: str = "#89b4fa"
    accent_hover: str = "#74c7ec"
    accent_text: str = "#1e1e2e"
    success: str = "#a6e3a1"
    warning: str = "#f9e2af"
    error: str = "#f38ba8"
    info: str = "#89b4fa"
    border: str = "#3a3a55"
    border_focus: str = "#89b4fa"
    progress_bg: str = "#313244"
    progress_chunk: str = "#89b4fa"
    scrollbar_bg: str = "#1e1e2e"
    scrollbar_handle: str = "#45475a"
    scrollbar_handle_hover: str = "#585b70"


DARK_THEME = ThemeColors()

LIGHT_THEME = ThemeColors(
    bg_window="#eff1f5",
    bg_surface="#e6e9ef",
    bg_surface_hover="#ccd0da",
    bg_elevated="#bcc0cc",
    bg_input="#ccd0da",
    text_primary="#4c4f69",
    text_secondary="#5c5f77",
    text_tertiary="#6c6f85",
    text_disabled="#9ca0b0",
    accent="#1e66f5",
    accent_hover="#2a7bff",
    accent_text="#eff1f5",
    success="#40a02b",
    warning="#df8e1d",
    error="#d20f39",
    info="#1e66f5",
    border="#ccd0da",
    border_focus="#1e66f5",
    progress_bg="#ccd0da",
    progress_chunk="#1e66f5",
    scrollbar_bg="#eff1f5",
    scrollbar_handle="#bcc0cc",
    scrollbar_handle_hover="#9ca0b0",
)


class ThemeManager:
    MODE_SYSTEM = "system"
    MODE_DARK = "dark"
    MODE_LIGHT = "light"

    def __init__(self):
        self._mode = self.MODE_DARK
        self._colors = DARK_THEME
        self._system_is_dark = self._detect_system_dark_mode()

    @staticmethod
    def _detect_system_dark_mode():
        try:
            key = winreg.OpenKey(
                winreg.HKEY_CURRENT_USER,
                r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
            )
            value, _ = winreg.QueryValueEx(key, "AppsUseLightTheme")
            winreg.CloseKey(key)
            return value == 0
        except (OSError, FileNotFoundError):
            return False

    @property
    def colors(self):
        return self._colors

    @property
    def is_dark(self):
        if self._mode == self.MODE_SYSTEM:
            return self._system_is_dark
        return self._mode == self.MODE_DARK

    def set_mode(self, mode):
        self._mode = mode
        if mode == self.MODE_SYSTEM:
            self._system_is_dark = self._detect_system_dark_mode()
            self._colors = DARK_THEME if self._system_is_dark else LIGHT_THEME
        elif mode == self.MODE_DARK:
            self._colors = DARK_THEME
        else:
            self._colors = LIGHT_THEME

    def generate_qss(self):
        c = self._colors
        cr = 6
        return f"""
            QMainWindow {{ background-color: {c.bg_window}; }}
            QTableView {{
                background-color: {c.bg_surface};
                alternate-background-color: {c.bg_surface_hover};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                font-size: 13px;
                gridline-color: transparent;
            }}
            QTableView::item {{
                padding: 6px 10px;
                border-bottom: 1px solid {c.border};
            }}
            QTableView::item:selected {{
                background-color: {c.bg_elevated};
                color: {c.text_primary};
            }}
            QHeaderView::section {{
                background-color: {c.bg_surface_hover};
                color: {c.text_secondary};
                padding: 8px 10px;
                border: none;
                border-bottom: 2px solid {c.border};
                font-weight: bold;
                font-size: 12px;
            }}
            QPushButton {{
                background-color: {c.bg_elevated};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                padding: 8px 18px;
                font-size: 13px;
                font-weight: 600;
            }}
            QPushButton:hover {{
                background-color: {c.bg_surface_hover};
                border-color: {c.accent};
            }}
            QPushButton:pressed {{ background-color: {c.bg_input}; }}
            QPushButton:disabled {{
                background-color: {c.bg_input};
                color: {c.text_disabled};
                border-color: {c.border};
            }}
            QPushButton#startBtn {{
                background-color: {c.success};
                border-color: {c.success};
                color: {c.accent_text};
                font-weight: bold;
            }}
            QPushButton#startBtn:hover {{ background-color: {c.accent}; }}
            QPushButton#stopBtn {{
                background-color: {c.error};
                border-color: {c.error};
                color: white;
                font-weight: bold;
            }}
            QProgressBar {{
                border: 2px solid {c.border};
                border-radius: {cr}px;
                background-color: {c.progress_bg};
                text-align: center;
                color: {c.text_primary};
                font-weight: bold;
                font-size: 12px;
                height: 22px;
            }}
            QProgressBar::chunk {{
                background-color: {c.progress_chunk};
                border-radius: 4px;
            }}
            QLabel {{ color: {c.text_primary}; font-size: 13px; }}
            QLineEdit {{
                background-color: {c.bg_input};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                padding: 8px 12px;
                font-size: 13px;
            }}
            QLineEdit:focus {{ border-color: {c.accent}; }}
            QTextEdit {{
                background-color: {c.bg_surface};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                font-size: 12px;
                font-family: "Cascadia Code", "Consolas", monospace;
            }}
            QMenuBar {{
                background-color: {c.bg_window};
                color: {c.text_primary};
                border-bottom: 1px solid {c.border};
                padding: 2px;
            }}
            QMenuBar::item:selected {{
                background-color: {c.bg_elevated};
                border-radius: 4px;
            }}
            QMenu {{
                background-color: {c.bg_elevated};
                color: {c.text_primary};
                border: 1px solid {c.border};
                border-radius: {cr}px;
                padding: 4px;
            }}
            QMenu::item:selected {{
                background-color: {c.bg_surface_hover};
                border-radius: 4px;
            }}
            QStatusBar {{
                background-color: {c.bg_window};
                color: {c.text_tertiary};
                border-top: 1px solid {c.border};
                font-size: 12px;
            }}
            QSplitter::handle {{
                background-color: {c.border};
                width: 1px;
            }}
            QTabWidget::pane {{
                border: 1px solid {c.border};
                border-radius: {cr}px;
                background-color: {c.bg_surface};
            }}
            QTabBar::tab {{
                background-color: {c.bg_window};
                color: {c.text_secondary};
                padding: 8px 16px;
                border: none;
                border-bottom: 2px solid transparent;
                font-size: 13px;
            }}
            QTabBar::tab:selected {{
                color: {c.accent};
                border-bottom: 2px solid {c.accent};
            }}
            QTabBar::tab:hover {{
                color: {c.text_primary};
                background-color: {c.bg_surface_hover};
            }}
            QScrollBar:vertical {{
                background-color: {c.scrollbar_bg};
                width: 10px;
                border-radius: 5px;
            }}
            QScrollBar::handle:vertical {{
                background-color: {c.scrollbar_handle};
                border-radius: 5px;
                min-height: 30px;
            }}
            QScrollBar::handle:vertical:hover {{
                background-color: {c.scrollbar_handle_hover};
            }}
            QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {{
                height: 0px;
            }}
        """
