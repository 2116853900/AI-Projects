import { app, BrowserWindow, ipcMain, shell, globalShortcut, Tray, Menu, nativeImage, powerMonitor, dialog, nativeTheme } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { searchEngine } from './everything/search-engine'
import * as fileOps from './file-system/file-ops'
import { setAcrylicEffect } from './acrylic'

const ALLOWED_URL_SCHEMES = ['http:', 'https:', 'mailto:', 'ftp:']

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let isOnBattery = false

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    transparent: false,
    backgroundColor: '#f5f5f5',
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    },
    show: false,
    icon: join(__dirname, '../../resources/icon.png')
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:maximized'))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:unmaximized'))

  // HMR for renderer in dev
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // Set acrylic effect on Windows 11 (disabled by default; enable when targeting Win11 with DWM support)
  // setAcrylicEffect(mainWindow)
}

// IPC Handlers
function setupIPC(): void {
  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow?.maximize()
    }
  })
  ipcMain.handle('window:close', () => {
    isQuitting = true
    mainWindow?.close()
  })
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized())

  // App info
  ipcMain.handle('app:getVersion', () => app.getVersion())
  ipcMain.handle('app:getPath', (_event, name: string) => {
    const allowedPaths = ['home', 'appData', 'userData', 'downloads', 'desktop', 'documents', 'music', 'pictures', 'videos']
    if (!allowedPaths.includes(name)) return ''
    return app.getPath(name as Parameters<typeof app.getPath>[0])
  })

  // Shell operations
  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return
    }
    if (!ALLOWED_URL_SCHEMES.includes(parsed.protocol)) return
    await shell.openExternal(url)
  })
  ipcMain.handle('shell:showItemInFolder', (_event, path: string) => {
    const validated = fileOps.validatePath(path)
    if (!validated) return
    shell.showItemInFolder(validated)
  })
  ipcMain.handle('shell:openPath', (_event, path: string) => {
    const validated = fileOps.validatePath(path)
    if (!validated) return
    shell.openPath(validated)
  })

  // File dialogs
  ipcMain.handle('dialog:openDirectory', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory']
    })
    return result.canceled ? null : result.filePaths[0]
  })

  // System info
  ipcMain.handle('system:getPowerState', () => {
    return { onBattery: isOnBattery, isCharging: !isOnBattery }
  })

  // Auto-start
  ipcMain.handle('app:setAutoStart', (_event, enable: boolean) => {
    app.setLoginItemSettings({ openAtLogin: enable })
  })

  ipcMain.handle('app:getAutoStart', () => {
    return app.getLoginItemSettings().openAtLogin
  })

  // File browsing
  ipcMain.handle('fs:listDirectory', async (_event, dirPath: string) => {
    try {
      const validated = fileOps.validatePath(dirPath)
      if (!validated) return { error: 'Invalid path', files: [] }
      const files = await fileOps.listDirectory(validated)
      return { files, error: null }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      return { error: message, files: [] }
    }
  })

  ipcMain.handle('fs:getDrives', async () => {
    return fileOps.getDrives()
  })

  ipcMain.handle('fs:getFileInfo', async (_event, filePath: string) => {
    return fileOps.getFileInfo(filePath)
  })

  ipcMain.handle('fs:exists', async (_event, filePath: string) => {
    return fileOps.fileExists(filePath)
  })

  // File operations
  ipcMain.handle('fs:copy', async (_event, sources: string[], dest: string) => {
    return fileOps.copyFiles(sources, dest)
  })

  ipcMain.handle('fs:move', async (_event, sources: string[], dest: string) => {
    return fileOps.moveFiles(sources, dest)
  })

  ipcMain.handle('fs:delete', async (_event, paths: string[]) => {
    return fileOps.deleteFiles(paths)
  })

  ipcMain.handle('fs:rename', async (_event, oldPath: string, newName: string) => {
    return fileOps.renameFile(oldPath, newName)
  })

  ipcMain.handle('fs:createFolder', async (_event, parentPath: string, folderName: string) => {
    return fileOps.createFolder(parentPath, folderName)
  })

  // Shell
  ipcMain.handle('fs:openFile', async (_event, filePath: string) => {
    await fileOps.openFile(filePath)
  })

  ipcMain.handle('fs:openInExplorer', async (_event, filePath: string) => {
    await fileOps.openInExplorer(filePath)
  })

  ipcMain.handle('fs:showProperties', async (_event, filePath: string) => {
    await fileOps.showFileProperties(filePath)
  })

  ipcMain.handle('fs:getFileIcon', async (_event, filePath: string, size: string) => {
    return fileOps.getFileIcon(filePath, size as 'small' | 'large')
  })

  // Everything search
  ipcMain.handle('search:files', async (_event, options: Parameters<typeof searchEngine.searchFiles>[0]) => {
    try {
      return await searchEngine.searchFiles(options)
    } catch (err: unknown) {
      console.error('Search error:', err)
      return []
    }
  })

  ipcMain.handle('search:suggestions', async (_event, keyword: string) => {
    try {
      return await searchEngine.getSuggestions(keyword)
    } catch {
      return []
    }
  })

  ipcMain.handle('search:isAvailable', () => searchEngine.isAvailable())

  ipcMain.handle('search:isFallback', () => searchEngine.isFallback())

  interface NativeSearchModule {
  initIndexer(indexPath: string, memoryMB: number, threads: number): void
  addDirectory(dirPath: string): number
  search(query: string, maxResults: number): Array<{ file_path: string; file_name: string; score: number; snippet: string; size_bytes: number; modified_ts: number }>
  getIndexStats(): { num_docs: number; num_segments: number; index_size_bytes: number }
  commitIndex(): void
}

let nativeSearch: NativeSearchModule | null = null
try {
  nativeSearch = require(join(__dirname, '../../src-native')) as NativeSearchModule
} catch {
  console.warn('Native search module not available')
}

  ipcMain.handle('search:contentInit', async (_event, options: { indexPath: string; memoryMB: number; threads: number }) => {
    try {
      nativeSearch?.initIndexer(options.indexPath, options.memoryMB, options.threads)
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('search:contentAddDir', async (_event, dirPath: string) => {
    try {
      return nativeSearch?.addDirectory(dirPath) || 0
    } catch {
      return 0
    }
  })

  ipcMain.handle('search:contentSearch', async (_event, query: string, maxResults: number) => {
    try {
      return nativeSearch?.search(query, maxResults) || []
    } catch {
      return []
    }
  })

  ipcMain.handle('search:contentStats', async () => {
    try {
      return nativeSearch?.getIndexStats() || { num_docs: 0, num_segments: 0, index_size_bytes: 0 }
    } catch {
      return { num_docs: 0, num_segments: 0, index_size_bytes: 0 }
    }
  })

  ipcMain.handle('search:contentCommit', async () => {
    try {
      nativeSearch?.commitIndex()
    } catch { /* ignore */ }
  })

}

// System tray
function createTray(): void {
  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAAbwAAAG8B8aLcQwAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAAAEoSURBVDiNpZMxTsNAEEX/rNeOAwUlHVdA4gJcAokLcAQkbsAVKOkouQIVHTeAloKSK0DkAiAlcRzHuzMUC6wcO5Yj8aWRPP/tzPw/uwJmZpxiGBEjIsYYf4KZneOJJEm+7oiiiHa7jc1mo/m3EEJAXV2KovgaIQQ0TYOqqrhcLrhcLqiqCk3ToOs6kiT5ZmZ2hgf0fR/P88YYHMcJmqYhSRJc1/V2yWaGtm2xbdu6KIr16/WKoigYDAYA8PTGzIgxous6iqLIfd/XAZBt2zJNU4QQMDOEEAghkKYpXNcFgPbeQFEU7COTJAFmRmADQNd1YWbEGP2ubNPWWmFmNOkDu64jhIC2bVkIEBFExF2c8A2SCoDPLuVbBEEAWmsAFQBQVZ1V7L0P9lVVBRGhaVr3jnAdx/tGvKjjOB36XwAAAABJRU5ErkJggg=='
  )
  const trayIcon = icon.resize({ width: 16, height: 16 })
  tray = new Tray(trayIcon)

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示上帝搜索',
      click: () => {
        if (mainWindow) {
          mainWindow.show()
          mainWindow.focus()
        }
      }
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])
  tray.setToolTip('上帝搜索')
  tray.setContextMenu(contextMenu)
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

// Global shortcuts
function registerShortcuts(): void {
  globalShortcut.register('CommandOrControl+Shift+F', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

app.setName('上帝搜索')

app.whenReady().then(() => {
  setupIPC()
  createWindow()
  createTray()
  registerShortcuts()

  // Power monitoring
  powerMonitor.on('on-battery', () => {
    isOnBattery = true
    mainWindow?.webContents.send('power:state-changed', { onBattery: true, isCharging: false })
  })
  powerMonitor.on('on-ac', () => {
    isOnBattery = false
    mainWindow?.webContents.send('power:state-changed', { onBattery: false, isCharging: true })
  })

  // Auto-start on Windows
  app.setLoginItemSettings({
    openAtLogin: false,
    path: process.execPath,
    args: ['--hidden']
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  // Forward system theme changes to renderer
  nativeTheme.on('updated', () => {
    mainWindow?.webContents.send('theme:system-changed', nativeTheme.shouldUseDarkColors)
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  isQuitting = true
  globalShortcut.unregisterAll()
})
