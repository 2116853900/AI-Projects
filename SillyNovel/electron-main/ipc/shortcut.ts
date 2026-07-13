// electron-main/ipc/shortcut.ts
// Task 7: shortcut:* 频道 —— 全局快捷键注册/注销
// ============================================================

import { ipcMain, globalShortcut } from 'electron'
import { logger } from '../services/Logger'
import { withErrorHandler } from '../ipc-utils'
import { safeSend } from './helpers'
import type { IpcContext } from './types'

/**
 * 注册 shortcut:* 频道的 IPC handler。
 */
export function registerShortcutIpcHandlers(_ctx: IpcContext): void {
  // shortcut:register — 使用 globalShortcut 模块注册全局快捷键
  ipcMain.handle('shortcut:register', withErrorHandler(async (event, accelerator: string) => {
    logger.debug('ipc', `shortcut:register accelerator=${accelerator}`)
    try {
      if (!accelerator) {
        return { success: false, error: '快捷键不能为空' }
      }
      // 若已注册则先注销,避免重复注册失败
      if (globalShortcut.isRegistered(accelerator)) {
        globalShortcut.unregister(accelerator)
      }
      const registered = globalShortcut.register(accelerator, () => {
        // 触发时通知前端
        safeSend(event.sender, 'shortcut:triggered', accelerator)
      })
      if (!registered) {
        logger.warn('ipc', `shortcut:register 注册失败 accelerator=${accelerator}`)
        return { success: false, error: `快捷键注册失败,可能被其他应用占用: ${accelerator}` }
      }
      logger.info('ipc', `shortcut:register 成功 accelerator=${accelerator}`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `shortcut:register 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `注册快捷键失败: ${msg}` }
    }
  }, '注册快捷键失败'))

  // shortcut:unregister — 注销快捷键
  ipcMain.handle('shortcut:unregister', withErrorHandler(async (_event, accelerator: string) => {
    logger.debug('ipc', `shortcut:unregister accelerator=${accelerator}`)
    try {
      if (!accelerator) {
        return { success: false, error: '快捷键不能为空' }
      }
      globalShortcut.unregister(accelerator)
      logger.info('ipc', `shortcut:unregister 成功 accelerator=${accelerator}`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `shortcut:unregister 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `注销快捷键失败: ${msg}` }
    }
  }, '注销快捷键失败'))
}
