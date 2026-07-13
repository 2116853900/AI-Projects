// electron-main/ipc/style.ts
//
// style:* / preset:* 频道 IPC handler(Task 7 第一部分)
//
// 从 main.ts registerIpcHandlers 中拆分而来,逻辑保持不变。
// 包含风格卡 CRUD、预设方案 CRUD、风格分析、风格导入导出等频道。

import { ipcMain } from 'electron'
import * as fs from 'fs'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { getConfigStore, type ApiConfig } from '../services/ConfigStore'
import { getLLMService } from '../services/LLMService'
import { analyzeStyle } from '../services/StyleAnalyzer'
import { styleCardToRow, styleRowToCard, presetRowToCard, type PresetRow } from '../services/transform/styleTransform'
import { withErrorHandler, mapSqliteError } from '../ipc-utils'
import type { PresetCard, ChatMessage } from '../types'
import type { IpcContext } from './types'
import { DEFAULT_PROJECT_ID, diskFullError, isPathSafe, normalizeProjectId } from './helpers'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'

// ============================================================
// IPC handler 注册
// ============================================================

/**
 * 注册 style:* / preset:* 频道的 IPC handler
 *
 * 频道列表(18 个):
 * - style:list/save/delete — 风格卡 CRUD
 * - preset:list/save/delete — 预设方案 CRUD
 * - style:apply/get-active/set-active-for-project/get-active-for-project — 风格激活管理
 * - style:update-config — 更新风格卡配置
 * - style:adopt-branch/adopt-result/load-history — 生成结果采用与历史
 * - style:import/export — 风格卡导入导出
 * - style:analyze/generate-from-text — 风格分析与自动生成
 */
export function registerStyleIpcHandlers(_ctx: IpcContext): void {
  // ============================================================
  // 风格卡 CRUD(Task B3: 迁移到 style_roles 表)
  // ============================================================

  // style:list — 查询所有未删除的风格卡（支持按 projectId 过滤，与 character:list 对称）
  ipcMain.handle('style:list', withErrorHandler(async (_event, projectId?: string) => {
    logger.debug('ipc', `style:list projectId=${projectId || '(未指定)'}`)
    try {
      const sql = projectId
        ? 'SELECT * FROM style_roles WHERE is_deleted = 0 AND project_id = ? ORDER BY updated_at DESC'
        : 'SELECT * FROM style_roles WHERE is_deleted = 0 ORDER BY updated_at DESC'
      const rows = projectId
        ? getDatabaseService().query<any>(sql, [projectId])
        : getDatabaseService().query<any>(sql)
      const cards = rows.map(styleRowToCard)
      logger.info('ipc', `style:list 返回 ${cards.length} 张风格卡 (projectId=${projectId || '全部'})`)
      return cards
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `style:list 失败: ${msg}`, (err as Error).stack)
      return []
    }
  }, '加载风格卡列表失败'))

  // style:save — UPSERT 风格卡
  ipcMain.handle('style:save', withErrorHandler(async (_event, card: any) => {
    logger.debug('ipc', `style:save id=${card?.id}, name=${card?.name}`)
    try {
      if (!card || !card.id || !card.name) {
        return { success: false, error: '风格卡数据不完整,缺少 id 或 name' }
      }
      const db = getDatabaseService()
      // 规范化 projectId:若为空则使用默认项目,避免 FOREIGN KEY 约束失败
      const normalizedProjectId = normalizeProjectId(card.projectId)
      if (card.projectId !== normalizedProjectId) {
        logger.warn('ipc', `风格卡 projectId 为空,已回退到默认项目: id=${DEFAULT_PROJECT_ID}`)
        card.projectId = normalizedProjectId
      }
      const row = styleCardToRow(card)
      db.execute(
        `INSERT INTO style_roles (id, project_id, name, description, config, style_fingerprint_json, structural_style_json, author_fingerprint_json, narrative_constraint_json, created_at, updated_at, is_deleted)
         VALUES (@id, @project_id, @name, @description, @config, @style_fingerprint_json, @structural_style_json, @author_fingerprint_json, @narrative_constraint_json, @created_at, @updated_at, 0)
         ON CONFLICT(id) DO UPDATE SET
           project_id = excluded.project_id,
           name = excluded.name,
           description = excluded.description,
           config = excluded.config,
           style_fingerprint_json = excluded.style_fingerprint_json,
           structural_style_json = excluded.structural_style_json,
           author_fingerprint_json = excluded.author_fingerprint_json,
           narrative_constraint_json = excluded.narrative_constraint_json,
           updated_at = excluded.updated_at,
           is_deleted = 0,
           deleted_at = NULL`,
        [row]
      )
      logger.info('ipc', `style:save 成功 id=${card.id}`)
      return { success: true, id: card.id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `style:save 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `保存风格卡失败: ${msg}` }
    }
  }, '保存风格卡失败'))

  // style:delete — 删除风格卡(软删除)
  ipcMain.handle('style:delete', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `style:delete id=${id}`)
    try {
      getDatabaseService().execute('UPDATE style_roles SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ?', [id])
      logger.info('ipc', `style:delete 成功 id=${id}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `style:delete 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `删除风格卡失败: ${msg}` }
    }
  }, '删除风格卡失败'))

  // ============================================================
  // 创作预设方案（深度分析提取，与角色卡/世界书/风格卡并列）
  // ============================================================

  // preset:list — 查询项目下所有未删除的预设方案
  ipcMain.handle('preset:list', withErrorHandler(async (_event, projectId?: string) => {
    logger.debug('ipc', `preset:list projectId=${projectId || '(未指定)'}`)
    try {
      const db = getDatabaseService()
      const normalizedProjectId = projectId ? normalizeProjectId(projectId) : DEFAULT_PROJECT_ID
      const rows = db.query<PresetRow>(
        `SELECT * FROM presets WHERE project_id = ? AND is_deleted = 0 ORDER BY created_at DESC`,
        [normalizedProjectId]
      )
      const cards: PresetCard[] = rows.map(presetRowToCard)
      logger.info('ipc', `preset:list 返回 ${cards.length} 个预设 (projectId=${normalizedProjectId})`)
      return cards
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `preset:list 失败: ${msg}`, (err as Error).stack)
      return []
    }
  }, '加载预设列表失败'))

  // preset:save — UPSERT 预设方案
  ipcMain.handle('preset:save', withErrorHandler(async (_event, card: PresetCard) => {
    logger.debug('ipc', `preset:save id=${card?.id}, name=${card?.name}`)
    try {
      if (!card || !card.id || !card.name) {
        return { success: false, error: '预设数据不完整,缺少 id 或 name' }
      }
      const db = getDatabaseService()
      const normalizedProjectId = normalizeProjectId(card.projectId)
      if (card.projectId !== normalizedProjectId) {
        logger.warn('ipc', `预设 projectId 为空,已回退到默认项目: id=${DEFAULT_PROJECT_ID}`)
        card.projectId = normalizedProjectId
      }
      const now = Date.now()
      db.execute(
        `INSERT INTO presets (id, project_id, name, description, control_items_json, source, created_at, updated_at, is_deleted)
         VALUES (@id, @project_id, @name, @description, @control_items_json, @source, @created_at, @updated_at, 0)
         ON CONFLICT(id) DO UPDATE SET
           project_id = excluded.project_id,
           name = excluded.name,
           description = excluded.description,
           control_items_json = excluded.control_items_json,
           source = excluded.source,
           updated_at = excluded.updated_at,
           is_deleted = 0,
           deleted_at = NULL`,
        [{
          id: card.id,
          project_id: card.projectId,
          name: card.name,
          description: card.description || '',
          control_items_json: JSON.stringify(card.controlItems || {}),
          source: card.source || 'distill',
          created_at: card.createdAt || now,
          updated_at: now,
        }]
      )
      logger.info('ipc', `preset:save 成功 id=${card.id}`)
      return { success: true, id: card.id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `preset:save 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `保存预设失败: ${msg}` }
    }
  }, '保存预设失败'))

  // preset:delete — 删除预设方案（软删除）
  ipcMain.handle('preset:delete', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `preset:delete id=${id}`)
    try {
      getDatabaseService().execute('UPDATE presets SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ?', [id])
      logger.info('ipc', `preset:delete 成功 id=${id}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `preset:delete 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `删除预设失败: ${msg}` }
    }
  }, '删除预设失败'))

  // style:apply — 标记当前激活风格(style_roles 表无 is_active 字段,改用 ConfigStore 持久化)
  ipcMain.handle('style:apply', withErrorHandler(async (_event, id: string) => {
    if (!id || typeof id !== 'string') {
      return { success: false, error: '风格卡 ID 无效' }
    }
    logger.debug('ipc', `style:apply id=${id}`)
    getConfigStore().set('activeStyleId', id)
    logger.info('ipc', `style:apply 成功 id=${id}`)
    return { success: true }
  }, '应用风格卡失败'))

  // style:get-active — 读取 ConfigStore 中持久化的 activeStyleId(D5)
  // 供前端 loadStyleCards 在加载列表后恢复上次选中的风格卡
  ipcMain.handle('style:get-active', withErrorHandler(async () => {
    logger.debug('ipc', 'style:get-active')
    try {
      const activeStyleId = getConfigStore().get<string | null>('activeStyleId', null)
      logger.info('ipc', `style:get-active 返回 id=${activeStyleId || '(无)'}`)
      return { success: true, activeStyleId }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `style:get-active 失败: ${msg}`, (err as Error).stack)
      return { success: false, activeStyleId: null, error: `获取激活风格卡失败: ${msg}` }
    }
  }, '获取激活风格卡失败'))

  // P1-04: 风格激活按项目持久化
  // style:set-active-for-project — 设置指定项目的激活风格卡 ID(写入 projects.active_style_id)
  ipcMain.handle('style:set-active-for-project', withErrorHandler(async (_event, projectId: string, styleId: string | null) => {
    logger.debug('ipc', `style:set-active-for-project projectId=${projectId} styleId=${styleId || '(null)'}`)
      if (!projectId || typeof projectId !== 'string') {
        return { success: false, error: 'projectId 不能为空' }
      }
      getDatabaseService().execute(
        'UPDATE projects SET active_style_id = ?, updated_at = ? WHERE id = ?',
        [styleId ?? null, Date.now(), projectId]
      )
      logger.info('ipc', `style:set-active-for-project 成功 projectId=${projectId} styleId=${styleId || '(null)'}`)
      return { success: true }
  }, '设置项目激活风格卡失败'))

  // P1-04: style:get-active-for-project — 读取指定项目的激活风格卡 ID
  ipcMain.handle('style:get-active-for-project', withErrorHandler(async (_event, projectId: string) => {
    logger.debug('ipc', `style:get-active-for-project projectId=${projectId}`)
    try {
      if (!projectId || typeof projectId !== 'string') {
        return { success: false, activeStyleId: null, error: 'projectId 不能为空' }
      }
      const rows = getDatabaseService().query<{ active_style_id: string | null }>(
        'SELECT active_style_id FROM projects WHERE id = ? AND is_deleted = 0',
        [projectId]
      )
      const activeStyleId = rows.length > 0 ? rows[0].active_style_id : null
      logger.info('ipc', `style:get-active-for-project 返回 projectId=${projectId} id=${activeStyleId || '(无)'}`)
      return { success: true, activeStyleId }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `style:get-active-for-project 失败: ${msg}`, (err as Error).stack)
      return { success: false, activeStyleId: null, error: `获取项目激活风格卡失败: ${msg}` }
    }
  }, '获取项目激活风格卡失败'))

  // ============================================================
  // §9.3 风格管理 IPC 补全(Phase D 遗漏项)
  // ============================================================

  // style:update-config — 更新风格卡 StyleConfig(部分字段)
  ipcMain.handle('style:update-config', withErrorHandler(async (_event, payload: { styleId: string; config: any }) => {
    logger.debug('ipc', `style:update-config id=${payload?.styleId}`)
      if (!payload?.styleId || !payload?.config) {
        return { success: false, error: '参数不完整' }
      }
      const db = getDatabaseService()
      const row = db.queryOne<{ config: string }>(
        'SELECT config FROM style_roles WHERE id = ? AND is_deleted = 0',
        [payload.styleId]
      )
      if (!row) {
        return { success: false, error: '风格卡不存在' }
      }
      let currentConfig: any = {}
      try { currentConfig = JSON.parse(row.config || '{}') } catch { currentConfig = {} }
      const merged = { ...currentConfig, ...payload.config }
      db.execute(
        'UPDATE style_roles SET config = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(merged), Date.now(), payload.styleId]
      )
      logger.info('ipc', `style:update-config 成功 id=${payload.styleId}`)
      return { success: true }
  }, '更新风格配置失败'))

  // style:adopt-branch — 标记采用的分支(更新 generation_results.adopted_branch_index)
  ipcMain.handle('style:adopt-branch', withErrorHandler(async (_event, payload: { branchId: string; resultId?: string }) => {
    logger.debug('ipc', `style:adopt-branch branchId=${payload?.branchId}`)
      if (!payload?.branchId) {
        return { success: false, error: 'branchId 不能为空' }
      }
      const db = getDatabaseService()
      // 查找包含该 branch 的 generation_result
      const rows = db.query<{ id: string; branches: string }>(
        'SELECT id, branches FROM generation_results ORDER BY created_at DESC LIMIT 50'
      )
      let foundResultId: string | null = null
      let foundIndex = -1
      for (const r of rows) {
        try {
          const branches = JSON.parse(r.branches || '[]')
          const idx = branches.findIndex((b: any) => b.id === payload.branchId)
          if (idx >= 0) {
            foundResultId = r.id
            foundIndex = idx
            break
          }
        } catch (err) {
          logger.error('ipc', `style:adopt-branch 分支数据解析失败 resultId=${r.id}: ${(err as Error).message}`, (err as Error).stack)
          return { success: false, error: '分支数据解析失败' }
        }
      }
      if (foundResultId) {
        db.execute(
          'UPDATE generation_results SET adopted_branch_index = ? WHERE id = ?',
          [foundIndex, foundResultId]
        )
        logger.info('ipc', `style:adopt-branch 成功 resultId=${foundResultId}, index=${foundIndex}`)
        return { success: true }
      }
      return { success: false, error: '未找到包含该分支的生成结果' }
  }, '采用分支失败'))

  // style:adopt-result — 采用生成结果(整体文本)写入编辑器
  ipcMain.handle('style:adopt-result', withErrorHandler(async (_event, payload: { result: string; chapterId?: string }) => {
    logger.debug('ipc', `style:adopt-result textLength=${payload?.result?.length || 0}`)
      if (!payload?.result) {
        return { success: false, error: 'result 不能为空' }
      }
      // 如果提供了 chapterId,追加到章节内容
      if (payload.chapterId) {
        const db = getDatabaseService()
        const row = db.queryOne<{ content: string }>(
          'SELECT content FROM chapters WHERE id = ? AND is_deleted = 0',
          [payload.chapterId]
        )
        if (row) {
          const newContent = (row.content || '') + '\n\n' + payload.result
          db.execute(
            'UPDATE chapters SET content = ?, updated_at = ? WHERE id = ?',
            [newContent, Date.now(), payload.chapterId]
          )
          logger.info('ipc', `style:adopt-result 已追加到章节 ${payload.chapterId}`)
        }
      }
      return { success: true }
  }, '采用结果失败'))

  // style:load-history — 加载历史生成记录(返回最近 N 条)
  // P2 修复:新增可选 styleId 参数,按风格卡过滤历史记录
  ipcMain.handle('style:load-history', withErrorHandler(async (_event, payload: { historyId?: string; limit?: number; styleId?: string }) => {
    logger.debug('ipc', `style:load-history historyId=${payload?.historyId || 'all'} styleId=${payload?.styleId || 'all'}`)
      const db = getDatabaseService()
      if (payload?.historyId) {
        // 加载单条历史
        const row = db.queryOne<{ id: string; style_id: string; input: string; output: string; branches: string; created_at: number }>(
          'SELECT id, style_id, input, output, branches, created_at FROM generation_results WHERE id = ?',
          [payload.historyId]
        )
        if (!row) {
          return { success: false, error: '历史记录不存在' }
        }
        let branches: any[] = []
        try { branches = JSON.parse(row.branches || '[]') } catch { branches = [] }
        return {
          success: true,
          data: {
            id: row.id,
            styleId: row.style_id,
            input: row.input,
            output: row.output,
            branches,
            createdAt: row.created_at,
          },
        }
      }
      // 加载历史列表(可选按 styleId 过滤)
      const limit = Math.min(Math.max(payload?.limit || 50, 1), 200)
      const rows = payload?.styleId
        ? db.query<{ id: string; style_id: string; input: string; output: string; created_at: number }>(
            'SELECT id, style_id, input, output, created_at FROM generation_results WHERE style_id = ? ORDER BY created_at DESC LIMIT ?',
            [payload.styleId, limit]
          )
        : db.query<{ id: string; style_id: string; input: string; output: string; created_at: number }>(
            'SELECT id, style_id, input, output, created_at FROM generation_results ORDER BY created_at DESC LIMIT ?',
            [limit]
          )
      logger.info('ipc', `style:load-history 返回 ${rows.length} 条`)
      return {
        success: true,
        data: rows.map(r => ({
          id: r.id,
          styleId: r.style_id,
          input: r.input,
          output: r.output,
          createdAt: r.created_at,
        })),
      }
  }, '加载历史失败'))

  // D12: style:import — 从 JSON 文件导入风格卡
  // 接收 { filePath, projectId },读取 JSON 文件并 UPSERT 到 style_roles 表
  ipcMain.handle('style:import', withErrorHandler(async (_event, payload: { filePath: string; projectId: string }) => {
    logger.debug('ipc', `style:import filePath=${payload?.filePath}, projectId=${payload?.projectId}`)
      if (!payload || !payload.filePath) {
        return { success: false, error: '缺少 filePath 参数' }
      }
      if (!isPathSafe(payload.filePath)) {
        return { success: false, error: '文件路径不在允许范围内' }
      }
      // 读取 JSON 文件内容
      const raw = fs.readFileSync(payload.filePath, 'utf-8')
      let card: any
      try {
        card = JSON.parse(raw)
      } catch (parseErr) {
        return { success: false, error: `JSON 解析失败: ${(parseErr as Error).message}` }
      }
      // 校验风格卡必要字段
      if (!card || !card.id || !card.name) {
        return { success: false, error: '风格卡数据不完整,缺少 id 或 name' }
      }
      // 覆盖 projectId 为传入值(规范化空值)
      card.projectId = payload.projectId || normalizeProjectId(payload.projectId)
      const db = getDatabaseService()
      const row = styleCardToRow(card)
      // UPSERT 到 style_roles 表(与 style:save 相同的逻辑)
      db.execute(
        `INSERT INTO style_roles (id, project_id, name, description, config, style_fingerprint_json, structural_style_json, author_fingerprint_json, narrative_constraint_json, created_at, updated_at, is_deleted)
         VALUES (@id, @project_id, @name, @description, @config, @style_fingerprint_json, @structural_style_json, @author_fingerprint_json, @narrative_constraint_json, @created_at, @updated_at, 0)
         ON CONFLICT(id) DO UPDATE SET
           project_id = excluded.project_id,
           name = excluded.name,
           description = excluded.description,
           config = excluded.config,
           style_fingerprint_json = excluded.style_fingerprint_json,
           structural_style_json = excluded.structural_style_json,
           author_fingerprint_json = excluded.author_fingerprint_json,
           narrative_constraint_json = excluded.narrative_constraint_json,
           updated_at = excluded.updated_at,
           is_deleted = 0,
           deleted_at = NULL`,
        [row]
      )
      logger.info('ipc', `style:import 成功 id=${card.id}`)
      return { success: true, id: card.id }
  }, '导入风格卡失败'))

  // D13: style:export — 导出风格卡到 JSON 文件
  // 接收 { styleId, filePath },从 style_roles 表读取并写入 JSON 文件
  ipcMain.handle('style:export', withErrorHandler(async (_event, payload: { styleId: string; filePath: string }) => {
    logger.debug('ipc', `style:export styleId=${payload?.styleId}, filePath=${payload?.filePath}`)
      if (!payload || !payload.styleId || !payload.filePath) {
        return { success: false, error: '缺少 styleId 或 filePath 参数' }
      }
      if (!isPathSafe(payload.filePath)) {
        return { success: false, error: '文件路径不在允许范围内' }
      }
      const db = getDatabaseService()
      const rows = db.query<any>('SELECT * FROM style_roles WHERE id = ? AND is_deleted = 0', [payload.styleId])
      if (rows.length === 0) {
        return { success: false, error: `未找到风格卡: id=${payload.styleId}` }
      }
      // 转换为风格卡对象格式
      const card = styleRowToCard(rows[0])
      // 序列化为 JSON(带版本号和导出时间,便于辨识)
      const jsonContent = JSON.stringify({
        version: '1.0',
        exportedAt: new Date().toISOString(),
        ...card,
      }, null, 2)
      fs.writeFileSync(payload.filePath, jsonContent, 'utf-8')
      logger.info('ipc', `style:export 成功 id=${payload.styleId}, filePath=${payload.filePath}`)
      return { success: true }
  }, '导出风格卡失败'))

  // style:analyze — 调用 LLM 分析文本写作风格,返回四层风格指纹(deep-style-engine Task 2 / 四层风格指纹升级)
  // 返回 { success, fingerprint, structuralStyle?, authorFingerprint?, narrativeConstraint?, error? }
  // - fingerprint: 第三层技术性风格指纹(必填,9 字段)
  // - structuralStyle: 第二层结构性子风格(可选,LLM 未返回时为 undefined)
  // - authorFingerprint: 第一层作者思想指纹(可选,LLM 未返回时为 undefined)
  // - narrativeConstraint: 第四层叙事约束指纹(可选,LLM 未返回时为 undefined)
  ipcMain.handle('style:analyze', withErrorHandler(async (_event, text: string) => {
    logger.info('ipc', `style:analyze start textLength=${text?.length || 0}`)
      if (!text || !text.trim()) {
        return { success: false, error: '分析文本不能为空' }
      }

      // 从 ConfigStore 读取 apiConfig,默认回退到 deepseek-v4-flash
      const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', {
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-v4-flash',
        apiKey: '',
        maxConcurrency: 3,
        timeout: 30000,
        provider: 'openai' as const,
      })

      // 四层风格指纹升级: analyzeStyle 返回 { styleFingerprint, structuralStyle?, authorFingerprint?, narrativeConstraint? }
      const analysisResult = await analyzeStyle(text, apiConfig)
      logger.info('ipc', `style:analyze done, structuralStyle=${analysisResult.structuralStyle ? 'present' : 'absent'}, authorFingerprint=${analysisResult.authorFingerprint ? 'present' : 'absent'}, narrativeConstraint=${analysisResult.narrativeConstraint ? 'present' : 'absent'}`)
      return {
        success: true,
        fingerprint: analysisResult.styleFingerprint,
        structuralStyle: analysisResult.structuralStyle,
        authorFingerprint: analysisResult.authorFingerprint,
        narrativeConstraint: analysisResult.narrativeConstraint,
      }
  }, '风格分析失败'))

  // style:generate-from-text — 从文本自动生成完整风格卡
  // P2 修复:新增风格自动识别功能,一键从文本生成风格卡
  // 流程:1. 调用 LLM 分析文本风格 → 2. 提取代表性示例文本 → 3. 生成风格卡并保存到 DB
  // Task 12: 新增可选 projectId 参数,未传入时从 ConfigStore 的 lastOpenedProjectId 获取当前项目,
  //          避免总是回退到默认项目导致风格卡挂载到错误项目
  ipcMain.handle('style:generate-from-text', withErrorHandler(async (_event, text: string, name?: string, projectId?: string) => {
    logger.info('ipc', `style:generate-from-text start textLength=${text?.length || 0}`)
      if (!text || !text.trim()) {
        return { success: false, error: '文本不能为空' }
      }

      const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', {
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-v4-flash',
        apiKey: '',
        maxConcurrency: 3,
        timeout: 30000,
        provider: 'openai' as const,
      })

      // 1. 分析风格指纹(三层风格指纹升级: 返回 styleFingerprint + structuralStyle? + authorFingerprint?)
      const analysisResult = await analyzeStyle(text, apiConfig)
      const fingerprint = analysisResult.styleFingerprint

      // 2. 让 LLM 生成风格卡描述和示例文本
      const genPrompt = `你是一位文学风格分析专家。请分析以下文本的写作风格,生成一个风格卡描述和代表性示例文本。

要求:
1. description: 一段50-100字的风格描述,概括该文本的核心文风特征(句式、用词、节奏、情感基调)
2. sampleText: 从原文中提取或改写一段200-400字的代表性片段,体现该风格的核心特征

只输出 JSON 对象,不要包含其他文本或代码块标记。格式:
{"description":"...","sampleText":"..."}`

      const genMessages: ChatMessage[] = [
        { role: 'system', content: genPrompt },
        { role: 'user', content: text.slice(0, 6000) },
      ]
      // Task 9b: 根据输入文本长度与模型提供者计算动态超时,避免长文本生成超时
      apiConfig.timeout = computeDynamicTimeout(text.length, apiConfig.modelProvider === 'local', apiConfig.maxTokens)
      const genResponse = await getLLMService().callLLM(genMessages, apiConfig, undefined, undefined, 0.3)

      let description = '自动生成的风格卡'
      let sampleText = text.slice(0, 300)
      try {
        const cleaned = genResponse.replace(/```(?:json)?\s*/g, '').replace(/```\s*/g, '').trim()
        const parsed = JSON.parse(cleaned)
        if (parsed.description) description = parsed.description
        if (parsed.sampleText) sampleText = parsed.sampleText
      } catch {
        // JSON 解析失败,使用默认值
        logger.warn('ipc', 'style:generate-from-text: LLM 响应 JSON 解析失败,使用默认值')
      }

      // 3. 构建风格卡并保存到 DB
      const now = Date.now()
      // P0 修复:必须写入 projectId,否则 styleCardToRow 写入空字符串,触发 FOREIGN KEY 约束失败
      // 四层风格指纹升级: 写入 styleFingerprint + structuralStyle? + authorFingerprint? + narrativeConstraint? 到风格卡
      // Task 12: projectId 优先使用调用方传入值,未传入时从 ConfigStore 的 lastOpenedProjectId 获取当前项目,
      //          避免总是回退到默认项目导致风格卡挂载到错误项目
      const resolvedProjectId = projectId || getConfigStore().get<string | null>('lastOpenedProjectId', null)
      const styleCard = {
        id: `style-${now}`,
        name: name || `自动生成风格-${new Date(now).toLocaleString('zh-CN')}`,
        description,
        sampleText,
        projectId: normalizeProjectId(resolvedProjectId),
        parameters: {
          length: 500,
          creativity: 0.7,
          temperature: 0.7,
          topP: 0.9,
          frequencyPenalty: 0,
          presencePenalty: 0,
        },
        styleFingerprint: fingerprint,
        // 三层风格指纹升级: 第二层结构性子风格(LLM 未返回时为 undefined, styleCardToRow 会写入 NULL)
        structuralStyle: analysisResult.structuralStyle,
        // 三层风格指纹升级: 第一层作者思想指纹(LLM 未返回时为 undefined, styleCardToRow 会写入 NULL)
        authorFingerprint: analysisResult.authorFingerprint,
        // 四层风格指纹升级: 第四层叙事约束指纹(LLM 未返回时为 undefined, styleCardToRow 会写入 NULL)
        narrativeConstraint: analysisResult.narrativeConstraint,
        createdAt: now,
        updatedAt: now,
      }

      // 保存到 style_roles 表(与 style:save 的 INSERT 语句保持一致)
      const db = getDatabaseService()
      const row = styleCardToRow(styleCard)
      db.execute(
        `INSERT INTO style_roles (id, project_id, name, description, config, style_fingerprint_json, structural_style_json, author_fingerprint_json, narrative_constraint_json, created_at, updated_at, is_deleted)
         VALUES (@id, @project_id, @name, @description, @config, @style_fingerprint_json, @structural_style_json, @author_fingerprint_json, @narrative_constraint_json, @created_at, @updated_at, 0)`,
        [row]
      )

      logger.info('ipc', `style:generate-from-text 成功 id=${styleCard.id}`)
      return { success: true, styleCard }
  }, '生成风格卡失败'))
}
