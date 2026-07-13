import { contextBridge, ipcRenderer } from 'electron'
import type {
  DistillMode, DistillResult, ContextWeaverInput,
  ChatMessage, WorldbookEntry, CharacterCard, StyleRole, StyleCard,
  StyleFingerprint, StructuralStyle, AuthorFingerprint, NarrativeConstraint,
  WorldbookRelation, CreationDraft, PresetCard,
  TheaterControls, TempCreationInstructions, AiTaskType,
  Dialogue, SceneContext, StyleConfig, StyleDistillResult, ChapterRow
} from './types'
import type { OrchestrationRequest, OrchestrationResult, PoolStats, PendingResults } from './agents/types'

const api = {
  // 设置
  settings: {
    // Task 91: settings:set 返回类型统一为 Promise<{ success: boolean; error?: string }>
    get: (key: string) => ipcRenderer.invoke('settings:get', key),
    set: (key: string, value: unknown) => ipcRenderer.invoke('settings:set', key, value) as Promise<{ success: boolean; error?: string }>,
  },
  // 数据库(仅开发环境 query;CRUD 命名空间生产环境也可用)
  db: {
    // P1 修复:db.query 仅在开发环境暴露,与 main.ts 中 dev-only handler 对齐
    ...(process.env.NODE_ENV === 'development'
      ? { query: (sql: string, params?: unknown[]) => ipcRenderer.invoke('db:query', sql, params) }
      : {}),
    // 角色 CRUD
    character: {
      // 支持按 projectId 过滤,实现项目级角色隔离(与 worldbook.list 对称)
      list: (projectId?: string) => ipcRenderer.invoke('db:character:list', projectId),
      save: (character: CharacterCard) => ipcRenderer.invoke('db:character:save', character),
      delete: (id: string) => ipcRenderer.invoke('db:character:delete', id),
      export: (id: string) => ipcRenderer.invoke('db:character:export', id),
      import: (data: CharacterCard) => ipcRenderer.invoke('db:character:import', data),
    },
    // 世界书 CRUD
    worldbook: {
      // Task B19: list 支持按 projectId 过滤,实现项目级世界书隔离
      list: (projectId?: string) => ipcRenderer.invoke('db:worldbook:list', projectId),
      save: (entry: WorldbookEntry) => ipcRenderer.invoke('db:worldbook:save', entry),
      delete: (id: string) => ipcRenderer.invoke('db:worldbook:delete', id),
    },
    // 章节 CRUD（用于自动保存）
    chapter: {
      list: (params?: { volumeId?: string; projectId?: string }) => ipcRenderer.invoke('db:chapter:list', params),
      save: (chapter: Record<string, unknown>) => ipcRenderer.invoke('db:chapter:save', chapter),
      delete: (id: string) => ipcRenderer.invoke('db:chapter:delete', id),
      get: (id: string) => ipcRenderer.invoke('db:chapter:get', id),
    },
    // 项目 CRUD
    project: {
      list: () => ipcRenderer.invoke('db:project:list'),
      save: (project: Record<string, unknown>) => ipcRenderer.invoke('db:project:save', project),
      current: () => ipcRenderer.invoke('db:project:current'),
      get: (id: string) => ipcRenderer.invoke('db:project:get', id),
    },
    // 聊天历史
    chatHistory: {
      // Task 90: 新增 offset 参数支持分页加载
      list: (projectId: string, limit?: number, offset?: number) => ipcRenderer.invoke('db:chat-history:list', projectId, limit, offset),
      save: (msg: Record<string, unknown>) => ipcRenderer.invoke('db:chat-history:save', msg),
      clear: (projectId: string) => ipcRenderer.invoke('db:chat-history:clear', projectId),
    },
  },
  // 蒸馏(从文本提取深度创作资产:角色卡/世界书/风格指纹)
  // Task 8:run 第二参数改为 options { mode?, selectedModel?, humanityLevel? }
  //   - mode='character'(默认)/'worldbuilding'/'style'
  //   - selectedModel 覆盖 apiConfig.model
  //   - humanityLevel 透传到 Worker
  // 向后兼容:若第二参数为字符串,视为 selectedModel
  // Task 8.3:cancel 主动终止在途蒸馏(fire-and-forget,项目切换时调用)
  // Task 10:onProgress 监听 distill:progress 事件,展示当前阶段进度
  distill: {
    run: (
      text: string,
      options?: { mode?: DistillMode; selectedModel?: string; humanityLevel?: number; projectId?: string } | string
    ) => {
      const opts = typeof options === 'string' ? { selectedModel: options } : options
      return ipcRenderer.invoke('distill:run', text, opts) as Promise<{
        success: boolean
        mode: DistillMode
        result?: DistillResult
        error?: string
      }>
    },
    // Task 8.3: 主动取消在途蒸馏任务(项目切换/卸载时调用,防止旧结果污染新项目)
    // 返回 { success: true, cancelled: boolean } — cancelled=false 表示无在途任务
    cancel: () => ipcRenderer.invoke('distill:cancel') as Promise<{
      success: boolean
      cancelled?: boolean
      error?: string
    }>,
    // Task 10: 监听蒸馏阶段进度 { stage, percent, message }
    // 返回取消监听的函数,组件 onUnmounted 时调用避免泄漏
    // mode 字段为可选,'all' 模式并行执行时携带用于区分 4 个模式
    onProgress: (
      callback: (data: { stage: string; percent: number; message: string; mode?: DistillMode }) => void
    ): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        data: { stage: string; percent: number; message: string; mode?: DistillMode }
      ) => callback(data)
      ipcRenderer.on('distill:progress', listener)
      return () => ipcRenderer.removeListener('distill:progress', listener)
    },
  },

  // 深度蒸馏自动比对评估(Task 12)
  // 直接在主进程内评估当前蒸馏结果,与黄金标准 JSON 比对
  // 进度通过 onEvaluateProgress 回调实时推送
  deep: {
    // 启动评估,传入当前蒸馏出的角色卡/世界书/风格指纹
    evaluate: (params: { characters?: CharacterCard[]; worldbook?: WorldbookEntry[]; style?: Partial<StyleDistillResult> }) =>
      ipcRenderer.invoke('deep:evaluate', params) as Promise<{
        success: boolean
        report?: string
        rounds: number
        passed: boolean
        characters?: CharacterCard[]
        worldbook?: WorldbookEntry[]
        style?: Partial<StyleDistillResult>
        error?: string
      }>,
    // 监听蒸馏进度 { current, total }
    // mode 字段为可选,'all' 模式并行执行时携带用于区分 4 个模式
    onDistillProgress: (callback: (data: { current: number; total: number; mode?: DistillMode }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { current: number; total: number; mode?: DistillMode }) => callback(data)
      ipcRenderer.on('deep:distill-progress', listener)
      return () => ipcRenderer.removeListener('deep:distill-progress', listener)
    },
    // 监听评估进度 { round, maxRounds, metrics }
    onEvaluateProgress: (callback: (data: { round: number; maxRounds: number; metrics: Record<string, unknown> }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { round: number; maxRounds: number; metrics: Record<string, unknown> }) => callback(data)
      ipcRenderer.on('deep:evaluate-progress', listener)
      return () => ipcRenderer.removeListener('deep:evaluate-progress', listener)
    },
  },
  // 创作预设方案（深度分析提取，与角色卡/世界书/风格卡并列）
  preset: {
    list: (projectId: string) =>
      ipcRenderer.invoke('preset:list', projectId) as Promise<PresetCard[]>,
    save: (card: PresetCard) =>
      ipcRenderer.invoke('preset:save', card) as Promise<{ success: boolean; id?: string; error?: string }>,
    delete: (id: string) =>
      ipcRenderer.invoke('preset:delete', id) as Promise<{ success: boolean; error?: string }>,
  },
  // 导出(错误报告等)
  // B6 修复:errorReport 支持可选 options.filePath,传入时跳过保存对话框(自动化测试场景)
  export: {
    errorReport: (options?: { filePath?: string }) =>
      ipcRenderer.invoke('export:error-report', options) as Promise<{
        success: boolean
        filePath?: string
        error?: string
      }>,
  },
  // 对话框
  dialog: {
    showOpenDialog: (options: Electron.OpenDialogOptions) =>
      ipcRenderer.invoke('dialog:open', options),
    showSaveDialog: (options: Electron.SaveDialogOptions) =>
      ipcRenderer.invoke('dialog:save', options),
  },
  // 窗口控制
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    // S-02: 监听主进程的脏数据检查请求（关闭窗口前触发）
    // 渲染进程检查 isDirty 后通过回调返回 'close' | 'save' | 'cancel'
    // 主进程通过 'window:check-dirty' 事件发起查询，渲染进程通过 'window:check-dirty-reply' 回复
    onCheckDirty: (callback: () => Promise<'close' | 'save' | 'cancel'>): (() => void) => {
      const listener = async () => {
        try {
          const result = await callback()
          ipcRenderer.send('window:check-dirty-reply', result)
        } catch (e) {
          // 异常时默认允许关闭，避免阻塞用户退出
          console.error('[preload] onCheckDirty 回调失败:', e)
          ipcRenderer.send('window:check-dirty-reply', 'close')
        }
      }
      ipcRenderer.on('window:check-dirty', listener)
      return () => ipcRenderer.removeListener('window:check-dirty', listener)
    },
  },
  // 应用信息
  app: {
    getVersion: () => ipcRenderer.invoke('app:version'),
    // 获取用户数据目录(Task D7)
    getUserDataPath: () => ipcRenderer.invoke('app:get-user-data-path') as Promise<{
      success: boolean
      path?: string
      error?: string
    }>,
  },
  // AI 调用
  ai: {
    // 非流式调用
    call: (payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }) =>
      ipcRenderer.invoke('ai:call', payload) as Promise<{ success: boolean; text?: string; originalText?: string; changed?: boolean; error?: string; taskId: string }>,

    // 流式调用 — 返回 taskId,通过回调推送 chunk/done/error
    // B1 修复: Promise 在 ai:stream-done/ai:stream-error 事件后才 resolve/reject,
    // 使调用方 await callStream(...) 能正确等待流式完成。
    // 返回 { taskId, fullText },taskId 供取消使用,fullText 为完整文本。
    // 注意:必须先 await invoke 拿到 taskId,再注册监听器,监听器内部按 taskId 过滤,
    // 避免多个并发 callStream 调用收到彼此的事件(串扰)
    callStream: async (
      // Task 135: payload.type 从 string 改为 AiTaskType 字面量联合类型,与 electron.d.ts 一致
      payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number },
      onChunk: (chunk: string) => void,
      onDone: (fullText: string, originalText?: string, changed?: boolean) => void,
      onError: (error: string) => void
    ) => {
      // 先发起调用获取 taskId
      const { taskId } = await ipcRenderer.invoke('ai:call-stream', payload) as { success: boolean; taskId: string }

      // 安全超时: 15 分钟(防御主进程未发送 done/error 的异常场景)
      const SAFETY_TIMEOUT_MS = 15 * 60 * 1000

      // 返回一个 Promise,在 done/error 事件时 resolve/reject
      return new Promise<{ success: boolean; taskId: string; fullText: string }>((resolve, reject) => {
        let settled = false

        // 监听器内部按 taskId 过滤,不是当前任务的事件直接忽略
        const chunkListener = (_event: Electron.IpcRendererEvent, data: { taskId: string; chunk: string }) => {
          if (data.taskId !== taskId) return
          if (onChunk) onChunk(data.chunk)
        }
        const doneListener = (_event: Electron.IpcRendererEvent, data: { taskId: string; fullText: string; originalText?: string; changed?: boolean }) => {
          if (data.taskId !== taskId || settled) return
          settled = true
          if (onDone) onDone(data.fullText, data.originalText, data.changed)
          cleanup()
          resolve({ success: true, taskId, fullText: data.fullText })
        }
        const errorListener = (_event: Electron.IpcRendererEvent, data: { taskId: string; error: string }) => {
          if (data.taskId !== taskId || settled) return
          settled = true
          if (onError) onError(data.error)
          cleanup()
          reject(new Error(data.error))
        }

        function cleanup() {
          ipcRenderer.removeListener('ai:stream-chunk', chunkListener)
          ipcRenderer.removeListener('ai:stream-done', doneListener)
          ipcRenderer.removeListener('ai:stream-error', errorListener)
          ipcRenderer.removeListener('ai:error', errorListener)
          if (safetyTimer) clearTimeout(safetyTimer)
        }

        // 注册监听器
        // 注:同时监听 ai:stream-error(新事件)和 ai:error(旧事件,向后兼容)
        ipcRenderer.on('ai:stream-chunk', chunkListener)
        ipcRenderer.on('ai:stream-done', doneListener)
        ipcRenderer.on('ai:stream-error', errorListener)
        ipcRenderer.on('ai:error', errorListener)

        // 安全超时定时器
        const safetyTimer = setTimeout(() => {
          if (settled) return
          settled = true
          cleanup()
          reject(new Error(`callStream 超时 ${SAFETY_TIMEOUT_MS}ms (taskId=${taskId})`))
        }, SAFETY_TIMEOUT_MS)
      })
    },

    // 注册 chunk 监听(独立 API,与 callStream 解耦)
    // 返回取消监听的函数
    onStreamChunk: (callback: (data: { taskId: string; chunk: string }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { taskId: string; chunk: string }) => {
        callback(data)
      }
      ipcRenderer.on('ai:stream-chunk', listener)
      return () => ipcRenderer.removeListener('ai:stream-chunk', listener)
    },

    // 注册 done 监听(独立 API)
    // 返回取消监听的函数
    onStreamDone: (callback: (data: { taskId: string; fullText: string; originalText?: string; changed?: boolean }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { taskId: string; fullText: string; originalText?: string; changed?: boolean }) => {
        callback(data)
      }
      ipcRenderer.on('ai:stream-done', listener)
      return () => ipcRenderer.removeListener('ai:stream-done', listener)
    },

    // 注册 error 监听(独立 API,监听新的 ai:stream-error 事件)
    // 返回取消监听的函数
    onStreamError: (callback: (data: { taskId: string; error: string }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { taskId: string; error: string }) => {
        callback(data)
      }
      ipcRenderer.on('ai:stream-error', listener)
      return () => ipcRenderer.removeListener('ai:stream-error', listener)
    },

    // 注册 progress 监听(独立 API,监听 ai:stream-progress 事件)
    // 返回取消监听的函数
    onStreamProgress: (callback: (data: { taskId: string; progress: number; total?: number; stage?: string }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { taskId: string; progress: number; total?: number; stage?: string }) => {
        callback(data)
      }
      ipcRenderer.on('ai:stream-progress', listener)
      return () => ipcRenderer.removeListener('ai:stream-progress', listener)
    },

    // P1-08: 注册 truncated 监听(独立 API,监听 ai:truncated 事件)
    // 当 LLM 因 max_tokens 截断时推送 { taskId },供前端显示黄色警告
    // 返回取消监听的函数
    onTruncated: (callback: (data: { taskId: string }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { taskId: string }) => {
        callback(data)
      }
      ipcRenderer.on('ai:truncated', listener)
      return () => ipcRenderer.removeListener('ai:truncated', listener)
    },

    // 取消调用
    cancel: (taskId: string) =>
      ipcRenderer.invoke('ai:cancel', taskId) as Promise<{ success: boolean; error?: string }>,

    // S-04: AI 写作建议 —— 分析当前章节,返回剧情矛盾与角色偏离
    // 通道名 ai:analyze-writing,由主进程(另一个子代理)在 main.ts 中实现
    analyzeWriting: (projectId: string, chapterId: string) =>
      ipcRenderer.invoke('ai:analyze-writing', projectId, chapterId) as Promise<{
        success: boolean
        conflicts?: Array<{ description: string; location: string }>
        deviations?: Array<{ characterName: string; expected: string; actual: string; location: string }>
        error?: string
      }>,
  },

  // ============================================================
  // Phase 3: 多 Agent 并发编排引擎
  // 主进程通过 Worker 池并发执行多个 Agent(续写/推演/风格),
  // 通过事件回调推送进度,前端按 requestId 过滤事件
  // ============================================================
  orchestration: {
    // 启动编排,立即返回 requestId,通过事件回调推送进度
    start: (request: OrchestrationRequest) =>
      ipcRenderer.invoke('ai:orchestrate:start', request) as Promise<{
        success: boolean
        requestId: string
        error?: string
      }>,

    // 取消编排(参数为 requestId)
    cancel: (requestId: string) =>
      ipcRenderer.invoke('ai:orchestrate:cancel', requestId) as Promise<{
        success: boolean
        error?: string
      }>,

    // 获取异步结果(辅助 Agent 的延迟结果:推演/风格)
    getAsyncResults: (requestId: string) =>
      ipcRenderer.invoke('ai:orchestrate:getAsyncResults', requestId) as Promise<{
        success: boolean
        results?: PendingResults | null
        error?: string
      }>,

    // 获取 Worker 池统计(threads/idleThreads/queueSize/utilization/needsDrain)
    getStats: () =>
      ipcRenderer.invoke('ai:orchestrate:stats') as Promise<{
        success: boolean
        stats?: PoolStats
        error?: string
      }>,

    // 流式分块监听,payload { requestId, chunk }
    // 返回取消监听的函数,组件 onUnmounted 时调用避免泄漏
    onStreamChunk: (callback: (data: { requestId: string; chunk: string }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { requestId: string; chunk: string }) => {
        callback(data)
      }
      ipcRenderer.on('ai:orchestrate:stream-chunk', listener)
      return () => ipcRenderer.removeListener('ai:orchestrate:stream-chunk', listener)
    },

    // 主 Agent 完成(续写完成)监听,payload { requestId, text }
    // 返回取消监听的函数
    onPrimaryDone: (callback: (data: { requestId: string; text: string }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { requestId: string; text: string }) => {
        callback(data)
      }
      ipcRenderer.on('ai:orchestrate:primary-done', listener)
      return () => ipcRenderer.removeListener('ai:orchestrate:primary-done', listener)
    },

    // 全部完成监听(含辅助 Agent 合并),payload { requestId, result }
    // 返回取消监听的函数
    onAllDone: (callback: (data: { requestId: string; result: OrchestrationResult }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { requestId: string; result: OrchestrationResult }) => {
        callback(data)
      }
      ipcRenderer.on('ai:orchestrate:all-done', listener)
      return () => ipcRenderer.removeListener('ai:orchestrate:all-done', listener)
    },

    // 错误监听,payload { requestId, error }
    // 返回取消监听的函数
    onError: (callback: (data: { requestId: string; error: string }) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: { requestId: string; error: string }) => {
        callback(data)
      }
      ipcRenderer.on('ai:orchestrate:error', listener)
      return () => ipcRenderer.removeListener('ai:orchestrate:error', listener)
    },
  },

  // 上下文编织器(调试用,SubTask 11.1: 返回 messages/triggeredEntries/estimatedTokens)
  weaver: {
    build: (input: ContextWeaverInput) =>
      ipcRenderer.invoke('weaver:build', input) as Promise<{ messages: ChatMessage[]; triggeredEntries: WorldbookEntry[]; estimatedTokens: number; metadata?: { totalTokens: number; systemTokens: number; userTokens: number; weaverDurationMs: number }; success?: boolean; error?: string }>,
  },

  // 风格卡 CRUD(Task B3: 数据源迁移到 style_roles 表)
  style: {
    list: (projectId?: string) => ipcRenderer.invoke('style:list', projectId) as Promise<StyleCard[]>,
    save: (card: StyleCard) => ipcRenderer.invoke('style:save', card) as Promise<{ success: boolean; id?: string; error?: string }>,
    delete: (id: string) => ipcRenderer.invoke('style:delete', id) as Promise<{ success: boolean; error?: string }>,
    apply: (id: string) => ipcRenderer.invoke('style:apply', id) as Promise<{ success: boolean; error?: string }>,
    // D5: 读取持久化的 activeStyleId,供前端恢复上次选中的风格卡
    getActive: () => ipcRenderer.invoke('style:get-active') as Promise<{
      success: boolean
      activeStyleId: string | null
      error?: string
    }>,
    // P1-04: 按项目持久化激活风格卡(写入 projects.active_style_id)
    setActiveForProject: (projectId: string, styleId: string | null) =>
      ipcRenderer.invoke('style:set-active-for-project', projectId, styleId) as Promise<{
        success: boolean
        error?: string
      }>,
    // P1-04: 读取指定项目的激活风格卡 ID
    getActiveForProject: (projectId: string) =>
      ipcRenderer.invoke('style:get-active-for-project', projectId) as Promise<{
        success: boolean
        activeStyleId: string | null
        error?: string
      }>,
    // §9.3 风格管理 IPC 补全
    updateConfig: (styleId: string, config: Partial<StyleConfig>) =>
      ipcRenderer.invoke('style:update-config', { styleId, config }) as Promise<{ success: boolean; error?: string }>,
    adoptBranch: (branchId: string, resultId?: string) =>
      ipcRenderer.invoke('style:adopt-branch', { branchId, resultId }) as Promise<{ success: boolean; error?: string }>,
    adoptResult: (result: string, chapterId?: string) =>
      ipcRenderer.invoke('style:adopt-result', { result, chapterId }) as Promise<{ success: boolean; error?: string }>,
    loadHistory: (historyId?: string, limit?: number, styleId?: string) =>
      ipcRenderer.invoke('style:load-history', { historyId, limit, styleId }) as Promise<{ success: boolean; data?: unknown; error?: string }>,
    // D12: 从 JSON 文件导入风格卡(UPSERT 到 style_roles 表)
    import: (filePath: string, projectId: string) =>
      ipcRenderer.invoke('style:import', { filePath, projectId }) as Promise<{ success: boolean; id?: string; error?: string }>,
    // D13: 导出风格卡到 JSON 文件
    export: (styleId: string, filePath: string) =>
      ipcRenderer.invoke('style:export', { styleId, filePath }) as Promise<{ success: boolean; error?: string }>,
    // deep-style-engine Task 2: 调用 LLM 分析文本写作风格,返回 StyleFingerprint
    analyze: (text: string) => ipcRenderer.invoke('style:analyze', text) as Promise<{ success: boolean; fingerprint?: StyleFingerprint; structuralStyle?: StructuralStyle; authorFingerprint?: AuthorFingerprint; narrativeConstraint?: NarrativeConstraint; error?: string }>,
    // P2 修复:从文本自动生成完整风格卡(分析风格+生成描述+保存到 DB)
    generateFromText: (text: string, name?: string) =>
      ipcRenderer.invoke('style:generate-from-text', text, name) as Promise<{ success: boolean; styleCard?: StyleCard; error?: string }>,
  },

  // 创作模块:草稿持久化(Task 1)
  creation: {
    saveDraft: (projectId: string, draft: CreationDraft) =>
      ipcRenderer.invoke('creation:save-draft', projectId, draft) as Promise<{ success: boolean; error?: string }>,
    loadDraft: (projectId: string) =>
      ipcRenderer.invoke('creation:load-draft', projectId) as Promise<{ success: boolean; draft?: CreationDraft | null; error?: string }>,
  },

  // 交互剧场(Task B4)
  theater: {
    // 发送消息,调用 ContextWeaver + LLM 处理
    send: (payload: {
      messages: ChatMessage[]
      worldbookEntries: WorldbookEntry[]
      worldbookRelations?: WorldbookRelation[]
      theaterControls?: TheaterControls
      tempCreationInstructions?: TempCreationInstructions
      freeCreationInstruction?: string
      forbiddenElements?: string[]
      forcedWorldbookEntryIds?: string[]
      rewriteSourceText?: string
      contextText?: string
      activeCharacters: CharacterCard[]
      sceneContext: { chapter?: string; chapterId?: string; location?: string; presentCharacters?: string[]; recentEvents?: string[] } | null
      styleRole?: StyleRole
      aiLevel?: 'off' | 'light' | 'medium' | 'heavy'
      placeholders?: Record<string, string>
      mode?: 'ask' | 'god'
      userInput: string
      projectId?: string
      chapterId?: string
    }) => ipcRenderer.invoke('theater:send', payload) as Promise<{
      success: boolean
      response?: string
      triggeredEntries?: string[]
      error?: string
    }>,
    // 保存对话示例到角色卡
    saveDialogueExample: (data: { characterId: string; speaker: string; text: string }) =>
      ipcRenderer.invoke('theater:save-dialogue-example', data) as Promise<{ success: boolean; error?: string }>,
    // 插入对话到当前章节正文
    insertToEditor: (data: { text: string; chapterId: string }) =>
      ipcRenderer.invoke('theater:insert-to-editor', data) as Promise<{ success: boolean; error?: string }>,
    // 清空对话历史
    clearHistory: (projectId: string) =>
      ipcRenderer.invoke('theater:clear-history', projectId) as Promise<{ success: boolean; error?: string }>,
    // §9.3 交互剧场 IPC 补全
    loadMessages: (chapterId: string) =>
      ipcRenderer.invoke('theater:load-messages', { chapterId }) as Promise<{ success: boolean; messages: ChatMessage[]; error?: string }>,
    insertAll: (messageIds: string[], chapterId: string) =>
      ipcRenderer.invoke('theater:insert-all', { messageIds, chapterId }) as Promise<{ success: boolean; count?: number; error?: string }>,
    updateScene: (chapterId: string, scene: SceneContext) =>
      ipcRenderer.invoke('theater:update-scene', { chapterId, scene }) as Promise<{ success: boolean; error?: string }>,
    addCharacter: (chapterId: string, characterId: string) =>
      ipcRenderer.invoke('theater:add-character', { chapterId, characterId }) as Promise<{ success: boolean; presentCharacters?: string[]; error?: string }>,
  },

  // 世界书触发事件监听(Task B5)
  // 注册回调,当 AI 调用触发世界书条目时推送触发的条目 ID 数组
  // 返回取消监听的函数
  onWorldbookTriggered: (callback: (entryIds: string[]) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, entryIds: string[]) => {
      if (callback && typeof callback === 'function') callback(entryIds)
    }
    ipcRenderer.on('worldbook:triggered', listener)
    return () => ipcRenderer.removeListener('worldbook:triggered', listener)
  },

  // ============================================================
  // 回收站(Task 3 SubTask 3.5-3.6)
  // ============================================================
  trash: {
    // 按类型查询已软删除的实体(可选 projectId 限定到当前项目)
    // type: 'character' | 'worldbook' | 'style' | 'chapter' | 'project'
    list: (type: string, projectId?: string) => ipcRenderer.invoke('trash:list', type, projectId) as Promise<{
      success: boolean
      items: Array<{ id: string; name?: string; title?: string; role?: string; deleted_at?: string }>
      error?: string
    }>,
    // 按 ID 恢复已软删除的实体
    restore: (data: { type: string; id: string }) => ipcRenderer.invoke('trash:restore', data) as Promise<{
      success: boolean
      error?: string
    }>,
  },

  // ============================================================
  // Phase D: P2 IPC 命名空间补全
  // ============================================================

  // Task D1: character:* 补全 IPC
  character: {
    // 按 ID 单条读取角色(含字段组和关系)
    load: (id: string) => ipcRenderer.invoke('character:load', id) as Promise<{
      success: boolean
      data?: CharacterCard
      error?: string
    }>,
    // 创建空角色卡(生成新 ID,默认字段,project_id 默认 'default-project')
    create: (options?: { name?: string; role?: string; projectId?: string }) =>
      ipcRenderer.invoke('character:create', options) as Promise<{
        success: boolean
        id?: string
        error?: string
      }>,
    // 单字段更新(更新 character_fields 表中指定 field_key 的 content)
    updateField: (data: {
      characterId: string
      fieldKey: string
      content?: string
      preview?: string
      dialogues?: Dialogue[]
    }) => ipcRenderer.invoke('character:update-field', data) as Promise<{
      success: boolean
      error?: string
    }>,
    // 保存对话示例(写入 character_fields 中 type='dialogue' 的字段)
    saveDialogueExample: (data: { characterId: string; speaker: string; text: string }) =>
      ipcRenderer.invoke('character:save-dialogue-example', data) as Promise<{
        success: boolean
        error?: string
      }>,
  },

  // Task D2: chapter:load/close IPC
  chapter: {
    // 按 chapterId 加载章节内容
    // Task 98: 返回类型从 Record<string, unknown> 改为 ChapterRow,与 electron.d.ts 一致
    load: (chapterId: string) => ipcRenderer.invoke('chapter:load', chapterId) as Promise<{
      success: boolean
      data?: ChapterRow
      error?: string
    }>,
    // 关闭章节(释放资源,当前为 no-op)
    close: (chapterId: string) => ipcRenderer.invoke('chapter:close', chapterId) as Promise<{
      success: boolean
      error?: string
    }>,
  },

  // Task D3: search:open/query IPC
  search: {
    // 打开全局搜索 overlay(通知前端)
    open: () => ipcRenderer.invoke('search:open') as Promise<{ success: boolean; error?: string }>,
    // 执行搜索,返回聚合结果(可选 projectId 限定到当前项目)
    query: (query: string, projectId?: string) => ipcRenderer.invoke('search:query', query, projectId) as Promise<{
      success: boolean
      results: Array<{
        type: string
        id: string
        title: string
        preview: string
        route: string
      }>
      error?: string
    }>,
    // 监听主进程推送的 search:open 事件
    // 返回取消监听的函数
    onOpen: (callback: () => void): (() => void) => {
      const listener = () => {
        if (callback && typeof callback === 'function') callback()
      }
      ipcRenderer.on('search:open', listener)
      return () => ipcRenderer.removeListener('search:open', listener)
    },
  },

  // Task D4: shortcut:register/unregister IPC
  shortcut: {
    // 注册全局快捷键
    register: (accelerator: string) =>
      ipcRenderer.invoke('shortcut:register', accelerator) as Promise<{
        success: boolean
        error?: string
      }>,
    // 注销快捷键
    unregister: (accelerator: string) =>
      ipcRenderer.invoke('shortcut:unregister', accelerator) as Promise<{
        success: boolean
        error?: string
      }>,
    // 监听快捷键触发事件
    // 返回取消监听的函数
    onTriggered: (callback: (accelerator: string) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, accelerator: string) => {
        if (callback && typeof callback === 'function') callback(accelerator)
      }
      ipcRenderer.on('shortcut:triggered', listener)
      return () => ipcRenderer.removeListener('shortcut:triggered', listener)
    },
  },

  // Task D5: project:switch/create/open IPC
  project: {
    // 切换当前项目(更新 ConfigStore 的 lastOpenedProjectId)
    switch: (projectId: string) =>
      ipcRenderer.invoke('project:switch', projectId) as Promise<{
        success: boolean
        error?: string
      }>,
    // 创建新项目(INSERT 到 projects 表,B4/B5 修复:同时创建默认卷和第一章)
    create: (data: { name: string; path?: string; targetWordCount?: number }) =>
      ipcRenderer.invoke('project:create', data) as Promise<{
        success: boolean
        id?: string
        chapterId?: string
        error?: string
      }>,
    // 打开项目(同 switch,但可触发文件选择对话框)
    open: (projectId?: string) =>
      ipcRenderer.invoke('project:open', projectId) as Promise<{
        success: boolean
        id?: string
        error?: string
      }>,
    // 删除项目(软删除,可从回收站恢复)
    delete: (projectId: string) =>
      ipcRenderer.invoke('project:delete', projectId) as Promise<{
        success: boolean
        error?: string
      }>,
    // 重命名项目(UPDATE projects SET name = ? WHERE id = ?)
    rename: (projectId: string, newName: string) =>
      ipcRenderer.invoke('project:rename', projectId, newName) as Promise<{
        success: boolean
        name?: string
        error?: string
      }>,
    // S-01: 导出项目为 .sillynovel(ZIP)文件
    // mode: 'default'(默认目录保存) | 'custom'(另存为对话框)
    exportProject: (projectId: string, options?: { mode?: 'default' | 'custom' }) =>
      ipcRenderer.invoke('project:export', projectId, options) as Promise<{
        success: boolean
        path?: string
        mode?: string
        error?: string
        code?: string
      }>,
    // S-01: 查询项目统计数据（供导出预览展示）
    getStats: (projectId: string) =>
      ipcRenderer.invoke('project:stats', projectId) as Promise<{
        success: boolean
        stats?: {
          projectName: string
          wordCount: number
          chapterCount: number
          characterCount: number
          worldbookCount: number
          styleCount: number
          theaterCount: number
          estimatedSizeMB: number
        }
        error?: string
      }>,
    // S-01: 读取 .sillynovel 文件,校验并返回冲突状态
    importProject: (filePath: string) =>
      ipcRenderer.invoke('project:import', filePath) as Promise<{
        success: boolean
        conflict?: boolean
        projectId?: string
        projectName?: string
        error?: string
      }>,
    // S-01: 确认导入,执行事务化导入
    importProjectConfirm: (filePath: string, strategy: 'overwrite' | 'new') =>
      ipcRenderer.invoke('project:import-confirm', filePath, strategy) as Promise<{
        success: boolean
        projectId?: string
        error?: string
      }>,
  },

  // Task D6: worldbook:* 补全 IPC
  worldbook: {
    // 单条读取世界书条目
    loadEntry: (id: string) => ipcRenderer.invoke('worldbook:load-entry', id) as Promise<{
      success: boolean
      data?: WorldbookEntry
      error?: string
    }>,
    // 创建空条目
    createEntry: (options?: { title?: string; projectId?: string; priority?: string }) =>
      ipcRenderer.invoke('worldbook:create-entry', options) as Promise<{
        success: boolean
        id?: string
        error?: string
      }>,
    // AI 提取世界书(调用 LLM,解析 JSON,批量插入)
    extractFromText: (data: { text: string; projectId?: string }) =>
      ipcRenderer.invoke('worldbook:extract-from-text', data) as Promise<{
        success: boolean
        entries?: string[]
        count?: number
        error?: string
      }>,
    // 导出世界书为 JSON 文件
    export: (options?: { projectId?: string; filePath?: string }) =>
      ipcRenderer.invoke('worldbook:export', options) as Promise<{
        success: boolean
        count?: number
        filePath?: string
        error?: string
      }>,
    // Task 4.1: P2 关系网络 API(三级架构升级)
    // relationList 直接返回数组,与 db.worldbook.list 风格一致
    relationList: (projectId?: string) =>
      ipcRenderer.invoke('worldbook:relation-list', projectId) as Promise<WorldbookRelation[]>,
    createRelation: (relation: WorldbookRelation) =>
      ipcRenderer.invoke('worldbook:relation-create', relation) as Promise<{
        success: boolean
        id?: string
        error?: string
      }>,
    updateRelation: (relation: WorldbookRelation) =>
      ipcRenderer.invoke('worldbook:relation-update', relation) as Promise<{
        success: boolean
        error?: string
      }>,
    deleteRelation: (id: string) =>
      ipcRenderer.invoke('worldbook:relation-delete', id) as Promise<{
        success: boolean
        error?: string
      }>,
  },

  // Task D7: log:write IPC
  log: {
    // 前端写入日志(根据 level 调用对应的 logger 方法)
    write: (data: {
      level: 'info' | 'debug' | 'warn' | 'error'
      module: string
      message: string
      stack?: string
    }) => ipcRenderer.invoke('log:write', data) as Promise<{ success: boolean; error?: string }>,
  },
}

// 通过 contextBridge 暴露到渲染进程
contextBridge.exposeInMainWorld('silly', api)

// 导出类型供 TypeScript 使用
export type SillyAPI = typeof api
