// 渲染进程 API 集成验证脚本
// 启动一个完整的 Electron 主进程(含 ConfigStore/DatabaseService/IPC handlers),
// 创建隐藏窗口加载 dev server,执行 window.silly API 测试
const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs')

// 简化的 IPC handlers(与 main.ts 中的注册逻辑一致)
function registerIpcHandlers(configStore, dbService) {
  ipcMain.handle('settings:get', (_event, key) => {
    return configStore.get(key, null)
  })
  ipcMain.handle('settings:set', (_event, key, value) => {
    configStore.set(key, value)
  })
  ipcMain.handle('db:query', (_event, sql, params) => {
    return dbService.query(sql, params)
  })
  ipcMain.handle('dialog:open', async (_event, options) => {
    return await dialog.showOpenDialog(options)
  })
  ipcMain.handle('dialog:save', async (_event, options) => {
    return await dialog.showSaveDialog(options)
  })
  ipcMain.handle('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })
  ipcMain.handle('window:maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win?.isMaximized()) win.unmaximize()
    else win?.maximize()
  })
  ipcMain.handle('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })
  ipcMain.handle('app:version', () => {
    return app.getVersion()
  })
}

const TESTS = [
  { name: 'window.silly exists', code: 'typeof window.silly' },
  { name: 'window.silly.settings exists', code: 'typeof window.silly.settings' },
  { name: 'window.silly.settings.get exists', code: 'typeof window.silly.settings.get' },
  { name: 'window.silly.settings.get(apiConfig)', code: '(async () => { try { const r = await window.silly.settings.get("apiConfig"); return "OK: " + JSON.stringify(r); } catch(e) { return "ERR: " + e.message; } })()' },
  { name: 'window.silly.app.getVersion()', code: '(async () => { try { const r = await window.silly.app.getVersion(); return "OK: " + JSON.stringify(r); } catch(e) { return "ERR: " + e.message; } })()' },
  { name: 'typeof require (should be undefined)', code: 'typeof require' },
  { name: 'typeof process (should be undefined)', code: 'typeof process' },
]

app.whenReady().then(async () => {
  const results = []
  const log = (msg) => { results.push(msg); console.log(msg) }

  try {
    // 初始化 ConfigStore (使用 electron-store)
    const Store = (await import('electron-store')).default
    const configStore = new Store({
      defaults: {
        apiConfig: {
          endpoint: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
          apiKey: '',
          maxConcurrency: 3,
          timeout: 30000,
        },
        humanizationDefaults: { aiLevel: 'light', l2Intensity: 0.3 },
        autoSaveInterval: 30000,
        lastOpenedProjectId: null,
      },
    })

    // 初始化 DatabaseService (使用 better-sqlite3)
    const Database = require('better-sqlite3')
    const dbPath = path.join(app.getPath('userData'), 'database.db')
    const db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    db.pragma('busy_timeout = 5000')
    db.pragma('foreign_keys = ON')
    const dbService = {
      query: (sql, params) => db.prepare(sql).all(...(params || [])),
      execute: (sql, params) => db.prepare(sql).run(...(params || [])),
    }

    // 注册 IPC handlers
    registerIpcHandlers(configStore, dbService)

    // 创建隐藏窗口
    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'dist-electron', 'preload', 'preload.cjs'),
      },
    })

    await win.loadURL('http://localhost:5173')
    await new Promise(r => setTimeout(r, 1000))

    log('=== Renderer API Verification ===')
    for (const t of TESTS) {
      try {
        const result = await win.webContents.executeJavaScript(t.code)
        log(`[PASS] ${t.name}: ${result}`)
      } catch (err) {
        log(`[FAIL] ${t.name}: ${err.message}`)
      }
    }
    log('=== Done ===')

    db.close()
  } catch (err) {
    log(`[ERROR] ${err.message}`)
    log(err.stack || '')
  }

  fs.writeFileSync(path.join(__dirname, 'test-renderer-api-results.txt'), results.join('\n'), 'utf-8')
  app.quit()
})
