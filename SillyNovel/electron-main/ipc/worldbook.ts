// electron-main/ipc/worldbook.ts
// Task 7: worldbook:* 频道 —— 世界书条目/关系网络 CRUD + AI 提取 + 导出
// ============================================================

import { ipcMain, dialog } from 'electron'
import * as fs from 'fs'
import { randomUUID } from 'node:crypto'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { getConfigStore, type ApiConfig } from '../services/ConfigStore'
import { getLLMService } from '../services/LLMService'
import { withErrorHandler, mapSqliteError } from '../ipc-utils'
import { worldbookRowToEntry } from '../services/transform/worldbookTransform'
import { relationRowToObject } from '../services/transform/worldbookTransform'
import { normalizeProjectId, diskFullError } from './helpers'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'
import type { IpcContext } from './types'

/**
 * 注册 worldbook:* 频道的 IPC handler。
 */
export function registerWorldbookIpcHandlers(ctx: IpcContext): void {
  const { mainWindow } = ctx

  // ============================================================
  // 世界书 P2 关系网络 CRUD
  // ============================================================

  // worldbook:relation-list — 查询关系列表（支持按 projectId 过滤）
  ipcMain.handle('worldbook:relation-list', withErrorHandler(async (_event, projectId?: string) => {
    logger.debug('ipc', `worldbook:relation-list projectId=${projectId || '(未指定)'}`)
    try {
      const db = getDatabaseService()
      const rows = projectId
        ? db.query<any>('SELECT * FROM worldbook_relations WHERE is_deleted = 0 AND project_id = ? ORDER BY updated_at DESC', [projectId])
        : db.query<any>('SELECT * FROM worldbook_relations WHERE is_deleted = 0 ORDER BY updated_at DESC')
      const relations = rows.map(relationRowToObject)
      logger.info('ipc', `worldbook:relation-list 返回 ${relations.length} 条关系`)
      return relations
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:relation-list 失败: ${msg}`, (err as Error).stack)
      return []
    }
  }, '加载关系网络失败'))

  // worldbook:relation-create — 创建关系
  ipcMain.handle('worldbook:relation-create', withErrorHandler(async (_event, relation: any) => {
    logger.debug('ipc', `worldbook:relation-create charA=${relation?.charAName}, charB=${relation?.charBName}`)
    try {
      if (!relation || !relation.charAId || !relation.charBId || !relation.charAName || !relation.charBName) {
        return { success: false, error: '关系数据不完整,缺少角色 ID 或名称' }
      }
      const db = getDatabaseService()
      const id = relation.id || randomUUID()
      const now = Date.now()
      const normalizedProjectId = normalizeProjectId(relation.projectId)
      db.execute(
        `INSERT INTO worldbook_relations (id, project_id, char_a_id, char_b_id, char_a_name, char_b_name, public_pattern, private_pattern, inertia_action, keywords, conflict_tags, created_at, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [id, normalizedProjectId, relation.charAId, relation.charBId, relation.charAName, relation.charBName, relation.publicPattern || '', relation.privatePattern || '', relation.inertiaAction || '', JSON.stringify(relation.keywords || []), relation.conflictTags ? JSON.stringify(Array.isArray(relation.conflictTags) ? relation.conflictTags : []) : null, now, now]
      )
      logger.info('ipc', `worldbook:relation-create 成功 id=${id}`)
      return { success: true, id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:relation-create 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `创建关系失败: ${msg}` }
    }
  }, '创建关系失败'))

  // worldbook:relation-update — 更新关系
  ipcMain.handle('worldbook:relation-update', withErrorHandler(async (_event, relation: any) => {
    logger.debug('ipc', `worldbook:relation-update id=${relation?.id}`)
    try {
      if (!relation || !relation.id) {
        return { success: false, error: '关系数据不完整,缺少 id' }
      }
      const db = getDatabaseService()
      const now = Date.now()
      db.execute(
        `UPDATE worldbook_relations SET
           char_a_id = ?, char_b_id = ?, char_a_name = ?, char_b_name = ?,
           public_pattern = ?, private_pattern = ?, inertia_action = ?, keywords = ?,
           conflict_tags = ?,
           updated_at = ?
         WHERE id = ? AND is_deleted = 0`,
        [relation.charAId, relation.charBId, relation.charAName, relation.charBName, relation.publicPattern || '', relation.privatePattern || '', relation.inertiaAction || '', JSON.stringify(relation.keywords || []), relation.conflictTags ? JSON.stringify(Array.isArray(relation.conflictTags) ? relation.conflictTags : []) : null, now, relation.id]
      )
      logger.info('ipc', `worldbook:relation-update 成功 id=${relation.id}`)
      return { success: true, id: relation.id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:relation-update 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `更新关系失败: ${msg}` }
    }
  }, '更新关系失败'))

  // worldbook:relation-delete — 删除关系（软删除）
  ipcMain.handle('worldbook:relation-delete', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `worldbook:relation-delete id=${id}`)
    try {
      getDatabaseService().execute('UPDATE worldbook_relations SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ?', [id])
      logger.info('ipc', `worldbook:relation-delete 成功 id=${id}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:relation-delete 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `删除关系失败: ${msg}` }
    }
  }, '删除关系失败'))

  // ------------------------------------------------------------
  // Task D6: worldbook:* 补全 IPC
  // ------------------------------------------------------------

  // worldbook:load-entry — 单条读取世界书条目
  ipcMain.handle('worldbook:load-entry', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `worldbook:load-entry id=${id}`)
    try {
      if (!id) {
        return { success: false, error: '条目 ID 不能为空' }
      }
      // Task 9 (DYN-0024): 通过相关子查询聚合 worldbook_inject_stats,生成 inject_stats_json
      // 供 worldbookRowToEntry 解析为 injectStats 字段,驱动前端 InjectChart 组件
      const row = getDatabaseService().queryOne<any>(
        `SELECT w.*, COALESCE((SELECT json_group_array(json_object('chapter', COALESCE(s.chapter_title, s.chapter_id), 'count', s.count)) FROM worldbook_inject_stats s WHERE s.entry_id = w.id), '[]') AS inject_stats_json FROM worldbook_entries w WHERE w.id = ? AND w.is_deleted = 0`,
        [id]
      )
      if (!row) {
        return { success: false, error: '世界书条目不存在' }
      }
      const entry = worldbookRowToEntry(row)
      logger.info('ipc', `worldbook:load-entry 成功 id=${id}`)
      return { success: true, data: entry }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:load-entry 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `加载世界书条目失败: ${msg}` }
    }
  }, '加载世界书条目失败'))

  // worldbook:create-entry — 创建空条目
  ipcMain.handle('worldbook:create-entry', withErrorHandler(async (_event, options?: { title?: string; projectId?: string; priority?: string }) => {
    logger.debug('ipc', `worldbook:create-entry options=${JSON.stringify(options || {})}`)
    try {
      const db = getDatabaseService()
      const id = randomUUID()
      const now = Date.now()
      const projectId = normalizeProjectId(options?.projectId)
      const title = options?.title || '未命名条目'
      // 优先级必须符合 CHECK 约束
      const validPriorities = ['p0', 'p1', 'p2']
      // Task 137: 使用局部变量消除非空断言（原 options!.priority）
      const optPriority = options?.priority
      const priority = optPriority && validPriorities.includes(optPriority) ? optPriority : 'p2'

      db.execute(
        `INSERT INTO worldbook_entries (id, project_id, title, priority, inject_pos, scope, scope_chapters, keywords, content, triggered, group_label, created_at, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, 'system', 'global', NULL, '[]', '', 0, NULL, ?, ?, 0)`,
        [id, projectId, title, priority, now, now]
      )

      logger.info('ipc', `worldbook:create-entry 成功 id=${id}, title=${title}`)
      return { success: true, id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:create-entry 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `创建世界书条目失败: ${msg}` }
    }
  }, '创建世界书条目失败'))

  // worldbook:extract-from-text — AI 提取世界书(调用 LLM,解析 JSON,批量插入)
  ipcMain.handle('worldbook:extract-from-text', withErrorHandler(async (_event, data: {
    text: string
    projectId?: string
  }) => {
    logger.info('ipc', `worldbook:extract-from-text textLength=${data?.text?.length || 0}`)
    try {
      if (!data?.text || !data.text.trim()) {
        return { success: false, error: '提取文本不能为空' }
      }
      const projectId = normalizeProjectId(data.projectId)

      // 构建 LLM 请求:让 AI 从文本中提取世界书条目,返回 JSON 数组
      const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', {
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-v4-flash',
        apiKey: '',
        maxConcurrency: 3,
        timeout: 30000,
        provider: 'openai' as const,
      })

      const systemPrompt = `你是一个小说世界书条目提取助手。请从用户提供的文本中提取关键的世界观、设定、地点、物品、事件等信息,以 JSON 数组形式返回。每个条目包含以下字段:
- title: 条目标题(简短)
- keywords: 关键词数组(用于触发匹配)
- content: 详细描述
- priority: 优先级,取值 'p0'(关键)/'p1'(重要)/'p2'(普通)
- groupLabel: 分组标签(可选)
- atmosphere: 该地点/物品/规则的情感基调或感官体验描述
- function: 该设定在故事叙事中扮演的角色或推动情节的方式
- metaphor: 该设定可能的象征意义(可基于文本分析推测,不必是作者明示的)

只返回 JSON 数组,不要包含其他文本或代码块标记。示例:
[{"title":"魔法学院","keywords":["学院","魔法"],"content":"位于城北的魔法学府...","priority":"p1","groupLabel":"地点","atmosphere":"古老而庄严,空气中弥漫着魔法的嗡鸣","function":"主角成长的舞台,知识传承的象征","metaphor":"通往未知的门扉"}]`

      const messages = [
        { role: 'system' as const, content: systemPrompt },
        { role: 'user' as const, content: data.text },
      ]

      // Task 9c: 根据输入文本长度与模型提供者计算动态超时,避免长文本提取超时
      apiConfig.timeout = computeDynamicTimeout(data.text.length, apiConfig.modelProvider === 'local', apiConfig.maxTokens)
      const rawText = await getLLMService().callLLM(messages, apiConfig, undefined, undefined, 0.3)
      logger.info('ipc', `worldbook:extract-from-text LLM 返回 ${rawText.length} 字符`)

      // 解析 JSON(容错处理:去除可能的代码块标记)
      let jsonText = rawText.trim()
      // 去除 Markdown 代码块标记
      const codeBlockMatch = jsonText.match(/```(?:json)?\s*([\s\S]*?)\s*```/)
      if (codeBlockMatch) {
        jsonText = codeBlockMatch[1].trim()
      }

      let entries: any[] = []
      try {
        const parsed = JSON.parse(jsonText)
        if (Array.isArray(parsed)) {
          entries = parsed
        } else if (parsed && typeof parsed === 'object') {
          entries = [parsed]
        }
      } catch (parseErr) {
        logger.error('ipc', `worldbook:extract-from-text JSON 解析失败: ${(parseErr as Error).message}`)
        return { success: false, error: 'AI 返回的 JSON 格式无法解析,请重试' }
      }

      if (entries.length === 0) {
        logger.info('ipc', 'worldbook:extract-from-text 未提取到条目')
        return { success: true, entries: [], count: 0 }
      }

      // 批量插入数据库
      const db = getDatabaseService()
      const now = Date.now()
      const validPriorities = ['p0', 'p1', 'p2']
      const insertedIds: string[] = []

      db.transaction(() => {
        for (const entry of entries) {
          if (!entry.title) continue
          const id = randomUUID()
          const priority = validPriorities.includes(entry.priority) ? entry.priority : 'p2'
          const keywords = Array.isArray(entry.keywords) ? JSON.stringify(entry.keywords) : '[]'
          const content = entry.content || ''
          const groupLabel = entry.groupLabel || null
          db.execute(
            `INSERT INTO worldbook_entries (id, project_id, title, priority, inject_pos, scope, scope_chapters, keywords, content, triggered, group_label, created_at, updated_at, is_deleted, atmosphere, function, metaphor, civilization_logic)
             VALUES (?, ?, ?, ?, 'system', 'global', NULL, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?, ?)`,
            [id, projectId, entry.title, priority, keywords, content, groupLabel, now, now, entry.atmosphere || null, entry.function || null, entry.metaphor || null, entry.civilizationLogic || '']
          )
          insertedIds.push(id)
        }
      })

      logger.info('ipc', `worldbook:extract-from-text 成功,提取并插入 ${insertedIds.length} 条`)
      return { success: true, entries: insertedIds, count: insertedIds.length }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:extract-from-text 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc, code: 'DISK_FULL' }
      return { success: false, error: `AI 提取世界书失败: ${msg}`, code: 'WORLDBOOK_EXTRACT_FAILED' }
    }
  }, 'AI 提取世界书失败'))

  // worldbook:export — 导出世界书为 JSON 文件
  ipcMain.handle('worldbook:export', withErrorHandler(async (_event, options?: { projectId?: string; filePath?: string }) => {
    logger.debug('ipc', `worldbook:export projectId=${options?.projectId || 'all'}`)
    try {
      const db = getDatabaseService()
      // Task 9 (DYN-0024): 通过相关子查询聚合 worldbook_inject_stats,生成 inject_stats_json
      // 供 worldbookRowToEntry 解析为 injectStats 字段,导出文件包含注入统计
      const statsSubquery = `COALESCE((SELECT json_group_array(json_object('chapter', COALESCE(s.chapter_title, s.chapter_id), 'count', s.count)) FROM worldbook_inject_stats s WHERE s.entry_id = w.id), '[]') AS inject_stats_json`
      // 按 projectId 过滤或导出全部
      const rows = options?.projectId
        ? db.query<any>(`SELECT w.*, ${statsSubquery} FROM worldbook_entries w WHERE w.project_id = ? AND w.is_deleted = 0 ORDER BY w.updated_at DESC`, [options.projectId])
        : db.query<any>(`SELECT w.*, ${statsSubquery} FROM worldbook_entries w WHERE w.is_deleted = 0 ORDER BY w.updated_at DESC`)

      const entries = rows.map(worldbookRowToEntry)
      const jsonContent = JSON.stringify({
        version: '1.0',
        exportedAt: new Date().toISOString(),
        count: entries.length,
        entries,
      }, null, 2)

      // 若指定了 filePath 则直接写入,否则弹出保存对话框
      let filePath = options?.filePath
      if (!filePath) {
        if (!mainWindow || mainWindow.isDestroyed()) {
          return { success: false, error: '窗口未就绪,无法打开保存对话框' }
        }
        const result = await dialog.showSaveDialog(mainWindow, {
          title: '导出世界书',
          defaultPath: `worldbook-${Date.now()}.json`,
          filters: [{ name: 'JSON 文件', extensions: ['json'] }],
        })
        if (result.canceled || !result.filePath) {
          return { success: false, error: '用户取消导出' }
        }
        filePath = result.filePath
      }

      fs.writeFileSync(filePath, jsonContent, 'utf-8')
      logger.info('ipc', `worldbook:export 成功,导出 ${entries.length} 条到 ${filePath}`)
      return { success: true, count: entries.length, filePath }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `worldbook:export 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `导出世界书失败: ${msg}` }
    }
  }, '导出世界书失败'))
}
