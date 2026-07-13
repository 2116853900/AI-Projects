// inspect-db.cjs — 检查现有 SQLite 数据库状态
const Database = require('better-sqlite3')
const path = require('path')

// 优先使用 release 目录中的 better-sqlite3
const dbPath = 'C:/Users/heor/AppData/Roaming/SillyNovel/database.db'
console.log('打开数据库:', dbPath)

let db
try {
  db = new Database(dbPath, { readonly: true, fileMustExist: true })
} catch (e) {
  console.error('打开数据库失败:', e.message)
  process.exit(1)
}

console.log('\n=== 所有表 ===')
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()
tables.forEach(t => console.log('  -', t.name))

console.log('\n=== 所有视图 ===')
const views = db.prepare("SELECT name FROM sqlite_master WHERE type='view' ORDER BY name").all()
views.forEach(v => console.log('  -', v.name))

console.log('\n=== 迁移记录 ===')
try {
  const migrations = db.prepare('SELECT * FROM _migrations ORDER BY id').all()
  migrations.forEach(m => console.log('  -', JSON.stringify(m)))
} catch (e) {
  console.log('  (无 _migrations 表或查询失败:', e.message, ')')
}

console.log('\n=== characters 表 schema ===')
const charSchema = db.prepare("SELECT sql FROM sqlite_master WHERE name='characters'").get()
console.log(charSchema ? charSchema.sql : '  (characters 表不存在)')

console.log('\n=== characters_new 表 schema (若存在) ===')
const charNewSchema = db.prepare("SELECT sql FROM sqlite_master WHERE name='characters_new'").get()
console.log(charNewSchema ? charNewSchema.sql : '  (characters_new 表不存在)')

console.log('\n=== characters 数据统计 ===')
try {
  const count = db.prepare('SELECT COUNT(*) as c FROM characters').get()
  console.log('  行数:', count.c)
  const roles = db.prepare("SELECT role, COUNT(*) as c FROM characters GROUP BY role").all()
  console.log('  角色 role 分布:', roles)
} catch (e) {
  console.log('  查询失败:', e.message)
}

db.close()
