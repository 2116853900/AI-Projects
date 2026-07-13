/**
 * H-05 / H-10 数据库完整性与迁移兼容性验证
 *
 * 通过 better-sqlite3 以只读模式直接打开 SillyNovel 的 SQLite 数据库文件,
 * 执行 PRAGMA integrity_check 与 _migrations 表查询。
 *
 * 注意:
 *  - 生产环境 window.silly.db.query IPC 受 NODE_ENV === 'development' 守卫,
 *    渲染进程无法直接执行 SQL,故改用主进程外直接读文件方式。
 *  - better-sqlite3 已 npm rebuild 对齐当前 Node.js 版本。
 *  - 实际数据库路径为 <userData>/database.db (由 main.ts 中
 *    path.join(app.getPath('userData'), 'database.db') 决定),
 *    即 %APPDATA%\SillyNovel\database.db (任务描述中的 sillynovel.db 为笔误)。
 *
 * 用法: node scripts/check_db_integrity.cjs
 */
const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')

const DB_PATH = path.join(process.env.APPDATA || '', 'SillyNovel', 'database.db')

function main() {
  console.log('=== H-05/H-10 数据库完整性 & 迁移兼容性检查 ===')
  console.log('DB path:', DB_PATH)

  if (!fs.existsSync(DB_PATH)) {
    const result = {
      H05: { pass: false, evidence: `数据库文件不存在: ${DB_PATH}` },
      H10: { pass: false, evidence: `数据库文件不存在: ${DB_PATH}` },
      tables: [],
      migrations: [],
      integrity: [],
    }
    console.log(JSON.stringify(result, null, 2))
    process.exit(1)
  }

  const stat = fs.statSync(DB_PATH)
  console.log(`文件大小: ${(stat.size / 1024).toFixed(1)} KB`)

  // 以只读模式打开,避免污染运行中应用的数据库
  const db = new Database(DB_PATH, { readonly: true, fileMustExist: true })

  try {
    // H-05: PRAGMA integrity_check
    // 返回 [{ integrity_check: 'ok' }] 或多行错误描述
    const integrity = db.pragma('integrity_check')
    console.log('\nintegrity_check:', JSON.stringify(integrity))

    const integrityOk =
      Array.isArray(integrity) &&
      integrity.length === 1 &&
      integrity[0]?.integrity_check === 'ok'

    // H-10: _migrations 表存在且有 >=5 条记录
    // 表结构见 electron-main/db/MigrationService.ts: (id TEXT PRIMARY KEY, executed_at INTEGER)
    let migrations = []
    let migrationsTableExists = true
    try {
      migrations = db.prepare('SELECT id, executed_at FROM _migrations ORDER BY id').all()
      console.log('\n_migrations (' + migrations.length + '):', JSON.stringify(migrations))
    } catch (e) {
      migrationsTableExists = false
      console.log('\n_migrations 表查询失败:', e.message)
    }

    // 额外:列出所有表
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
    console.log('\ntables (' + tables.length + '):', tables.map((t) => t.name).join(', '))

    // 额外:验证 projects 表的索引/触发器(供参考)
    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
    console.log('indexes (' + indexes.length + '):', indexes.map((i) => i.name).join(', '))

    const result = {
      H05: {
        pass: integrityOk,
        evidence:
          'PRAGMA integrity_check = ' +
          JSON.stringify(integrity) +
          (integrityOk ? ' (ok)' : ' (NOT ok)'),
      },
      H10: {
        pass: migrationsTableExists && migrations.length >= 5,
        evidence: migrationsTableExists
          ? `_migrations 表存在,共 ${migrations.length} 条记录: ${migrations.map((m) => m.id).join(', ')}`
          : '_migrations 表不存在',
      },
      tables: tables.map((t) => t.name),
      migrations: migrations.map((m) => m.id),
      integrity: integrity,
    }

    console.log('\n=== 结果 JSON ===')
    console.log(JSON.stringify(result, null, 2))
  } finally {
    db.close()
  }
}

main()
