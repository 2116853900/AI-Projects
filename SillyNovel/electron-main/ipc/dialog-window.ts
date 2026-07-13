// electron-main/ipc/dialog-window.ts
//
// dialog:* / window:* / app:* 频道 IPC handler(Task 7 第一部分)
//
// 从 main.ts registerIpcHandlers 中拆分而来,逻辑保持不变。
// 通过 IpcContext 访问共享状态(mainWindow 用于 dialog 的父窗口)。

import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { logger } from '../services/Logger'
import { withErrorHandler } from '../ipc-utils'
import type { IpcContext } from './types'

/**
 * 注册 dialog:* / window:* / app:* 频道的 IPC handler
 *
 * 频道列表(7 个):
 * - dialog:open — 打开文件选择对话框
 * - dialog:save — 打开保存文件对话框
 * - window:minimize — 最小化窗口
 * - window:maximize — 最大化/还原窗口
 * - window:close — 关闭窗口
 * - app:version — 获取应用版本
 * - app:get-user-data-path — 获取用户数据目录
 */
export function registerDialogWindowIpcHandlers(ctx: IpcContext): void {
  const { mainWindow } = ctx

  // dialog:open — 打开文件选择对话框
  ipcMain.handle('dialog:open', withErrorHandler(async (_event, options: Electron.OpenDialogOptions) => {
    try {
      if (!mainWindow) return { canceled: true, filePaths: [] }
      return await dialog.showOpenDialog(mainWindow, options)
    } catch (err) {
      const msg = (err as Error).message || '未知错误'
      logger.error('ipc', `dialog:open 失败: ${msg}`, (err as Error).stack)
      return { canceled: true, filePaths: [] }
    }
  }, '打开文件对话框失败'))

  // dialog:save — 打开保存文件对话框
  ipcMain.handle('dialog:save', withErrorHandler(async (_event, options: Electron.SaveDialogOptions) => {
    try {
      if (!mainWindow) return { canceled: true, filePath: '' }
      return await dialog.showSaveDialog(mainWindow, options)
    } catch (err) {
      const msg = (err as Error).message || '未知错误'
      logger.error('ipc', `dialog:save 失败: ${msg}`, (err as Error).stack)
      return { canceled: true, filePath: '' }
    }
  }, '保存文件对话框失败'))

  // window:minimize — 最小化窗口
  ipcMain.handle('window:minimize', withErrorHandler((event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  }, '窗口最小化失败'))

  // window:maximize — 最大化/还原窗口
  ipcMain.handle('window:maximize', withErrorHandler((event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win?.isMaximized()) win.unmaximize()
    else win?.maximize()
  }, '窗口最大化失败'))

  // window:close — 关闭窗口
  ipcMain.handle('window:close', withErrorHandler((event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  }, '窗口关闭失败'))

  // app:version — 获取应用版本
  ipcMain.handle('app:version', withErrorHandler(() => {
    return app.getVersion()
  }, '获取应用版本失败'))

  // app:get-user-data-path — 获取 app.getPath('userData')
  ipcMain.handle('app:get-user-data-path', withErrorHandler(async () => {
    logger.debug('ipc', 'app:get-user-data-path')
    try {
      const userDataPath = app.getPath('userData')
      logger.info('ipc', `app:get-user-data-path 成功 path=${userDataPath}`)
      return { success: true, path: userDataPath }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `app:get-user-data-path 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `获取用户数据目录失败: ${msg}` }
    }
  }, '获取用户数据目录失败'))
}
