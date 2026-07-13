import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'

type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG'

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000 // 7 天
const MAX_TOTAL_SIZE = 50 * 1024 * 1024 // 50MB 日志总大小上限

// 磁盘空间不足标志:置位后跳过文件写入,仅输出到控制台,避免反复报错(P1-10)
let diskFull = false
// 磁盘满探测:置位后每 DISK_PROBE_INTERVAL 尝试一次探测写,成功则复位 diskFull,
// 避免用户清理磁盘空间后日志永久丢失直到重启(P1-10 后续修复)。
let lastDiskProbeTime = 0
const DISK_PROBE_INTERVAL = 5 * 60 * 1000 // 5 分钟

/**
 * 过滤日志中的敏感信息并控制长度(P1-14)。
 * - 匹配 API Key 模式 (sk-...) 替换为 ***
 * - 匹配 Bearer token 替换为 Bearer ***
 * - 超过 500 字符截断为 500 字符并追加 ...[truncated]
 * 若 message 为对象,先 JSON.stringify 再处理。
 */
function sanitize(message: unknown): string {
  let str: string
  if (typeof message === 'string') {
    str = message
  } else if (message instanceof Error) {
    str = `${message.name}: ${message.message}`
  } else if (message === null || message === undefined) {
    str = String(message)
  } else if (typeof message === 'object') {
    try {
      str = JSON.stringify(message)
    } catch {
      str = String(message)
    }
  } else {
    str = String(message)
  }

  str = str.replace(/sk-[A-Za-z0-9\-_]{8,}/g, '***')
  str = str.replace(/Bearer\s+[A-Za-z0-9\-_]{8,}/g, 'Bearer ***')
  // OMNI-H0023: 过滤 Windows 和 Unix 文件路径,避免日志泄露用户目录结构
  str = str.replace(/[A-Za-z]:\\[^\s"'<>]+/g, '[PATH]')
  str = str.replace(/\/(?:home|Users|root|var|etc|tmp|opt|usr)\/[^\s"'<>]+/g, '[PATH]')

  if (str.length > 500) {
    str = str.slice(0, 500) + '...[truncated]'
  }
  return str
}

class Logger {
  private logDir: string
  private writeCount = 0

  constructor() {
    // app.getPath('userData') 在 app 模块加载后即可使用,无需等待 ready 事件。
    // 若 app 模块不可用(如纯 Node 环境),回退到 USERPROFILE。
    let basePath: string
    try {
      basePath = app.getPath('userData')
    } catch {
      basePath = process.env.USERPROFILE || process.env.HOME || '.'
    }
    this.logDir = path.join(basePath, 'logs')
    this.ensureLogDir()
    this.cleanOldLogs()
  }

  private ensureLogDir(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true })
    }
  }

  /** 运行时切换日志输出目录 */
  updateLogDir(newDir: string): void {
    if (!newDir || typeof newDir !== 'string') {
      console.warn('[Logger] updateLogDir 收到无效路径,忽略')
      return
    }
    if (!path.isAbsolute(newDir)) {
      logger.warn('logger', `logPath 必须为绝对路径,收到: ${newDir},已忽略`)
      return
    }
    this.logDir = newDir
    this.ensureLogDir()
    this.cleanOldLogs()
    this.info('logger', `日志目录已切换为: ${newDir}`)
  }

  private cleanOldLogs(): void {
    // 1. 删除超过 7 天的日志;2. 总大小超 50MB 时按最旧优先删除
    let files: string[]
    try {
      files = fs.readdirSync(this.logDir)
    } catch {
      return
    }
    const now = Date.now()
    const remaining: { path: string; size: number; mtime: number }[] = []
    for (const file of files) {
      const filePath = path.join(this.logDir, file)
      try {
        const stat = fs.statSync(filePath)
        if (!stat.isFile()) continue
        if (now - stat.mtimeMs > RETENTION_MS) {
          fs.unlinkSync(filePath)
        } else {
          remaining.push({ path: filePath, size: stat.size, mtime: stat.mtimeMs })
        }
      } catch {
        // 单个文件清理失败不影响其他文件
      }
    }
    // 2. 总大小超 50MB 时按最旧优先删除
    remaining.sort((a, b) => a.mtime - b.mtime)
    let totalSize = remaining.reduce((sum, f) => sum + f.size, 0)
    for (const f of remaining) {
      if (totalSize <= MAX_TOTAL_SIZE) break
      try {
        fs.unlinkSync(f.path)
        totalSize -= f.size
      } catch {
        // 删除失败不影响后续清理
      }
    }
  }

  private formatTime(): string {
    const d = new Date()
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    const ss = String(d.getSeconds()).padStart(2, '0')
    const ms = String(d.getMilliseconds()).padStart(3, '0')
    return `${hh}:${mm}:${ss}.${ms}`
  }

  private getLogFilePath(): string {
    const date = new Date().toISOString().slice(0, 10)
    // 滚动检查:当前文件超 10MB 则切换到 .1.log / .2.log ...
    // counter 上限 999 防止无限递增;statSync 用 try/catch 处理 ENOENT(文件不存在时使用该路径)
    let counter = 0
    while (counter < 999) {
      const filePath = counter === 0
        ? path.join(this.logDir, `${date}.log`)
        : path.join(this.logDir, `${date}.${counter}.log`)
      try {
        const stat = fs.statSync(filePath)
        if (stat.size < MAX_FILE_SIZE) return filePath
      } catch (err) {
        // 文件不存在,使用该路径
        return filePath
      }
      counter++
    }
    // 超过上限,返回最后一个
    return path.join(this.logDir, `${date}.999.log`)
  }

  private write(level: LogLevel, module: string, message: string, stack?: string): void {
    const time = this.formatTime()
    let line = `[${time}][${level}][${module}] ${message}`
    if (stack) {
      // 9.2: 对 stack 进行敏感信息过滤;9.3: sanitize 内部已按 500 字符截断,
      // 与 message 截断风格一致(str.slice(0, 500) + '...[truncated]')。
      line += `\n${sanitize(stack)}`
    }
    line += '\n'

    // 写入文件(同步写入,避免日志丢失)
    // 磁盘空间不足时跳过文件写入,仅输出到控制台,避免反复报错(P1-10)
    // diskFull 置位后每 5 分钟探测一次,成功则复位,避免空间恢复后日志永久丢失
    if (diskFull) {
      const now = Date.now()
      if (now - lastDiskProbeTime < DISK_PROBE_INTERVAL) {
        // 未到探测间隔,跳过文件写入(仅控制台输出)
      } else {
        // 探测写入:尝试写当前行,成功说明磁盘已有空间,复位 diskFull
        lastDiskProbeTime = now
        try {
          const filePath = this.getLogFilePath()
          fs.appendFileSync(filePath, line, 'utf-8')
          diskFull = false
          console.log('[Logger] 磁盘空间已恢复,日志文件写入已恢复')
        } catch (e) {
          const err = e as NodeJS.ErrnoException
          if (err.code !== 'ENOSPC') {
            // 非 ENOSPC 错误也输出,但保持 diskFull(避免反复探测无关问题)
            console.error(`[Logger] 探测写入失败: ${(e as Error).message}`)
          }
          // 仍为磁盘满,等待下个探测间隔
        }
      }
    } else {
      try {
        const filePath = this.getLogFilePath()
        fs.appendFileSync(filePath, line, 'utf-8')
      } catch (e) {
        const err = e as NodeJS.ErrnoException
        if (err.code === 'ENOSPC') {
          // 磁盘空间不足:输出中文提示并置位,后续不再尝试写文件
          console.error('磁盘空间不足，请清理磁盘后重试')
          diskFull = true
          lastDiskProbeTime = Date.now() // 记录首次置位时间,从此时开始计算探测间隔
        } else {
          // 其他写入失败仅输出到控制台,避免日志系统自身抛出导致进程崩溃
          console.error(`[Logger] 写入日志文件失败: ${(e as Error).message}`)
        }
      }
    }

    // 节流清理:每 100 次写入检查一次旧日志
    this.writeCount++
    if (this.writeCount % 100 === 0) {
      this.cleanOldLogs()
    }

    // 开发环境控制台输出
    if (process.env.NODE_ENV === 'development') {
      switch (level) {
        case 'INFO':
          console.log(line.trim())
          break
        case 'WARN':
          console.warn(line.trim())
          break
        case 'ERROR':
          console.error(line.trim())
          break
        case 'DEBUG':
          console.debug(line.trim())
          break
      }
    }
  }

  info(module: string, message: string): void {
    this.write('INFO', module, sanitize(message))
  }

  warn(module: string, message: string): void {
    this.write('WARN', module, sanitize(message))
  }

  error(module: string, message: string, stack?: string): void {
    this.write('ERROR', module, sanitize(message), stack)
  }

  debug(module: string, message: string): void {
    this.write('DEBUG', module, sanitize(message))
  }
}

// 延迟初始化单例:首次访问任意方法/属性时才构造 Logger,
// 避免 import 时 app 未就绪导致路径回退到 HOME。
let _logger: Logger | null = null
export const logger: Logger = new Proxy({} as Logger, {
  get(_target, prop) {
    if (!_logger) {
      _logger = new Logger()
    }
    const value = _logger[prop as keyof Logger]
    // 方法需绑定到实例,确保 this 指向正确的单例
    return typeof value === 'function' ? value.bind(_logger) : value
  }
})
