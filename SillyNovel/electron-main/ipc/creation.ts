// electron-main/ipc/creation.ts
// Task 7: creation:* 频道 —— 创作草稿保存/加载
// ============================================================

import { ipcMain } from 'electron'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { withErrorHandler } from '../ipc-utils'
import type { CreationDraft } from '../types'
import type { IpcContext } from './types'

/**
 * 注册 creation:* 频道的 IPC handler。
 */
export function registerCreationIpcHandlers(_ctx: IpcContext): void {
  // creation:save-draft — 保存项目的创作草稿(写入 projects.creation_draft_json)
  ipcMain.handle('creation:save-draft', withErrorHandler(async (_event, projectId: string, draft: CreationDraft) => {
    logger.debug('ipc', `creation:save-draft projectId=${projectId}`)
    if (!projectId || typeof projectId !== 'string') {
      return { success: false, error: 'projectId 不能为空' }
    }
    getDatabaseService().execute(
      'UPDATE projects SET creation_draft_json = ?, updated_at = ? WHERE id = ?',
      [JSON.stringify(draft), Date.now(), projectId]
    )
    logger.info('ipc', `creation:save-draft 成功 projectId=${projectId}`)
    return { success: true }
  }, '保存创作草稿失败'))

  // creation:load-draft — 加载项目的创作草稿(从 projects.creation_draft_json 读取)
  ipcMain.handle('creation:load-draft', withErrorHandler(async (_event, projectId: string) => {
    logger.debug('ipc', `creation:load-draft projectId=${projectId}`)
    if (!projectId || typeof projectId !== 'string') {
      return { success: false, draft: null, error: 'projectId 不能为空' }
    }
    const row = getDatabaseService().queryOne<{ creation_draft_json: string | null }>(
      'SELECT creation_draft_json FROM projects WHERE id = ? AND is_deleted = 0',
      [projectId]
    )
    if (!row || !row.creation_draft_json) {
      return { success: true, draft: null }
    }
    let draft: CreationDraft
    try {
      draft = JSON.parse(row.creation_draft_json) as CreationDraft
    } catch (parseErr) {
      logger.error('ipc', `creation:load-draft 草稿 JSON 解析失败 projectId=${projectId}: ${(parseErr as Error).message}`)
      return { success: false, draft: null, error: '创作草稿数据损坏，已重置' }
    }
    logger.info('ipc', `creation:load-draft 成功 projectId=${projectId}`)
    return { success: true, draft }
  }, '加载创作草稿失败'))
}
