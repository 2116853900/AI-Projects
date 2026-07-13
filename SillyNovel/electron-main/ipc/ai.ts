// electron-main/ipc/ai.ts
//
// ai:* / weaver:* 频道 IPC handler(Task 7 第一部分)
//
// 从 main.ts registerIpcHandlers 中拆分而来,逻辑保持不变。
// 通过 IpcContext 访问共享状态(abortControllers、aiSemaphore)。

import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { getConfigStore, type ApiConfig } from '../services/ConfigStore'
import { getLLMService } from '../services/LLMService'
import { weaveContext } from '../services/ContextWeaver'
import { aiPolisher } from '../services/AiPolisher'
import { extractJson } from '../services/jsonUtils'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'
import { humanityLevelToNumber } from '../utils/humanityLevel'
import { withErrorHandler, mapErrorToChinese } from '../ipc-utils'
import { DEFAULT_API_CONFIG } from '../config/constants'
import type { ContextWeaverInput, AiTaskType, WorldbookEntry } from '../types'
import type { IpcContext } from './types'

// ============================================================
// 辅助函数(从 main.ts 复制,逻辑保持不变)
// ============================================================

/**
 * 安全发送 IPC 消息到渲染进程,避免渲染进程已销毁时抛 "Object has been destroyed" 异常
 */
function safeSend(sender: Electron.WebContents, channel: string, ...args: unknown[]): void {
  if (!sender.isDestroyed()) {
    try {
      sender.send(channel, ...args)
    } catch (err) {
      logger.warn('ipc', `safeSend '${channel}' 失败: ${(err as Error).message}`)
    }
  }
}

// AI 任务类型规范化:将旧值映射为新值(防御性兜底)
// Phase C 类型映射:continue→continue-write, polish→rewrite, branch→generate
// 过渡期兼容:旧调用方可能仍传旧值,待全部迁移至新值后可移除映射逻辑
function normalizeAiTaskType(type: string): AiTaskType {
  // 旧值 → 新值映射表(过渡期兼容)
  const legacyMapping: Record<string, AiTaskType> = {
    'continue': 'continue-write',
    'polish': 'rewrite',
    'branch': 'generate',
    'extract-worldbook': 'generate',
  }
  if (legacyMapping[type]) {
    logger.warn('ai', `检测到旧版 type="${type}",已映射为"${legacyMapping[type]}"`)
    return legacyMapping[type]
  }
  // 验证是否为有效的 AiTaskType
  const validTypes: AiTaskType[] = ['continue-write', 'rewrite', 'ask-character', 'chat', 'generate', 'distill', 'create']
  if ((validTypes as readonly string[]).includes(type)) {
    return type as AiTaskType
  }
  // 未知类型,回退到 generate 并记录警告,避免 CHECK 约束失败导致崩溃
  logger.warn('ai', `未知 type="${type}",已回退到"generate"`)
  return 'generate'
}

// 创建 AI 任务记录到 ai_tasks 表
// 注:projectId 参数预留给未来 ai_tasks 表扩展(当前 schema 无 project_id 列),故以 _ 前缀抑制 noUnusedParameters
function createAiTaskRecord(type: AiTaskType, _projectId?: string): string {
  const taskId = randomUUID()
  const now = Date.now()
  try {
    getDatabaseService().execute(
      `INSERT INTO ai_tasks (id, type, status, progress, progress_text, started_at) VALUES (?, ?, 'running', 0, '', ?)`,
      [taskId, type, now]
    )
    logger.debug('ai', `Task created: id=${taskId}, type=${type}`)
  } catch (err) {
    logger.error('ai', `Failed to create task record: ${(err as Error).message}`)
  }
  return taskId
}

// 更新 AI 任务状态
function updateAiTaskStatus(taskId: string, status: 'completed' | 'failed' | 'cancelled', result?: string, error?: string): void {
  try {
    getDatabaseService().execute(
      `UPDATE ai_tasks SET status = ?, result = ?, error = ?, completed_at = ? WHERE id = ?`,
      [status, result || null, error || null, Date.now(), taskId]
    )
    logger.debug('ai', `Task updated: id=${taskId}, status=${status}`)
  } catch (err) {
    logger.error('ai', `Failed to update task record: ${(err as Error).message}`)
  }
}

// ============================================================
// IPC handler 注册
// ============================================================

/**
 * 注册 ai:* / weaver:* 频道的 IPC handler
 *
 * 频道列表(5 个):
 * - ai:analyze-writing — AI 写作建议,分析章节文本的设定冲突和角色偏差
 * - ai:call — 非流式 AI 调用
 * - ai:call-stream — 流式 AI 调用
 * - ai:cancel — 取消 AI 调用
 * - weaver:build — 调试用,构建上下文返回编织器输出(不调用 LLM)
 */
export function registerAiIpcHandlers(ctx: IpcContext): void {
  const { abortControllers, aiSemaphore } = ctx

  // ========== AI 调用 ==========

  // S-04: ai:analyze-writing — AI 写作建议,分析章节文本的设定冲突和角色偏差
  // 参数:projectId, chapterId
  // 返回:{ success, conflicts: [{description, location}], deviations: [{characterName, expected, actual, location}] }
  ipcMain.handle('ai:analyze-writing', withErrorHandler(async (_event, projectId: string, chapterId: string) => {
    logger.info('ipc', `ai:analyze-writing projectId=${projectId} chapterId=${chapterId}`)
      if (!projectId || !chapterId) {
        return { success: false, error: 'projectId 和 chapterId 不能为空' }
      }
      const db = getDatabaseService()

      // 1. 提取章节文本
      const chapter = db.queryOne<{ content: string; title: string }>(
        'SELECT content, title FROM chapters WHERE id = ? AND is_deleted = 0',
        [chapterId]
      )
      if (!chapter) {
        return { success: false, error: '章节不存在或已删除', conflicts: [], deviations: [] }
      }
      const chapterText = chapter.content || ''
      if (!chapterText.trim()) {
        return { success: false, error: '章节内容为空,无法分析', conflicts: [], deviations: [] }
      }

      // 2. 提取激活角色卡(摘要)
      const characterRows = db.query<{ name: string; role: string; core_persona: string | null; alias: string | null }>(
        'SELECT name, role, core_persona, alias FROM characters WHERE project_id = ? AND is_deleted = 0',
        [projectId]
      )
      const characterSummary = characterRows.map(c => {
        const parts = [`姓名: ${c.name}`, `定位: ${c.role}`]
        if (c.alias) parts.push(`别称: ${c.alias}`)
        if (c.core_persona) parts.push(`核心人设: ${c.core_persona}`)
        return parts.join(', ')
      }).join('\n')

      // 3. 提取世界书条目(摘要)
      const worldbookRows = db.query<{ title: string; content: string; keywords: string | null }>(
        'SELECT title, content, keywords FROM worldbook_entries WHERE project_id = ? AND is_deleted = 0',
        [projectId]
      )
      const worldbookSummary = worldbookRows.map(w => `- ${w.title}: ${(w.content || '').slice(0, 200)}`).join('\n')

      // 4. 组装分析 Prompt
      const systemPrompt = `你是一个小说写作审查助手。请分析章节文本中是否存在以下问题,以 JSON 对象形式返回:
{
  "conflicts": [
    {
      "description": "设定冲突的描述(如时间线矛盾、地点不一致等)",
      "location": "冲突出现的章节位置(引用原文片段或大致位置)"
    }
  ],
  "deviations": [
    {
      "characterName": "角色名",
      "expected": "根据角色卡应表现的行为/性格",
      "actual": "章节中实际表现的行为/性格",
      "location": "偏差出现的章节位置(引用原文片段或大致位置)"
    }
  ]
}

分析依据:
1. 角色卡设定(人设、定位、核心特征)
2. 世界书条目(世界观、设定、规则)

如果没有发现问题,返回空数组:{"conflicts":[],"deviations":[]}
只返回 JSON 对象,不要包含其他文本或代码块标记。`

      const userPrompt = `## 角色卡设定
${characterSummary || '(无角色卡)'}

## 世界书条目
${worldbookSummary || '(无世界书条目)'}

## 章节标题
${chapter.title}

## 章节正文
${chapterText}

请分析上述章节正文是否存在设定冲突或角色偏差。`

      const messages = [
        { role: 'system' as const, content: systemPrompt },
        { role: 'user' as const, content: userPrompt },
      ]

      // 5. 调用 LLM
      const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', {
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-v4-flash',
        apiKey: '',
        maxConcurrency: 3,
        timeout: 30000,
        provider: 'openai' as const,
      })
      // 动态超时:基于待分析文本长度计算,避免长章节分析时超时
      // text 参数为待分析文本(chapterText),本地模型(modelProvider==='local')使用更长超时
      apiConfig.timeout = computeDynamicTimeout(chapterText.length, apiConfig.modelProvider === 'local', apiConfig.maxTokens || 4096)
      const rawText = await getLLMService().callLLM(messages, apiConfig, undefined, undefined, 0.3)
      logger.info('ipc', `ai:analyze-writing LLM 返回 ${rawText.length} 字符`)

      // 6. 解析 JSON(容错处理:支持 markdown 代码块包裹及前后夹杂散文,S-04)
      let conflicts: Array<{ description: string; location: string }> = []
      let deviations: Array<{ characterName: string; expected: string; actual: string; location: string }> = []
      const parsed = extractJson(rawText)
      if (!parsed || typeof parsed !== 'object') {
        logger.error('ipc', `ai:analyze-writing JSON 解析失败: 无法从 LLM 响应中提取有效 JSON`)
        return { success: false, error: 'AI 返回的 JSON 格式无法解析,请重试', conflicts: [], deviations: [] }
      }
      if (Array.isArray(parsed.conflicts)) {
        conflicts = parsed.conflicts.filter((c: unknown): c is { description: string; location: string } =>
          c !== null && typeof c === 'object' && typeof (c as { description?: unknown }).description === 'string')
      }
      if (Array.isArray(parsed.deviations)) {
        deviations = parsed.deviations.filter((d: unknown): d is { characterName: string; expected: string; actual: string; location: string } =>
          d !== null && typeof d === 'object' && typeof (d as { characterName?: unknown }).characterName === 'string')
      }

      logger.info('ipc', `ai:analyze-writing 成功 conflicts=${conflicts.length} deviations=${deviations.length}`)
      return { success: true, conflicts, deviations }
  }, 'AI 写作分析失败'))

  // ai:call — 非流式 AI 调用
  ipcMain.handle('ai:call', withErrorHandler(async (event, payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }) => {
    // 入参校验
    if (!payload || typeof payload !== 'object') {
      return { success: false, error: 'AI 调用参数无效', taskId: '' }
    }
    if (!payload.input || typeof payload.input !== 'object') {
      return { success: false, error: 'AI 调用上下文无效', taskId: '' }
    }
    const startTime = Date.now()
    // 规范化 type:将旧值(continue/polish/branch 等)映射为新值,防御性兜底
    const normalizedType = normalizeAiTaskType(payload.type)
    const taskId = createAiTaskRecord(normalizedType, payload.input.projectId)
    logger.info('ai', `ai:call start, taskId=${taskId}, type=${payload.type}, normalizedType=${normalizedType}`)

    // 创建 AbortController(与流式路径对齐,支持 ai:cancel 取消非流式调用)
    const abortController = new AbortController()
    abortControllers.set(taskId, abortController)

    // 获取 Semaphore 许可
    await aiSemaphore.acquire()
    logger.debug('ai', `Semaphore acquired, current=${aiSemaphore.acquired}, waiting=${aiSemaphore.waiting}`)

    try {
      // 构建上下文(SubTask 11.1: 直接使用 weaverOutput.messages)
      // H0001 修复: IPC 层注入 prefix 配置,ContextWeaver 不再直读 ConfigStore
      payload.input.customPrefixEnabled = getConfigStore().get('customPrefixEnabled', false)
      payload.input.customSystemPrefix = getConfigStore().get('customSystemPrefix', '')
      const weaverOutput = weaveContext(payload.input)
      const messages = weaverOutput.messages

      // 推送 worldbook:triggered 事件(B5)
      const triggeredIds = weaverOutput.triggeredEntries.map((e: WorldbookEntry) => e.id)
      if (triggeredIds.length > 0) {
        safeSend(event.sender, 'worldbook:triggered', triggeredIds)
      }

      // 获取 API 配置
      const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', DEFAULT_API_CONFIG)

      // A-10: 后端统一从 aiLevel 字符串转换为 humanityLevel 数值,前端 IPC 层不再传数值
      const aiLevel = payload.input.aiLevel || 'light'
      const humanityLevel = humanityLevelToNumber(aiLevel)

      // 排版等场景需要更大的输出空间，从 payload.maxTokens 覆盖 apiConfig
      if (typeof payload.maxTokens === 'number' && payload.maxTokens > 0) {
        apiConfig.maxTokens = payload.maxTokens
      }

      // 动态超时：基于输入文本长度和 maxTokens 计算
      const inputTextLength = (payload.input?.userInput?.length || 0) + (payload.input?.history?.reduce((sum, m) => sum + (m?.content?.length || 0), 0) || 0)
      const isLocal = apiConfig.modelProvider === 'local'
      apiConfig.timeout = computeDynamicTimeout(inputTextLength, isLocal, apiConfig.maxTokens)

      // §9.2 L2 扰动:temperature 基准值 = 用户设置值(来自 StyleConfig.temperature)
      // 从 input.styleRole.config.temperature 注入到 apiConfig.temperature
      const userTemp = payload.input?.styleRole?.config?.temperature
      if (typeof userTemp === 'number' && !Number.isNaN(userTemp)) {
        apiConfig.temperature = userTemp
      }

      // Task 10 (DYN-0027): 根据 coherence 映射 presence_penalty 偏移
      // coherence(0-10, 默认5) → offset = (coherence/5 - 1) * 0.3
      // coherence>5 增加 presence_penalty,coherence<5 降低
      const coherence = payload.input?.styleRole?.config?.coherence
      if (typeof coherence === 'number' && !Number.isNaN(coherence)) {
        apiConfig.presencePenaltyOffset = (coherence / 5 - 1) * 0.3
      }

      // 调用 LLM(非流式),传入 abortController.signal 支持取消,humanityLevel 用于 L2 扰动
      const rawText = await getLLMService().callLLM(messages, apiConfig, undefined, abortController.signal, humanityLevel)

      // L3 后处理(AiPolisher) - 仅当 aiLevel 为 medium/heavy 时执行
      let polishedText = rawText
      let originalText = rawText
      let changed = false
      if (aiLevel === 'medium' || aiLevel === 'heavy') {
        const polished = aiPolisher.polish(rawText, aiLevel)
        logger.info('ai', `L3 polish: input=${rawText.length} chars, output=${polished.text.length} chars, changed=${polished.changed}`)
        polishedText = polished.text
        originalText = polished.originalText
        changed = polished.changed
      }

      const duration = Date.now() - startTime
      logger.info('ai', `ai:call done, taskId=${taskId}, duration=${duration}ms, textLength=${polishedText.length}`)

      updateAiTaskStatus(taskId, 'completed', polishedText)
      return {
        success: true,
        text: polishedText,
        originalText,
        changed,
        taskId,
      }
    } catch (err) {
      const duration = Date.now() - startTime
      const rawMsg = (err as Error).message || '未知错误'
      // H-01/H-02: logger 记录原始错误,返回给渲染进程的为中文提示
      const errorMsg = mapErrorToChinese(err)
      logger.error('ai', `ai:call failed, taskId=${taskId}, duration=${duration}ms, error=${rawMsg}`, (err as Error).stack)
      updateAiTaskStatus(taskId, 'failed', undefined, errorMsg)
      return { success: false, error: errorMsg, taskId }
    } finally {
      abortControllers.delete(taskId)
      aiSemaphore.release()
    }
  }, 'AI 调用失败'))

  // ai:call-stream — 流式 AI 调用
  ipcMain.handle('ai:call-stream', withErrorHandler(async (event, payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }) => {
    // 入参校验
    if (!payload || typeof payload !== 'object') {
      return { success: false, error: 'AI 调用参数无效', taskId: '' }
    }
    if (!payload.input || typeof payload.input !== 'object') {
      return { success: false, error: 'AI 调用上下文无效', taskId: '' }
    }
    const startTime = Date.now()
    // 规范化 type:将旧值(continue/polish/branch 等)映射为新值,防御性兜底
    const normalizedType = normalizeAiTaskType(payload.type)
    const taskId = createAiTaskRecord(normalizedType, payload.input.projectId)
    logger.info('ai', `ai:call-stream start, taskId=${taskId}, type=${payload.type}, normalizedType=${normalizedType}`)

    // 创建 AbortController
    const abortController = new AbortController()
    abortControllers.set(taskId, abortController)

    // 异步执行流式调用(不阻塞 invoke 返回)
    ;(async () => {
      await aiSemaphore.acquire()
      logger.debug('ai', `Semaphore acquired for stream, taskId=${taskId}`)

      try {
        // H0001 修复: IPC 层注入 prefix 配置,ContextWeaver 不再直读 ConfigStore
        payload.input.customPrefixEnabled = getConfigStore().get('customPrefixEnabled', false)
        payload.input.customSystemPrefix = getConfigStore().get('customSystemPrefix', '')
        const weaverOutput = weaveContext(payload.input)
        const messages = weaverOutput.messages

        // 推送 worldbook:triggered 事件(B5)
        const triggeredIds = weaverOutput.triggeredEntries.map((e: WorldbookEntry) => e.id)
        if (triggeredIds.length > 0) {
          safeSend(event.sender, 'worldbook:triggered', triggeredIds)
        }

        // 写入世界书注入统计(OMNI-C0005):weaveContext 完成后遍历 triggeredEntries 执行 upsert
        // 统计写入失败不影响主流程(try-catch 包裹每个条目)
        if (weaverOutput.triggeredEntries && weaverOutput.triggeredEntries.length > 0) {
          const chapterId = payload.input.chapterId || 'unknown'
          const chapterTitle = payload.input.scene?.chapterTitle || ''
          const now = Date.now()
          for (const entry of weaverOutput.triggeredEntries) {
            try {
              getDatabaseService().execute(
                `INSERT INTO worldbook_inject_stats (id, entry_id, chapter_id, chapter_title, count, last_injected_at)
                 VALUES (?, ?, ?, ?, 1, ?)
                 ON CONFLICT(entry_id, chapter_id) DO UPDATE SET count = count + 1, last_injected_at = ?`,
                [randomUUID(), entry.id, chapterId, chapterTitle, now, now]
              )
            } catch (e) {
              logger.error('ai', `worldbook_inject_stats 写入失败 entryId=${entry.id}: ${(e as Error).message}`, (e as Error).stack)
            }
          }
        }

        const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', DEFAULT_API_CONFIG)

        const userTemp = payload.input?.styleRole?.config?.temperature
        if (typeof userTemp === 'number' && !Number.isNaN(userTemp)) {
          apiConfig.temperature = userTemp
        }

        // Task 10 (DYN-0027): 根据 coherence 映射 presence_penalty 偏移
        // coherence(0-10, 默认5) → offset = (coherence/5 - 1) * 0.3
        // coherence>5 增加 presence_penalty,coherence<5 降低
        const coherence = payload.input?.styleRole?.config?.coherence
        if (typeof coherence === 'number' && !Number.isNaN(coherence)) {
          apiConfig.presencePenaltyOffset = (coherence / 5 - 1) * 0.3
        }

        // 从 payload.maxTokens 覆盖 apiConfig（与 ai:call 一致，支持续写/分支生成等场景的输出长度控制）
        if (typeof payload.maxTokens === 'number' && payload.maxTokens > 0) {
          apiConfig.maxTokens = payload.maxTokens
        }

        // 动态超时：基于输入文本长度和 maxTokens 计算
        const inputTextLength = (payload.input?.userInput?.length || 0) + (payload.input?.history?.reduce((sum, m) => sum + (m?.content?.length || 0), 0) || 0)
        const isLocal = apiConfig.modelProvider === 'local'
        apiConfig.timeout = computeDynamicTimeout(inputTextLength, isLocal, apiConfig.maxTokens)

        // A-10: 后端统一从 aiLevel 字符串转换为 humanityLevel 数值,前端 IPC 层不再传数值
        const humanityLevel = humanityLevelToNumber(payload.input.aiLevel || 'light')

        let fullText = ''
        const text = await getLLMService().callLLM(
          messages,
          apiConfig,
          (chunk: string) => {
            fullText += chunk
            // 推送 chunk 事件
            safeSend(event.sender, 'ai:stream-chunk', { taskId, chunk })
            // 推送 progress 事件(可选,用于进度展示)
            safeSend(event.sender, 'ai:stream-progress', {
              taskId,
              progress: fullText.length,
              total: 0,
            })
          },
          abortController.signal,
          humanityLevel,
          // P1-08: 截断检测回调,finish_reason==='length' 时通知渲染进程显示警告
          (truncated: boolean) => {
            if (truncated) {
              safeSend(event.sender, 'ai:truncated', { taskId })
            }
          }
        )

        const duration = Date.now() - startTime
        logger.info('ai', `ai:call-stream done, taskId=${taskId}, duration=${duration}ms, textLength=${text.length}`)

        // L3 后处理(AiPolisher) - 仅当 aiLevel 为 medium/heavy 时执行
        const aiLevel = payload.input.aiLevel || 'light'
        let polishedText = text
        let originalText = text
        let changed = false
        if (aiLevel === 'medium' || aiLevel === 'heavy') {
          const polished = aiPolisher.polish(text, aiLevel)
          logger.info('ai', `L3 polish (stream): input=${text.length} chars, output=${polished.text.length} chars, changed=${polished.changed}`)
          polishedText = polished.text
          originalText = polished.originalText
          changed = polished.changed
        }

        safeSend(event.sender, 'ai:stream-done', { taskId, fullText: polishedText, originalText, changed })
        updateAiTaskStatus(taskId, 'completed', polishedText)
      } catch (err) {
        const duration = Date.now() - startTime
        const rawMsg = (err as Error).message || '未知错误'
        // H-01/H-02: logger 记录原始错误,返回给渲染进程的为中文提示
        const errorMsg = mapErrorToChinese(err)
        logger.error('ai', `ai:call-stream failed, taskId=${taskId}, duration=${duration}ms, error=${rawMsg}`, (err as Error).stack)
        // 兼容旧 ai:error 事件,同时发送新的 ai:stream-error 事件
        safeSend(event.sender, 'ai:error', { taskId, error: errorMsg })
        safeSend(event.sender, 'ai:stream-error', { taskId, error: errorMsg })
        updateAiTaskStatus(taskId, 'failed', undefined, errorMsg)
      } finally {
        abortControllers.delete(taskId)
        aiSemaphore.release()
      }
    })()

    // 立即返回 taskId 供渲染进程跟踪
    return { success: true, taskId }
  }, 'AI 流式调用失败'))

  // ai:cancel — 取消 AI 调用
  ipcMain.handle('ai:cancel', withErrorHandler((_event, taskId: string) => {
    logger.info('ai', `ai:cancel, taskId=${taskId}`)
    const controller = abortControllers.get(taskId)
    if (controller) {
      controller.abort()
      abortControllers.delete(taskId)
      updateAiTaskStatus(taskId, 'cancelled')
      return { success: true }
    }
    logger.warn('ai', `ai:cancel: taskId ${taskId} not found`)
    return { success: false, error: '任务不存在或已完成' }
  }, '取消 AI 调用失败'))

  // ========== 上下文编织器 ==========

  // weaver:build — 调试用,构建上下文返回编织器输出(不调用 LLM)
  // SubTask 11.1: 直接返回 ContextWeaverOutput,不再包装 { success, output }
  ipcMain.handle('weaver:build', withErrorHandler((_event, input: ContextWeaverInput) => {
    logger.debug('weaver', `weaver:build, projectId=${input.projectId}`)
    try {
      // H0001 修复: IPC 层注入 prefix 配置,ContextWeaver 不再直读 ConfigStore
      input.customPrefixEnabled = getConfigStore().get('customPrefixEnabled', false)
      input.customSystemPrefix = getConfigStore().get('customSystemPrefix', '')
      const output = weaveContext(input)
      logger.info('weaver', `build completed: ${output.estimatedTokens} tokens, ${output.triggeredEntries.length} entries`)
      return output
    } catch (err) {
      const msg = (err as Error).message
      logger.error('weaver', `weaver:build failed: ${msg}`, (err as Error).stack)
      return { success: false, error: msg, messages: [], triggeredEntries: [], estimatedTokens: 0 }
    }
  }, '构建上下文失败'))
}
