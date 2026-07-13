import os, subprocess

base = r'C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor'

# ===== test_win11_effects.py =====
test_win11 = '''# tests/test_win11_effects.py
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
        with patch.object(platform, 'version', return_value='10.0.22621.0'):
            helper = MicaWindowHelper()
            assert helper.supports_mica is True

    def test_supports_mica_false_on_old_windows(self):
        with patch.object(platform, 'version', return_value='10.0.22000.0'):
            helper = MicaWindowHelper()
            assert helper.supports_mica is False

    def test_apply_to_window_handles_invalid_hwnd(self):
        helper = MicaWindowHelper()
        mock_window = MagicMock()
        mock_window.winId.return_value = 0
        helper.apply_to_window(mock_window)

    def test_constants_defined(self):
        assert DWMSBT_MAINWINDOW == 2
        assert DWMSBT_TRANSIENTWINDOW == 3
        assert DWMSBT_TABBEDWINDOW == 4
'''

with open(os.path.join(base, 'tests', 'test_win11_effects.py'), 'w', encoding='utf-8') as f:
    f.write(test_win11)
print('test_win11_effects.py written')

# ===== test_theme_manager.py =====
test_theme = '''# tests/test_theme_manager.py
import pytest
from ui.theme_manager import ThemeManager, ThemeColors, DARK_THEME, LIGHT_THEME


class TestThemeColors:
    def test_dark_theme_has_all_fields(self):
        for field in ["bg_window", "bg_surface", "text_primary", "accent",
                      "success", "error", "warning", "border"]:
            assert hasattr(DARK_THEME, field)

    def test_light_theme_has_all_fields(self):
        for field in ["bg_window", "bg_surface", "text_primary", "accent",
                      "success", "error", "warning", "border"]:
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
        assert DARK_THEME.bg_window in qss
        assert DARK_THEME.text_primary in qss
'''

with open(os.path.join(base, 'tests', 'test_theme_manager.py'), 'w', encoding='utf-8') as f:
    f.write(test_theme)
print('test_theme_manager.py written')

# ===== test_queue_persistence.py =====
test_qp = '''# tests/test_queue_persistence.py
import os
import json
import tempfile
from core.queue_persistence import QueuePersistence


class MockQueueItem:
    def __init__(self, file_path, file_name, file_size, format_type):
        self.file_path = file_path
        self.file_name = file_name
        self.file_size = file_size
        self.format_type = format_type


class TestQueuePersistence:
    def setup_method(self):
        self.tmpdir = tempfile.mkdtemp()

    def teardown_method(self):
        import shutil
        shutil.rmtree(self.tmpdir, ignore_errors=True)

    def test_save_creates_file(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\\\test.zip", "test.zip", 1024, "ZIP")]
        persistence.save(items)
        assert os.path.exists(persistence._save_path)

    def test_save_contains_items(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\\\a.zip", "a.zip", 100, "ZIP"),
                 MockQueueItem("C:\\\\b.rar", "b.rar", 200, "RAR")]
        persistence.save(items)
        with open(persistence._save_path, 'r') as f:
            data = json.load(f)
        assert len(data["items"]) == 2
        assert data["items"][0]["file_path"] == "C:\\\\a.zip"

    def test_load_returns_file_paths(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\\\existing.zip", "existing.zip", 100, "ZIP")]
        persistence.save(items)
        paths = persistence.load()
        assert paths == ["C:\\\\existing.zip"]

    def test_load_nonexistent_returns_empty(self):
        persistence = QueuePersistence(self.tmpdir)
        paths = persistence.load()
        assert paths == []

    def test_clear_removes_file(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\\\test.zip", "test.zip", 100, "ZIP")]
        persistence.save(items)
        persistence.clear()
        assert not os.path.exists(persistence._save_path)
'''

with open(os.path.join(base, 'tests', 'test_queue_persistence.py'), 'w', encoding='utf-8') as f:
    f.write(test_qp)
print('test_queue_persistence.py written')

# Now run all new tests
print('\\n=== Running all new tests ===')
result = subprocess.run(
    ['python', '-m', 'pytest',
     'tests/test_models.py', 'tests/test_delegates.py',
     'tests/test_win11_effects.py', 'tests/test_theme_manager.py',
     'tests/test_queue_persistence.py',
     '-v', '--tb=short'],
    cwd=base, capture_output=True, text=True, timeout=60
)
print(result.stdout)
if result.stderr:
    print("STDERR:", result.stderr[-500:])