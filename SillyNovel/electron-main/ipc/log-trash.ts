// electron-main/ipc/log-trash.ts
// Task 7: log:* / app:* / trash:* / export:* 频道 —— 日志/应用信息/回收站/错误报告导出
// ============================================================

import { ipcMain, dialog, app } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import JSZip from 'jszip'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { getConfigStore } from '../services/ConfigStore'
import { withErrorHandler } from '../ipc-utils'
import { diskFullError } from './helpers'
import type { IpcContext } from './types'

// ============================================================
// 数据脱敏处理(Task E2)
// ============================================================
// 递归遍历数据,替换敏感字段和敏感信息:
//   1. 字段名包含 key/secret/password/token(不区分大小写) → 值替换为 '***REDACTED***'
//   2. 字符串中的邮箱 → '***REDACTED***'
//   3. 字符串中的中国大陆手机号(1[3-9]\d{9}) → '***REDACTED***'
//
// 注意:仅对字符串值做正则替换,数字/布尔等原始类型保留原值。
//      null/undefined 保留原值,避免破坏数据结构。
// ============================================================

// 敏感字段名正则(匹配 key/secret/password/token,不区分大小写)
const SENSITIVE_KEY_REGEX = /(key|secret|password|token)/i
// 邮箱正则
const EMAIL_REGEX = /[\w.+-]+@[\w-]+\.[\w.-]+/g
// 中国大陆手机号正则(1 开头,第二位 3-9,共 11 位)
const PHONE_REGEX = /1[3-9]\d{9}/g

function desensitizeData(data: any, seen: WeakSet<object> = new WeakSet()): any {
  if (data === null || data === undefined) {
    return data
  }
  if (Array.isArray(data)) {
    // B-12: 检测循环引用,避免无限递归
    if (seen.has(data)) return '[Circular]'
    seen.add(data)
    const result = data.map(item => desensitizeData(item, seen))
    seen.delete(data)
    return result
  }
  if (typeof data === 'object') {
    // B-12: 检测循环引用,避免无限递归
    if (seen.has(data)) return '[Circular]'
    seen.add(data)
    const result: Record<string, any> = {}
    for (const key of Object.keys(data)) {
      // 字段名匹配敏感词 → 值替换为 '***REDACTED***'(但保留原值的类型信息)
      if (SENSITIVE_KEY_REGEX.test(key)) {
        const val = data[key]
        if (val !== null && val !== undefined && val !== '') {
          result[key] = '***REDACTED***'
        } else {
          result[key] = val
        }
      } else {
        result[key] = desensitizeData(data[key], seen)
      }
    }
    seen.delete(data)
    return result
  }
  if (typeof data === 'string') {
    // 替换字符串中的邮箱和手机号
    return data
      .replace(EMAIL_REGEX, '***REDACTED***')
      .replace(PHONE_REGEX, '***REDACTED***')
  }
  // 数字、布尔等其他类型原样返回
  return data
}

/**
 * 注册 log:* / app:* / trash:* / export:* 频道的 IPC handler。
 */
export function registerLogTrashIpcHandlers(ctx: IpcContext): void {
  const { mainWindow } = ctx

  // ============================================================
  // 错误报告导出(Task 3 + Task E2)
  // ============================================================

  // export:error-report — 打包日志 + DB 快照为 ZIP 文件(脱敏后让用户选择保存路径)
  // §2.4 日志铁律:错误报告导出为 ZIP,含最近 7 天日志 + 数据库快照(脱敏)+ 系统信息
  // Task E2:增加 DB 快照导出,脱敏 API Key 和敏感信息
  // B6 修复:接受可选 options.filePath 参数,传入时跳过保存对话框(用于自动化测试环境)
  ipcMain.handle('export:error-report', withErrorHandler(async (_event, options?: { filePath?: string }) => {
    logger.info('ipc', `export:error-report options=${JSON.stringify(options || {})}`)
    try {
      // 1. 收集最近 7 天日志(读取文件内容,单个文件截断到 256KB 避免过大)
      const logDir = path.join(app.getPath('userData'), 'logs')
      const logs: Record<string, string> = {}
      if (fs.existsSync(logDir)) {
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
        const files = fs.readdirSync(logDir).sort()
        for (const file of files) {
          const filePath = path.join(logDir, file)
          const stat = fs.statSync(filePath)
          if (stat.isFile() && stat.mtimeMs >= sevenDaysAgo) {
            // 单个日志文件截断到 256KB,避免 ZIP 过大
            const MAX_LOG_SIZE = 256 * 1024
            const content = fs.readFileSync(filePath, 'utf-8')
            logs[file] = content.length > MAX_LOG_SIZE
              ? content.slice(-MAX_LOG_SIZE) + '\n... (已截断,仅保留最后 256KB)'
              : content
          }
        }
      }

      // 2. 导出 DB 快照:查询所有用户表数据
      const dbSnapshot: Record<string, any[]> = {}
      try {
        const db = getDatabaseService()
        // 查询所有用户表(sqlite_master 中 type='table',排除 sqlite_ 前缀的内部表)
        const tableRows = db.query<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
        )
        for (const { name } of tableRows) {
          try {
            const rows = db.query<any>(`SELECT * FROM "${name}"`)
            dbSnapshot[name] = rows
          } catch (tableErr) {
            logger.warn('ipc', `export:error-report 读取表 ${name} 失败: ${(tableErr as Error).message}`)
            dbSnapshot[name] = []
          }
        }
      } catch (dbErr) {
        logger.warn('ipc', `export:error-report DB 快照导出失败: ${(dbErr as Error).message}`)
      }

      // 3. 读取配置(脱敏 apiKey)
      let configSnapshot: any = null
      try {
        const apiConfig = getConfigStore().get('apiConfig', {
          endpoint: '', model: '', apiKey: '', maxConcurrency: 3, timeout: 30000, provider: 'openai',
        })
        // 脱敏 apiKey
        configSnapshot = {
          ...apiConfig,
          apiKey: apiConfig.apiKey ? '***REDACTED***' : '',
        }
      } catch (cfgErr) {
        logger.warn('ipc', `export:error-report 配置读取失败: ${(cfgErr as Error).message}`)
      }

      // 4. 脱敏处理:递归遍历 DB 快照,替换敏感字段和敏感信息
      const desensitizedSnapshot = desensitizeData(dbSnapshot)

      // 5. 收集系统信息(§2.4 要求含 OS / Electron 版本 / 应用版本)
      const systemInfo = {
        platform: process.platform,
        arch: process.arch,
        nodeVersion: process.versions.node,
        electronVersion: process.versions.electron,
        appVersion: app.getVersion(),
        chromeVersion: process.versions.chrome,
      }

      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const timestamp =
        `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
        `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`

      // 6. 弹出保存对话框,让用户选择保存路径(改为 ZIP 过滤器)
      // B6 修复:若调用方传入 options.filePath,则跳过对话框直接使用该路径(自动化测试场景)
      const defaultFilename = `sillynovel-error-report-${timestamp}.zip`
      let targetFilePath: string | null = null
      if (options?.filePath) {
        targetFilePath = options.filePath
        logger.info('ipc', `export:error-report 使用调用方传入的 filePath=${targetFilePath},跳过对话框`)
      } else {
        if (!mainWindow || mainWindow.isDestroyed()) {
          return { success: false, error: '窗口未就绪,无法打开保存对话框', code: 'WINDOW_UNAVAILABLE' }
        }
        const saveResult = await dialog.showSaveDialog(mainWindow, {
          title: '导出错误报告',
          defaultPath: defaultFilename,
          filters: [{ name: 'ZIP 文件', extensions: ['zip'] }],
        })
        if (saveResult.canceled || !saveResult.filePath) {
          logger.info('ipc', 'export:error-report 用户取消保存')
          return { success: false, error: '用户取消保存', code: 'USER_CANCELLED' }
        }
        targetFilePath = saveResult.filePath
      }

      // 7. 打包为 ZIP 文件(§2.4 规范)
      // 结构:
      //   sillynovel-error-report-XXX.zip
      //   ├─ system-info.json        (OS / Electron / 应用版本)
      //   ├─ config.json             (脱敏后的配置)
      //   ├─ database.json           (脱敏后的 DB 快照)
      //   └─ logs/                   (最近 7 天日志,每文件单独存放)
      const zip = new JSZip()
      zip.file('system-info.json', JSON.stringify(systemInfo, null, 2))
      zip.file('config.json', JSON.stringify(configSnapshot, null, 2))
      zip.file('database.json', JSON.stringify(desensitizedSnapshot, null, 2))
      const logsFolder = zip.folder('logs')
      if (logsFolder) {
        for (const [filename, content] of Object.entries(logs)) {
          logsFolder.file(filename, content)
        }
      }

      const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      })
      fs.writeFileSync(targetFilePath, zipBuffer)

      logger.info(
        'ipc',
        `export:error-report 成功,保存到 ${targetFilePath}(ZIP 含日志 ${Object.keys(logs).length} 个,表 ${Object.keys(desensitizedSnapshot).length} 个,系统信息齐全)`
      )
      return { success: true, filePath: targetFilePath }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `export:error-report 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc, code: 'DISK_FULL' }
      return { success: false, error: `导出错误报告失败: ${msg}`, code: 'EXPORT_ERROR_REPORT_FAILED' }
    }
  }, '导出错误报告失败'))

  // ------------------------------------------------------------
  // Task D7: log:write 和 app:get-user-data-path IPC
  // ------------------------------------------------------------

  // log:write — 前端写入日志(根据 level 调用对应的 logger 方法)
  ipcMain.handle('log:write', withErrorHandler(async (_event, data: {
    level: 'info' | 'debug' | 'warn' | 'error'
    module: string
    message: string
    stack?: string
  }) => {
    logger.debug('ipc', `log:write level=${data?.level}, module=${data?.module}`)
    try {
      if (!data?.message || !data?.module) {
        return { success: false, error: '日志数据不完整,缺少 module 或 message' }
      }
      switch (data.level) {
        case 'info':
          logger.info(data.module, data.message)
          break
        case 'debug':
          logger.debug(data.module, data.message)
          break
        case 'warn':
          logger.warn(data.module, data.message)
          break
        case 'error':
          logger.error(data.module, data.message, data.stack)
          break
        default:
          logger.info(data.module, data.message)
      }
      return { success: true }
    } catch (err) {
      // 日志写入失败不应抛出,仅记录到控制台
      console.error('[log:write] 失败:', (err as Error).message)
      return { success: false, error: `写入日志失败: ${(err as Error).message}` }
    }
  }, '写入日志失败'))

  // 注:app:get-user-data-path 已在 dialog-window.ts 中注册,此处不再重复

  // ============================================================
  // 回收站(Task 3 SubTask 3.5-3.6: S-04 软删除配套回收站)
  // ============================================================

  // trash:list — 按类型查询已软删除的实体
  // type: 'character' | 'worldbook' | 'style' | 'chapter' | 'project'
  // P2 修复:新增可选 projectId 参数,过滤到当前项目(projects 类型忽略此参数)
  ipcMain.handle('trash:list', withErrorHandler(async (_event, type: string, projectId?: string) => {
    logger.debug('ipc', `trash:list type=${type} projectId=${projectId || 'all'}`)
    try {
      const db = getDatabaseService()
      let rows: any[]
      switch (type) {
        case 'character':
          rows = projectId
            ? db.query<any>('SELECT id, name, role, deleted_at FROM characters WHERE is_deleted = 1 AND project_id = ? ORDER BY deleted_at DESC', [projectId])
            : db.query<any>('SELECT id, name, role, deleted_at FROM characters WHERE is_deleted = 1 ORDER BY deleted_at DESC')
          break
        case 'worldbook':
          rows = projectId
            ? db.query<any>('SELECT id, title, deleted_at FROM worldbook_entries WHERE is_deleted = 1 AND project_id = ? ORDER BY deleted_at DESC', [projectId])
            : db.query<any>('SELECT id, title, deleted_at FROM worldbook_entries WHERE is_deleted = 1 ORDER BY deleted_at DESC')
          break
        case 'style':
          rows = projectId
            ? db.query<any>('SELECT id, name, deleted_at FROM style_roles WHERE is_deleted = 1 AND project_id = ? ORDER BY deleted_at DESC', [projectId])
            : db.query<any>('SELECT id, name, deleted_at FROM style_roles WHERE is_deleted = 1 ORDER BY deleted_at DESC')
          break
        case 'chapter':
          // chapters 无 project_id 列,通过 JOIN volumes 过滤
          rows = projectId
            ? db.query<any>(
                `SELECT c.id, c.title, c.deleted_at FROM chapters c
                 JOIN volumes v ON c.volume_id = v.id
                 WHERE c.is_deleted = 1 AND v.project_id = ? ORDER BY c.deleted_at DESC`,
                [projectId]
              )
            : db.query<any>('SELECT id, title, deleted_at FROM chapters WHERE is_deleted = 1 ORDER BY deleted_at DESC')
          break
        case 'project':
          rows = db.query<any>('SELECT id, name, deleted_at FROM projects WHERE is_deleted = 1 ORDER BY deleted_at DESC')
          break
        default:
          return { success: false, error: `无效的回收站类型: ${type}` }
      }
      logger.info('ipc', `trash:list type=${type} 返回 ${rows.length} 条`)
      return { success: true, items: rows }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `trash:list 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `查询回收站失败: ${msg}` }
    }
  }, '查询回收站失败'))

  // trash:restore — 按 ID 恢复已软删除的实体
  // type: 'character' | 'worldbook' | 'style' | 'chapter' | 'project'
  // 角色恢复时同时恢复关联的 char-wb-* 世界书条目
  ipcMain.handle('trash:restore', withErrorHandler(async (_event, data: { type: string; id: string }) => {
    logger.debug('ipc', `trash:restore type=${data?.type}, id=${data?.id}`)
    try {
      if (!data?.type || !data?.id) {
        return { success: false, error: '缺少 type 或 id 参数', code: 'INVALID_PARAMS' }
      }
      const db = getDatabaseService()
      const tableMap: Record<string, string> = {
        character: 'characters',
        worldbook: 'worldbook_entries',
        style: 'style_roles',
        chapter: 'chapters',
        project: 'projects',
      }
      const table = tableMap[data.type]
      if (!table) {
        return { success: false, error: `无效的回收站类型: ${data.type}`, code: 'INVALID_TYPE' }
      }

      db.transaction(() => {
        db.execute(`UPDATE ${table} SET is_deleted = 0, deleted_at = NULL WHERE id = ?`, [data.id])
        // 角色恢复时,同时恢复该角色自动生成的关联世界书条目(char-wb-* 概览 + char-wb-*-field 字段级)
        if (data.type === 'character') {
          db.execute(
            'UPDATE worldbook_entries SET is_deleted = 0, deleted_at = NULL WHERE id = ? OR id LIKE ?',
            [`char-wb-${data.id}`, `char-wb-${data.id}-%`]
          )
        }
        // 项目恢复时,反向级联恢复所有子表
        if (data.type === 'project') {
          db.execute(
            'UPDATE characters SET is_deleted = 0, deleted_at = NULL WHERE project_id = ? AND is_deleted = 1',
            [data.id]
          )
          db.execute(
            'UPDATE worldbook_entries SET is_deleted = 0, deleted_at = NULL WHERE project_id = ? AND is_deleted = 1',
            [data.id]
          )
          db.execute(
            'UPDATE style_roles SET is_deleted = 0, deleted_at = NULL WHERE project_id = ? AND is_deleted = 1',
            [data.id]
          )
          db.execute(
            `UPDATE chapters SET is_deleted = 0, deleted_at = NULL WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?) AND is_deleted = 1`,
            [data.id]
          )
          // 恢复角色深度数据(migration 014 添加的软删除列):字段组、角色关系
          db.execute(
            `UPDATE character_fields SET is_deleted = 0, deleted_at = NULL WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?) AND is_deleted = 1`,
            [data.id]
          )
          db.execute(
            `UPDATE character_relations SET is_deleted = 0, deleted_at = NULL WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?) AND is_deleted = 1`,
            [data.id]
          )
          // 恢复 P2 关系网络(worldbook_relations)
          db.execute(
            `UPDATE worldbook_relations SET is_deleted = 0, deleted_at = NULL WHERE project_id = ? AND is_deleted = 1`,
            [data.id]
          )
          // 恢复 chat_messages(C-01 修复: migration 018 已添加 is_deleted 列,与 project:delete 软删除策略配套)
          db.execute(
            `UPDATE chat_messages SET is_deleted = 0, deleted_at = NULL WHERE chapter_id IN (SELECT id FROM chapters WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?)) AND is_deleted = 1`,
            [data.id]
          )
          // 恢复 volumes(migration 018 已添加 is_deleted 列)
          db.execute(
            `UPDATE volumes SET is_deleted = 0, deleted_at = NULL WHERE project_id = ? AND is_deleted = 1`,
            [data.id]
          )
          // 恢复 presets(M-03 修复: migration 013 已有 is_deleted 列)
          db.execute(
            `UPDATE presets SET is_deleted = 0, deleted_at = NULL WHERE project_id = ? AND is_deleted = 1`,
            [data.id]
          )
        }
      })

      logger.info('ipc', `trash:restore 成功 type=${data.type}, id=${data.id}`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `trash:restore 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc, code: 'DISK_FULL' }
      return { success: false, error: `恢复失败: ${msg}`, code: 'TRASH_RESTORE_FAILED' }
    }
  }, '恢复失败'))
}
