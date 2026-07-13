import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'node:url'
import { logger } from '../services/Logger'
import type { DatabaseService } from '../services/DatabaseService'

class MigrationService {
  constructor(private db: DatabaseService) {}

  runMigrations(): void {
    // 创建 _migrations 表
    this.db.execute(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id TEXT PRIMARY KEY,
        executed_at INTEGER NOT NULL
      )
    `)

    // 获取已执行的迁移
    const executed = this.db.query<{ id: string }>('SELECT id FROM _migrations')
    const executedIds = new Set(executed.map(e => e.id))

    // 获取迁移文件
    const migrationsDir = this.getMigrationsDir()
    if (!fs.existsSync(migrationsDir)) {
      logger.warn('migration', `Migrations directory not found: ${migrationsDir}`)
      return
    }

    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort()

    for (const file of files) {
      const id = file.replace('.sql', '')
      if (executedIds.has(id)) {
        logger.debug('migration', `Migration already executed: ${id}`)
        continue
      }

      const filePath = path.join(migrationsDir, file)
      const sql = fs.readFileSync(filePath, 'utf-8')

      try {
        this.db.transaction(() => {
          // 使用 exec() 执行多语句 SQL(迁移脚本含多个 CREATE TABLE/INDEX/VIEW)
          this.db.exec(sql)
          this.db.execute('INSERT INTO _migrations (id, executed_at) VALUES (?, ?)', [id, Date.now()])
        })
        logger.info('migration', `Executed migration: ${id}`)
      } catch (err) {
        logger.error('migration', `Failed to execute migration ${id}: ${(err as Error).message}`, (err as Error).stack)
        throw err
      }
    }
  }

  private getMigrationsDir(): string {
    // ESM 兼容:使用 import.meta.url 推导当前文件所在目录
    // vite-plugin-electron 将所有主进程代码打包进 dist-electron/main.js
    const currentDir = path.dirname(fileURLToPath(import.meta.url))

    // 优先检查打包后的 migrations 目录(生产环境:dist-electron/db/migrations)
    const bundledDir1 = path.join(currentDir, 'db', 'migrations')
    if (fs.existsSync(bundledDir1)) {
      return bundledDir1
    }
    // 备选:dist-electron/migrations
    const bundledDir2 = path.join(currentDir, 'migrations')
    if (fs.existsSync(bundledDir2)) {
      return bundledDir2
    }
    // 开发环境回退:从 dist-electron 上溯 1 级到项目根,再进入 electron-main/db/migrations
    const projectRoot = path.resolve(currentDir, '..')
    const sourceDir = path.join(projectRoot, 'electron-main', 'db', 'migrations')
    return sourceDir
  }
}

export { MigrationService }
