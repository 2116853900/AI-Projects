# tests/test_theme_manager.py
import pytest
from ui.theme_manager import ThemeManager, ThemeColors, DARK_THEME, LIGHT_THEME


class TestThemeColors:
    def test_dark_theme_has_all_fields(self):
        for field in [
            "bg_window", "bg_surface", "bg_surface_hover", "bg_elevated",
            "bg_input", "text_primary", "text_secondary", "text_tertiary",
            "text_disabled", "accent", "accent_hover", "accent_text",
            "success", "error", "warning", "info",
            "border", "border_focus",
            "progress_bg", "progress_chunk",
            "scrollbar_bg", "scrollbar_handle", "scrollbar_handle_hover"
        ]:
            assert hasattr(DARK_THEME, field)

    def test_light_theme_has_all_fields(self):
        for field in [
            "bg_window", "bg_surface", "bg_surface_hover", "bg_elevated",
            "bg_input", "text_primary", "text_secondary", "text_tertiary",
            "text_disabled", "accent", "accent_hover", "accent_text",
            "success", "error", "warning", "info",
            "border", "border_focus",
            "progress_bg", "progress_chunk",
            "scrollbar_bg", "scrollbar_handle", "scrollbar_handle_hover"
        ]:
            assert hasattr(LIGHT_THEME, field)

    def test_dark_and_light_differ(self):
        assert DARK_THEME.bg_window != LIGHT_THEME.bg_window
        assert DARK_THEME.text_primary != LIGHT_THEME.text_primary


class TestThemeManager:
    def test_default_mode_is_dark(self):
        tm = ThemeManager()
        assert tm.is_dark is True

    def test_set_light_mode(self):
        tm = ThemeManager()
        tm.set_mode("light")
        assert tm.is_dark is False
        assert tm.colors.bg_window == LIGHT_THEME.bg_window

    def test_set_dark_mode(self):
        tm = ThemeManager()
        tm.set_mode("light")
        tm.set_mode("dark")
        assert tm.is_dark is True
        assert tm.colors.bg_window == DARK_THEME.bg_window

    def test_generate_qss_returns_non_empty(self):
        tm = ThemeManager()
        qss = tm.generate_qss()
        assert len(qss) > 100
        assert "QMainWindow" in qss
        assert "QTableView" in qss
        assert "QPushButton" in qss

    def test_generate_qss_contains_theme_colors(self):
        tm = ThemeManager()
        qss = tm.generate_qss()
        assert tm.colors.bg_window in qss
        assert tm.colors.text_primary in qss


class TestThemeColorsDelegateMapping:
    """验证 ThemeColors 属性名与 delegate.update_colors() 的键映射一致。"""

    def test_delegate_color_keys_match_theme_attributes(self):
        """确保 _apply_theme() 中使用的 delegate_colors 键名对应的 ThemeColors 属性存在。"""
        from PyQt5.QtGui import QColor

        # 这些是 _apply_theme() 中使用的映射
        delegate_key_to_attr = {
            "text": "text_primary",
            "subtext": "text_secondary",
            "surface": "bg_surface",
            "base": "bg_window",
            "overlay": "bg_elevated",
            "border": "border",
            "progress_bg": "progress_bg",
            "progress_chunk": "progress_chunk",
        }

        for theme in [DARK_THEME, LIGHT_THEME]:
            for attr_name in delegate_key_to_attr.values():
                assert hasattr(theme, attr_name), \
                    f"ThemeColors missing attribute: {attr_name}"

            # 验证每个属性都能被 QColor 构造（不会抛出异常）
            for attr_name in delegate_key_to_attr.values():
                color_str = getattr(theme, attr_name)
                c = QColor(color_str)
                assert c.isValid(), \
                    f"Invalid color from {attr_name}: {color_str}"
