// electron-main/ipc/project.ts
// Task 7: project:* 频道 —— 项目切换/创建/打开/删除/统计/导出/导入
// ============================================================

import { ipcMain, dialog, app } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import { randomUUID } from 'node:crypto'
import JSZip from 'jszip'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { getConfigStore } from '../services/ConfigStore'
import { withErrorHandler, mapSqliteError } from '../ipc-utils'
import { DEFAULT_PROJECT_ID, diskFullError } from './helpers'
import type { IpcContext } from './types'
import type {
  ProjectRow,
  CharacterRow,
  CharacterFieldRow,
  CharacterRelationRow,
  ChapterRow,
  WorldbookRow,
  ChatMessageRow,
  ProjectImportMeta,
} from '../types'

// 本地 DB 行类型(仅在 project.ts 使用,snake_case)
interface VolumeRow { id: string; project_id: string; title: string; order: number; created_at: number; updated_at: number }
interface StyleRoleRow { id: string; project_id: string; name: string; description: string; config: string | null; style_fingerprint_json: string | null; structural_style_json: string | null; author_fingerprint_json: string | null; narrative_constraint_json: string | null; created_at: number; updated_at: number }
interface WorldbookRelationRow { id: string; project_id: string; char_a_id: string; char_b_id: string; char_a_name: string; char_b_name: string; public_pattern: string; private_pattern: string; inertia_action: string; keywords: string; conflict_tags: string | null; created_at: number; updated_at: number }
interface PresetRow { id: string; project_id: string; name: string; description: string; control_items_json: string; source: string; created_at: number; updated_at: number }
interface InjectStatRow { id: string; entry_id: string; chapter_id: string; chapter_title: string; count: number; last_injected_at: number }
interface GenerationResultRow { id: string; style_id: string; input: string; output: string | null; branches: string | null; adopted_branch_index: number; created_at: number }
interface AiTaskRow { id: string; type: string; status: string; progress: number; progress_text: string | null; result: string | null; error: string | null; started_at: number; completed_at: number | null }

/**
 * 注册 project:* 频道的 IPC handler。
 */
export function registerProjectIpcHandlers(ctx: IpcContext): void {
  const { mainWindow, importMetaCache } = ctx

  // ------------------------------------------------------------
  // Task D5: project:switch/create/open IPC
  // ------------------------------------------------------------

  // project:switch — 切换当前项目(更新 ConfigStore 的 lastOpenedProjectId)
  ipcMain.handle('project:switch', withErrorHandler(async (_event, projectId: string) => {
    logger.debug('ipc', `project:switch projectId=${projectId}`)
    try {
      if (!projectId) {
        return { success: false, error: '项目 ID 不能为空' }
      }
      const db = getDatabaseService()
      // 校验项目是否存在
      const row = db.queryOne<{ id: string }>(
        'SELECT id FROM projects WHERE id = ? AND is_deleted = 0',
        [projectId]
      )
      if (!row) {
        return { success: false, error: '项目不存在' }
      }
      getConfigStore().set('lastOpenedProjectId', projectId)
      logger.info('ipc', `project:switch 成功 projectId=${projectId}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:switch 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `切换项目失败: ${msg}` }
    }
  }, '切换项目失败'))

  // project:create — 创建新项目(INSERT 到 projects 表)
  // B4/B5 修复: 同时创建默认卷和第一章,确保新项目可立即保存内容
  ipcMain.handle('project:create', withErrorHandler(async (_event, data: { name: string; path?: string; targetWordCount?: number }) => {
    logger.debug('ipc', `project:create name=${data?.name}`)
    try {
      if (!data?.name) {
        return { success: false, error: '项目名称不能为空' }
      }
      const db = getDatabaseService()
      const id = randomUUID()
      const now = Date.now()
      // B4/B5 修复: 创建默认卷和第一章,确保新项目可立即保存内容
      const volumeId = `vol-${now}-${Math.random().toString(36).slice(2, 8)}`
      const chapterId = `ch-${now}-${Math.random().toString(36).slice(2, 8)}`
      // Task 7: 用事务包裹 4 条写入,失败时自动回滚,避免产生孤儿 project 记录
      db.transaction(() => {
        db.execute(
          `INSERT INTO projects (id, name, path, created_at, updated_at, word_count, target_word_count, current_chapter_id, current_volume_id, settings, is_deleted)
           VALUES (?, ?, ?, ?, ?, 0, ?, NULL, NULL, NULL, 0)`,
          [id, data.name, data.path || '', now, now, data.targetWordCount || 200000]
        )
        db.execute(
          `INSERT INTO volumes (id, project_id, title, "order", created_at, updated_at)
           VALUES (?, ?, '默认卷', 0, ?, ?)`,
          [volumeId, id, now, now]
        )
        db.execute(
          `INSERT INTO chapters (id, volume_id, title, content, word_count, "order", tags, created_at, updated_at, is_deleted)
           VALUES (?, ?, '第一章', '', 0, 0, NULL, ?, ?, 0)`,
          [chapterId, volumeId, now, now]
        )
        // 更新项目的 current_chapter_id 和 current_volume_id
        db.execute(
          `UPDATE projects SET current_chapter_id = ?, current_volume_id = ? WHERE id = ?`,
          [chapterId, volumeId, id]
        )
      })
      // 自动切换到新项目
      getConfigStore().set('lastOpenedProjectId', id)
      logger.info('ipc', `project:create 成功 id=${id}, name=${data.name}, chapterId=${chapterId}, volumeId=${volumeId}`)
      return { success: true, id, chapterId }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:create 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `创建项目失败: ${msg}` }
    }
  }, '创建项目失败'))

  // project:open — 打开项目(同 switch,但可触发文件选择对话框)
  ipcMain.handle('project:open', withErrorHandler(async (_event, projectId?: string) => {
    logger.debug('ipc', `project:open projectId=${projectId || '(未指定)'}`)
    try {
      const db = getDatabaseService()
      // 未指定 projectId 时,弹出文件选择对话框让用户选择项目数据库文件
      if (!projectId) {
        if (!mainWindow || mainWindow.isDestroyed()) {
          return { success: false, error: '窗口未就绪,无法打开文件选择对话框' }
        }
        const result = await dialog.showOpenDialog(mainWindow, {
          title: '打开项目',
          properties: ['openFile'],
          filters: [{ name: '数据库文件', extensions: ['db'] }],
        })
        if (result.canceled || result.filePaths.length === 0) {
          return { success: false, error: '用户取消选择' }
        }
        const filePath = result.filePaths[0]
        // 通过文件路径反查项目(目前简化处理:仅记录日志,实际项目仍按 ID 切换)
        logger.info('ipc', `project:open 用户选择文件: ${filePath}`)
        return { success: false, error: '暂不支持通过文件路径打开项目,请使用项目 ID' }
      }
      // 校验项目是否存在
      const row = db.queryOne<{ id: string }>(
        'SELECT id FROM projects WHERE id = ? AND is_deleted = 0',
        [projectId]
      )
      if (!row) {
        return { success: false, error: '项目不存在' }
      }
      getConfigStore().set('lastOpenedProjectId', projectId)
      logger.info('ipc', `project:open 成功 projectId=${projectId}`)
      return { success: true, id: projectId }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:open 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `打开项目失败: ${msg}` }
    }
  }, '打开项目失败'))

  // project:delete — 删除项目(软删除,可从回收站恢复)
  ipcMain.handle('project:delete', withErrorHandler(async (_event, projectId: string) => {
    logger.debug('ipc', `project:delete projectId=${projectId}`)
    try {
      if (!projectId) {
        return { success: false, error: '项目 ID 不能为空' }
      }
      const db = getDatabaseService()
      // 禁止删除默认项目
      if (projectId === DEFAULT_PROJECT_ID) {
        return { success: false, error: '默认项目不能删除' }
      }
      // 软删除项目 + 级联清理所有子表（原子事务）
      // 与 project:import overwrite 策略保持一致(见下方级联清理块)
      db.transaction(() => {
        db.execute(
          `UPDATE projects SET is_deleted = 1, deleted_at = datetime('now') WHERE id = ?`,
          [projectId]
        )
        db.execute(
          `UPDATE characters SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
          [projectId]
        )
        // character_fields / character_relations:软删除(迁移 014 已添加 is_deleted 列)
        db.execute(
          `UPDATE character_fields SET is_deleted = 1, deleted_at = datetime('now') WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?) AND is_deleted = 0`,
          [projectId]
        )
        db.execute(
          `UPDATE character_relations SET is_deleted = 1, deleted_at = datetime('now') WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?) AND is_deleted = 0`,
          [projectId]
        )
        db.execute(
          `UPDATE worldbook_entries SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
          [projectId]
        )
        db.execute(
          `UPDATE style_roles SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
          [projectId]
        )
        // worldbook_relations(P2 关系网络):软删除,符合软删除铁律
        db.execute(
          `UPDATE worldbook_relations SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
          [projectId]
        )
        // volumes: 软删除(migration 018 已添加 is_deleted 列),与 chapters 一同软删除
        db.execute(
          `UPDATE volumes SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
          [projectId]
        )
        // chapters: 软删除(通过 volumes 子查询定位项目的所有章节)
        db.execute(
          `UPDATE chapters SET is_deleted = 1, deleted_at = datetime('now') WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?) AND is_deleted = 0`,
          [projectId]
        )
        // chat_messages: 软删除(migration 018 已添加 is_deleted 列),支持回收站恢复剧场历史
        db.execute(
          `UPDATE chat_messages SET is_deleted = 1, deleted_at = datetime('now') WHERE chapter_id IN (SELECT id FROM chapters WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?)) AND is_deleted = 0`,
          [projectId]
        )
        // presets: 软删除(migration 013 已有 is_deleted 列)
        db.execute(
          `UPDATE presets SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
          [projectId]
        )
        // worldbook_inject_stats / generation_results: 无 is_deleted 列,硬删除(与 import-confirm 策略一致)
        db.execute(
          `DELETE FROM worldbook_inject_stats WHERE entry_id IN (SELECT id FROM worldbook_entries WHERE project_id = ?)`,
          [projectId]
        )
        db.execute(
          `DELETE FROM generation_results WHERE style_id IN (SELECT id FROM style_roles WHERE project_id = ?)`,
          [projectId]
        )
      })
      logger.info('ipc', `project:delete 成功 projectId=${projectId}（含级联清理子资源）`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:delete 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `删除项目失败: ${msg}` }
    }
  }, '删除项目失败'))

  // project:rename — 重命名项目(UPDATE projects SET name = ? WHERE id = ?)
  ipcMain.handle('project:rename', withErrorHandler(async (_event, projectId: string, newName: string) => {
    logger.debug('ipc', `project:rename projectId=${projectId} newName=${newName}`)
    try {
      if (!projectId) {
        return { success: false, error: '项目 ID 不能为空' }
      }
      const trimmedName = (newName || '').trim()
      if (!trimmedName) {
        return { success: false, error: '项目名称不能为空' }
      }
      if (trimmedName.length > 100) {
        return { success: false, error: '项目名称不能超过 100 个字符' }
      }
      const db = getDatabaseService()
      // 校验项目是否存在(包括软删除的项目,允许重命名回收站中的项目)
      const row = db.queryOne<{ id: string }>(
        'SELECT id FROM projects WHERE id = ?',
        [projectId]
      )
      if (!row) {
        return { success: false, error: '项目不存在' }
      }
      db.execute(
        `UPDATE projects SET name = ?, updated_at = ? WHERE id = ?`,
        [trimmedName, Date.now(), projectId]
      )
      logger.info('ipc', `project:rename 成功 projectId=${projectId} newName=${trimmedName}`)
      return { success: true, name: trimmedName }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:rename 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `重命名项目失败: ${msg}` }
    }
  }, '重命名项目失败'))

  // ============================================================
  // S-01: 项目导出与导入
  // ============================================================

  // project:stats — 查询项目统计数据（供导出预览模态框展示）
  ipcMain.handle('project:stats', withErrorHandler(async (_event, projectId: string) => {
    try {
      if (!projectId || typeof projectId !== 'string') {
        return { success: false, error: 'projectId 不能为空' }
      }
      const db = getDatabaseService()

      const project = db.queryOne<ProjectRow>('SELECT * FROM projects WHERE id = ? AND is_deleted = 0', [projectId])
      if (!project) {
        return { success: false, error: '项目不存在或已删除' }
      }

      const characters = db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM characters WHERE project_id = ? AND is_deleted = 0',
        [projectId],
      )
      const worldbook = db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM worldbook_entries WHERE project_id = ? AND is_deleted = 0',
        [projectId],
      )
      const styles = db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM style_roles WHERE project_id = ? AND is_deleted = 0',
        [projectId],
      )
      const volumes = db.query<{ id: string }>('SELECT id FROM volumes WHERE project_id = ? AND is_deleted = 0', [projectId])
      const volumeIds = volumes.map(v => v.id)
      const chapterCount = volumeIds.length > 0
        ? db.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) as cnt FROM chapters WHERE volume_id IN (${volumeIds.map(() => '?').join(',')}) AND is_deleted = 0`,
            volumeIds,
          )?.cnt || 0
        : 0
      const chapterIds = volumeIds.length > 0
        ? db.query<{ id: string }>(
            `SELECT id FROM chapters WHERE volume_id IN (${volumeIds.map(() => '?').join(',')}) AND is_deleted = 0`,
            volumeIds,
          ).map(c => c.id)
        : []
      // Task 1: 实时聚合章节字数(projects.word_count 为死字段,从不更新)
      const wordCount = chapterIds.length > 0
        ? db.queryOne<{ total: number }>(
            `SELECT COALESCE(SUM(word_count), 0) as total FROM chapters WHERE id IN (${chapterIds.map(() => '?').join(',')}) AND is_deleted = 0`,
            chapterIds,
          )?.total || 0
        : 0
      const theaterCount = chapterIds.length > 0
        ? db.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) as cnt FROM chat_messages WHERE chapter_id IN (${chapterIds.map(() => '?').join(',')}) AND is_deleted = 0`,
            chapterIds,
          )?.cnt || 0
        : 0
      // 估算文件大小（ZIP 压缩前原始数据约 1KB/章 + 2KB/角色 + 1KB/世界书条目）
      const estimatedSizeMB = (
        (chapterCount * 1 + (characters?.cnt || 0) * 2 + (worldbook?.cnt || 0) * 1) / 1024
      )

      return {
        success: true,
        stats: {
          projectName: project.name || '未命名项目',
          wordCount,
          chapterCount,
          characterCount: characters?.cnt || 0,
          worldbookCount: worldbook?.cnt || 0,
          styleCount: styles?.cnt || 0,
          theaterCount,
          estimatedSizeMB: Math.max(0.01, estimatedSizeMB),
        },
      }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:stats 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `获取项目统计失败: ${msg}` }
    }
  }, '获取项目统计失败'))

  // project:export — 导出项目为 .sillynovel(ZIP)文件
  // options.mode: 'default'(默认目录) | 'custom'(另存为对话框)
  // options.targetDir: 自定义目录(仅 mode='custom' 时由对话框决定,此字段保留扩展)
  ipcMain.handle('project:export', withErrorHandler(async (_event, projectId: string, options?: { mode?: 'default' | 'custom' }) => {
    const mode = options?.mode === 'custom' ? 'custom' : 'default'
    logger.info('ipc', `project:export projectId=${projectId} mode=${mode}`)
    try {
      if (!projectId || typeof projectId !== 'string') {
        return { success: false, error: 'projectId 不能为空' }
      }
      const db = getDatabaseService()

      // 1. 查询项目元数据及关联数据(只读事务,保证数据一致性)
      let project: ProjectRow | undefined = undefined
      let characters: CharacterRow[] = []
      let characterFields: CharacterFieldRow[] = []
      let characterRelations: CharacterRelationRow[] = []
      let worldbook: WorldbookRow[] = []
      let worldbookRelations: WorldbookRelationRow[] = []
      let styles: StyleRoleRow[] = []
      let volumes: VolumeRow[] = []
      let chapters: ChapterRow[] = []
      let theater: ChatMessageRow[] = []
      let presets: PresetRow[] = []
      let injectStats: InjectStatRow[] = []
      let generationResults: GenerationResultRow[] = []
      let aiTasks: AiTaskRow[] = []

      db.transaction(() => {
        project = db.queryOne<ProjectRow>('SELECT * FROM projects WHERE id = ? AND is_deleted = 0', [projectId])
        characters = db.query<CharacterRow>('SELECT * FROM characters WHERE project_id = ? AND is_deleted = 0', [projectId])
        // 角色深度数据:character_fields / character_relations(通过 character_id IN (...) 批量查询)
        const characterIds = characters.map(c => c.id)
        characterFields = characterIds.length > 0
          ? db.query<CharacterFieldRow>(`SELECT * FROM character_fields WHERE character_id IN (${characterIds.map(() => '?').join(',')}) AND is_deleted = 0`, characterIds)
          : []
        characterRelations = characterIds.length > 0
          ? db.query<CharacterRelationRow>(`SELECT * FROM character_relations WHERE character_id IN (${characterIds.map(() => '?').join(',')}) AND is_deleted = 0`, characterIds)
          : []
        worldbook = db.query<WorldbookRow>('SELECT * FROM worldbook_entries WHERE project_id = ? AND is_deleted = 0', [projectId])
        // P2 关系网络(worldbook_relations):三级记忆架构的核心数据,必须随项目导出
        worldbookRelations = db.query<WorldbookRelationRow>('SELECT * FROM worldbook_relations WHERE project_id = ? AND is_deleted = 0', [projectId])
        styles = db.query<StyleRoleRow>('SELECT * FROM style_roles WHERE project_id = ? AND is_deleted = 0', [projectId])
        volumes = db.query<VolumeRow>('SELECT * FROM volumes WHERE project_id = ? AND is_deleted = 0 ORDER BY "order"', [projectId])
        const volumeIds = volumes.map(v => v.id)
        chapters = volumeIds.length > 0
          ? db.query<ChapterRow>(`SELECT * FROM chapters WHERE volume_id IN (${volumeIds.map(() => '?').join(',')}) AND is_deleted = 0 ORDER BY "order"`, volumeIds)
          : []
        // 剧场历史:通过 chapters → volumes → project 关联
        const chapterIds = chapters.map(c => c.id)
        theater = chapterIds.length > 0
          ? db.query<ChatMessageRow>(`SELECT * FROM chat_messages WHERE chapter_id IN (${chapterIds.map(() => '?').join(',')}) AND is_deleted = 0 ORDER BY timestamp`, chapterIds)
          : []
        // 创作预设方案:与角色卡/世界书/风格卡并列导出
        presets = db.query<PresetRow>('SELECT * FROM presets WHERE project_id = ? AND is_deleted = 0', [projectId])
        // OMNI-H0013: 补充 worldbook_inject_stats(通过 entry_id 关联 worldbook_entries,chapter_id 关联 chapters)
        const worldbookEntryIds = worldbook.map(w => w.id)
        injectStats = (worldbookEntryIds.length > 0 && chapterIds.length > 0)
          ? db.query<InjectStatRow>(
              `SELECT * FROM worldbook_inject_stats WHERE entry_id IN (${worldbookEntryIds.map(() => '?').join(',')}) AND chapter_id IN (${chapterIds.map(() => '?').join(',')})`,
              [...worldbookEntryIds, ...chapterIds]
            )
          : []
        // OMNI-H0013: 补充 generation_results(通过 style_id 关联 style_roles)
        const styleIds = styles.map(s => s.id)
        generationResults = styleIds.length > 0
          ? db.query<GenerationResultRow>(`SELECT * FROM generation_results WHERE style_id IN (${styleIds.map(() => '?').join(',')})`, styleIds)
          : []
        // L-03 修复: ai_tasks 无 project_id 列,全局导出会导致跨项目数据泄漏,
        // 且 ai_tasks 是运行时任务历史(非用户创作数据),不需要跨项目导出。
        // 导入时仍兼容旧版导出包中的 ai_tasks.json。
        aiTasks = []
      })

      if (!project) {
        return { success: false, error: '项目不存在或已删除' }
      }
      // TypeScript CFA 无法追踪 db.transaction 回调中的赋值,需类型断言恢复 ProjectRow 类型
      const projectData = project as ProjectRow

      // 3. 拼接 manuscript.md(按卷/章节顺序)
      const manuscriptParts: string[] = [`# ${projectData.name}\n`]
      for (const vol of volumes) {
        const volChapters = chapters.filter(c => c.volume_id === vol.id)
        if (volChapters.length > 0) {
          manuscriptParts.push(`\n## ${vol.title}\n`)
          for (const ch of volChapters) {
            manuscriptParts.push(`\n### ${ch.title}\n`)
            manuscriptParts.push(ch.content || '')
            manuscriptParts.push('')
          }
        }
      }
      const manuscript = manuscriptParts.join('\n')

      // 4. 构建 project_meta.json(含 volumes、chapters、presets 数据,供导入时恢复结构)
      const projectMeta = {
        project,
        volumes,
        chapters,
        presets,
        exportedAt: new Date().toISOString(),
        version: '1.0',
      }

      // 5. 打包为 ZIP
      const zip = new JSZip()
      zip.file('manuscript.md', manuscript)
      zip.file('characters.json', JSON.stringify(characters, null, 2))
      zip.file('character_fields.json', JSON.stringify(characterFields, null, 2))
      zip.file('character_relations.json', JSON.stringify(characterRelations, null, 2))
      zip.file('worldbook_relations.json', JSON.stringify(worldbookRelations, null, 2))
      zip.file('worldbook.json', JSON.stringify(worldbook, null, 2))
      zip.file('styles.json', JSON.stringify(styles, null, 2))
      zip.file('theater.json', JSON.stringify(theater, null, 2))
      // OMNI-H0013: 补充3张业务表的 JSON 导出
      zip.file('worldbook_inject_stats.json', JSON.stringify(injectStats, null, 2))
      zip.file('generation_results.json', JSON.stringify(generationResults, null, 2))
      zip.file('ai_tasks.json', JSON.stringify(aiTasks, null, 2))
      zip.file('project_meta.json', JSON.stringify(projectMeta, null, 2))

      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' })

      // 6. 决定保存路径
      // 过滤文件名非法字符,防止路径穿越
      const safeName = (projectData.name || '项目').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.\.+/g, '_')

      let targetPath: string
      if (mode === 'custom') {
        // 另存为:弹出保存对话框(绑定父窗口,避免被遮挡)
        if (!mainWindow || mainWindow.isDestroyed()) {
          return { success: false, error: '窗口未就绪,无法打开保存对话框', code: 'WINDOW_UNAVAILABLE' }
        }
        const result = await dialog.showSaveDialog(mainWindow, {
          title: '导出项目',
          defaultPath: `${safeName}.sillynovel`,
          filters: [{ name: 'SillyNovel 项目', extensions: ['sillynovel'] }],
        })
        if (result.canceled || !result.filePath) {
          return { success: false, error: '用户取消导出', code: 'USER_CANCELLED' }
        }
        // OMNI-H0008: 路径遍历防护 — 校验保存路径解析后在 userData 或 Documents 白名单内
        // DYN-0018: 使用 path.relative 替代 startsWith,避免前缀混淆绕过(如 SillyNovel-Evil 目录)
        const resolvedExportPath = path.resolve(result.filePath)
        const allowedExportRoots = [app.getPath('userData'), app.getPath('documents')]
        const isExportPathAllowed = allowedExportRoots.some(root => {
          const rel = path.relative(root, resolvedExportPath)
          return rel && !rel.startsWith('..') && !path.isAbsolute(rel)
        })
        if (!isExportPathAllowed) {
          logger.warn('ipc', `project:export 保存路径不在白名单内 filePath=${result.filePath} resolved=${resolvedExportPath}`)
          return { success: false, error: '保存路径不在允许的目录范围内', code: 'PATH_NOT_ALLOWED' }
        }
        targetPath = result.filePath
      } else {
        // 默认目录:Documents/SillyNovel/储存
        const defaultDir = path.join(app.getPath('documents'), 'SillyNovel', '储存')
        try {
          fs.mkdirSync(defaultDir, { recursive: true })
        } catch (e) {
          logger.warn('ipc', `创建默认导出目录失败,尝试 app.getPath: ${(e as Error).message}`)
        }
        // 确保目录存在(双保险:若上面的绝对路径不可写,回退到 userData 下的 储存 目录)
        let exportDir = defaultDir
        if (!fs.existsSync(exportDir)) {
          exportDir = path.join(app.getPath('userData'), '储存')
          fs.mkdirSync(exportDir, { recursive: true })
        }
        // 文件名冲突时追加时间戳后缀
        let candidate = path.join(exportDir, `${safeName}.sillynovel`)
        if (fs.existsSync(candidate)) {
          const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
          candidate = path.join(exportDir, `${safeName}-${ts}.sillynovel`)
        }
        targetPath = candidate
      }

      fs.writeFileSync(targetPath, zipBuffer)
      logger.info('ipc', `project:export 成功 path=${targetPath} mode=${mode}`)
      return { success: true, path: targetPath, mode }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:export 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc, code: 'DISK_FULL' }
      return { success: false, error: `导出项目失败: ${msg}`, code: 'EXPORT_FAILED' }
    }
  }, '导出项目失败'))

  // project:import — 读取 .sillynovel 文件,校验并返回冲突状态
  ipcMain.handle('project:import', withErrorHandler(async (_event, filePath: string) => {
    logger.info('ipc', `project:import filePath=${filePath}`)
    try {
      if (!filePath || !fs.existsSync(filePath)) {
        return { success: false, error: '文件不存在', code: 'FILE_NOT_FOUND' }
      }

      // OMNI-H0007: 路径遍历防护 — 在原始 filePath 上校验遍历模式
      // 注意: path.resolve 会消除所有 ..,因此在 resolve 之前校验才有意义
      // 用户通过文件选择对话框主动选择的文件,不限制目录来源(桌面/下载/U盘等均可)
      if (filePath.includes('..') || filePath.includes('\\..\\') || filePath.includes('/../')) {
        logger.warn('ipc', `project:import 路径包含遍历模式 filePath=${filePath}`)
        return { success: false, error: '文件路径不合法', code: 'PATH_NOT_ALLOWED' }
      }
      // Task 4: 读取前检查文件大小,超 50MB 拒绝导入(避免内存压力)
      const MAX_IMPORT_SIZE = 50 * 1024 * 1024
      const stat = fs.statSync(filePath)
      if (stat.size > MAX_IMPORT_SIZE) {
        logger.warn('ipc', `project:import 文件过大 size=${stat.size} filePath=${filePath}`)
        return { success: false, error: '导入文件过大（超过50MB），可能导致内存不足', code: 'FILE_TOO_LARGE' }
      }

      const zipBuffer = fs.readFileSync(filePath)
      const zip = await JSZip.loadAsync(zipBuffer)

      // 校验 6 文件齐全
      const requiredFiles = ['manuscript.md', 'characters.json', 'worldbook.json', 'styles.json', 'theater.json', 'project_meta.json']
      for (const file of requiredFiles) {
        if (!zip.file(file)) {
          return { success: false, error: `文件损坏:缺少 ${file}`, code: 'FILE_CORRUPT' }
        }
      }

      // 读取 project_meta.json 获取项目 ID 和名称
      // Task 137: 改为显式安全检查,避免非空断言（虽然 requiredFiles 已校验,但 TS 无法推断）
      const metaFile = zip.file('project_meta.json')
      if (!metaFile) {
        return { success: false, error: '文件损坏:缺少 project_meta.json', code: 'FILE_CORRUPT' }
      }
      const metaContent = await metaFile.async('string')
      const meta = JSON.parse(metaContent)
      const projectId = meta.project?.id
      const projectName = meta.project?.name || '未命名项目'

      if (!projectId) {
        return { success: false, error: '文件损坏:项目元数据缺少 ID', code: 'FILE_CORRUPT' }
      }

      // 检查 DB 中是否已存在该项目 ID
      // 仅未删除项目算冲突(is_deleted = 0);若同 ID 软删除项目存在,不算冲突,
      // 由 project:import-confirm 的 INSERT ... ON CONFLICT(id) DO UPDATE 子句恢复(is_deleted = 0, deleted_at = NULL)
      const db = getDatabaseService()
      const existing = db.queryOne<{ id: string }>('SELECT id FROM projects WHERE id = ? AND is_deleted = 0', [projectId])
      const conflict = !!existing

      // Task 4: 校验通过后缓存解析的 meta(避免 import-confirm 重复读取 project_meta.json)
      // 5 分钟 TTL 自动清理,防止内存泄漏
      const TTL_MS = 5 * 60 * 1000
      const timer = setTimeout(() => {
        importMetaCache.delete(filePath)
        logger.info('ipc', `project:import meta 缓存 TTL 过期,已清理 filePath=${filePath}`)
      }, TTL_MS)
      importMetaCache.set(filePath, { meta, timer })

      logger.info('ipc', `project:import 校验完成 projectId=${projectId} conflict=${conflict}`)
      return { success: true, conflict, projectId, projectName }
    } catch (err) {
      // DYN-0019: JSON.parse 失败时返回友好错误,避免暴露技术细节
      if (err instanceof SyntaxError) {
        logger.error('ipc', `project:import JSON 解析失败: ${(err as Error).message}`, (err as Error).stack)
        return { success: false, error: '文件已损坏或不是有效的 SillyNovel 项目文件', code: 'FILE_CORRUPT' }
      }
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:import 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `导入项目失败: ${msg}`, code: 'IMPORT_FAILED' }
    }
  }, '导入项目失败'))

  // project:import-confirm — 确认导入,执行事务化导入
  // strategy: 'overwrite'(覆盖旧项目) | 'new'(生成新项目 ID 导入)
  ipcMain.handle('project:import-confirm', withErrorHandler(async (_event, filePath: string, strategy: 'overwrite' | 'new') => {
    logger.info('ipc', `project:import-confirm filePath=${filePath} strategy=${strategy}`)
    try {
      if (!filePath || !fs.existsSync(filePath)) {
        return { success: false, error: '文件不存在', code: 'FILE_NOT_FOUND' }
      }
      if (strategy !== 'overwrite' && strategy !== 'new') {
        return { success: false, error: 'strategy 必须为 overwrite 或 new', code: 'INVALID_STRATEGY' }
      }

      // Task 4: 优先从缓存读取 meta(避免重复读取 project_meta.json)
      // 缓存由 project:import 校验通过后写入,confirm 后立即清理
      const cached = importMetaCache.get(filePath)
      let meta: ProjectImportMeta | undefined
      if (cached) {
        meta = cached.meta
        clearTimeout(cached.timer)
        importMetaCache.delete(filePath)
        logger.info('ipc', `project:import-confirm meta 缓存命中 filePath=${filePath}`)
      }

      const zipBuffer = fs.readFileSync(filePath)
      const zip = await JSZip.loadAsync(zipBuffer)

      // 读取所有文件(缓存未命中时从 ZIP 读取 meta)
      // 必选文件缺失时直接抛错,避免后续 JSON.parse 触发非空断言崩溃
      let metaContent: string | null = null
      if (!meta) {
        const metaFile = zip.file('project_meta.json')
        if (!metaFile) throw new Error('导入失败：项目文件缺少 project_meta.json')
        metaContent = await metaFile.async('string')
      }
      const charactersFile = zip.file('characters.json')
      if (!charactersFile) throw new Error('导入失败：项目文件缺少 characters.json')
      const charactersContent = await charactersFile.async('string')
      const worldbookFile = zip.file('worldbook.json')
      if (!worldbookFile) throw new Error('导入失败：项目文件缺少 worldbook.json')
      const worldbookContent = await worldbookFile.async('string')
      const stylesFile = zip.file('styles.json')
      if (!stylesFile) throw new Error('导入失败：项目文件缺少 styles.json')
      const stylesContent = await stylesFile.async('string')
      const theaterFile = zip.file('theater.json')
      if (!theaterFile) throw new Error('导入失败：项目文件缺少 theater.json')
      const theaterContent = await theaterFile.async('string')
      // character_fields / character_relations 为 S-01 修复后新增,旧版导出包可能无此文件,需兼容
      const characterFieldsFile = zip.file('character_fields.json')
      const characterRelationsFile = zip.file('character_relations.json')
      const characterFieldsContent = characterFieldsFile ? await characterFieldsFile.async('string') : '[]'
      const characterRelationsContent = characterRelationsFile ? await characterRelationsFile.async('string') : '[]'
      // worldbook_relations(P2 关系网络)为三级记忆架构升级后新增,旧版导出包可能无此文件,需兼容
      const worldbookRelationsFile = zip.file('worldbook_relations.json')
      const worldbookRelationsContent = worldbookRelationsFile ? await worldbookRelationsFile.async('string') : '[]'
      // OMNI-H0013: worldbook_inject_stats / generation_results / ai_tasks 为补充导出表,旧版导出包可能无此文件,需兼容
      const injectStatsFile = zip.file('worldbook_inject_stats.json')
      const generationResultsFile = zip.file('generation_results.json')
      const aiTasksFile = zip.file('ai_tasks.json')
      const injectStatsContent = injectStatsFile ? await injectStatsFile.async('string') : '[]'
      const generationResultsContent = generationResultsFile ? await generationResultsFile.async('string') : '[]'
      const aiTasksContent = aiTasksFile ? await aiTasksFile.async('string') : '[]'

      // B-04: 封装安全 JSON 解析,对损坏文件返回友好中文错误
      // L-06: 增加 expectArray 参数,校验 JSON 内容结构是否为数组
      const safeJsonParse = <T>(content: string, fileName: string, expectArray = false): T => {
        try {
          const parsed = JSON.parse(content) as T
          if (expectArray && !Array.isArray(parsed)) {
            throw new Error(`${fileName} 文件结构无效:期望数组,实际为 ${typeof parsed}`)
          }
          return parsed
        } catch (e) {
          if (e instanceof Error && e.message.includes('文件结构无效')) {
            throw e
          }
          throw new Error(`${fileName} 文件格式损坏,无法解析`)
        }
      }

      if (!meta) {
        meta = safeJsonParse<ProjectImportMeta>(metaContent as string, 'project_meta.json')
      }
      // B-04: 校验 meta 形状,确保包含 project.id(缓存与解析路径均需校验)
      if (!meta || typeof meta !== 'object' || !meta.project?.id) {
        throw new Error('项目文件格式无效:缺少 project.id')
      }
      const characters = safeJsonParse<CharacterRow[]>(charactersContent, 'characters.json', true)
      const worldbook = safeJsonParse<WorldbookRow[]>(worldbookContent, 'worldbook.json', true)
      const styles = safeJsonParse<StyleRoleRow[]>(stylesContent, 'styles.json', true)
      const theater = safeJsonParse<ChatMessageRow[]>(theaterContent, 'theater.json', true)
      const characterFields = safeJsonParse<CharacterFieldRow[]>(characterFieldsContent, 'character_fields.json', true)
      const characterRelations = safeJsonParse<CharacterRelationRow[]>(characterRelationsContent, 'character_relations.json', true)
      const worldbookRelations = safeJsonParse<WorldbookRelationRow[]>(worldbookRelationsContent, 'worldbook_relations.json', true)
      // OMNI-H0013: 解析补充的3张业务表
      const injectStats = safeJsonParse<InjectStatRow[]>(injectStatsContent, 'worldbook_inject_stats.json', true)
      const generationResults = safeJsonParse<GenerationResultRow[]>(generationResultsContent, 'generation_results.json', true)
      const aiTasks = safeJsonParse<AiTaskRow[]>(aiTasksContent, 'ai_tasks.json', true)

      const originalProjectId = meta.project.id
      const db = getDatabaseService()

      // 确定目标 projectId
      let targetProjectId = originalProjectId
      if (strategy === 'new') {
        targetProjectId = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      }

      // 辅助函数:重映射 scope_chapters 中的 chapter ID
      // 支持 JSON 数组字符串(应用内部存储格式)或逗号分隔字符串
      const remapScopeChapters = (raw: string, chapMap: Map<string, string>): string => {
        try {
          const arr = JSON.parse(raw)
          if (Array.isArray(arr)) {
            const remapped = arr.map((id: unknown) => (typeof id === 'string' && chapMap.has(id) ? chapMap.get(id)! : id))
            return JSON.stringify(remapped)
          }
        } catch {
          // 非 JSON,尝试逗号分隔字符串
        }
        if (raw.includes(',')) {
          const parts = raw.split(',').map(s => s.trim()).filter(Boolean)
          const remapped = parts.map(id => (chapMap.has(id) ? chapMap.get(id)! : id))
          return remapped.join(',')
        }
        return chapMap.has(raw) ? chapMap.get(raw)! : raw
      }

      // 事务化导入(失败回滚)
      db.transaction(() => {
        // overwrite 策略:先级联清理旧项目的子资源,再插入新数据
        if (strategy === 'overwrite') {
          // 软删除旧项目
          db.execute('UPDATE projects SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ?', [originalProjectId])
          // 级联软删除子资源(参考 project:delete 处理器,保持一致)
          db.execute(
            `UPDATE characters SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
            [originalProjectId]
          )
          // character_fields / character_relations:软删除(migration 014 已添加 is_deleted,
          // migration 017 已将 character_fields 的 UNIQUE 改为部分唯一索引 WHERE is_deleted=0,
          // 软删除记录不参与唯一性校验,可安全软删除后导入新数据)
          db.execute(
            `UPDATE character_fields SET is_deleted = 1, deleted_at = datetime('now') WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?) AND is_deleted = 0`,
            [originalProjectId]
          )
          db.execute(
            `UPDATE character_relations SET is_deleted = 1, deleted_at = datetime('now') WHERE character_id IN (SELECT id FROM characters WHERE project_id = ?) AND is_deleted = 0`,
            [originalProjectId]
          )
          db.execute(
            `UPDATE worldbook_entries SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
            [originalProjectId]
          )
          db.execute(
            `UPDATE style_roles SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
            [originalProjectId]
          )
          // worldbook_relations(P2 关系网络):软删除旧数据,符合软删除铁律,随后由新数据 INSERT 覆盖
          db.execute(
            `UPDATE worldbook_relations SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
            [originalProjectId]
          )
          // OMNI-H0013: worldbook_inject_stats 无 is_deleted 列,硬删除(通过 worldbook_entries 子查询定位项目的统计记录)
          db.execute(
            `DELETE FROM worldbook_inject_stats WHERE entry_id IN (SELECT id FROM worldbook_entries WHERE project_id = ?)`,
            [originalProjectId]
          )
          // OMNI-H0013: generation_results 无 is_deleted 列,硬删除(通过 style_roles 子查询定位项目的生成结果)
          db.execute(
            `DELETE FROM generation_results WHERE style_id IN (SELECT id FROM style_roles WHERE project_id = ?)`,
            [originalProjectId]
          )
          // ai_tasks 无 project_id 关联,无法按项目清理,由 INSERT OR REPLACE 处理冲突
          // chapters 软删除(通过 volumes 子查询;chapters 表无 project_id 列)
          db.execute(
            `UPDATE chapters SET is_deleted = 1, deleted_at = datetime('now') WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?) AND is_deleted = 0`,
            [originalProjectId]
          )
          // chat_messages: 软删除(migration 018 已添加 is_deleted 列),支持回收站恢复剧场历史
          db.execute(
            `UPDATE chat_messages SET is_deleted = 1, deleted_at = datetime('now') WHERE chapter_id IN (SELECT id FROM chapters WHERE volume_id IN (SELECT id FROM volumes WHERE project_id = ?)) AND is_deleted = 0`,
            [originalProjectId]
          )
          // volumes: 软删除(migration 018 已添加 is_deleted 列),与 project:delete 策略一致
          db.execute(
            `UPDATE volumes SET is_deleted = 1, deleted_at = datetime('now') WHERE project_id = ? AND is_deleted = 0`,
            [originalProjectId]
          )
        }

        // new 策略:为所有子资源生成新 ID,构建 oldId → newId 映射,重映射外键
        const volumeIdMap = new Map<string, string>()
        const chapterIdMap = new Map<string, string>()
        const characterIdMap = new Map<string, string>()
        const worldbookIdMap = new Map<string, string>()
        const styleIdMap = new Map<string, string>()
        const chatMsgIdMap = new Map<string, string>()
        const characterFieldIdMap = new Map<string, string>()
        const characterRelationIdMap = new Map<string, string>()
        const worldbookRelationIdMap = new Map<string, string>()
        // OMNI-H0013: 补充3张业务表的 ID 映射
        const injectStatsIdMap = new Map<string, string>()
        const generationResultIdMap = new Map<string, string>()
        const aiTaskIdMap = new Map<string, string>()

        if (strategy === 'new') {
          const nowBase = Date.now()
          const rand = () => Math.random().toString(36).slice(2, 8)

          // 构建 volumes 映射
          if (Array.isArray(meta.volumes)) {
            for (const vol of meta.volumes) {
              volumeIdMap.set(vol.id, `vol-${nowBase}-${rand()}`)
            }
          }
          // 构建 chapters 映射
          if (Array.isArray(meta.chapters)) {
            for (const ch of meta.chapters) {
              chapterIdMap.set(ch.id, `ch-${nowBase}-${rand()}`)
            }
          }
          // 构建 characters 映射
          if (Array.isArray(characters)) {
            for (const c of characters) {
              characterIdMap.set(c.id, `char-${nowBase}-${rand()}`)
            }
          }
          // 构建 worldbook 映射
          // char-wb-${charId} 或 char-wb-${charId}-${fieldKey} 模式需保留与重映射后角色的关联
          if (Array.isArray(worldbook)) {
            // 按长度降序排列旧角色 ID,避免短 ID 误匹配长 ID 前缀
            const sortedCharIds = [...characterIdMap.keys()].sort((a, b) => b.length - a.length)
            for (const w of worldbook) {
              let newId: string | null = null
              if (typeof w.id === 'string' && w.id.startsWith('char-wb-')) {
                for (const oldCharId of sortedCharIds) {
                  const prefix = `char-wb-${oldCharId}`
                  if (w.id === prefix || w.id.startsWith(prefix + '-')) {
                    newId = `char-wb-${characterIdMap.get(oldCharId)}${w.id.substring(prefix.length)}`
                    break
                  }
                }
              }
              if (!newId) {
                newId = `wb-${nowBase}-${rand()}`
              }
              worldbookIdMap.set(w.id, newId)
            }
          }
          // 构建 style_roles 映射
          if (Array.isArray(styles)) {
            for (const s of styles) {
              styleIdMap.set(s.id, `style-${nowBase}-${rand()}`)
            }
          }
          // 构建 chat_messages 映射
          if (Array.isArray(theater)) {
            for (const m of theater) {
              chatMsgIdMap.set(m.id, `msg-${nowBase}-${rand()}`)
            }
          }
          // 构建 character_fields 映射
          if (Array.isArray(characterFields)) {
            for (const cf of characterFields) {
              characterFieldIdMap.set(cf.id, `cf-${nowBase}-${rand()}`)
            }
          }
          // 构建 character_relations 映射
          if (Array.isArray(characterRelations)) {
            for (const cr of characterRelations) {
              characterRelationIdMap.set(cr.id, `cr-${nowBase}-${rand()}`)
            }
          }
          // 构建 worldbook_relations(P2 关系网络)映射
          if (Array.isArray(worldbookRelations)) {
            for (const wr of worldbookRelations) {
              worldbookRelationIdMap.set(wr.id, `wr-${nowBase}-${rand()}`)
            }
          }
          // OMNI-H0013: 构建 worldbook_inject_stats 映射
          if (Array.isArray(injectStats)) {
            for (const is of injectStats) {
              injectStatsIdMap.set(is.id, `wis-${nowBase}-${rand()}`)
            }
          }
          // OMNI-H0013: 构建 generation_results 映射
          if (Array.isArray(generationResults)) {
            for (const gr of generationResults) {
              generationResultIdMap.set(gr.id, `gr-${nowBase}-${rand()}`)
            }
          }
          // OMNI-H0013: 构建 ai_tasks 映射
          if (Array.isArray(aiTasks)) {
            for (const at of aiTasks) {
              aiTaskIdMap.set(at.id, `at-${nowBase}-${rand()}`)
            }
          }

          // 更新 project_meta 的 id 及外键引用,使其指向新 ID
          meta.project.id = targetProjectId
          meta.project.current_chapter_id = (meta.project.current_chapter_id && chapterIdMap.has(meta.project.current_chapter_id))
            ? chapterIdMap.get(meta.project.current_chapter_id)! : null
          meta.project.current_volume_id = (meta.project.current_volume_id && volumeIdMap.has(meta.project.current_volume_id))
            ? volumeIdMap.get(meta.project.current_volume_id)! : null
          meta.project.active_style_id = (meta.project.active_style_id && styleIdMap.has(meta.project.active_style_id))
            ? styleIdMap.get(meta.project.active_style_id)! : null
        }

        // 导入项目元数据(INSERT OR REPLACE 处理 overwrite 场景)
        const p = meta.project
        db.execute(
          `INSERT INTO projects (id, name, path, created_at, updated_at, word_count, target_word_count, current_chapter_id, current_volume_id, settings, is_deleted, active_style_id, creation_draft_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, path = excluded.path, updated_at = excluded.updated_at, word_count = excluded.word_count, target_word_count = excluded.target_word_count, current_chapter_id = excluded.current_chapter_id, current_volume_id = excluded.current_volume_id, settings = excluded.settings, is_deleted = 0, deleted_at = NULL, active_style_id = excluded.active_style_id, creation_draft_json = excluded.creation_draft_json`,
          [targetProjectId, p.name, p.path || '', p.created_at || Date.now(), p.updated_at || Date.now(), p.word_count || 0, p.target_word_count || 200000, p.current_chapter_id || null, p.current_volume_id || null, p.settings || null, p.active_style_id || null, p.creation_draft_json || null]
        )

        // 导入 volumes(new 策略:重映射 id 和 project_id)
        if (Array.isArray(meta.volumes)) {
          for (const vol of meta.volumes) {
            const volId = strategy === 'new' ? (volumeIdMap.get(vol.id) || vol.id) : vol.id
            db.execute(
              `INSERT INTO volumes (id, project_id, title, "order", created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET title = excluded.title, "order" = excluded."order", project_id = excluded.project_id`,
              [volId, targetProjectId, vol.title, vol.order, vol.created_at || Date.now(), vol.updated_at || Date.now()]
            )
          }
        }

        // 导入 chapters(new 策略:重映射 id、volume_id、project_id)
        if (Array.isArray(meta.chapters)) {
          for (const ch of meta.chapters) {
            const chId = strategy === 'new' ? (chapterIdMap.get(ch.id) || ch.id) : ch.id
            const chVolId = strategy === 'new' ? (volumeIdMap.get(ch.volume_id) || ch.volume_id) : ch.volume_id
            db.execute(
              `INSERT INTO chapters (id, volume_id, title, content, word_count, "order", tags, created_at, updated_at, is_deleted)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET title = excluded.title, content = excluded.content, word_count = excluded.word_count, "order" = excluded."order", tags = excluded.tags, volume_id = excluded.volume_id, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
              [chId, chVolId, ch.title, ch.content || '', ch.word_count || 0, ch.order, ch.tags || null, ch.created_at || Date.now(), ch.updated_at || Date.now()]
            )
          }
        }

        // 导入 characters(含深度字段)(new 策略:重映射 id 和 project_id)
        if (Array.isArray(characters)) {
          for (const c of characters) {
            const cId = strategy === 'new' ? (characterIdMap.get(c.id) || c.id) : c.id
            // role 白名单校验:与 saveCharacter / character:create 保持一致
            const validRoles = ['protagonist', 'supporting', 'antagonist', 'group']
            if (!c.role || !validRoles.includes(c.role)) {
              c.role = 'supporting'
            }
            db.execute(
              `INSERT INTO characters (id, project_id, name, avatar_text, role, keywords, tags, source_text, secrets_json, scene_slices_json, ambiguities_json, alias, core_persona, hidden_persona, real_persona, thought_fragment, reaction_pattern, appearance_json, created_at, updated_at, is_deleted)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET name = excluded.name, avatar_text = excluded.avatar_text, role = excluded.role, keywords = excluded.keywords, tags = excluded.tags, source_text = excluded.source_text, secrets_json = excluded.secrets_json, scene_slices_json = excluded.scene_slices_json, ambiguities_json = excluded.ambiguities_json, alias = excluded.alias, core_persona = excluded.core_persona, hidden_persona = excluded.hidden_persona, real_persona = excluded.real_persona, thought_fragment = excluded.thought_fragment, reaction_pattern = excluded.reaction_pattern, appearance_json = excluded.appearance_json, project_id = excluded.project_id, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
              [cId, targetProjectId, c.name, c.avatar_text || '', c.role, c.keywords || null, c.tags || null, c.source_text || null, c.secrets_json || null, c.scene_slices_json || null, c.ambiguities_json || null, c.alias || null, c.core_persona || null, c.hidden_persona || null, c.real_persona || null, c.thought_fragment || null, c.reaction_pattern || null, c.appearance_json || null, c.created_at || Date.now(), c.updated_at || Date.now()]
            )
          }
        }

        // 导入 character_fields(new 策略:重映射 id 和 character_id;overwrite 策略:旧数据已硬删除,直接用原 ID)
        if (Array.isArray(characterFields)) {
          for (const cf of characterFields) {
            const cfId = strategy === 'new' ? (characterFieldIdMap.get(cf.id) || cf.id) : cf.id
            const cfCharId = strategy === 'new' ? (characterIdMap.get(cf.character_id) || cf.character_id) : cf.character_id
            db.execute(
              `INSERT INTO character_fields (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET character_id = excluded.character_id, field_key = excluded.field_key, label = excluded.label, preview = excluded.preview, content = excluded.content, type = excluded.type, dialogues = excluded.dialogues, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
              [cfId, cfCharId, cf.field_key, cf.label, cf.preview || null, cf.content || '', cf.type, cf.dialogues || null, cf.created_at || Date.now(), cf.updated_at || Date.now()]
            )
          }
        }

        // 导入 character_relations(new 策略:重映射 id、character_id、target_id;overwrite 策略:旧数据已硬删除,直接用原 ID)
        if (Array.isArray(characterRelations)) {
          for (const cr of characterRelations) {
            const crCharId = strategy === 'new' ? (characterIdMap.get(cr.character_id) || null) : cr.character_id
            const crTargetId = strategy === 'new' ? (characterIdMap.get(cr.target_id) || null) : cr.target_id
            // new 策略下,若 character_id 或 target_id 无法重映射(孤立关系,如目标角色未导出),跳过以避免外键约束失败
            if (strategy === 'new' && (!crCharId || !crTargetId)) {
              continue
            }
            const crId = strategy === 'new' ? (characterRelationIdMap.get(cr.id) || cr.id) : cr.id
            db.execute(
              `INSERT INTO character_relations (id, character_id, target_id, target_name, label, target_role, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET character_id = excluded.character_id, target_id = excluded.target_id, target_name = excluded.target_name, label = excluded.label, target_role = excluded.target_role, is_deleted = 0, deleted_at = NULL`,
              [crId, crCharId, crTargetId, cr.target_name || '', cr.label || '', cr.target_role || '', cr.created_at || Date.now()]
            )
          }
        }

        // 导入 presets(创作预设方案)(new 策略:重映射 id;overwrite 策略:旧数据由项目级清理处理)
        if (Array.isArray(meta.presets)) {
          for (const ps of meta.presets) {
            const presetId = strategy === 'new' ? `preset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : ps.id
            db.execute(
              `INSERT INTO presets (id, project_id, name, description, control_items_json, source, created_at, updated_at, is_deleted)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, control_items_json = excluded.control_items_json, source = excluded.source, project_id = excluded.project_id, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
              [presetId, targetProjectId, ps.name, ps.description || '', ps.control_items_json || '', ps.source || 'distill', ps.created_at || Date.now(), ps.updated_at || Date.now()]
            )
          }
        }

        // 导入 worldbook entries(new 策略:重映射 id、project_id、scope_chapters 中的 chapter ID)
        if (Array.isArray(worldbook)) {
          for (const w of worldbook) {
            const wId = strategy === 'new' ? (worldbookIdMap.get(w.id) || w.id) : w.id
            let scopeChapters = w.scope_chapters || null
            if (strategy === 'new' && scopeChapters && typeof scopeChapters === 'string') {
              scopeChapters = remapScopeChapters(scopeChapters, chapterIdMap)
            }
            db.execute(
              `INSERT INTO worldbook_entries (id, project_id, title, priority, inject_pos, scope, scope_chapters, keywords, content, triggered, group_label, atmosphere, function, metaphor, civilization_logic, scene_tag, trigger_behaviors, typical_behavior, conflict_tags, created_at, updated_at, is_deleted)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET title = excluded.title, priority = excluded.priority, inject_pos = excluded.inject_pos, scope = excluded.scope, scope_chapters = excluded.scope_chapters, keywords = excluded.keywords, content = excluded.content, triggered = excluded.triggered, group_label = excluded.group_label, atmosphere = excluded.atmosphere, function = excluded.function, metaphor = excluded.metaphor, civilization_logic = excluded.civilization_logic, scene_tag = excluded.scene_tag, trigger_behaviors = excluded.trigger_behaviors, typical_behavior = excluded.typical_behavior, conflict_tags = excluded.conflict_tags, project_id = excluded.project_id, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
              [wId, targetProjectId, w.title, w.priority || 'p2', w.inject_pos || 'system', w.scope || 'global', scopeChapters, w.keywords || '[]', w.content || '', w.triggered || 0, w.group_label || null, w.atmosphere || null, w.function || null, w.metaphor || null, w.civilization_logic || '', w.scene_tag || null, w.trigger_behaviors || null, w.typical_behavior || null, w.conflict_tags || null, w.created_at || Date.now(), w.updated_at || Date.now()]
            )
          }
        }

        // 导入 style_roles(new 策略:重映射 id 和 project_id)
        if (Array.isArray(styles)) {
          for (const s of styles) {
            const sId = strategy === 'new' ? (styleIdMap.get(s.id) || s.id) : s.id
            db.execute(
              `INSERT INTO style_roles (id, project_id, name, description, config, style_fingerprint_json, structural_style_json, author_fingerprint_json, narrative_constraint_json, created_at, updated_at, is_deleted)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, config = excluded.config, style_fingerprint_json = excluded.style_fingerprint_json, structural_style_json = excluded.structural_style_json, author_fingerprint_json = excluded.author_fingerprint_json, narrative_constraint_json = excluded.narrative_constraint_json, project_id = excluded.project_id, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
              [sId, targetProjectId, s.name, s.description || '', s.config || null, s.style_fingerprint_json || null, s.structural_style_json || null, s.author_fingerprint_json || null, s.narrative_constraint_json || null, s.created_at || Date.now(), s.updated_at || Date.now()]
            )
          }
        }

        // 导入 worldbook_relations(P2 关系网络)(new 策略:重映射 id、project_id、char_a_id、char_b_id;overwrite 策略:旧数据已硬删除,直接用原 ID)
        if (Array.isArray(worldbookRelations)) {
          for (const wr of worldbookRelations) {
            const wrId = strategy === 'new' ? (worldbookRelationIdMap.get(wr.id) || wr.id) : wr.id
            const wrCharAId = strategy === 'new' ? (characterIdMap.get(wr.char_a_id) || null) : wr.char_a_id
            const wrCharBId = strategy === 'new' ? (characterIdMap.get(wr.char_b_id) || null) : wr.char_b_id
            // new 策略下,若 char_a_id 或 char_b_id 无法重映射(孤立关系,如角色未导出),跳过以避免外键约束失败
            if (strategy === 'new' && (!wrCharAId || !wrCharBId)) {
              continue
            }
            db.execute(
              `INSERT INTO worldbook_relations (id, project_id, char_a_id, char_b_id, char_a_name, char_b_name, public_pattern, private_pattern, inertia_action, keywords, conflict_tags, created_at, updated_at, is_deleted)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET project_id = excluded.project_id, char_a_id = excluded.char_a_id, char_b_id = excluded.char_b_id, char_a_name = excluded.char_a_name, char_b_name = excluded.char_b_name, public_pattern = excluded.public_pattern, private_pattern = excluded.private_pattern, inertia_action = excluded.inertia_action, keywords = excluded.keywords, conflict_tags = excluded.conflict_tags, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
              [wrId, targetProjectId, wrCharAId, wrCharBId, wr.char_a_name || '', wr.char_b_name || '', wr.public_pattern || '', wr.private_pattern || '', wr.inertia_action || '', wr.keywords || '[]', wr.conflict_tags || null, wr.created_at || Date.now(), wr.updated_at || Date.now()]
            )
          }
        }

        // 导入 theater(chat_messages)(new 策略:重映射 id 和 chapter_id)
        if (Array.isArray(theater)) {
          for (const m of theater) {
            const mId = strategy === 'new' ? (chatMsgIdMap.get(m.id) || m.id) : m.id
            const mChId = strategy === 'new' ? (chapterIdMap.get(m.chapter_id) || null) : m.chapter_id
            // new 策略下,若 chapter_id 无法重映射(孤立消息),跳过以避免外键约束失败
            if (strategy === 'new' && !mChId) {
              continue
            }
            db.execute(
              `INSERT OR REPLACE INTO chat_messages (id, chapter_id, type, speaker, speaker_id, text, timestamp, insertable, inserted, char_class, tokens)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [mId, mChId, m.type, m.speaker || null, m.speaker_id || null, m.text, m.timestamp, m.insertable || 0, m.inserted || 0, m.char_class || null, m.tokens || null]
            )
          }
        }

        // OMNI-H0013: 导入 worldbook_inject_stats(new 策略:重映射 id、entry_id、chapter_id;overwrite 策略:旧数据已硬删除)
        if (Array.isArray(injectStats)) {
          for (const is of injectStats) {
            const isId = strategy === 'new' ? (injectStatsIdMap.get(is.id) || is.id) : is.id
            const isEntryId = strategy === 'new' ? (worldbookIdMap.get(is.entry_id) || null) : is.entry_id
            const isChapterId = strategy === 'new' ? (chapterIdMap.get(is.chapter_id) || null) : is.chapter_id
            // new 策略下,若 entry_id 或 chapter_id 无法重映射(孤立统计),跳过以避免外键约束失败
            if (strategy === 'new' && (!isEntryId || !isChapterId)) {
              continue
            }
            db.execute(
              `INSERT INTO worldbook_inject_stats (id, entry_id, chapter_id, chapter_title, count, last_injected_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET entry_id = excluded.entry_id, chapter_id = excluded.chapter_id, chapter_title = excluded.chapter_title, count = excluded.count, last_injected_at = excluded.last_injected_at`,
              [isId, isEntryId, isChapterId, is.chapter_title || '', is.count || 0, is.last_injected_at || Date.now()]
            )
          }
        }

        // OMNI-H0013: 导入 generation_results(new 策略:重映射 id、style_id;overwrite 策略:旧数据已硬删除)
        if (Array.isArray(generationResults)) {
          for (const gr of generationResults) {
            const grId = strategy === 'new' ? (generationResultIdMap.get(gr.id) || gr.id) : gr.id
            const grStyleId = strategy === 'new' ? (styleIdMap.get(gr.style_id) || null) : gr.style_id
            // new 策略下,若 style_id 无法重映射(孤立结果),跳过以避免外键约束失败
            if (strategy === 'new' && !grStyleId) {
              continue
            }
            db.execute(
              `INSERT INTO generation_results (id, style_id, input, output, branches, adopted_branch_index, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET style_id = excluded.style_id, input = excluded.input, output = excluded.output, branches = excluded.branches, adopted_branch_index = excluded.adopted_branch_index, created_at = excluded.created_at`,
              [grId, grStyleId, gr.input || '', gr.output || null, gr.branches || null, gr.adopted_branch_index ?? -1, gr.created_at || Date.now()]
            )
          }
        }

        // OMNI-H0013: 导入 ai_tasks(无外键依赖,直接导入;new 策略重映射 id)
        if (Array.isArray(aiTasks)) {
          for (const at of aiTasks) {
            const atId = strategy === 'new' ? (aiTaskIdMap.get(at.id) || at.id) : at.id
            db.execute(
              `INSERT INTO ai_tasks (id, type, status, progress, progress_text, result, error, started_at, completed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET type = excluded.type, status = excluded.status, progress = excluded.progress, progress_text = excluded.progress_text, result = excluded.result, error = excluded.error, started_at = excluded.started_at, completed_at = excluded.completed_at`,
              [atId, at.type, at.status, at.progress || 0, at.progress_text || null, at.result || null, at.error || null, at.started_at || Date.now(), at.completed_at || null]
            )
          }
        }
      })

      logger.info('ipc', `project:import-confirm 成功 projectId=${targetProjectId} strategy=${strategy}`)
      return { success: true, projectId: targetProjectId }
    } catch (err) {
      // DYN-0021: 检查磁盘满错误,返回友好提示
      const diskFullMsg = diskFullError(err)
      if (diskFullMsg) {
        return { success: false, error: diskFullMsg, code: 'DISK_FULL' }
      }
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `project:import-confirm 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `导入项目失败: ${msg}`, code: 'IMPORT_CONFIRM_FAILED' }
    }
  }, '导入项目失败'))
}
