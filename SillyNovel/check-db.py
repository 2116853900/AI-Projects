import sqlite3

conn = sqlite3.connect(r'C:\Users\heor\AppData\Roaming\sillynovel\database.db')
cur = conn.cursor()

cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
tables = [r[0] for r in cur.fetchall()]

cur.execute("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name")
indexes = [r[0] for r in cur.fetchall()]

cur.execute("SELECT name FROM sqlite_master WHERE type='view' ORDER BY name")
views = [r[0] for r in cur.fetchall()]

print(f'Tables ({len(tables)}):', ', '.join(tables))
print(f'Indexes ({len(indexes)}):', ', '.join(indexes))
print(f'Views ({len(views)}):', ', '.join(views))

# worldbook_entries keywords 字段验证
cur.execute("SELECT sql FROM sqlite_master WHERE name='worldbook_entries'")
row = cur.fetchone()
if row:
    print('\nworldbook_entries has keywords field:', 'keywords' in row[0])
else:
    print('\nworldbook_entries table NOT FOUND')

# _migrations 记录
cur.execute('SELECT * FROM _migrations')
print('_migrations records:', cur.fetchall())

conn.close()
