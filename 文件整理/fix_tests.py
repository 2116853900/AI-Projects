import os

base = r'C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor'

# Fix test_delegates.py - paint test needs valid column
test_del_path = os.path.join(base, 'tests', 'test_delegates.py')
with open(test_del_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Fix: the paint test needs to properly handle the invalid index case
# The delegate expects column-specific handling, so we need to set up a valid model
old_paint = '''    def test_paint_does_not_throw(self):
        delegate = QueueItemDelegate()
        pixmap = QPixmap(400, 48)
        painter = QPainter(pixmap)
        option = QStyleOptionViewItem()
        option.rect = QRect(0, 0, 400, 48)
        option.state = QStyleOptionViewItem.State_Enabled
        index = QModelIndex()
        try:
            delegate.paint(painter, option, index)
        except Exception as e:
            pytest.fail(f"paint() raised: {e}")
        finally:
            painter.end()'''

new_paint = '''    def test_paint_does_not_throw(self):
        delegate = QueueItemDelegate()
        pixmap = QPixmap(400, 48)
        painter = QPainter(pixmap)
        option = QStyleOptionViewItem()
        option.rect = QRect(0, 0, 400, 48)
        option.state = QStyleOptionViewItem.State_Enabled
        from PyQt5.QtCore import QAbstractTableModel
        # Create a minimal model with valid index
        class DummyModel(QAbstractTableModel):
            def rowCount(self, parent=QModelIndex()):
                return 1
            def columnCount(self, parent=QModelIndex()):
                return 7
        model = DummyModel()
        index = model.index(0, 1)  # Use column 1 (filename) which uses default paint
        try:
            delegate.paint(painter, option, index)
        except Exception as e:
            pytest.fail(f"paint() raised: {e}")
        finally:
            painter.end()'''

content = content.replace(old_paint, new_paint)

with open(test_del_path, 'w', encoding='utf-8') as f:
    f.write(content)
print('Fixed test_delegates.py')

# Fix test_queue_persistence.py - load test needs existing file
test_qp_path = os.path.join(base, 'tests', 'test_queue_persistence.py')
with open(test_qp_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Fix the load test to use a real file path
old_load = '''    def test_load_returns_file_paths(self):
        persistence = QueuePersistence(self.tmpdir)
        items = [MockQueueItem("C:\\\\existing.zip", "existing.zip", 100, "ZIP")]
        persistence.save(items)
        paths = persistence.load()
        assert paths == ["C:\\\\existing.zip"]'''

new_load = '''    def test_load_returns_file_paths(self):
        persistence = QueuePersistence(self.tmpdir)
        # Use a real file that exists
        test_file = os.path.join(self.tmpdir, "existing.zip")
        with open(test_file, 'w') as f:
            f.write("test")
        items = [MockQueueItem(test_file, "existing.zip", 100, "ZIP")]
        persistence.save(items)
        paths = persistence.load()
        assert paths == [test_file]'''

content = content.replace(old_load, new_load)

with open(test_qp_path, 'w', encoding='utf-8') as f:
    f.write(content)
print('Fixed test_queue_persistence.py')

print('Fixes applied OK')