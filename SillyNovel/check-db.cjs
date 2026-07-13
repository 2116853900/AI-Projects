const Database = require('better-sqlite3')
const db = new Database('C:\\Users\\heor\\AppData\\Roaming\\sillynovel\\database.db', { readonly: true })

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()
const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()
const views = db.prepare("SELECT name FROM sqlite_master WHERE type='view' ORDER BY name").all()

console.log('Tables (' + tables.length + '):', tables.map(t => t.name).join(', '))
console.log('Indexes (' + indexes.length + '):', indexes.map(i => i.name).join(', '))
console.log('Views (' + views.length + '):', views.map(v => v.name).join(', '))

// 验证 worldbook_entries 表的 keywords 字段名
const wbSchema = db.prepare("SELECT sql FROM sqlite_master WHERE name='worldbook_entries'").get()
console.log('\nworldbook_entries schema contains keywords:', wbSchema.sql.includes('keywords'))

// 验证 _migrations 表
const migrations = db.prepare("SELECT * FROM _migrations").all()
console.log('_migrations records:', JSON.stringify(migrations))

db.close()
