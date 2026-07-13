// electron-main/ipc/chapter.ts
// Task 7: chapter:* / search:* 频道 —— 章节加载/关闭 + 全局搜索
// ============================================================

import { ipcMain } from 'electron'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { withErrorHandler } from '../ipc-utils'
import { safeSend } from './helpers'
import type { IpcContext } from './types'
import type { ChapterRow } from '../types'

// 搜索结果行类型(仅含查询选中的列,snake_case)
interface ChapterSearchRow { id: string; title: string; content: string }
interface CharacterSearchRow { id: string; name: string; role: string; keywords: string }
interface WorldbookSearchRow { id: string; title: string; content: string; keywords: string }
interface SearchResult {
  type: string
  id: string
  title: string
  preview: string
  route: string
}

/**
 * 注册 chapter:* 和 search:* 频道的 IPC handler。
 */
export function registerChapterIpcHandlers(_ctx: IpcContext): void {
  // ------------------------------------------------------------
  // Task D2: chapter:load/close IPC
  // ------------------------------------------------------------

  // chapter:load — 按 chapterId 加载章节内容
  ipcMain.handle('chapter:load', withErrorHandler(async (_event, chapterId: string) => {
    logger.debug('ipc', `chapter:load chapterId=${chapterId}`)
    try {
      if (!chapterId) {
        return { success: false, error: '章节 ID 不能为空' }
      }
      const row = getDatabaseService().queryOne<ChapterRow>(
        'SELECT * FROM chapters WHERE id = ? AND is_deleted = 0',
        [chapterId]
      )
      if (!row) {
        return { success: false, error: '章节不存在' }
      }
      logger.info('ipc', `chapter:load 成功 chapterId=${chapterId}`)
      return { success: true, data: row }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `chapter:load 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `加载章节失败: ${msg}` }
    }
  }, '加载章节失败'))

  // chapter:close — 关闭章节(释放资源,当前为 no-op,仅记日志保留接口)
  ipcMain.handle('chapter:close', withErrorHandler(async (_event, chapterId: string) => {
    logger.debug('ipc', `chapter:close chapterId=${chapterId}`)
    try {
      // 当前无持久资源需释放(章节内容已落盘 DB),仅记日志保留接口供前端调用
      logger.info('ipc', `chapter:close 成功 chapterId=${chapterId}(no-op)`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `chapter:close 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `关闭章节失败: ${msg}` }
    }
  }, '关闭章节失败'))

  // ------------------------------------------------------------
  // Task D3: search:open/query IPC
  // ------------------------------------------------------------

  // search:open — 打开全局搜索 overlay(通知前端)
  ipcMain.handle('search:open', withErrorHandler((event) => {
    logger.debug('ipc', 'search:open')
    try {
      // 通知前端打开搜索 overlay
      safeSend(event.sender, 'search:open')
      logger.info('ipc', 'search:open 已通知前端')
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `search:open 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `打开搜索失败: ${msg}` }
    }
  }, '打开搜索失败'))

  // search:query — 执行全局搜索(在 chapters/characters/worldbook_entries 表中模糊匹配)
  // P2 修复:新增可选 projectId 参数,过滤到当前项目(避免跨项目泄露数据)
  ipcMain.handle('search:query', withErrorHandler(async (_event, query: string, projectId?: string) => {
    logger.debug('ipc', `search:query query="${query}" projectId=${projectId || 'all'}`)
    try {
      if (!query || !query.trim()) {
        return { success: true, results: [] }
      }
      const db = getDatabaseService()
      // B-02: 转义 SQL LIKE 通配符(%、_、\),防止用户输入干扰模式匹配
      const escaped = query.trim().replace(/[%_\\]/g, '\\$&')
      const pattern = `%${escaped}%`
      const results: SearchResult[] = []

      // 搜索章节(按 title 和 content 匹配);chapters 无 project_id,通过 JOIN volumes 过滤
      let chapterRows: ChapterSearchRow[]
      if (projectId) {
        chapterRows = db.query<ChapterSearchRow>(
          `SELECT c.id, c.title, c.content FROM chapters c
           JOIN volumes v ON c.volume_id = v.id
           WHERE c.is_deleted = 0 AND v.is_deleted = 0 AND v.project_id = ? AND (c.title LIKE ? ESCAPE '\\' OR c.content LIKE ? ESCAPE '\\')
           ORDER BY c.updated_at DESC LIMIT 20`,
          [projectId, pattern, pattern]
        )
      } else {
        chapterRows = db.query<ChapterSearchRow>(
          `SELECT id, title, content FROM chapters WHERE is_deleted = 0 AND (title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT 20`,
          [pattern, pattern]
        )
      }
      for (const row of chapterRows) {
        results.push({
          type: '章节',
          id: row.id,
          title: row.title || '未命名章节',
          preview: (row.content || '').slice(0, 80) + ((row.content || '').length > 80 ? '...' : ''),
          route: '/writer',
        })
      }

      // 搜索角色(按 name 和 keywords 匹配)
      let charRows: CharacterSearchRow[]
      if (projectId) {
        charRows = db.query<CharacterSearchRow>(
          `SELECT id, name, role, keywords FROM characters WHERE is_deleted = 0 AND project_id = ? AND (name LIKE ? ESCAPE '\\' OR keywords LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT 20`,
          [projectId, pattern, pattern]
        )
      } else {
        charRows = db.query<CharacterSearchRow>(
          `SELECT id, name, role, keywords FROM characters WHERE is_deleted = 0 AND (name LIKE ? ESCAPE '\\' OR keywords LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT 20`,
          [pattern, pattern]
        )
      }
      for (const row of charRows) {
        results.push({
          type: '角色',
          id: row.id,
          title: row.name || '未命名角色',
          preview: row.role || '',
          route: '/characters',
        })
      }

      // 搜索世界书条目(按 title/content/keywords 匹配)
      let wbRows: WorldbookSearchRow[]
      if (projectId) {
        wbRows = db.query<WorldbookSearchRow>(
          `SELECT id, title, content, keywords FROM worldbook_entries WHERE is_deleted = 0 AND project_id = ? AND (title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\' OR keywords LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT 20`,
          [projectId, pattern, pattern, pattern]
        )
      } else {
        wbRows = db.query<WorldbookSearchRow>(
          `SELECT id, title, content, keywords FROM worldbook_entries WHERE is_deleted = 0 AND (title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\' OR keywords LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT 20`,
          [pattern, pattern, pattern]
        )
      }
      for (const row of wbRows) {
        results.push({
          type: '世界书',
          id: row.id,
          title: row.title || '未命名条目',
          preview: (row.content || '').slice(0, 80) + ((row.content || '').length > 80 ? '...' : ''),
          route: '/worldbook',
        })
      }

      logger.info('ipc', `search:query 成功 query="${query}", 返回 ${results.length} 条结果`)
      return { success: true, results }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `search:query 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `搜索失败: ${msg}`, results: [] }
    }
  }, '搜索失败'))
}
