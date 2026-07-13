import Database from 'better-sqlite3'
import type { Statement, RunResult } from 'better-sqlite3'
import { logger } from './Logger'

/**
 * 校验 SQL 参数化查询的参数完整性(Task 47)
 *
 * 当 SQL 包含 ? 占位符但 params 为 undefined 或长度不匹配时,记录警告日志。
 * 不抛异常(保持向后兼容),仅做诊断提示。
 *
 * @param sql    SQL 语句(可能包含 ? 占位符)
 * @param params 参数数组(可选)
 */
function validateSqlParams(sql: string, params?: any[]): void {
  // 统计 SQL 中 ? 占位符数量(不处理转义/字符串内的 ?,better-sqlite3 也不处理)
  const placeholderCount = (sql.match(/\?/g) || []).length
  if (placeholderCount === 0) {
    return
  }
  const paramCount = Array.isArray(params) ? params.length : 0
  if (!params) {
    logger.warn('db', `SQL 包含 ${placeholderCount} 个占位符(?)但未传入 params: ${sql}`)
  } else if (paramCount !== placeholderCount) {
    logger.warn('db', `SQL 占位符数量(${placeholderCount})与 params 数量(${paramCount})不匹配: ${sql}`)
  }
}

/**
 * DatabaseService
 *
 * 基于 better-sqlite3 的同步 SQLite 数据库访问服务。
 * 在 main.ts 中通过 initDatabaseService(dbPath) 初始化,
 * 之后通过 getDatabaseService() 获取单例。
 */
class DatabaseService {
  private db: Database.Database
  // Task 7: 标记是否已关闭,保证 close() 多次调用不报错(向后兼容)
  private closed = false

  constructor(dbPath: string) {
    try {
      this.db = new Database(dbPath)
      this.db.pragma('journal_mode = WAL')
      this.db.pragma('busy_timeout = 5000')
      this.db.pragma('foreign_keys = ON')
      logger.info('db', `Database opened: ${dbPath}`)
    } catch (err) {
      logger.error('db', `Failed to open database: ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 执行 SELECT,返回多行。
   */
  query<T>(sql: string, params?: any[]): T[] {
    validateSqlParams(sql, params)
    try {
      const stmt = this.db.prepare(sql)
      return stmt.all(...(params || [])) as T[]
    } catch (err) {
      logger.error('db', `Query failed: ${sql} - ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 执行 SELECT,返回单行。
   */
  queryOne<T>(sql: string, params?: any[]): T | undefined {
    validateSqlParams(sql, params)
    try {
      const stmt = this.db.prepare(sql)
      return stmt.get(...(params || [])) as T | undefined
    } catch (err) {
      logger.error('db', `QueryOne failed: ${sql} - ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 执行 INSERT/UPDATE/DELETE,返回 { changes, lastInsertRowid }。
   */
  execute(sql: string, params?: any[]): RunResult {
    validateSqlParams(sql, params)
    try {
      const stmt = this.db.prepare(sql)
      return stmt.run(...(params || []))
    } catch (err) {
      logger.error('db', `Execute failed: ${sql} - ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 执行多条 SQL 语句(不返回结果),用于迁移脚本等场景。
   * better-sqlite3 的 exec() 支持分号分隔的多语句字符串。
   */
  exec(sql: string): void {
    try {
      this.db.exec(sql)
    } catch (err) {
      logger.error('db', `Exec failed: ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 使用 better-sqlite3 原生事务包裹函数(自动 BEGIN/COMMIT/ROLLBACK)。
   */
  transaction<T>(fn: () => T): T {
    try {
      return this.db.transaction(fn)()
    } catch (err) {
      logger.error('db', `Transaction failed: ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 返回预编译语句。
   */
  prepare(sql: string): Statement {
    try {
      return this.db.prepare(sql)
    } catch (err) {
      logger.error('db', `Prepare failed: ${sql} - ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 备份数据库到目标路径(供错误报告导出使用)。
   */
  async backup(dest: string): Promise<void> {
    logger.info('db', `Backing up database to: ${dest}`)
    try {
      await this.db.backup(dest)
    } catch (err) {
      logger.error('db', `Backup failed: ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  /**
   * 关闭数据库连接。
   * Task 7: 先执行 wal_checkpoint(TRUNCATE) 将 WAL 日志合并回主数据库文件,
   * 防止退出后残留 .wal/.shm 文件;通过 closed 标志保证多次调用不报错。
   */
  close(): void {
    if (this.closed) {
      return
    }
    this.closed = true
    try {
      // Task 7: 执行 WAL 检查点(TRUNCATE),将 WAL 日志合并回主数据库文件
      try {
        this.db.pragma('wal_checkpoint(TRUNCATE)')
      } catch (checkpointErr) {
        logger.warn('db', `WAL checkpoint failed: ${(checkpointErr as Error).message}`)
      }
      this.db.close()
      logger.info('db', 'Database closed (WAL checkpointed)')
    } catch (err) {
      logger.error('db', `Failed to close database: ${(err as Error).message}`)
    }
  }
}

// 单例管理
let _databaseService: DatabaseService | null = null

/**
 * 初始化 DatabaseService 单例(在 main.ts 的 app.whenReady() 中调用)。
 */
export function initDatabaseService(dbPath: string): DatabaseService {
  _databaseService = new DatabaseService(dbPath)
  return _databaseService
}

/**
 * 获取已初始化的 DatabaseService 单例。
 * 未初始化时抛出错误。
 */
export function getDatabaseService(): DatabaseService {
  if (!_databaseService) {
    throw new Error('数据库服务未初始化，请重启应用')
  }
  return _databaseService
}

export { DatabaseService }

// ============================================================
// ChatMessage.role 转换层(C4)
// convertRoleToDb / convertRoleFromDb 已提取至 ./transform/messageTransform.ts
// 此处 re-export 保持外部导入路径不变
// ============================================================
export { convertRoleToDb, convertRoleFromDb } from './transform/messageTransform'
