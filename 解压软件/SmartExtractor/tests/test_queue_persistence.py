# tests/test_queue_persistence.py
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
        items = [MockQueueItem("C:\\test.zip", "test.zip", 1024, "ZIP")]
        persistence.save(items)
        assert os.path.exists(persistence._save_path)

    def test_save_contains_items(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\a.zip", "a.zip", 100, "ZIP"),
                 MockQueueItem("C:\\b.rar", "b.rar", 200, "RAR")]
        persistence.save(items)
        with open(persistence._save_path, 'r') as f:
            data = json.load(f)
        assert len(data["items"]) == 2
        assert data["items"][0]["file_path"] == "C:\\a.zip"

    def test_load_returns_file_paths(self):
        persistence = QueuePersistence(self.tmpdir)
        # Use a real file that exists
        test_file = os.path.join(self.tmpdir, "existing.zip")
        with open(test_file, 'w') as f:
            f.write("test")
        items = [MockQueueItem(test_file, "existing.zip", 100, "ZIP")]
        persistence.save(items)
        paths = persistence.load()
        assert paths == [test_file]

    def test_load_nonexistent_returns_empty(self):
        persistence = QueuePersistence(self.tmpdir)
        paths = persistence.load()
        assert paths == []

    def test_clear_removes_file(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\test.zip", "test.zip", 100, "ZIP")]
        persistence.save(items)
        persistence.clear()
        assert not os.path.exists(persistence._save_path)
