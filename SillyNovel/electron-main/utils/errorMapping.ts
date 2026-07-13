// electron-main/utils/errorMapping.ts
//
// ============================================================
// 错误映射工具(A-13)
// ============================================================
// 用途:将错误映射为面向用户的中文提示(H-01/H-02)。
//
// 注意:
//   - 本文件为纯函数,不依赖 Logger(Worker 红线:禁止导入 services)
//   - 主进程与 Worker 均可安全导入
//   - 原始错误消息由调用方通过 logger 记录完整信息,本函数仅决定返回文本
// ============================================================

/**
 * 将错误映射为面向用户的中文提示(H-01/H-02)。
 *
 * 已知错误模式(HTTP 状态码、网络错误、SQL/SQLite 错误、文件路径泄露等)
 * 映射为具体中文提示;未知模式统一返回"操作失败，请重试"。
 */
export function mapErrorToChinese(err: unknown): string {
  const raw = String((err as { message?: unknown })?.message || err)
  const text = raw.toLowerCase()

  // 401 / 认证失败
  if (text.includes('401') || text.includes('unauthor') || text.includes('invalid api key') || text.includes('authentication')) {
    return 'API 密钥无效或已过期，请检查设置'
  }
  // 403 / 禁止访问
  if (text.includes('403') || text.includes('forbidden')) {
    return 'API 访问被拒绝，请检查权限'
  }
  // 404 / 不存在
  if (text.includes('404') || text.includes('not found') || text.includes('not_found')) {
    return 'API 端点不存在，请检查配置'
  }
  // 429 / 限流
  if (text.includes('429') || text.includes('rate limit') || text.includes('rate_limit') || text.includes('too many requests')) {
    return '请求过于频繁，请稍后重试'
  }
  // 5xx / 服务器错误
  if (/\b5\d{2}\b/.test(text) || text.includes('server error') || text.includes('internal server error') || text.includes('service unavailable') || text.includes('bad gateway') || text.includes('gateway timeout')) {
    return '服务器暂时不可用，请稍后重试'
  }
  // 网络连接失败
  if (text.includes('econnrefused') || text.includes('enotfound') || text.includes('enetunreach') || text.includes('err_internet_disconnected') || text.includes('fetch failed') || text.includes('network error')) {
    return '网络连接失败，请检查网络'
  }
  // 超时
  if (text.includes('etimedout') || text.includes('timeout') || text.includes('timed out') || text.includes('aborterror')) {
    return '请求超时，请稍后重试'
  }
  // SQL / SQLite 错误
  if (text.includes('sql syntax') || text.includes('sqlite_') || text.includes('sqlite constraint') || text.includes('no such table') || text.includes('no such column') || text.includes('database is locked') || text.includes('disk i/o error')) {
    return '数据操作失败，请重试'
  }
  // 文件路径泄露(Windows 盘符路径或 Git Bash 风格 /c:/ 路径)
  if (/\b[a-z]:[\\/][^\s]/i.test(raw) || /\/c:\//i.test(raw)) {
    return '文件操作失败，请重试'
  }

  // 兜底:未知错误
  return '操作失败，请重试'
}

/**
 * 将 SQLite 错误映射为中文提示(Task 2)。
 *
 * 通过 err.message 或 err.code 匹配 SQLite 关键字,返回对应中文提示;
 * 不匹配则返回 null(由调用方回退到原始 message)。
 *
 * 注意:本函数仅覆盖常见 SQLite 错误码,不做兜底。
 */
export function mapSqliteError(err: unknown): string | null {
  const raw = String((err as { message?: unknown })?.message || err)
  const text = raw.toLowerCase()
  const code = String((err as { code?: unknown })?.code || '')

  // SQLITE_CONSTRAINT 系列(UNIQUE / FOREIGN KEY / CHECK / NOT NULL)
  if (
    code === 'SQLITE_CONSTRAINT' ||
    text.includes('unique constraint failed') ||
    text.includes('foreign key constraint failed') ||
    text.includes('check constraint failed') ||
    text.includes('not null constraint failed') ||
    text.includes('sqlite_constraint')
  ) {
    return '数据约束冲突（可能存在重复、必填字段缺失或关联数据不存在）'
  }
  // SQLITE_BUSY
  if (code === 'SQLITE_BUSY' || text.includes('sqlite_busy') || text.includes('database is locked')) {
    return '数据库繁忙，请稍后重试'
  }
  // SQLITE_LOCKED(Task 49: 补充缺失错误码)
  if (code === 'SQLITE_LOCKED' || text.includes('sqlite_locked') || text.includes('database table is locked')) {
    return '数据库表被锁定，请稍后重试'
  }
  // SQLITE_CORRUPT
  if (code === 'SQLITE_CORRUPT' || text.includes('sqlite_corrupt') || text.includes('database disk image is malformed')) {
    return '数据库文件损坏，请尝试修复或恢复备份'
  }
  // SQLITE_FULL
  if (code === 'SQLITE_FULL' || text.includes('sqlite_full') || text.includes('disk full')) {
    return '磁盘空间不足，无法写入数据'
  }
  // SQLITE_MISMATCH
  if (code === 'SQLITE_MISMATCH' || text.includes('sqlite_mismatch')) {
    return '数据类型不匹配'
  }
  // SQLITE_NOTFOUND
  if (code === 'SQLITE_NOTFOUND' || text.includes('sqlite_notfound')) {
    return '请求的数据不存在'
  }
  // SQLITE_READONLY
  if (code === 'SQLITE_READONLY' || text.includes('sqlite_readonly') || text.includes('attempt to write a readonly database')) {
    return '数据库为只读状态，无法写入'
  }
  // SQLITE_CANTOPEN
  if (code === 'SQLITE_CANTOPEN' || text.includes('sqlite_cantopen') || text.includes('unable to open database')) {
    return '无法打开数据库文件'
  }
  // SQLITE_IOERR(Task 49: 补充缺失错误码)
  if (code === 'SQLITE_IOERR' || text.includes('sqlite_ioerr') || text.includes('disk i/o error')) {
    return '数据库磁盘 I/O 错误，请检查磁盘状态'
  }
  // SQLITE_NOMEM(Task 49: 补充缺失错误码)
  if (code === 'SQLITE_NOMEM' || text.includes('sqlite_nomem') || text.includes('out of memory')) {
    return '内存不足，无法完成数据库操作'
  }
  // SQLITE_PROTOCOL(Task 49: 补充缺失错误码)
  if (code === 'SQLITE_PROTOCOL' || text.includes('sqlite_protocol')) {
    return '数据库锁协议错误，请稍后重试'
  }

  return null
}
