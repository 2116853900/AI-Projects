// electron-main/ipc/db.ts
//
// db:* 频道 IPC handler(Task 7 第一部分)
//
// 从 main.ts registerIpcHandlers 中拆分而来,逻辑保持不变。
// 包含 db:query / db:character:* / db:worldbook:* / db:chapter:* / db:project:* / db:chat-history:* 频道。
//
// 注:worldbook:relation-* 频道不属于 db:* 命名空间,不在本文件范围内。

import { ipcMain } from 'electron'
import { logger } from '../services/Logger'
import { getDatabaseService, convertRoleToDb, convertRoleFromDb } from '../services/DatabaseService'
import { getConfigStore } from '../services/ConfigStore'
import { characterCardToRow, characterRowToCard } from '../services/transform/characterTransform'
import { worldbookEntryToRow, worldbookRowToEntry, relationToRow, relationRowToRel } from '../services/transform/worldbookTransform'
import { fieldGroupToRow, fieldRowToGroup } from '../services/transform/characterFieldTransform'
import { withErrorHandler, mapSqliteError } from '../ipc-utils'
import type {
  CharacterCard,
  CharacterRow,
  CharacterFieldRow,
  CharacterRelationRow,
  ChapterRow,
  WorldbookEntry,
  WorldbookRow,
  ProjectRow,
  ChatMessageRow,
} from '../types'
import type { IpcContext } from './types'
import { DEFAULT_PROJECT_ID, diskFullError, normalizeProjectId } from './helpers'

// 前端入参类型(camelCase,与 DB Row 类型分离)
interface ChapterSaveInput {
  id: string
  title?: string | null
  volumeId?: string | null
  projectId?: string
  content?: string
  wordCount?: number
  order?: number
  tags?: string[]
  createdAt?: number
}

interface ProjectSaveInput {
  id: string
  name: string
  path?: string
  createdAt?: number
  wordCount?: number
  targetWordCount?: number
  currentChapterId?: string | null
  currentVolumeId?: string | null
  settings?: Record<string, unknown>
}

interface ChatMessageSaveInput {
  id: string
  chapterId: string
  content?: string
  text?: string
  role?: string
  type?: string
  speaker?: string
  speakerId?: string
  timestamp?: number
  insertable?: boolean
  inserted?: boolean
  charClass?: string
  tokens?: number
}

// P1-01: 根据世界书条目标题关键词差异化设置注入位置和优先级
// - 含"秘密" → author_note + p0(最高优先级,注入到作者备注)
// - 含"风格" → author_note + p1(注入到作者备注)
// - 其余 → system + p1(保持默认,注入到系统上下文)
function worldbookInjectionForTitle(title: string): { injectPos: 'system' | 'author_note'; priority: 'p0' | 'p1' | 'p2' } {
  if (title.includes('秘密')) {
    return { injectPos: 'author_note', priority: 'p0' }
  }
  if (title.includes('风格')) {
    return { injectPos: 'author_note', priority: 'p1' }
  }
  return { injectPos: 'system', priority: 'p1' }
}

// 构建角色世界书条目内容(汇总角色字段)
function buildCharacterWorldbookContent(character: CharacterCard): string {
  const parts: string[] = [`角色:${character.name}`, `定位:${character.role}`]
  if (Array.isArray(character.fieldGroups)) {
    for (const fg of character.fieldGroups) {
      if (fg && typeof fg === 'object' && fg.content) {
        parts.push(`${fg.label || fg.fieldKey}:${fg.content}`)
      }
    }
  }
  return parts.join('\n')
}

// 保存角色核心逻辑(供 db:character:save 和 db:character:import 复用)
// 事务内执行:UPSERT 角色 -> 重建字段组/关系 -> 联动 upsert 世界书条目
function saveCharacter(character: CharacterCard): { success: boolean; id?: string; error?: string } {
  if (!character || !character.id || !character.name) {
    return { success: false, error: '角色数据不完整,缺少 id 或 name' }
  }
  const db = getDatabaseService()
  // 规范化 projectId:若为空则使用默认项目,并确保默认项目存在(避免 FOREIGN KEY 约束失败)
  const normalizedProjectId = normalizeProjectId(character.projectId)
  if (character.projectId !== normalizedProjectId) {
    logger.warn('ipc', `角色 projectId 为空,已回退到默认项目: id=${DEFAULT_PROJECT_ID}`)
    character.projectId = normalizedProjectId
  }
  // role 白名单校验:与 character:create 保持一致(DB CHECK 约束已由 migration 002 移除)
  const validRoles = ['protagonist', 'supporting', 'antagonist', 'group']
  if (!character.role || !validRoles.includes(character.role)) {
    character.role = 'supporting'
  }
  const row = characterCardToRow(character)

  db.transaction(() => {
    // UPSERT 角色主表(ON CONFLICT 不触发级联删除)
    // 命名参数以对象包裹为数组传入,execute 内部展开为 stmt.run(obj)
    db.execute(
      `INSERT INTO characters (id, project_id, name, avatar_text, role, keywords, tags, source_text, secrets_json, scene_slices_json, ambiguities_json, alias, core_persona, hidden_persona, real_persona, thought_fragment, reaction_pattern, appearance_json, created_at, updated_at, is_deleted)
       VALUES (@id, @project_id, @name, @avatar_text, @role, @keywords, @tags, @source_text, @secrets_json, @scene_slices_json, @ambiguities_json, @alias, @core_persona, @hidden_persona, @real_persona, @thought_fragment, @reaction_pattern, @appearance_json, @created_at, @updated_at, 0)
       ON CONFLICT(id) DO UPDATE SET
         project_id = excluded.project_id,
         name = excluded.name,
         avatar_text = excluded.avatar_text,
         role = excluded.role,
         keywords = excluded.keywords,
         tags = excluded.tags,
         source_text = excluded.source_text,
         secrets_json = excluded.secrets_json,
         scene_slices_json = excluded.scene_slices_json,
         ambiguities_json = excluded.ambiguities_json,
         alias = excluded.alias,
         core_persona = excluded.core_persona,
         hidden_persona = excluded.hidden_persona,
         real_persona = excluded.real_persona,
         thought_fragment = excluded.thought_fragment,
         reaction_pattern = excluded.reaction_pattern,
         appearance_json = excluded.appearance_json,
         updated_at = excluded.updated_at,
         is_deleted = 0,
         deleted_at = NULL`,
      [row]
    )

    // 重建字段组:软删除旧记录后插入新记录(upsert 语义)
    // migration 014 已为 character_fields 添加 is_deleted 列,使用软删除保持一致
    db.execute('UPDATE character_fields SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE character_id = ? AND is_deleted = 0', [character.id])
    if (Array.isArray(character.fieldGroups)) {
      for (const fg of character.fieldGroups) {
        db.execute(
          `INSERT INTO character_fields (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at)
           VALUES (@id, @character_id, @field_key, @label, @preview, @content, @type, @dialogues, @created_at, @updated_at)
           ON CONFLICT(id) DO UPDATE SET
             character_id = excluded.character_id,
             field_key = excluded.field_key,
             label = excluded.label,
             preview = excluded.preview,
             content = excluded.content,
             type = excluded.type,
             dialogues = excluded.dialogues,
             updated_at = excluded.updated_at,
             is_deleted = 0,
             deleted_at = NULL`,
          [fieldGroupToRow(fg, character.id)]
        )
      }
    }

    // 重建关系:先软删除旧记录后插入新记录(upsert 语义)
    // 注:migration 014 已为 character_relations 添加 is_deleted 列,使用软删除保持一致。
    // 软删除的旧关系可从回收站恢复;新记录用 ON CONFLICT(id) 恢复同 ID 的软删除记录。
    db.execute('UPDATE character_relations SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE character_id = ? AND is_deleted = 0', [character.id])
    if (Array.isArray(character.relations)) {
      for (const rel of character.relations) {
        db.execute(
          `INSERT INTO character_relations (id, character_id, target_id, target_name, label, target_role, created_at)
           VALUES (@id, @character_id, @target_id, @target_name, @label, @target_role, @created_at)
           ON CONFLICT(id) DO UPDATE SET
             character_id = excluded.character_id,
             target_id = excluded.target_id,
             target_name = excluded.target_name,
             label = excluded.label,
             target_role = excluded.target_role,
             is_deleted = 0,
             deleted_at = NULL`,
          [relationToRow(rel, character.id)]
        )
      }
    }

    // 联动世界书:为角色关键字段分别创建世界书条目
    // P1-01: 根据条目标题(title)关键词差异化设置 injectPos 和 priority:
    //   - 含"秘密" → author_note + p0(最高优先级,注入到作者备注)
    //   - 含"风格" → author_note + p1(注入到作者备注)
    //   - 其余 → system + p1(保持默认,注入到系统上下文)
    const now = Date.now()
    const charName = character.name

    // 先清理该角色的旧关联条目(保留 char-wb-${id} 汇总条目的兼容性)
    db.execute('UPDATE worldbook_entries SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ? OR id LIKE ?', [`char-wb-${character.id}`, `char-wb-${character.id}-%`])

    // 1. 角色概览条目(汇总)
    const wbId = `char-wb-${character.id}`
    const overviewContent = buildCharacterWorldbookContent(character)
    const overviewKeywords = JSON.stringify([charName])
    const overviewInj = worldbookInjectionForTitle(charName)
    db.execute(
      `INSERT INTO worldbook_entries (id, project_id, title, priority, inject_pos, scope, keywords, content, triggered, group_label, created_at, updated_at, is_deleted)
       VALUES (?, ?, ?, ?, ?, 'global', ?, ?, 0, '角色卡', ?, ?, 0)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, keywords = excluded.keywords, content = excluded.content, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
      [wbId, character.projectId, charName, overviewInj.priority, overviewInj.injectPos, overviewKeywords, overviewContent, now, now]
    )

    // 2. 为关键字段创建独立条目
    if (Array.isArray(character.fieldGroups)) {
      for (const fg of character.fieldGroups) {
        if (!fg.content && !fg.dialogues) continue
        const fieldKey = fg.fieldKey
        // 仅处理需要独立条目的字段
        if (!['secret', 'appearance', 'background', 'narrativeStyle'].includes(fieldKey)) continue

        const fieldWbId = `char-wb-${character.id}-${fieldKey}`
        const fieldLabel = fg.label || fieldKey
        const fieldContent = fg.content || ''
        if (!fieldContent) continue

        // P1-01: 根据条目标题(title)关键词差异化设置 injectPos 和 priority
        const fieldTitle = `${charName}-${fieldLabel}`
        const fieldInj = worldbookInjectionForTitle(fieldTitle)
        const injectPos = fieldInj.injectPos
        const priority = fieldInj.priority
        // 触发词包含角色名和字段标签
        const fieldKeywords = JSON.stringify([charName, fieldLabel])

        db.execute(
          `INSERT INTO worldbook_entries (id, project_id, title, priority, inject_pos, scope, keywords, content, triggered, group_label, created_at, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, 'global', ?, ?, 0, '角色卡', ?, ?, 0)
           ON CONFLICT(id) DO UPDATE SET title = excluded.title, keywords = excluded.keywords, content = excluded.content, updated_at = excluded.updated_at, is_deleted = 0, deleted_at = NULL`,
          [fieldWbId, character.projectId, fieldTitle, priority, injectPos, fieldKeywords, fieldContent, now, now]
        )
      }
    }
  })

  return { success: true, id: character.id }
}

// ============================================================
// IPC handler 注册
// ============================================================

/**
 * 注册 db:* 频道的 IPC handler
 *
 * 频道列表(20 个):
 * - db:query — 数据库查询(仅开发环境)
 * - db:character:list/save/delete/export/import — 角色 CRUD
 * - db:worldbook:list/save/delete — 世界书 CRUD
 * - db:chapter:list/save/delete/get — 章节 CRUD
 * - db:project:list/get/save/current — 项目 CRUD
 * - db:chat-history:list/save/clear — 聊天历史
 */
export function registerDbIpcHandlers(ctx: IpcContext): void {
  const { mainWindow } = ctx
  // db (仅开发环境)
  if (process.env.NODE_ENV === 'development') {
    ipcMain.handle('db:query', withErrorHandler((_event, sql: string, params?: (string | number | null)[]) => {
      logger.debug('ipc', `db:query ${sql}`)
      return getDatabaseService().query(sql, params)
    }, '数据库查询失败'))
  }

  // ============================================================
  // 角色 CRUD(Task 3)
  // ============================================================

  // db:character:list — 查询所有未删除的角色(含字段组和关系)
  // 支持按 projectId 过滤,实现项目级角色隔离(与 db:worldbook:list 对称)
  // 传 projectId 时仅返回该项目的角色;不传时返回全部(向后兼容)
  ipcMain.handle('db:character:list', withErrorHandler(async (_event, projectId?: string) => {
    logger.debug('ipc', `db:character:list projectId=${projectId || '(全部)'}`)
    try {
      const db = getDatabaseService()
      // 根据是否传入 projectId 构造不同的 SQL(参数化查询防止注入)
      const sql = projectId
        ? 'SELECT * FROM characters WHERE is_deleted = 0 AND project_id = ? ORDER BY updated_at DESC'
        : 'SELECT * FROM characters WHERE is_deleted = 0 ORDER BY updated_at DESC'
      const rows = projectId
        ? db.query<CharacterRow>(sql, [projectId])
        : db.query<CharacterRow>(sql)
      // OMNI-H0025: 消除 N+1 查询 —— 通过 JOIN 一次性批量查询所有字段组和关系,
      // 再在内存中按 character_id 分组,将 1+2N 次查询降为 3 次
      const fgSql = projectId
        ? 'SELECT cf.* FROM character_fields cf JOIN characters c ON cf.character_id = c.id WHERE c.is_deleted = 0 AND cf.is_deleted = 0 AND c.project_id = ?'
        : 'SELECT cf.* FROM character_fields cf JOIN characters c ON cf.character_id = c.id WHERE c.is_deleted = 0 AND cf.is_deleted = 0'
      const allFgRows = projectId
        ? db.query<CharacterFieldRow>(fgSql, [projectId])
        : db.query<CharacterFieldRow>(fgSql)
      const relSql = projectId
        ? 'SELECT cr.* FROM character_relations cr JOIN characters c ON cr.character_id = c.id WHERE c.is_deleted = 0 AND cr.is_deleted = 0 AND c.project_id = ?'
        : 'SELECT cr.* FROM character_relations cr JOIN characters c ON cr.character_id = c.id WHERE c.is_deleted = 0 AND cr.is_deleted = 0'
      const allRelRows = projectId
        ? db.query<CharacterRelationRow>(relSql, [projectId])
        : db.query<CharacterRelationRow>(relSql)
      // 按 character_id 分组
      const fgMap = new Map<string, CharacterFieldRow[]>()
      for (const fgRow of allFgRows) {
        const cid = fgRow.character_id
        // Task 137: 用局部变量消除非空断言（原 fgMap.get(cid)!.push）
        const list = fgMap.get(cid)
        if (list) {
          list.push(fgRow)
        } else {
          fgMap.set(cid, [fgRow])
        }
      }
      const relMap = new Map<string, CharacterRelationRow[]>()
      for (const relRow of allRelRows) {
        const cid = relRow.character_id
        // Task 137: 用局部变量消除非空断言（原 relMap.get(cid)!.push）
        const relList = relMap.get(cid)
        if (relList) {
          relList.push(relRow)
        } else {
          relMap.set(cid, [relRow])
        }
      }
      const cards: CharacterCard[] = []
      for (const row of rows) {
        const card = characterRowToCard(row)
        // 从批量查询结果中按 character_id 取出对应字段组和关系
        card.fieldGroups = (fgMap.get(card.id) || []).map(fieldRowToGroup)
        card.relations = (relMap.get(card.id) || []).map(relationRowToRel)
        // 修复:从 fieldGroups 中提取 dialogueExamples 虚拟字段,方便前端直接访问
        const dialogueFg = card.fieldGroups.find(fg => fg.fieldKey === 'dialogueExample')
        card.dialogueExamples = dialogueFg?.dialogues || []
        cards.push(card)
      }
      logger.info('ipc', `db:character:list 返回 ${cards.length} 个角色 (projectId=${projectId || '全部'})`)
      return cards
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:character:list 失败: ${msg}`, (err as Error).stack)
      mainWindow?.webContents.send('ipc:error', { channel: 'db:character:list', error: msg })
      return []
    }
  }, '加载角色列表失败'))

  // db:character:save — UPSERT 角色 + 联动 upsert 世界书条目(以角色名为关键词)
  ipcMain.handle('db:character:save', withErrorHandler(async (_event, character: CharacterCard) => {
    if (!character || typeof character !== 'object') {
      return { success: false, error: '角色数据无效' }
    }
    if (!character.name || typeof character.name !== 'string' || !character.name.trim()) {
      return { success: false, error: '角色名称不能为空' }
    }
    logger.debug('ipc', `db:character:save id=${character?.id}, name=${character?.name}`)
    try {
      const result = saveCharacter(character)
      logger.info('ipc', `db:character:save 成功 id=${character.id}`)
      return result
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:character:save 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: '保存角色失败' }
    }
  }, '保存角色失败'))

  // db:character:delete — 删除角色 + 级联删除关联世界书条目
  ipcMain.handle('db:character:delete', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `db:character:delete id=${id}`)
    try {
      const db = getDatabaseService()
      // 先查角色名,用于删除关联世界书条目
      const row = db.queryOne<{ name: string }>('SELECT name FROM characters WHERE id = ? AND is_deleted = 0', [id])
      if (!row) {
        logger.warn('ipc', `db:character:delete 角色不存在或已删除 id=${id}`)
        return { success: false, error: '角色不存在或已删除' }
      }

      db.transaction(() => {
        // 软删除角色(级联删除 character_fields / character_relations)
        db.execute('UPDATE characters SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ?', [id])
        // 软删除该角色自动生成的关联世界书条目(char-wb-* 概览 + char-wb-*-field 字段级)
        db.execute('UPDATE worldbook_entries SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ? OR id LIKE ?', [`char-wb-${id}`, `char-wb-${id}-%`])
      })

      logger.info('ipc', `db:character:delete 成功 id=${id}, name=${row.name}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:character:delete 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `删除角色失败: ${msg}` }
    }
  }, '删除角色失败'))

  // db:character:export — 导出角色为 JSON 对象(含字段组和关系)
  ipcMain.handle('db:character:export', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `db:character:export id=${id}`)
      const db = getDatabaseService()
      const row = db.queryOne<CharacterRow>('SELECT * FROM characters WHERE id = ? AND is_deleted = 0', [id])
      if (!row) {
        return { success: false, error: '角色不存在' }
      }
      const card = characterRowToCard(row)
      const fgRows = db.query<CharacterFieldRow>('SELECT * FROM character_fields WHERE character_id = ? AND is_deleted = 0', [id])
      card.fieldGroups = fgRows.map(fieldRowToGroup)
      const relRows = db.query<CharacterRelationRow>('SELECT * FROM character_relations WHERE character_id = ? AND is_deleted = 0', [id])
      card.relations = relRows.map(relationRowToRel)
      logger.info('ipc', `db:character:export 成功 id=${id}`)
      return { success: true, data: card }
  }, '导出角色失败'))

  // db:character:import — 解析并保存导入的角色数据
  ipcMain.handle('db:character:import', withErrorHandler(async (_event, data: CharacterCard) => {
    logger.debug('ipc', `db:character:import`)
      if (!data || !data.id || !data.name) {
        return { success: false, error: '导入数据格式不正确,缺少 id 或 name' }
      }
      // 复用 saveCharacter 核心逻辑
      const result = saveCharacter(data)
      logger.info('ipc', `db:character:import 完成 id=${data.id}`)
      return result
  }, '导入角色失败'))

  // ============================================================
  // 世界书 CRUD(Task 3)
  // ============================================================

  // db:worldbook:list — 查询所有未删除的世界书条目
  // Task B19: 支持按 projectId 过滤,实现项目级世界书隔离
  // 传 projectId 时仅返回该项目的条目;不传时返回全部(向后兼容)
  ipcMain.handle('db:worldbook:list', withErrorHandler(async (_event, projectId?: string) => {
    logger.debug('ipc', `db:worldbook:list projectId=${projectId || '(全部)'}`)
    try {
      const db = getDatabaseService()
      // 根据是否传入 projectId 构造不同的 SQL(参数化查询防止注入)
      // Task 9 (DYN-0024): 通过相关子查询聚合 worldbook_inject_stats,生成 inject_stats_json
      // 供 worldbookRowToEntry 解析为 injectStats 字段,驱动前端 InjectChart 组件
      const statsSubquery = `COALESCE((SELECT json_group_array(json_object('chapter', COALESCE(s.chapter_title, s.chapter_id), 'count', s.count)) FROM worldbook_inject_stats s WHERE s.entry_id = w.id), '[]') AS inject_stats_json`
      const sql = projectId
        ? `SELECT w.*, ${statsSubquery} FROM worldbook_entries w WHERE w.is_deleted = 0 AND w.project_id = ? ORDER BY w.updated_at DESC`
        : `SELECT w.*, ${statsSubquery} FROM worldbook_entries w WHERE w.is_deleted = 0 ORDER BY w.updated_at DESC`
      const rows = projectId
        ? db.query<WorldbookRow>(sql, [projectId])
        : db.query<WorldbookRow>(sql)
      const entries = rows.map(worldbookRowToEntry)
      logger.info('ipc', `db:worldbook:list 返回 ${entries.length} 条 (projectId=${projectId || '全部'})`)
      return entries
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:worldbook:list 失败: ${msg}`, (err as Error).stack)
      mainWindow?.webContents.send('ipc:error', { channel: 'db:worldbook:list', error: msg })
      return []
    }
  }, '加载世界书列表失败'))

  // db:worldbook:save — UPSERT 世界书条目
  ipcMain.handle('db:worldbook:save', withErrorHandler(async (_event, entry: WorldbookEntry) => {
    logger.debug('ipc', `db:worldbook:save id=${entry?.id}, title=${entry?.title}`)
    try {
      if (!entry || !entry.id || !entry.title) {
        return { success: false, error: '世界书数据不完整,缺少 id 或 title' }
      }
      const db = getDatabaseService()
      // 规范化 projectId:若为空则使用默认项目,避免 FOREIGN KEY 约束失败
      const normalizedProjectId = normalizeProjectId(entry.projectId)
      if (entry.projectId !== normalizedProjectId) {
        logger.warn('ipc', `世界书条目 projectId 为空,已回退到默认项目: id=${DEFAULT_PROJECT_ID}`)
        entry.projectId = normalizedProjectId
      }
      const row = worldbookEntryToRow(entry)
      // 命名参数以对象形式传入(包裹为数组,execute 内部展开为 stmt.run(obj))
      db.execute(
        `INSERT INTO worldbook_entries (id, project_id, title, priority, inject_pos, scope, scope_chapters, keywords, content, triggered, group_label, atmosphere, function, metaphor, civilization_logic, scene_tag, trigger_behaviors, typical_behavior, conflict_tags, created_at, updated_at, is_deleted)
         VALUES (@id, @project_id, @title, @priority, @inject_pos, @scope, @scope_chapters, @keywords, @content, @triggered, @group_label, @atmosphere, @function, @metaphor, @civilization_logic, @scene_tag, @trigger_behaviors, @typical_behavior, @conflict_tags, @created_at, @updated_at, 0)
         ON CONFLICT(id) DO UPDATE SET
           project_id = excluded.project_id,
           title = excluded.title,
           priority = excluded.priority,
           inject_pos = excluded.inject_pos,
           scope = excluded.scope,
           scope_chapters = excluded.scope_chapters,
           keywords = excluded.keywords,
           content = excluded.content,
           triggered = excluded.triggered,
           group_label = excluded.group_label,
           atmosphere = excluded.atmosphere,
           function = excluded.function,
           metaphor = excluded.metaphor,
           civilization_logic = excluded.civilization_logic,
           scene_tag = excluded.scene_tag,
           trigger_behaviors = excluded.trigger_behaviors,
           typical_behavior = excluded.typical_behavior,
           conflict_tags = excluded.conflict_tags,
           updated_at = excluded.updated_at,
           is_deleted = 0,
           deleted_at = NULL`,
        [row]
      )
      logger.info('ipc', `db:worldbook:save 成功 id=${entry.id}`)
      return { success: true, id: entry.id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:worldbook:save 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: '保存世界书条目失败' }
    }
  }, '保存世界书条目失败'))

  // db:worldbook:delete — 删除世界书条目(软删除)
  ipcMain.handle('db:worldbook:delete', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `db:worldbook:delete id=${id}`)
    try {
      // L-07 修复: 同时清理关联的 worldbook_inject_stats(无 is_deleted 列,硬删除避免孤儿数据)
      getDatabaseService().execute('DELETE FROM worldbook_inject_stats WHERE entry_id = ?', [id])
      getDatabaseService().execute('UPDATE worldbook_entries SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ?', [id])
      logger.info('ipc', `db:worldbook:delete 成功 id=${id}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:worldbook:delete 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `删除世界书条目失败: ${msg}` }
    }
  }, '删除世界书条目失败'))

  // ============================================================
  // 章节 CRUD（用于自动保存）
  // ============================================================

  // db:chapter:list — 查询章节列表（可按 volume_id 或 project_id 过滤）
  // B4 修复: 支持按 projectId 过滤(通过 JOIN volumes 表)
  ipcMain.handle('db:chapter:list', withErrorHandler(async (_event, data?: { volumeId?: string; projectId?: string }) => {
    const { volumeId, projectId } = data || {}
    logger.debug('ipc', `db:chapter:list volumeId=${volumeId || 'none'} projectId=${projectId || 'none'}`)
    try {
      const db = getDatabaseService()
      let rows: ChapterRow[]
      if (volumeId) {
        rows = db.query<ChapterRow>('SELECT * FROM chapters WHERE volume_id = ? AND is_deleted = 0 ORDER BY "order" ASC', [volumeId])
      } else if (projectId) {
        rows = db.query<ChapterRow>(
          `SELECT c.* FROM chapters c
           JOIN volumes v ON c.volume_id = v.id
           WHERE v.project_id = ? AND v.is_deleted = 0 AND c.is_deleted = 0
           ORDER BY c."order" ASC`,
          [projectId]
        )
      } else {
        rows = db.query<ChapterRow>('SELECT * FROM chapters WHERE is_deleted = 0 ORDER BY "order" ASC')
      }
      logger.info('ipc', `db:chapter:list 返回 ${rows.length} 条`)
      return rows
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:chapter:list 失败: ${msg}`, (err as Error).stack)
      mainWindow?.webContents.send('ipc:error', { channel: 'db:chapter:list', error: msg })
      return []
    }
  }, '加载章节列表失败'))

  // db:chapter:save — UPSERT 章节（自动保存时仅更新 content/word_count/updated_at）
  ipcMain.handle('db:chapter:save', withErrorHandler(async (_event, chapter: ChapterSaveInput) => {
    logger.debug('ipc', `db:chapter:save id=${chapter?.id}, title=${chapter?.title}`)
    try {
      if (!chapter || !chapter.id) {
        return { success: false, error: '章节数据不完整,缺少 id' }
      }
      // 参数校验：title 和 volumeId 不允许为空字符串或 null（undefined 走自动默认逻辑）
      if (chapter.title === '' || chapter.title === null || chapter.volumeId === '' || chapter.volumeId === null) {
        return { success: false, error: '章节标题和卷ID不能为空' }
      }
      const db = getDatabaseService()
      const now = Date.now()
      // 检查章节是否已存在
      const existing = db.queryOne<{ id: string }>('SELECT id FROM chapters WHERE id = ? AND is_deleted = 0', [chapter.id])
      if (existing) {
        // 更新已有章节（自动保存路径：仅刷新 content/word_count/updated_at）
        db.execute(
          `UPDATE chapters SET
             content = ?,
             word_count = ?,
             title = COALESCE(?, title),
             updated_at = ?,
             is_deleted = 0,
             deleted_at = NULL
           WHERE id = ?`,
          [
            chapter.content || '',
            chapter.wordCount || 0,
            chapter.title || null,
            now,
            chapter.id,
          ]
        )
        logger.info('ipc', `db:chapter:save 更新成功 id=${chapter.id}`)
      } else {
        // 新建章节 — B4 修复: 当缺少 volumeId 时,自动查找或创建默认卷
        // H-04 修复: 用事务包裹 volumes INSERT + chapters INSERT,避免孤儿 volume
        if (!chapter.title) {
          chapter.title = '第一章'
        }
        db.transaction(() => {
          if (!chapter.volumeId) {
            // 查找项目的默认卷,若无则创建
            const projectId = chapter.projectId || 'default-project'
            let volume = db.queryOne<{ id: string }>(
              'SELECT id FROM volumes WHERE project_id = ? AND is_deleted = 0 ORDER BY "order" ASC LIMIT 1',
              [projectId]
            )
            if (!volume) {
              const volumeId = `vol-${now}-${Math.random().toString(36).slice(2, 8)}`
              db.execute(
                `INSERT INTO volumes (id, project_id, title, "order", created_at, updated_at)
                 VALUES (?, ?, ?, 0, ?, ?)`,
                [volumeId, projectId, '默认卷', now, now]
              )
              volume = { id: volumeId }
              logger.info('ipc', `db:chapter:save 自动创建默认卷 volumeId=${volumeId}`)
            }
            chapter.volumeId = volume.id
          }
          db.execute(
            `INSERT INTO chapters (id, volume_id, title, content, word_count, "order", tags, created_at, updated_at, is_deleted)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
            [
              chapter.id,
              chapter.volumeId,
              chapter.title,
              chapter.content || '',
              chapter.wordCount || 0,
              chapter.order ?? 0,
              chapter.tags ? JSON.stringify(chapter.tags) : null,
              chapter.createdAt || now,
              now,
            ]
          )
        })
        logger.info('ipc', `db:chapter:save 新建成功 id=${chapter.id}, volumeId=${chapter.volumeId}`)
      }
      return { success: true, id: chapter.id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:chapter:save 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `保存章节失败: ${msg}` }
    }
  }, '保存章节失败'))

  // db:chapter:delete — 删除章节（软删除）
  ipcMain.handle('db:chapter:delete', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `db:chapter:delete id=${id}`)
    try {
      // L-07 修复: 同时清理关联的 worldbook_inject_stats(无 is_deleted 列,硬删除避免孤儿数据)
      getDatabaseService().execute('DELETE FROM worldbook_inject_stats WHERE chapter_id = ?', [id])
      getDatabaseService().execute('UPDATE chapters SET is_deleted = 1, deleted_at = datetime(\'now\') WHERE id = ?', [id])
      logger.info('ipc', `db:chapter:delete 成功 id=${id}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:chapter:delete 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `删除章节失败: ${msg}` }
    }
  }, '删除章节失败'))

  // db:chapter:get — 按 ID 查询单个章节(B5 修复)
  ipcMain.handle('db:chapter:get', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `db:chapter:get id=${id}`)
      const row = getDatabaseService().queryOne<ChapterRow>(
        'SELECT * FROM chapters WHERE id = ? AND is_deleted = 0',
        [id]
      )
      if (!row) {
        logger.warn('ipc', `db:chapter:get 章节不存在 id=${id}`)
        return { success: true, data: null }
      }
      logger.info('ipc', `db:chapter:get 成功 id=${id}`)
      return { success: true, data: row }
  }, '获取章节失败'))

  // ============================================================
  // 项目 CRUD(Task 3)
  // ============================================================

  // db:project:list — 查询所有未删除的项目
  ipcMain.handle('db:project:list', withErrorHandler(async () => {
    logger.debug('ipc', 'db:project:list')
    try {
      const rows = getDatabaseService().query<ProjectRow>('SELECT * FROM projects WHERE is_deleted = 0 ORDER BY updated_at DESC')
      logger.info('ipc', `db:project:list 返回 ${rows.length} 个项目`)
      return rows
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:project:list 失败: ${msg}`, (err as Error).stack)
      mainWindow?.webContents.send('ipc:error', { channel: 'db:project:list', error: msg })
      return []
    }
  }, '加载项目列表失败'))

  // db:project:get — 按 ID 查询单个项目(B7 修复)
  ipcMain.handle('db:project:get', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `db:project:get id=${id}`)
      const row = getDatabaseService().queryOne<ProjectRow>(
        'SELECT * FROM projects WHERE id = ? AND is_deleted = 0',
        [id]
      )
      if (!row) {
        logger.warn('ipc', `db:project:get 项目不存在 id=${id}`)
        return { success: true, data: null }
      }
      return { success: true, data: row }
  }, '获取项目失败'))

  // db:project:save — UPSERT 项目
  ipcMain.handle('db:project:save', withErrorHandler(async (_event, project: ProjectSaveInput) => {
    logger.debug('ipc', `db:project:save id=${project?.id}, name=${project?.name}`)
    try {
      if (!project || !project.id || !project.name) {
        return { success: false, error: '项目数据不完整,缺少 id 或 name' }
      }
      const now = Date.now()
      const db = getDatabaseService()
      db.execute(
        `INSERT INTO projects (id, name, path, created_at, updated_at, word_count, target_word_count, current_chapter_id, current_volume_id, settings, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           path = excluded.path,
           updated_at = excluded.updated_at,
           word_count = excluded.word_count,
           target_word_count = excluded.target_word_count,
           current_chapter_id = excluded.current_chapter_id,
           current_volume_id = excluded.current_volume_id,
           settings = excluded.settings,
           is_deleted = 0,
           deleted_at = NULL`,
        [
          project.id,
          project.name,
          project.path || '',
          project.createdAt || now,
          now,
          project.wordCount || 0,
          project.targetWordCount || 200000,
          project.currentChapterId || null,
          project.currentVolumeId || null,
          project.settings ? JSON.stringify(project.settings) : null,
        ]
      )
      logger.info('ipc', `db:project:save 成功 id=${project.id}`)
      return { success: true, id: project.id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:project:save 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `保存项目失败: ${msg}` }
    }
  }, '保存项目失败'))

  // db:project:current — 查询当前项目(基于 lastOpenedProjectId 配置)
  ipcMain.handle('db:project:current', withErrorHandler(async () => {
    logger.debug('ipc', 'db:project:current')
    try {
      const projectId = getConfigStore().get<string | null>('lastOpenedProjectId', null)
      if (!projectId) {
        logger.debug('ipc', 'db:project:current 未配置 lastOpenedProjectId')
        return null
      }
      const row = getDatabaseService().queryOne<ProjectRow>('SELECT * FROM projects WHERE id = ? AND is_deleted = 0', [projectId])
      if (!row) {
        logger.warn('ipc', `db:project:current 项目不存在 id=${projectId}`)
        return null
      }
      logger.info('ipc', `db:project:current 返回 id=${projectId}`)
      return row
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:project:current 失败: ${msg}`, (err as Error).stack)
      mainWindow?.webContents.send('ipc:error', { channel: 'db:project:current', error: msg })
      return null
    }
  }, '获取当前项目失败'))

  // ============================================================
  // 聊天历史(Task 3)
  // ============================================================

  // db:chat-history:list — 按 projectId 查询聊天历史(通过 chapters/volumes JOIN)
  // 读取时应用 convertRoleFromDb:DB type → OpenAI role,并补充 content 字段
  // Task 90: 支持 offset 参数实现分页加载,避免消息量大时一次性加载全部导致卡顿
  ipcMain.handle('db:chat-history:list', withErrorHandler(async (_event, projectId: string, limit?: number, offset?: number) => {
    logger.debug('ipc', `db:chat-history:list projectId=${projectId}, limit=${limit}, offset=${offset}`)
    try {
      // 子查询取最近 limit+offset 条并倒序,外层正序输出,实现"加载更早历史"的分页语义
      // 无 limit 时返回全部;有 limit 无 offset 时返回最新 limit 条;两者都有时返回 [offset, offset+limit) 范围
      let sql: string
      const params: (string | number)[] = [projectId]
      if (limit && offset) {
        sql = `SELECT * FROM (
          SELECT cm.* FROM chat_messages cm
          JOIN chapters c ON cm.chapter_id = c.id AND c.is_deleted = 0
          JOIN volumes v ON c.volume_id = v.id
          WHERE v.project_id = ? AND v.is_deleted = 0 AND cm.is_deleted = 0
          ORDER BY cm.timestamp DESC
          LIMIT ? OFFSET ?
        ) sub
        ORDER BY timestamp ASC`
        params.push(limit, offset)
      } else if (limit) {
        sql = `SELECT * FROM (
          SELECT cm.* FROM chat_messages cm
          JOIN chapters c ON cm.chapter_id = c.id AND c.is_deleted = 0
          JOIN volumes v ON c.volume_id = v.id
          WHERE v.project_id = ? AND v.is_deleted = 0 AND cm.is_deleted = 0
          ORDER BY cm.timestamp DESC
          LIMIT ?
        ) sub
        ORDER BY timestamp ASC`
        params.push(limit)
      } else {
        sql = `SELECT cm.* FROM chat_messages cm
        JOIN chapters c ON cm.chapter_id = c.id AND c.is_deleted = 0
        JOIN volumes v ON c.volume_id = v.id
        WHERE v.project_id = ? AND v.is_deleted = 0 AND cm.is_deleted = 0
        ORDER BY cm.timestamp ASC`
      }
      const rows = getDatabaseService().query<ChatMessageRow>(sql, params)
      // 转换 DB type → OpenAI role,并映射 text → content 供前端统一使用
      const result = rows.map(row => ({
        ...row,
        role: convertRoleFromDb(row.type),
        content: row.text,
      }))
      logger.info('ipc', `db:chat-history:list 返回 ${result.length} 条`)
      return result
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:chat-history:list 失败: ${msg}`, (err as Error).stack)
      mainWindow?.webContents.send('ipc:error', { channel: 'db:chat-history:list', error: msg })
      return []
    }
  }, '加载聊天历史失败'))

  // db:chat-history:save — 保存单条聊天消息
  // 写入时应用 convertRoleToDb:OpenAI role → DB type
  // 兼容两种入参:msg.role(OpenAI 格式)或 msg.type(DB 格式);msg.content 或 msg.text
  ipcMain.handle('db:chat-history:save', withErrorHandler(async (_event, msg: ChatMessageSaveInput) => {
    logger.debug('ipc', `db:chat-history:save id=${msg?.id}`)
    try {
      if (!msg || typeof msg !== 'object' || !msg.id || !msg.chapterId) {
        return { success: false, error: '消息数据不完整,缺少 id/chapterId' }
      }
      const text = msg.content || msg.text
      if (!text) {
        return { success: false, error: '消息数据不完整,缺少 content' }
      }
      // 优先使用 role(OpenAI 格式)并转换;回退到 type(DB 格式)直接使用
      const dbType = msg.role ? convertRoleToDb(msg.role) : (msg.type || 'author')
      const now = Date.now()
      getDatabaseService().execute(
        `INSERT INTO chat_messages (id, chapter_id, type, speaker, speaker_id, text, timestamp, insertable, inserted, char_class, tokens)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           type = excluded.type,
           speaker = excluded.speaker,
           speaker_id = excluded.speaker_id,
           text = excluded.text,
           timestamp = excluded.timestamp,
           insertable = excluded.insertable,
           inserted = excluded.inserted,
           char_class = excluded.char_class,
           tokens = excluded.tokens`,
        [
          msg.id,
          msg.chapterId,
          dbType,
          msg.speaker || null,
          msg.speakerId || null,
          text,
          msg.timestamp || now,
          msg.insertable ? 1 : 0,
          msg.inserted ? 1 : 0,
          msg.charClass || null,
          msg.tokens || null,
        ]
      )
      logger.info('ipc', `db:chat-history:save 成功 id=${msg.id}`)
      return { success: true, id: msg.id }
    } catch (err) {
      const msg2 = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:chat-history:save 失败: ${msg2}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `保存聊天消息失败: ${msg2}` }
    }
  }, '保存聊天消息失败'))

  // db:chat-history:clear — 按 projectId 清空聊天历史
  // 注:用户主动清空操作使用硬删除(migration 018 已为 chat_messages 添加 is_deleted 列,
  //     但清空历史不需要回收站恢复,与 project:delete 软删除策略区分)
  ipcMain.handle('db:chat-history:clear', withErrorHandler(async (_event, projectId: string) => {
    logger.debug('ipc', `db:chat-history:clear projectId=${projectId}`)
    try {
      getDatabaseService().execute(
        `DELETE FROM chat_messages WHERE chapter_id IN (
          SELECT c.id FROM chapters c
          JOIN volumes v ON c.volume_id = v.id
          WHERE v.project_id = ? AND v.is_deleted = 0 AND c.is_deleted = 0
        )`,
        [projectId]
      )
      logger.info('ipc', `db:chat-history:clear 成功 projectId=${projectId}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `db:chat-history:clear 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `清空聊天历史失败: ${msg}` }
    }
  }, '清空聊天历史失败'))
}
