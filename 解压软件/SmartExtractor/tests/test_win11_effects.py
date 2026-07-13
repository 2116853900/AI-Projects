# tests/test_win11_effects.py
import sys
import pytest
from unittest.mock import patch, MagicMock
import platform

from ui.win11_effects import (
    is_win11_build_22621_or_later,
    MicaWindowHelper,
    DWMSBT_MAINWINDOW,
    DWMSBT_TABBEDWINDOW,
    DWMSBT_TRANSIENTWINDOW,
)


class TestWin11Detection:
    def test_is_win11_build_22621_returns_true(self):
        with patch.object(platform, 'version', return_value='10.0.22621.0'):
            assert is_win11_build_22621_or_later() is True

    def test_is_win11_build_22000_returns_false(self):
        with patch.object(platform, 'version', return_value='10.0.22000.0'):
            assert is_win11_build_22621_or_later() is False

    def test_not_windows_returns_false(self):
        with patch('sys.platform', 'linux'):
            assert is_win11_build_22621_or_later() is False


class TestMicaWindowHelper:
    def test_supports_mica_true_on_win11(self):
        with patch('sys.platform', 'win32'),              patch.object(platform, 'version', return_value='10.0.22621.0'):
            helper = MicaWindowHelper()
            assert helper.supports_mica is True

    def test_supports_mica_false_on_old_windows(self):
        with patch('sys.platform', 'win32'),              patch.object(platform, 'version', return_value='10.0.22000.0'):
            helper = MicaWindowHelper()
            assert helper.supports_mica is False

    def test_apply_to_window_handles_invalid_hwnd(self):
        helper = MicaWindowHelper()
        mock_window = MagicMock()
        mock_window.winId.return_value = 0
        # Should not raise an exception
        try:
            helper.apply_to_window(mock_window)
        except Exception as e:
            assert False, f"apply_to_window raised: {e}"

    def test_constants_defined(self):
        assert DWMSBT_MAINWINDOW == 2
        assert DWMSBT_TRANSIENTWINDOW == 3
        assert DWMSBT_TABBEDWINDOW == 4
