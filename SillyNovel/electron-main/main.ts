import { app, BrowserWindow, ipcMain, dialog, session, globalShortcut } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import { fileURLToPath } from 'node:url'
import { logger } from './services/Logger'
import { initDatabaseService, getDatabaseService } from './services/DatabaseService'
import { initConfigStore, getConfigStore, migrateApiKeyEncryption } from './services/ConfigStore'
import { MigrationService } from './db/MigrationService'
import { Semaphore } from './services/Semaphore'
import { styleCardToRow } from './services/transform/styleTransform'
import type { IpcContext } from './ipc/types'
import type { ProjectImportMeta, StyleCard } from './types'
import { registerSettingsIpcHandlers } from './ipc/settings'
import { registerDbIpcHandlers } from './ipc/db'
import { registerDialogWindowIpcHandlers } from './ipc/dialog-window'
import { registerAiIpcHandlers } from './ipc/ai'
import { registerStyleIpcHandlers } from './ipc/style'
import { registerCreationIpcHandlers } from './ipc/creation'
import { registerDistillDeepIpcHandlers } from './ipc/distill-deep'
import { registerTheaterIpcHandlers } from './ipc/theater'
import { registerCharacterIpcHandlers } from './ipc/character'
import { registerChapterIpcHandlers } from './ipc/chapter'
import { registerShortcutIpcHandlers } from './ipc/shortcut'
import { registerProjectIpcHandlers } from './ipc/project'
import { registerWorldbookIpcHandlers } from './ipc/worldbook'
import { registerLogTrashIpcHandlers } from './ipc/log-trash'
import { initOrchestration, shutdownOrchestration } from './ipc/orchestrate'

// ESM 兼容:__dirname 在 ESM 中不可用,使用 import.meta.url 推导
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 全局异常捕获(Task 8)
// 应用不自动退出,避免数据丢失;仅记录日志并提示用户
process.on('uncaughtException', (err: Error) => {
  logger.error('main', `uncaughtException: ${err.message}`, err.stack)
  dialog.showErrorBox('应用异常', '应用遇到错误,请重启。最近的错误已记录到日志。')
})

process.on('unhandledRejection', (reason: unknown) => {
  const msg = reason instanceof Error ? reason.message : String(reason)
  const stack = reason instanceof Error ? reason.stack : undefined
  logger.error('main', `unhandledRejection: ${msg}`, stack)
  dialog.showErrorBox('应用异常', '应用遇到错误,请重启。最近的错误已记录到日志。')
})

let mainWindow: BrowserWindow | null = null

// 全局 AI 任务 AbortController 映射(用于取消流式调用)
const abortControllers = new Map<string, AbortController>()

// Task 4: 导入 meta 缓存(避免 project:import-confirm 重复读取 ZIP 解析 meta)
const importMetaCache = new Map<string, { meta: ProjectImportMeta; timer: NodeJS.Timeout }>()

/**
 * 安全发送 IPC 消息到渲染进程,避免渲染进程已销毁时抛 "Object has been destroyed" 异常
 */
function safeSend(sender: Electron.WebContents, channel: string, ...args: unknown[]): void {
  if (!sender.isDestroyed()) {
    try {
      sender.send(channel, ...args)
    } catch (err) {
      logger.warn('ipc', `safeSend '${channel}' 失败: ${(err as Error).message}`)
    }
  }
}

// 全局 Semaphore(普通场景 max=3,研发纲要 §7 阶段 1)
// 注:延迟到 app.whenReady() 内初始化,避免 Logger 在 app.isReady()=false 时创建,
// 导致日志目录回退到 USERPROFILE 而非 userData
// Task 4: 统一使用 apiService.ts 的 Semaphore 实现(acquire 返回 void,显式 release)
let aiSemaphore: Semaphore
// Task 24 (DYN-0040): 剧场模式独立 Semaphore(max=2),与 ai:call/ai:call-stream 隔离避免互相阻塞
let theaterSemaphore: Semaphore

function createWindow(): void {
  // 应用图标路径:开发环境用 public/,生产环境用 dist/
  const iconPath = process.env.NODE_ENV === 'development'
    ? path.join(__dirname, '../public/assets/app-icon-256.png')
    : path.join(__dirname, '../dist/assets/app-icon-256.png')

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    icon: iconPath,
    // 隐藏系统原生菜单栏（File/Edit/View/Window/Help），功能已收敛到设置页
    autoHideMenuBar: true,
    // 隐藏原生标题栏，由应用内 AppRail 提供窗口控制
    titleBarStyle: 'hidden',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      // Task 13.1: 显式启用 sandbox,与 contextIsolation:true 协同强化渲染进程隔离
      sandbox: true,
      // P1-13: 生产环境禁用 DevTools,仅开发环境或显式 CDP 调试时启用
      devTools: !app.isPackaged,
      preload: path.join(__dirname, 'preload', 'preload.cjs'),
    },
  })
  // 兜底：确保菜单栏不可见（autoHideMenuBar 在某些 Windows 版本仍可通过 Alt 唤出）
  mainWindow.setMenuBarVisibility(false)

  // 开发环境加载 dev server,生产环境加载打包文件
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173')
    // 开发环境打开 DevTools
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
    // CDP 调试支持：当通过 --remote-debugging-port 启动时，打开 DevTools 以暴露页面到 CDP
    // P1-13: 生产环境仅在显式 CDP 调试参数下才打开 DevTools(devTools 已在 webPreferences 中按 isPackaged 关闭,
    //   此处通过 --remote-debugging-port 显式重新打开,供自动化测试使用)
    if (process.argv.some(arg => arg.startsWith('--remote-debugging-port'))) {
      mainWindow.webContents.openDevTools({ mode: 'detach' })
    }
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // S-02: 主进程 close 事件拦截
  // 关闭前询问渲染进程是否有未保存数据(脏数据检查),
  // 根据渲染进程回复决定:直接关闭('close') / 取消关闭('cancel')。
  // 注:保存逻辑由渲染进程在 onCheckDirty 回调内完成(autoSave)后直接返回 'close',
  // 主进程不再走 'save' 分支,避免等待 window:save-done 造成死锁。
  // 使用 closingGuard 防止用户重复点击关闭时叠加多个待回复请求。
  let closingGuard = false
  mainWindow.on('close', (event) => {
    if (closingGuard) {
      // 已在等待渲染进程回复,阻止重复触发
      event.preventDefault()
      return
    }
    closingGuard = true
    event.preventDefault()

    const win = mainWindow
    const contents = win?.webContents
    if (!win || !contents || contents.isDestroyed()) {
      closingGuard = false
      return
    }

    // 通知渲染进程检查脏数据,等待 'window:check-dirty-reply' 回复
    safeSend(contents, 'window:check-dirty')
    // S-02 修复:增加 10000ms 超时,防止渲染进程未回复造成窗口永久死锁
    // 超时后移除监听、重置 guard、强制销毁窗口
    const dirtyReplyTimeout = setTimeout(() => {
      ipcMain.removeListener('window:check-dirty-reply', dirtyReplyListener)
      logger.warn('main', 'window:check-dirty-reply 超时(10s),强制关闭窗口')
      closingGuard = false
      win.destroy()
    }, 10000)
    const dirtyReplyListener = (_evt: Electron.IpcMainEvent, result: 'close' | 'save' | 'cancel') => {
      clearTimeout(dirtyReplyTimeout)
      if (result === 'close') {
        closingGuard = false
        win.destroy()
      } else {
        // 'cancel' 或其他值:取消关闭,窗口保持打开(已 preventDefault)
        // 注:'save' 分支已移除 —— 渲染进程在 onCheckDirty 回调内完成 autoSave 后
        // 直接返回 'close',主进程不再通过 window:save-before-close 等待 window:save-done
        closingGuard = false
      }
    }
    ipcMain.once('window:check-dirty-reply', dirtyReplyListener)
  })
}

// 更新 AI 任务状态
function updateAiTaskStatus(taskId: string, status: 'completed' | 'failed' | 'cancelled', result?: string, error?: string): void {
  try {
    getDatabaseService().execute(
      `UPDATE ai_tasks SET status = ?, result = ?, error = ?, completed_at = ? WHERE id = ?`,
      [status, result || null, error || null, Date.now(), taskId]
    )
    logger.debug('ai', `Task updated: id=${taskId}, status=${status}`)
  } catch (err) {
    logger.error('ai', `Failed to update task record: ${(err as Error).message}`)
  }
}

// 默认项目 ID(用户未配置 lastOpenedProjectId 时使用)
const DEFAULT_PROJECT_ID = 'default-project'
const DEFAULT_PROJECT_NAME = '默认项目'

/**
 * 确保默认项目存在于 projects 表中
 * 若不存在则创建,若已存在则跳过(幂等操作)
 * @param db 数据库服务实例
 * @returns 默认项目 ID
 */
function ensureDefaultProject(db = getDatabaseService()): string {
  try {
    const existing = db.queryOne<{ id: string }>(
      'SELECT id FROM projects WHERE id = ? AND is_deleted = 0',
      [DEFAULT_PROJECT_ID]
    )
    if (!existing) {
      const now = Date.now()
      db.execute(
        `INSERT INTO projects (id, name, path, created_at, updated_at, word_count, target_word_count, current_chapter_id, current_volume_id, settings, is_deleted)
         VALUES (?, ?, '', ?, ?, 0, 200000, NULL, NULL, NULL, 0)`,
        [DEFAULT_PROJECT_ID, DEFAULT_PROJECT_NAME, now, now]
      )
      logger.info('db', `默认项目已创建: id=${DEFAULT_PROJECT_ID}, name=${DEFAULT_PROJECT_NAME}`)
    }
  } catch (err) {
    logger.error('db', `确保默认项目失败: ${(err as Error).message}`, (err as Error).stack)
  }
  return DEFAULT_PROJECT_ID
}

/**
 * 确保 default-project 下存在 3 张预设风格模板(D3)
 * 若 style_roles 表中 default-project 的记录数为 0,则插入:
 *   - 古风雅韵
 *   - 现代都市
 *   - 科幻冷峻
 * 幂等操作:已存在记录则跳过
 * @param db 数据库服务实例
 */
function ensureDefaultStyleTemplates(db = getDatabaseService()): void {
  try {
    const countRow = db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM style_roles WHERE project_id = ? AND is_deleted = 0',
      [DEFAULT_PROJECT_ID]
    )
    if (countRow && countRow.cnt > 0) {
      logger.debug('db', `default-project 已有 ${countRow.cnt} 张风格卡,跳过预设模板插入`)
      return
    }
    // 3 张预设风格卡:古风雅韵 / 现代都市 / 科幻冷峻
    // 每张包含 name、description、config(JSON 含 length/creativity/temperature 等)、sampleText
    const now = Date.now()
    const presets = [
      {
        id: 'preset-style-gufeng',
        projectId: DEFAULT_PROJECT_ID,
        name: '古风雅韵',
        description: '古风文学风格,辞藻典雅,意境悠远',
        sampleText: '月华如练,清辉泻地。倚栏远望,只余一缕青烟袅袅,随夜风散入云际。',
        parameters: { length: 600, creativity: 0.6, temperature: 0.7, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0 },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'preset-style-modern',
        projectId: DEFAULT_PROJECT_ID,
        name: '现代都市',
        description: '现代都市风格,语言简练,贴近生活',
        sampleText: '咖啡店的玻璃窗蒙着一层薄雾,她低头搅动杯中的拿铁,听见门口的风铃轻轻响了一声。',
        parameters: { length: 500, creativity: 0.7, temperature: 0.8, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0 },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'preset-style-scifi',
        projectId: DEFAULT_PROJECT_ID,
        name: '科幻冷峻',
        description: '科幻冷峻风格,理性克制,氛围冷峻',
        sampleText: '霓虹灯在合金外墙上映出冷蓝光斑,仿生人停下脚步,瞳孔深处的数据流悄然闪烁。',
        parameters: { length: 700, creativity: 0.5, temperature: 0.6, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0 },
        createdAt: now,
        updatedAt: now,
      },
    ]
    db.transaction(() => {
      for (const card of presets) {
        const row = styleCardToRow(card)
        db.execute(
          `INSERT INTO style_roles (id, project_id, name, description, config, style_fingerprint_json, structural_style_json, author_fingerprint_json, narrative_constraint_json, created_at, updated_at, is_deleted)
           VALUES (@id, @project_id, @name, @description, @config, @style_fingerprint_json, @structural_style_json, @author_fingerprint_json, @narrative_constraint_json, @created_at, @updated_at, 0)`,
          [row]
        )
      }
    })
    logger.info('db', `已插入 ${presets.length} 张预设风格模板`)
  } catch (err) {
    logger.error('db', `确保预设风格模板失败: ${(err as Error).message}`, (err as Error).stack)
  }
}

function registerIpcHandlers(): void {
  const ctx: IpcContext = {
    mainWindow,
    abortControllers,
    importMetaCache,
    aiSemaphore,
    theaterSemaphore
  }

  registerSettingsIpcHandlers(ctx)
  registerDbIpcHandlers(ctx)
  registerDialogWindowIpcHandlers(ctx)
  registerAiIpcHandlers(ctx)
  registerStyleIpcHandlers(ctx)
  registerCreationIpcHandlers(ctx)
  registerDistillDeepIpcHandlers(ctx)
  registerTheaterIpcHandlers(ctx)
  registerCharacterIpcHandlers(ctx)
  registerChapterIpcHandlers(ctx)
  registerShortcutIpcHandlers(ctx)
  registerProjectIpcHandlers(ctx)
  registerWorldbookIpcHandlers(ctx)
  registerLogTrashIpcHandlers(ctx)

  // 多 Agent 并发编排引擎:初始化 AgentOrchestrator + AgentWorkerPool,注册 ai:orchestrate:* IPC handler
  initOrchestration(ctx)
}

app.whenReady().then(() => {
  logger.info('main', 'App starting...')

  // 0. 初始化 Semaphore(必须在 app.whenReady() 后,确保 Logger 使用正确的 userData 路径)
  // Task 4: 统一使用 Semaphore.ts 的 Semaphore(max=3,研发纲要 §7 阶段 1)
  aiSemaphore = new Semaphore(3)
  // Task 24 (DYN-0040): 剧场模式独立并发池(max=2),与续写 aiSemaphore 隔离
  theaterSemaphore = new Semaphore(2)

  // 1. 初始化 ConfigStore
  initConfigStore()
  logger.info('main', 'ConfigStore initialized')

  // 1.1 一次性迁移:将旧版 safeStorage 加密的 apiKey 转为明文存储(P0-07)
  try {
    migrateApiKeyEncryption()
  } catch (e) {
    logger.warn('main', `apiKey 加密迁移失败,可忽略: ${(e as Error).message}`)
  }

  // 1.5 导入明文配置(如果存在 import-config.json)
  // 用于一次性导入 API 配置(明文 apiKey 直接以明文存储,P0-07 已移除加密)
  try {
    const importPath = path.join(app.getPath('userData'), 'import-config.json')
    if (fs.existsSync(importPath)) {
      const plainConfig = JSON.parse(fs.readFileSync(importPath, 'utf-8'))
      const configStore = getConfigStore()
      // 使用 ConfigStore.set 写入(会自动加密 apiKey)
      configStore.set('apiConfig', plainConfig)
      // 导入成功后删除明文文件,避免泄露
      fs.unlinkSync(importPath)
      logger.info('main', 'import-config.json deleted after import')
    }
  } catch (e) {
    logger.error('main', 'Failed to import plain config: ' + (e as Error).message)
  }

  // 2. 初始化 DatabaseService
  const dbPath = path.join(app.getPath('userData'), 'database.db')
  initDatabaseService(dbPath)
  logger.info('main', 'DatabaseService initialized')

  // 3. 执行数据库迁移
  const migrationService = new MigrationService(getDatabaseService())
  migrationService.runMigrations()
  logger.info('main', 'Migrations completed')

  // 3.1 确保默认项目存在(用户未配置 lastOpenedProjectId 时,角色/世界书/风格卡等数据可挂载到默认项目)
  ensureDefaultProject()
  logger.info('main', 'Default project ensured')

  // 3.5 数据迁移:electron-store 的 styleCards -> style_roles 表(Task B3)
  // 若 electron-store 中存在 styleCards 且 style_roles 表为空,则执行一次性迁移
  try {
    const configStore = getConfigStore()
    const legacyCards = configStore.get<StyleCard[]>('styleCards', [])
    if (Array.isArray(legacyCards) && legacyCards.length > 0) {
      const db = getDatabaseService()
      const countRow = db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM style_roles WHERE is_deleted = 0')
      if (!countRow || countRow.cnt === 0) {
        // 表为空,执行迁移
        db.transaction(() => {
          for (const card of legacyCards) {
            const row = styleCardToRow(card)
            db.execute(
              `INSERT INTO style_roles (id, project_id, name, description, config, style_fingerprint_json, structural_style_json, author_fingerprint_json, narrative_constraint_json, created_at, updated_at, is_deleted)
               VALUES (@id, @project_id, @name, @description, @config, @style_fingerprint_json, @structural_style_json, @author_fingerprint_json, @narrative_constraint_json, @created_at, @updated_at, 0)`,
              [row]
            )
          }
        })
        logger.info('main', `styleCards 数据迁移完成,共迁移 ${legacyCards.length} 张风格卡`)
        // 迁移成功后清除 electron-store 中的旧数据
        configStore.set('styleCards', [])
      } else {
        // 表中已有数据,清除 electron-store 中的旧数据避免重复迁移
        configStore.set('styleCards', [])
        logger.info('main', 'style_roles 表已有数据,跳过迁移并清除 electron-store 旧数据')
      }
    }
  } catch (err) {
    logger.error('main', `styleCards 数据迁移失败: ${(err as Error).message}`, (err as Error).stack)
  }

  // 3.6 确保默认项目下存在 3 张预设风格模板(D3,幂等:已有风格卡时跳过)
  // 注:必须在 electron-store 迁移之后调用,避免预设插入后迁移逻辑误判为"表非空"而清除用户旧数据
  ensureDefaultStyleTemplates()
  logger.info('main', 'Default style templates ensured')

  // 4. 注册 IPC handlers
  registerIpcHandlers()
  logger.info('main', 'IPC handlers registered')

  // 5. CSP 配置
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; connect-src 'self' ipc:; script-src 'self'; style-src 'self' 'unsafe-inline'"
        ]
      }
    })
  })

  // 6. 创建窗口
  createWindow()
  logger.info('main', 'Window created')
}).catch(err => {
  // Task 16: 捕获 app.whenReady 初始化失败,避免应用挂起无错误提示
  // Task 143: 同时向用户显示错误对话框,避免应用静默挂起
  const errMsg = err instanceof Error ? err.message : String(err)
  const errStack = err instanceof Error ? err.stack : undefined
  logger.error('main', '应用初始化失败: ' + errMsg, errStack)
  try {
    dialog.showErrorBox('启动失败', '应用初始化失败：' + errMsg + '\n\n请查看日志获取详细信息。')
  } catch {
    // showErrorBox 在某些环境下可能不可用（如测试环境），忽略
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    logger.info('main', 'App quitting (window-all-closed)')
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.on('before-quit', () => {
  try {
    // 中止所有进行中的 AI 流,避免 DB 关闭后回调触发已关闭的数据库
    for (const [taskId, controller] of abortControllers) {
      try {
        controller.abort()
        updateAiTaskStatus(taskId, 'cancelled', undefined, '应用退出,任务已取消')
      } catch (err) {
        logger.warn('main', `Failed to abort task ${taskId} on quit: ${(err as Error).message}`)
      }
    }
    const abortedCount = abortControllers.size
    abortControllers.clear()
    logger.info('main', `Aborted ${abortedCount} in-flight AI tasks on quit`)
  } catch (err) {
    logger.error('main', `Failed to abort AI tasks on quit: ${(err as Error).message}`)
  }
  try {
    // 注销所有全局快捷键,避免退出后仍占用系统快捷键
    globalShortcut.unregisterAll()
    logger.info('main', 'Global shortcuts unregistered on quit')
  } catch (err) {
    logger.error('main', `Failed to unregister shortcuts on quit: ${(err as Error).message}`)
  }
  // 多 Agent 并发编排引擎:优雅关闭 Worker 池
  // 注:shutdownOrchestration 是异步的,before-quit 回调不 await,
  // Worker 线程由 Node.js 进程退出时强制 terminate
  try {
    void shutdownOrchestration()
    logger.info('main', 'Orchestration engine shutdown initiated')
  } catch (err) {
    logger.error('main', `Failed to shutdown orchestration: ${(err as Error).message}`)
  }
  try {
    getDatabaseService().close()
    logger.info('main', 'Database closed on quit')
  } catch (err) {
    logger.error('main', `Failed to close database on quit: ${(err as Error).message}`)
  }
})
