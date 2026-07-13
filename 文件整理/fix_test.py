import os

base = r'C:\Users\heor\Documents\AI项目\解压软件\SmartExtractor'
test_path = os.path.join(base, 'tests', 'test_models.py')

with open(test_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Fix: change (top_left.row(), bottom_right.row()) to (top_left.column(), bottom_right.column())
old = "(top_left.row(), bottom_right.row())"
new = "(top_left.column(), bottom_right.column())"
content = content.replace(old, new)

with open(test_path, 'w', encoding='utf-8') as f:
    f.write(content)
print('Fixed test_models.py')
'OK'