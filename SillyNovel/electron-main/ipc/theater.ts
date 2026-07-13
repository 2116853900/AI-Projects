// electron-main/ipc/theater.ts
// Task 7: theater:* 频道 —— 交互剧场消息/对话示例/正文插入/历史加载/场景管理
// ============================================================

import { ipcMain } from 'electron'
import { logger } from '../services/Logger'
import { getDatabaseService, convertRoleToDb } from '../services/DatabaseService'
import { getConfigStore, type ApiConfig } from '../services/ConfigStore'
import { getLLMService } from '../services/LLMService'
import { weaveContext } from '../services/ContextWeaver'
import { aiPolisher } from '../services/AiPolisher'
import { DEFAULT_API_CONFIG } from '../config/constants'
import { withErrorHandler, mapErrorToChinese } from '../ipc-utils'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'
import { humanityLevelToNumber } from '../utils/humanityLevel'
import { safeSend, diskFullError } from './helpers'
import type { ContextWeaverInput, CharacterCard, WorldbookEntry, WorldbookRelation, StyleRole, ChatMessage, TheaterControls, TempCreationInstructions } from '../types'
import type { IpcContext } from './types'

/**
 * 注册 theater:* 频道的 IPC handler。
 */
export function registerTheaterIpcHandlers(ctx: IpcContext): void {
  // Task 24 (DYN-0040): 剧场使用独立 theaterSemaphore,与 ai:call/ai:call-stream 的 aiSemaphore 隔离
  const { theaterSemaphore } = ctx

  // theater:send — 调用 ContextWeaver + LLMService 处理剧场消息
  // 接收 payload,构建上下文,调用 LLM,保存到 chat_messages,返回响应及触发的世界书条目
  ipcMain.handle('theater:send', withErrorHandler(async (event, payload: {
    messages: ChatMessage[]
    worldbookEntries: WorldbookEntry[]
    worldbookRelations?: WorldbookRelation[]
    activeCharacters: CharacterCard[]
    sceneContext: { chapter?: string; chapterId?: string; location?: string; presentCharacters?: string[]; recentEvents?: string[] } | null
    theaterControls?: TheaterControls
    tempCreationInstructions?: TempCreationInstructions
    freeCreationInstruction?: string
    forbiddenElements?: string[]
    forcedWorldbookEntryIds?: string[]
    rewriteSourceText?: string
    contextText?: string
    styleRole?: StyleRole
    aiLevel?: 'off' | 'light' | 'medium' | 'heavy'
    placeholders?: Record<string, string>
    mode?: 'ask' | 'god'
    userInput: string
    projectId?: string
    chapterId?: string
  }) => {
    if (!payload || typeof payload !== 'object') {
      return { success: false, error: '剧场模式参数无效', response: '', triggeredEntries: [] }
    }
    if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
      return { success: false, error: '剧场消息不能为空', response: '', triggeredEntries: [] }
    }
    const startTime = Date.now()
    logger.info('ipc', `theater:send start, mode=${payload?.mode}`)

    // 动态超时:基于输入文本长度计算,避免长对话场景超时
    const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', DEFAULT_API_CONFIG)
    const theaterInputLength = (payload.messages?.reduce((sum, m) => sum + (m?.content?.length || 0), 0) || 0) + (payload.userInput?.length || 0)
    const theaterIsLocal = apiConfig.modelProvider === 'local'
    apiConfig.timeout = computeDynamicTimeout(theaterInputLength, theaterIsLocal, apiConfig.maxTokens)

    // 获取 Semaphore 许可
    await theaterSemaphore.acquire()
    try {
      // 将 theater sceneContext 映射为 ContextWeaver 的 SceneContext
      // mode 已为 'ask' | 'god',直接透传(默认 'ask')
      const scene = {
        chapterId: payload.sceneContext?.chapterId || payload.chapterId || '',
        chapterTitle: payload.sceneContext?.chapter || '未命名章节',
        location: payload.sceneContext?.location || '',
        presentCharacters: payload.sceneContext?.presentCharacters || [],
        mode: payload.mode || 'ask',
      }

      // A-10: 后端统一从 aiLevel 字符串转换为 humanityLevel 数值,前端 IPC 层不再传数值
      const aiLevel = payload.aiLevel || 'light'
      const humanityLevel = humanityLevelToNumber(aiLevel)

      // 构建 ContextWeaverInput
      // 续写上下文 + 仿写文段作为前缀注入到 userInput（作为参考材料）
      let userInput = payload.userInput
      const contextParts: string[] = []
      if (payload.contextText && payload.contextText.trim()) {
        contextParts.push(`【前情上下文】\n${payload.contextText.trim()}`)
      }
      if (payload.rewriteSourceText && payload.rewriteSourceText.trim()) {
        contextParts.push(`【仿写参考文段】\n${payload.rewriteSourceText.trim()}`)
      }
      if (contextParts.length > 0) {
        userInput = contextParts.join('\n\n') + '\n\n---\n\n' + userInput
      }

      const weaverInput: ContextWeaverInput = {
        projectId: payload.projectId || '',
        chapterId: payload.chapterId || '',
        scene,
        activeCharacters: payload.activeCharacters || [],
        worldbookEntries: payload.worldbookEntries || [],
        worldbookRelations: payload.worldbookRelations || [],
        styleRole: payload.styleRole || undefined,
        history: (payload.messages || []).map((m) => ({
          role: m.role,
          content: m.content,
          speaker: m.speaker,
        })),
        userInput,
        aiLevel,
        placeholders: payload.placeholders,
        creationMode: 'writing',
        theaterControls: payload.theaterControls,
        // 创作控制项（与创作页面数据互通）
        tempCreationInstructions: payload.tempCreationInstructions,
        freeCreationInstruction: payload.freeCreationInstruction,
        forbiddenElements: payload.forbiddenElements,
        forcedWorldbookEntryIds: payload.forcedWorldbookEntryIds,
      }

      // 剧场模式不注入创作风格指令:硬隔离 tempCreationInstructions 和 freeCreationInstruction,
      // 确保 LLM 请求不含【创作风格指令】块,避免剧场对话受创作页风格指令干扰
      weaverInput.tempCreationInstructions = undefined
      weaverInput.freeCreationInstruction = undefined

      // H0001 修复: IPC 层注入 prefix 配置,ContextWeaver 不再直读 ConfigStore
      weaverInput.customPrefixEnabled = getConfigStore().get('customPrefixEnabled', false)
      weaverInput.customSystemPrefix = getConfigStore().get('customSystemPrefix', '')

      // 编织上下文
      const weaverOutput = weaveContext(weaverInput)
      const messages = weaverOutput.messages
      const triggeredEntries = weaverOutput.triggeredEntries

      // 推送 worldbook:triggered 事件(B5)
      const entryIds = triggeredEntries.map((e: WorldbookEntry) => e.id)
      if (entryIds.length > 0) {
        safeSend(event.sender, 'worldbook:triggered', entryIds)
      }

      // 调用 LLM(非流式),apiConfig 已在 acquire 前获取并设置动态超时
      const rawText = await getLLMService().callLLM(messages, apiConfig, undefined, undefined, humanityLevel)

      // L3 后处理(AiPolisher) - 与 ai:call 保持一致,medium/heavy 级别执行去 AI 化
      let finalText = rawText
      if (aiLevel === 'medium' || aiLevel === 'heavy') {
        const polished = aiPolisher.polish(rawText, aiLevel)
        logger.info('ipc', `theater L3 polish: input=${rawText.length} chars, output=${polished.text.length} chars, changed=${polished.changed}`)
        finalText = polished.text
      }

      // 保存到 chat_messages(需要 chapterId)
      // 写入时应用 convertRoleToDb:OpenAI role → DB type
      const chapterId = payload.chapterId
      if (chapterId) {
        const now = Date.now()
        try {
          const db = getDatabaseService()
          // 用户消息 + AI 响应需作为原子单元写入,用事务包裹避免半成功状态
          db.transaction(() => {
            // 保存用户消息(user → author/god)
            // Task 87: God 模式下用户消息应存为 type='god',与 DB CHECK 约束对齐
            // 注:剧场消息无 speaker_id/char_class/tokens 信息,统一填 NULL
            const userType = payload.mode === 'god' ? 'god' : convertRoleToDb('user')
            const userSpeaker = payload.mode === 'god' ? '上帝' : '创作者'
            db.execute(
              `INSERT INTO chat_messages (id, chapter_id, type, speaker, speaker_id, text, timestamp, insertable, inserted, char_class, tokens)
               VALUES (?, ?, ?, ?, NULL, ?, ?, 0, 0, NULL, NULL)`,
              [`msg-${now}-user`, chapterId, userType, userSpeaker, payload.userInput, now]
            )
            // 保存助手响应(assistant → character)
            db.execute(
              `INSERT INTO chat_messages (id, chapter_id, type, speaker, speaker_id, text, timestamp, insertable, inserted, char_class, tokens)
               VALUES (?, ?, ?, ?, NULL, ?, ?, 1, 0, NULL, NULL)`,
              [`msg-${now}-ai`, chapterId, convertRoleToDb('assistant'), '角色', finalText, now + 1]
            )
          })
        } catch (saveErr) {
          // 保存失败不阻塞响应,仅记录日志
          logger.warn('ipc', `theater:send 保存聊天记录失败: ${(saveErr as Error).message}`)
        }
      }

      const duration = Date.now() - startTime
      logger.info('ipc', `theater:send done, duration=${duration}ms, textLength=${finalText.length}`)

      return {
        success: true,
        response: finalText,
        triggeredEntries: triggeredEntries.map((e: WorldbookEntry) => e.id),
      }
    } catch (err) {
      const rawMsg = (err as Error).message || '未知错误'
      // H-01/H-02: logger 记录原始错误,返回给渲染进程的为中文提示
      const errorMsg = mapErrorToChinese(err)
      logger.error('ipc', `theater:send 失败: ${rawMsg}`, (err as Error).stack)
      return { success: false, error: errorMsg, response: '', triggeredEntries: [], code: 'THEATER_SEND_FAILED' }
    } finally {
      theaterSemaphore.release()
    }
  }, '交互剧场处理失败'))

  // theater:save-dialogue-example — 保存对话示例到角色卡的 dialogueExample 字段组
  ipcMain.handle('theater:save-dialogue-example', withErrorHandler(async (_event, data: {
    characterId: string
    speaker: string
    text: string
  }) => {
    logger.debug('ipc', `theater:save-dialogue-example characterId=${data?.characterId}`)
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
        let dialogues: any[] = []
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
        db.execute(
          `INSERT INTO character_fields (id, character_id, field_key, label, preview, content, type, dialogues, created_at, updated_at)
           VALUES (?, ?, 'dialogueExample', '对话样例', '', '', 'dialogue', ?, ?, ?)`,
          [`fg-${now}-${Math.random().toString(36).slice(2, 8)}`, data.characterId, JSON.stringify([newDialogue]), now, now]
        )
      }

      logger.info('ipc', `theater:save-dialogue-example 成功 characterId=${data.characterId}`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `theater:save-dialogue-example 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `保存对话示例失败: ${msg}` }
    }
  }, '保存对话示例失败'))

  // theater:insert-to-editor — 插入对话到当前章节(追加到 chapter content)
  ipcMain.handle('theater:insert-to-editor', withErrorHandler(async (_event, data: {
    text: string
    chapterId: string
  }) => {
    logger.debug('ipc', `theater:insert-to-editor chapterId=${data?.chapterId}`)
    try {
      if (!data?.chapterId || !data?.text) {
        return { success: false, error: '插入正文数据不完整,缺少 chapterId 或 text' }
      }
      const db = getDatabaseService()
      // 追加文本到章节内容(SQLite 字符串拼接)
      db.execute(
        `UPDATE chapters SET content = COALESCE(content, '') || CHAR(10) || CHAR(10) || ?, updated_at = ? WHERE id = ?`,
        [data.text, Date.now(), data.chapterId]
      )
      logger.info('ipc', `theater:insert-to-editor 成功 chapterId=${data.chapterId}`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `theater:insert-to-editor 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `插入正文失败: ${msg}` }
    }
  }, '插入正文失败'))

  // theater:clear-history — 清空对话历史(按 projectId 删除 chat_messages)
  // 注:用户主动清空操作使用硬删除(migration 018 已为 chat_messages 添加 is_deleted 列,
  //     但清空历史不需要回收站恢复,与 project:delete 软删除策略区分)
  ipcMain.handle('theater:clear-history', withErrorHandler(async (_event, projectId: string) => {
    logger.debug('ipc', `theater:clear-history projectId=${projectId}`)
    try {
      getDatabaseService().execute(
        `DELETE FROM chat_messages WHERE chapter_id IN (
          SELECT c.id FROM chapters c
          JOIN volumes v ON c.volume_id = v.id
          WHERE v.project_id = ? AND v.is_deleted = 0 AND c.is_deleted = 0
        )`,
        [projectId]
      )
      logger.info('ipc', `theater:clear-history 成功 projectId=${projectId}`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `theater:clear-history 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `清空对话历史失败: ${msg}` }
    }
  }, '清空对话历史失败'))

  // ============================================================
  // §9.3 交互剧场 IPC 补全(Phase D 遗漏项)
  // ============================================================

  // theater:load-messages — 加载章节的对话历史(chat_messages 表)
  ipcMain.handle('theater:load-messages', withErrorHandler(async (_event, payload: { chapterId: string }) => {
    logger.debug('ipc', `theater:load-messages chapterId=${payload?.chapterId}`)
    try {
      if (!payload?.chapterId) {
        return { success: false, error: 'chapterId 不能为空' }
      }
      const db = getDatabaseService()
      const rows = db.query<any>(
        `SELECT id, chapter_id, type, speaker, speaker_id, text, timestamp, insertable, inserted, char_class, tokens
         FROM chat_messages WHERE chapter_id = ? AND is_deleted = 0 ORDER BY timestamp ASC`,
        [payload.chapterId]
      )
      logger.info('ipc', `theater:load-messages 返回 ${rows.length} 条`)
      return {
        success: true,
        messages: rows.map(r => ({
          id: r.id,
          chapterId: r.chapter_id,
          type: r.type,
          speaker: r.speaker,
          speakerId: r.speaker_id,
          text: r.text,
          timestamp: r.timestamp,
          insertable: !!r.insertable,
          inserted: !!r.inserted,
          charClass: r.char_class,
          tokens: r.tokens,
        })),
      }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `theater:load-messages 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `加载剧场历史失败: ${msg}`, messages: [] }
    }
  }, '加载剧场历史失败'))

  // theater:insert-all — 批量插入消息到章节正文
  ipcMain.handle('theater:insert-all', withErrorHandler(async (_event, payload: { messageIds: string[]; chapterId: string }) => {
    logger.debug('ipc', `theater:insert-all count=${payload?.messageIds?.length || 0}, chapterId=${payload?.chapterId}`)
    try {
      if (!payload?.messageIds?.length || !payload?.chapterId) {
        return { success: false, error: '参数不完整' }
      }
      const db = getDatabaseService()
      // B-11: 对 messageIds 去重,避免重复 ID 导致占位符与参数数量不匹配
      const uniqueIds = [...new Set(payload.messageIds)]
      // 查询选中的消息(按 timestamp 排序)
      const placeholders = uniqueIds.map(() => '?').join(',')
      const rows = db.query<{ id: string; speaker: string; text: string; timestamp: number }>(
        `SELECT id, speaker, text, timestamp FROM chat_messages WHERE id IN (${placeholders}) AND is_deleted = 0 ORDER BY timestamp ASC`,
        uniqueIds
      )
      if (rows.length === 0) {
        return { success: false, error: '未找到指定的消息' }
      }
      // 拼接为 Markdown 格式（与 theater.ts toMarkdown 统一使用全角冒号）
      const markdown = rows.map(r => `**${r.speaker}**：${r.text}`).join('\n\n')
      // 追加到章节内容
      const chapterRow = db.queryOne<{ content: string }>(
        'SELECT content FROM chapters WHERE id = ? AND is_deleted = 0',
        [payload.chapterId]
      )
      if (!chapterRow) {
        return { success: false, error: '章节不存在' }
      }
      const newContent = (chapterRow.content || '') + '\n\n' + markdown
      // M-04 修复: 用事务包裹 chapters UPDATE + chat_messages UPDATE,避免不一致
      db.transaction(() => {
        db.execute(
          'UPDATE chapters SET content = ?, updated_at = ? WHERE id = ?',
          [newContent, Date.now(), payload.chapterId]
        )
        // 标记消息为已插入
        db.execute(
          `UPDATE chat_messages SET inserted = 1 WHERE id IN (${placeholders})`,
          uniqueIds
        )
      })
      logger.info('ipc', `theater:insert-all 成功,插入 ${rows.length} 条消息到章节 ${payload.chapterId}`)
      return { success: true, count: rows.length }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `theater:insert-all 失败: ${msg}`, (err as Error).stack)
      const enospc = diskFullError(err)
      if (enospc) return { success: false, error: enospc }
      return { success: false, error: `批量插入正文失败: ${msg}` }
    }
  }, '批量插入正文失败'))

  // theater:update-scene — 更新场景状态(地点/在场角色/模式/氛围)
  // 场景数据存储在 chapters.tags(JSON 数组)字段复用,或独立表
  // 此处采用内存映射 + 持久化到 chapters.tags 兼容字段
  ipcMain.handle('theater:update-scene', withErrorHandler(async (_event, payload: { chapterId: string; scene: any }) => {
    logger.debug('ipc', `theater:update-scene chapterId=${payload?.chapterId}`)
    try {
      if (!payload?.chapterId || !payload?.scene) {
        return { success: false, error: '参数不完整' }
      }
      const db = getDatabaseService()
      // 将场景数据存入 chapters.tags(JSON 字符串,复用现有字段避免 schema 变更)
      const row = db.queryOne<{ tags: string | null }>(
        'SELECT tags FROM chapters WHERE id = ? AND is_deleted = 0',
        [payload.chapterId]
      )
      let tags: string[] = []
      try { tags = JSON.parse(row?.tags || '[]'); if (!Array.isArray(tags)) tags = [] } catch { tags = [] }
      // 用特殊前缀标记场景数据
      const sceneMarker = '__scene__:' + JSON.stringify(payload.scene)
      const filtered = tags.filter(t => typeof t === 'string' && !t.startsWith('__scene__:'))
      filtered.push(sceneMarker)
      db.execute(
        'UPDATE chapters SET tags = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(filtered), Date.now(), payload.chapterId]
      )
      logger.info('ipc', `theater:update-scene 成功 chapterId=${payload.chapterId}`)
      return { success: true }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `theater:update-scene 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `更新场景失败: ${msg}` }
    }
  }, '更新场景失败'))

  // theater:add-character — 添加角色到场景的在场角色列表
  ipcMain.handle('theater:add-character', withErrorHandler(async (_event, payload: { chapterId: string; characterId: string }) => {
    logger.debug('ipc', `theater:add-character chapterId=${payload?.chapterId}, characterId=${payload?.characterId}`)
    try {
      if (!payload?.chapterId || !payload?.characterId) {
        return { success: false, error: '参数不完整' }
      }
      const db = getDatabaseService()
      // 查询当前场景
      const row = db.queryOne<{ tags: string | null }>(
        'SELECT tags FROM chapters WHERE id = ? AND is_deleted = 0',
        [payload.chapterId]
      )
      let scene: any = { chapterId: payload.chapterId, presentCharacters: [] }
      if (row?.tags) {
        try {
          const tags = JSON.parse(row.tags)
          if (Array.isArray(tags)) {
            const sceneTag = tags.find((t: string) => typeof t === 'string' && t.startsWith('__scene__:'))
            if (sceneTag) {
              scene = JSON.parse(sceneTag.substring('__scene__:'.length))
              if (!Array.isArray(scene.presentCharacters)) scene.presentCharacters = []
            }
          }
        } catch { /* ignore */ }
      }
      // 添加角色(去重)
      if (!scene.presentCharacters.includes(payload.characterId)) {
        scene.presentCharacters.push(payload.characterId)
      }
      // 写回
      let tags: string[] = []
      try { tags = JSON.parse(row?.tags || '[]'); if (!Array.isArray(tags)) tags = [] } catch { tags = [] }
      const filtered = tags.filter(t => typeof t === 'string' && !t.startsWith('__scene__:'))
      filtered.push('__scene__:' + JSON.stringify(scene))
      db.execute(
        'UPDATE chapters SET tags = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(filtered), Date.now(), payload.chapterId]
      )
      logger.info('ipc', `theater:add-character 成功 chapterId=${payload.chapterId}, characterId=${payload.characterId}`)
      return { success: true, presentCharacters: scene.presentCharacters }
    } catch (err) {
      const msg = (err as Error).message
      logger.error('ipc', `theater:add-character 失败: ${msg}`, (err as Error).stack)
      return { success: false, error: `添加角色失败: ${msg}` }
    }
  }, '添加角色失败'))
}
