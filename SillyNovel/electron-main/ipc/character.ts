// electron-main/ipc/character.ts
// Task 7: character:* 频道 —— 角色卡加载/创建/字段更新/对话示例保存
// ============================================================

import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { withErrorHandler, mapSqliteError } from '../ipc-utils'
import { characterRowToCard } from '../services/transform/characterTransform'
import { fieldRowToGroup } from '../services/transform/characterFieldTransform'
import { relationRowToRel } from '../services/transform/worldbookTransform'
import { normalizeProjectId, diskFullError } from './helpers'
import type { IpcContext } from './types'
import type { CharacterRow, CharacterFieldRow, CharacterRelationRow, Dialogue } from '../types'

/**
 * 注册 character:* 频道的 IPC handler。
 */
export function registerCharacterIpcHandlers(_ctx: IpcContext): void {
  // character:load — 按 ID 单条读取角色(含字段组和关系)
  ipcMain.handle('character:load', withErrorHandler(async (_event, id: string) => {
    logger.debug('ipc', `character:load id=${id}`)
    try {
      if (!id) {
        return { success: false, error: '角色 ID 不能为空' }
      }
      const db = getDatabaseService()
      const row = db.queryOne<CharacterRow>('SELECT * FROM characters WHERE id = ? AND is_deleted = 0', [id])
      if (!row) {
        return { success: false, error: '角色不存在' }
      }
      const card = characterRowToCard(row)
      // 查询字段组
      const fgRows = db.query<CharacterFieldRow>('SELECT * FROM character_fields WHERE character_id = ? AND is_deleted = 0', [id])
      card.fieldGroups = fgRows.map(fieldRowToGroup)
      // 查询关系
      const relRows = db.query<CharacterRelationRow>('SELECT * FROM character_relations WHERE character_id = ? AND is_deleted = 0', [id])
      card.relations = relRows.map(relationRowToRel)
      logger.info('ipc', `character:load 成功 id=${id}`)
      return { success: true, data: card }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `character:load 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `加载角色失败: ${msg}` }
    }
  }, '加载角色失败'))

  // character:create — 创建空角色卡(生成新 ID,默认字段,project_id 默认 'default-project')
  ipcMain.handle('character:create', withErrorHandler(async (_event, options?: { name?: string; role?: string; projectId?: string }) => {
    logger.debug('ipc', `character:create options=${JSON.stringify(options || {})}`)
    try {
      const db = getDatabaseService()
      const now = Date.now()
      const id = randomUUID()
      const projectId = normalizeProjectId(options?.projectId)
      const name = options?.name || '未命名角色'
      // role 白名单校验:非法值默认为 'supporting'(应用层约束,DB CHECK 约束已由 migration 002 移除)
      const validRoles = ['protagonist', 'supporting', 'antagonist', 'group']
      const role = (options?.role && validRoles.includes(options.role)) ? options.role : 'supporting'

      // 创建默认字段组(空内容)
      const defaultFields = [
        { fieldKey: 'coreSetting', label: '核心设定', type: 'text' },
        // A11 新增"称呼"字段(放在 coreSetting 之后)
        { fieldKey: 'formOfAddress', label: '称呼', type: 'text' },
        { fieldKey: 'appearance', label: '外貌特征', type: 'text' },
        { fieldKey: 'background', label: '背景故事', type: 'text' },
        { fieldKey: 'narrativeStyle', label: '叙事风格', type: 'text' },
        { fieldKey: 'dialogueExample', label: '对话样例', type: 'dialogue' },
        { fieldKey: 'secret', label: '秘密', type: 'text' },
      ]
      // 事务包裹:角色主表 INSERT + 7 个默认字段组 INSERT 原子执行,中途失败回滚不留孤儿数据
      db.transaction(() => {
        db.execute(
          `INSERT INTO characters (id, project_id, name, avatar_text, role, keywords, tags, source_text, created_at, updated_at, is_deleted, secrets_json, scene_slices_json, ambiguities_json, alias, core_persona, hidden_persona, real_persona, thought_fragment, reaction_pattern, appearance_json)
           VALUES (?, ?, ?, '', ?, '[]', '[]', NULL, ?, ?, 0, NULL, NULL, NULL, '', '', '', '', '', '', NULL)`,
          [id, projectId, name, role, now, now]
        )
        for (const f of defaultFields) {
          db.execute(
            `INSERT INTO character_fields (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at)
             VALUES (?, ?, ?, ?, '', '', ?, NULL, ?, ?)`,
            [`fg-${id}-${f.fieldKey}`, id, f.fieldKey, f.label, f.type, now, now]
          )
        }
      })

      logger.info('ipc', `character:create 成功 id=${id}, name=${name}`)
      return { success: true, id }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `character:create 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `创建角色失败: ${msg}` }
    }
  }, '创建角色失败'))

  // character:update-field — 单字段更新(更新 character_fields 表中指定 field_key 的 content)
  ipcMain.handle('character:update-field', withErrorHandler(async (_event, data: {
    characterId: string
    fieldKey: string
    content?: string
    preview?: string
    dialogues?: Dialogue[]
  }) => {
    logger.debug('ipc', `character:update-field characterId=${data?.characterId}, fieldKey=${data?.fieldKey}`)
    try {
      if (!data?.characterId || !data?.fieldKey) {
        return { success: false, error: '更新字段数据不完整,缺少 characterId 或 fieldKey' }
      }
      const db = getDatabaseService()
      const now = Date.now()
      // 检查字段组是否存在
      const existing = db.queryOne<{ id: string }>(
        'SELECT id FROM character_fields WHERE character_id = ? AND field_key = ? AND is_deleted = 0',
        [data.characterId, data.fieldKey]
      )
      if (existing) {
        // 更新已有字段组
        const dialoguesJson = data.dialogues ? JSON.stringify(data.dialogues) : null
        db.execute(
          `UPDATE character_fields SET
             content = COALESCE(?, content),
             preview = COALESCE(?, preview),
             dialogues = COALESCE(?, dialogues),
             updated_at = ?
           WHERE id = ?`,
          [data.content ?? null, data.preview ?? null, dialoguesJson, now, existing.id]
        )
      } else {
        // 新建字段组
        // migration 017 部分唯一索引(WHERE is_deleted=0)已从根本解决软删除冲突,
        // ON CONFLICT(character_id, field_key) 作为额外防御层,应对极端并发场景
        const fieldId = `fg-${data.characterId}-${data.fieldKey}-${Math.random().toString(36).slice(2, 8)}`
        const dialoguesJson = data.dialogues ? JSON.stringify(data.dialogues) : null
        // 根据 fieldKey 决定 type
        const fieldType = data.fieldKey === 'dialogueExample' ? 'dialogue' : 'text'
        db.execute(
          `INSERT INTO character_fields (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(character_id, field_key) DO UPDATE SET
             preview = excluded.preview,
             content = excluded.content,
             type = excluded.type,
             dialogues = excluded.dialogues,
             updated_at = excluded.updated_at,
             is_deleted = 0,
             deleted_at = NULL`,
          [fieldId, data.characterId, data.fieldKey, data.fieldKey, data.preview || '', data.content || '', fieldType, dialoguesJson, now, now]
        )
      }
      // 同步刷新角色 updated_at
      db.execute('UPDATE characters SET updated_at = ? WHERE id = ?', [now, data.characterId])
      logger.info('ipc', `character:update-field 成功 characterId=${data.characterId}, fieldKey=${data.fieldKey}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `character:update-field 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `更新角色字段失败: ${msg}` }
    }
  }, '更新角色字段失败'))

  // character:save-dialogue-example — 保存对话示例(写入 character_fields 中 type='dialogue' 的字段)
  ipcMain.handle('character:save-dialogue-example', withErrorHandler(async (_event, data: {
    characterId: string
    speaker: string
    text: string
  }) => {
    logger.debug('ipc', `character:save-dialogue-example characterId=${data?.characterId}`)
    try {
      if (!data?.characterId || !data?.text) {
        return { success: false, error: '保存对话示例数据不完整,缺少 characterId 或 text' }
      }
      const db = getDatabaseService()
      // 查询角色是否存在
      const char = db.queryOne<{ id: string; name: string }>(
        'SELECT id, name FROM characters WHERE id = ? AND is_deleted = 0',
        [data.characterId]
      )
      if (!char) {
        return { success: false, error: '角色不存在' }
      }

      // 查询 dialogueExample 字段组
      const fgRow = db.queryOne<{ id: string; dialogues: string | null }>(
        'SELECT id, dialogues FROM character_fields WHERE character_id = ? AND field_key = ? AND is_deleted = 0',
        [data.characterId, 'dialogueExample']
      )

      const now = Date.now()
      const newDialogue = { speaker: data.speaker || char.name, text: data.text }

      if (fgRow) {
        // 已有字段组,追加对话
        let dialogues: Dialogue[] = []
        if (fgRow.dialogues) {
          try {
            const parsed = JSON.parse(fgRow.dialogues)
            dialogues = Array.isArray(parsed) ? parsed : []
          } catch {
            dialogues = []
          }
        }
        dialogues.push(newDialogue)
        db.execute(
          'UPDATE character_fields SET dialogues = ?, updated_at = ? WHERE id = ?',
          [JSON.stringify(dialogues), now, fgRow.id]
        )
      } else {
        // 无字段组,新建
        // migration 017 部分唯一索引(WHERE is_deleted=0)已从根本解决软删除冲突,
        // ON CONFLICT(character_id, field_key) 作为额外防御层,应对极端并发场景
        db.execute(
          `INSERT INTO character_fields (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at)
           VALUES (?, ?, 'dialogueExample', '对话样例', '', '', 'dialogue', ?, ?, ?)
           ON CONFLICT(character_id, field_key) DO UPDATE SET
             dialogues = excluded.dialogues,
             updated_at = excluded.updated_at,
             is_deleted = 0,
             deleted_at = NULL`,
          [`fg-${now}-${Math.random().toString(36).slice(2, 8)}`, data.characterId, JSON.stringify([newDialogue]), now, now]
        )
      }

      logger.info('ipc', `character:save-dialogue-example 成功 characterId=${data.characterId}`)
      return { success: true }
    } catch (err) {
      const msg = mapSqliteError(err) || (err as Error).message
      logger.error('ipc', `character:save-dialogue-example 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `保存对话示例失败: ${msg}` }
    }
  }, '保存对话示例失败'))
}
