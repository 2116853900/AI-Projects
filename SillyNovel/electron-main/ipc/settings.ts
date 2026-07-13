// electron-main/ipc/settings.ts
//
// settings:* 频道 IPC handler(Task 7 第一部分)
//
// 从 main.ts registerIpcHandlers 中拆分而来,逻辑保持不变。
// 通过 IpcContext 访问共享状态。

import { ipcMain } from 'electron'
import { logger } from '../services/Logger'
import { getConfigStore } from '../services/ConfigStore'
import { withErrorHandler } from '../ipc-utils'
import type { IpcContext } from './types'

// settings:set 允许写入的配置项白名单(防止任意配置被篡改)
// Task 22: 移除 editorFontFamily/editorFontSize/editorLineHeight/editorParagraphSpacing 死代码
// (前端 FontSettingsPopover.vue 使用 localStorage 持久化,不走 settings:set IPC)
// Task 43: 移除 theme/language/recycleBinAutoCleanDays 死代码
// (这些键在源码中无任何 get/set 调用,仅存在于白名单中)
const SETTINGS_WRITE_WHITELIST = [
  'logPath',
  'autoSaveInterval',
  'lastOpenedProjectId',
  'activeStyleId',
  // apiConfig: 前端目前通过 settings:set 修改,未来应迁移到专用 IPC
  'apiConfig',
  'libraryPath',
  'customPrefixEnabled',
  'customSystemPrefix',
]

/**
 * 注册 settings:* 频道的 IPC handler
 *
 * 频道列表(2 个):
 * - settings:get — 读取配置项
 * - settings:set — 写入配置项(若为 logPath 则即时生效)
 */
export function registerSettingsIpcHandlers(_ctx: IpcContext): void {
  // settings:get — 读取配置项
  ipcMain.handle('settings:get', withErrorHandler((_event, key: string) => {
    logger.debug('ipc', `settings:get ${key}`)
    return getConfigStore().get(key, null)
  }, '读取设置失败'))

  // settings:set — 写入配置项(白名单校验)
  ipcMain.handle('settings:set', withErrorHandler((_event, key: string, value: any) => {
    if (!key || typeof key !== 'string') {
      return { success: false, error: '配置项名称无效' }
    }
    if (!SETTINGS_WRITE_WHITELIST.includes(key)) {
      logger.warn('ipc', `settings:set 拒绝非白名单配置: ${key}`)
      return { success: false, error: '不允许通过 settings:set 修改此配置项' }
    }
    logger.debug('ipc', `settings:set ${key}`)
    getConfigStore().set(key, value)
    // 日志输出目录变更后即时生效
    if (key === 'logPath' && value && typeof value === 'string') {
      logger.updateLogDir(value)
    }
    return { success: true }
  }, '保存设置失败'))
}
