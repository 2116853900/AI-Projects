// src/types/electron.d.ts

import type {
  ContextWeaverInput,
  TempCreationInstructions,
  CreationDraft,
  ChatMessage,
  WorldbookEntry,
  CharacterCard,
  StyleRole,
  StyleFingerprint,
  StructuralStyle,
  AuthorFingerprint,
  NarrativeConstraint,
  DistillResult,
  StyleCard,
  StyleDistillResult,
  WorldbookRelation,
  PresetCard,
  Dialogue,
  StyleConfig,
  TheaterControls,
  AiTaskType,
  SceneContext,
  // Task 136: 从 common.ts 导入 ChapterRow 和 ProjectInfo,消除重复定义
  ChapterRow,
  ProjectInfo
} from '../../electron-main/types'

import type {
  OrchestrationRequest,
  OrchestrationResult,
  PendingResults,
  PoolStats
} from '../../electron-main/agents/types'

/** 章节保存载荷（camelCase，前端传入） */
interface ChapterSavePayload {
  id: string
  title?: string
  content?: string
  wordCount?: number
  projectId?: string
  volumeId?: string
  order?: number
  tags?: string[]
  createdAt?: number
}

export interface SillyAPI {
  settings: {
    // Task 112: settings 值为动态类型（按 key 返回不同结构），用 unknown 替代 any，调用方需类型断言
    get(key: string): Promise<unknown>
    // Task 91: 返回类型与 settings.ts handler / preload.ts 三端统一
    set(key: string, value: unknown): Promise<{ success: boolean; error?: string }>
  }
  db: {
    // dev-only
    // Task 112: dev-only 通用查询，参数和返回值为动态行，用 unknown 替代 any
    query?(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>
    // 角色 CRUD
    character: {
      // 支持按 projectId 过滤,实现项目级角色隔离(与 worldbook.list 对称)
      list(projectId?: string): Promise<CharacterCard[]>
      save(character: CharacterCard): Promise<{ success: boolean; id?: string; error?: string }>
      delete(id: string): Promise<{ success: boolean; error?: string }>
      export(id: string): Promise<{ success: boolean; data?: CharacterCard; error?: string }>
      import(data: CharacterCard): Promise<{ success: boolean; id?: string; error?: string }>
    }
    // 世界书 CRUD
    worldbook: {
      // Task B19: list 支持按 projectId 过滤,实现项目级世界书隔离
      list(projectId?: string): Promise<WorldbookEntry[]>
      save(entry: WorldbookEntry): Promise<{ success: boolean; id?: string; error?: string }>
      delete(id: string): Promise<{ success: boolean; error?: string }>
    }
    // 章节 CRUD（用于自动保存）
    chapter: {
      list(params?: { volumeId?: string; projectId?: string }): Promise<ChapterRow[]>
      save(chapter: ChapterSavePayload): Promise<{ success: boolean; id?: string; error?: string }>
      delete(id: string): Promise<{ success: boolean; error?: string }>
      get(chapterId: string): Promise<{ success: boolean; data?: ChapterRow; error?: string }>
    }
    // 项目 CRUD
    project: {
      list(): Promise<ProjectInfo[]>
      save(project: ProjectInfo): Promise<{ success: boolean; id?: string; error?: string }>
      current(): Promise<ProjectInfo | null>
      get(projectId: string): Promise<{ success: boolean; data?: ProjectInfo; error?: string }>
    }
    // 聊天历史
    chatHistory: {
      // Task 112: chat-history:list 返回 ChatMessage[]（与 save 的 msg 类型一致）
      // Task 90: 新增 offset 参数支持分页加载
      list(projectId: string, limit?: number, offset?: number): Promise<ChatMessage[]>
      save(msg: ChatMessage): Promise<{ success: boolean; id?: string; error?: string }>
      clear(projectId: string): Promise<{ success: boolean; error?: string }>
    }
  }
  dialog: {
    showOpenDialog(options: Electron.OpenDialogOptions): Promise<Electron.OpenDialogReturnValue>
    showSaveDialog(options: Electron.SaveDialogOptions): Promise<Electron.SaveDialogReturnValue>
  }
  window: {
    minimize(): Promise<void>
    maximize(): Promise<void>
    close(): Promise<void>
    // S-02: 监听主进程的脏数据检查请求（关闭窗口前触发）
    // 渲染进程检查 isDirty 后返回 'close' | 'save' | 'cancel'，返回取消监听的函数
    onCheckDirty(callback: () => Promise<'close' | 'save' | 'cancel'>): () => void
  }
  app: {
    getVersion(): Promise<string>
    // 获取用户数据目录(Task D7)
    getUserDataPath(): Promise<{ success: boolean; path?: string; error?: string }>
  }
  // AI 调用
  ai: {
    // 非流式调用 — 返回 polished 文本及 originalText(用于撤销)
    call(payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }): Promise<{
      success: boolean
      text?: string
      originalText?: string
      changed?: boolean
      error?: string
      taskId: string
    }>
    // 流式调用 — B1 修复: Promise 在流式完成后 resolve,返回 { success, taskId, fullText }
    // Task 135: payload.type 从 string 改为 AiTaskType 字面量联合类型,与 ai.call 一致
    callStream(
      payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number },
      onChunk: (chunk: string) => void,
      onDone: (fullText: string, originalText?: string, changed?: boolean) => void,
      onError: (error: string) => void
    ): Promise<{ success: boolean; taskId: string; fullText: string }>
    // 独立事件监听 API(B6) — 返回取消监听的函数
    onStreamChunk(callback: (data: { taskId: string; chunk: string }) => void): () => void
    onStreamDone(callback: (data: { taskId: string; fullText: string; originalText?: string; changed?: boolean }) => void): () => void
    onStreamError(callback: (data: { taskId: string; error: string }) => void): () => void
    onStreamProgress(callback: (data: { taskId: string; progress: number; total?: number; stage?: string }) => void): () => void
    // P1-08: 监听生成内容被截断事件（max_tokens 触顶/上下文超限），返回取消监听的函数
    onTruncated(callback: (data: { taskId: string }) => void): () => void
    cancel(taskId: string): Promise<{ success: boolean; error?: string }>
    // S-04: AI 写作建议 —— 分析当前章节,返回剧情矛盾与角色偏离
    // 通道名 ai:analyze-writing,由主进程在 main.ts 中实现
    analyzeWriting(projectId: string, chapterId: string): Promise<{
      success: boolean
      conflicts?: Array<{ description: string; location: string }>
      deviations?: Array<{
        characterName: string
        expected: string
        actual: string
        location: string
      }>
      error?: string
    }>
  }
  // 多 Agent 并发编排引擎(Phase 3)
  // 主进程通过 Worker 池并发执行多个 Agent,通过事件回调推送进度
  orchestration: {
    start(request: OrchestrationRequest): Promise<{ success: boolean; requestId: string; error?: string }>
    cancel(requestId: string): Promise<{ success: boolean; error?: string }>
    getAsyncResults(requestId: string): Promise<{ success: boolean; results?: PendingResults | null; error?: string }>
    getStats(): Promise<{ success: boolean; stats?: PoolStats; error?: string }>
    onStreamChunk(callback: (data: { requestId: string; chunk: string }) => void): () => void
    onPrimaryDone(callback: (data: { requestId: string; text: string }) => void): () => void
    onAllDone(callback: (data: { requestId: string; result: OrchestrationResult }) => void): () => void
    onError(callback: (data: { requestId: string; error: string }) => void): () => void
  }
  // 上下文编织器(SubTask 11.1: 返回 messages/triggeredEntries/estimatedTokens)
  weaver: {
    build(input: ContextWeaverInput): Promise<{ messages: ChatMessage[]; triggeredEntries: WorldbookEntry[]; estimatedTokens: number; metadata?: { totalTokens: number; systemTokens: number; userTokens: number; weaverDurationMs: number }; success?: boolean; error?: string }>
  }
  // 蒸馏(从文本提取深度创作资产:角色卡/世界书/风格指纹)
  // Task 8:run 第二参数改为 options { mode?, selectedModel?, humanityLevel? },返回 { success, mode, result?, error? }
  //   - mode='character'    → result 是 CharacterCard[]
  //   - mode='worldbuilding' → result 是 WorldbookEntry[]
  //   - mode='style'         → result 是 StyleFingerprint
  // 向后兼容:若第二参数为字符串,视为 selectedModel
  // Task 8.3:cancel 主动终止在途蒸馏(项目切换/卸载时调用,fire-and-forget)
  // Task 10:onProgress 监听 distill:progress 事件,返回取消监听函数
  distill: {
    run(
      text: string,
      options?:
        | { mode?: 'character' | 'worldbuilding' | 'style' | 'preset'; selectedModel?: string; humanityLevel?: number; projectId?: string }
        | string
    ): Promise<{
      success: boolean
      mode: 'character' | 'worldbuilding' | 'style' | 'preset'
      result?: DistillResult
      error?: string
    }>
    // Task 8.3: 主动取消在途蒸馏任务;返回 { success, cancelled?, error? }
    cancel(): Promise<{
      success: boolean
      cancelled?: boolean
      error?: string
    }>
    // Task 10: 监听蒸馏阶段进度 { stage, percent, message },返回取消监听函数
    // mode 字段为可选,'all' 模式并行执行时携带用于区分 4 个模式
    onProgress(
      callback: (data: { stage: string; percent: number; message: string; mode?: 'character' | 'worldbuilding' | 'style' | 'preset' }) => void
    ): () => void
  }
  // 深度蒸馏自动比对评估(Task 12)
  // 直接在主进程内评估当前蒸馏结果,与黄金标准 JSON 比对
  // 进度通过 onEvaluateProgress 回调实时推送
  deep: {
    // 启动评估,传入当前蒸馏出的角色卡/世界书/风格指纹
    evaluate(params: { characters?: CharacterCard[]; worldbook?: WorldbookEntry[]; style?: StyleFingerprint }): Promise<{
      success: boolean
      report?: string
      rounds: number
      passed: boolean
      // Task 112: 评估报告对象（含 charReports/entryReports/fieldCompleteness 等结构），用 Record<string, unknown> 替代 any
      characters?: Record<string, unknown>
      worldbook?: Record<string, unknown>
      style?: Record<string, unknown>
      error?: string
    }>
    // 监听蒸馏进度 { current, total },返回取消监听的函数
    // mode 字段为可选,'all' 模式并行执行时携带用于区分 4 个模式
    onDistillProgress(callback: (data: { current: number; total: number; mode?: 'character' | 'worldbuilding' | 'style' | 'preset' }) => void): () => void
    // 监听评估进度 { round, maxRounds, metrics },返回取消监听的函数
    // Task 112: metrics 为评估指标（数值或键值对象），用联合类型替代 any
    onEvaluateProgress(
      callback: (data: { round: number; maxRounds: number; metrics: Record<string, unknown> | number }) => void
    ): () => void
  }
  // 创作预设方案（深度分析提取，与角色卡/世界书/风格卡并列）
  preset: {
    list(projectId: string): Promise<PresetCard[]>
    save(card: PresetCard): Promise<{ success: boolean; id?: string; error?: string }>
    delete(id: string): Promise<{ success: boolean; error?: string }>
  }
  // 导出(错误报告等)
  // Task E2:返回 filePath 而非 buffer(主进程直接写文件)
  // B6 修复:errorReport 支持可选 options.filePath,传入时跳过保存对话框(自动化测试场景)
  export: {
    errorReport(options?: { filePath?: string }): Promise<{ success: boolean; filePath?: string; error?: string }>
  }
  // 风格卡 CRUD(Task B3: 数据源迁移到 style_roles 表)
  style: {
    // 支持按 projectId 过滤,实现项目级风格卡隔离(与 character.list/worldbook.list 对称)
    list(projectId?: string): Promise<StyleCard[]>
    save(card: StyleCard): Promise<{ success: boolean; id?: string; error?: string }>
    delete(id: string): Promise<{ success: boolean; error?: string }>
    apply(id: string): Promise<{ success: boolean; error?: string }>
    // D5: 读取持久化的 activeStyleId,供前端恢复上次选中的风格卡
    getActive(): Promise<{ success: boolean; activeStyleId: string | null; error?: string }>
    // P1-04: 按项目持久化激活风格卡(写入 projects.active_style_id)
    setActiveForProject(projectId: string, styleId: string | null): Promise<{ success: boolean; error?: string }>
    // P1-04: 读取指定项目的激活风格卡 ID
    getActiveForProject(projectId: string): Promise<{ success: boolean; activeStyleId: string | null; error?: string }>
    // §9.3 风格管理 IPC 补全
    // Task 100: config 参数类型从 StyleConfig 改为 Partial<StyleConfig>,与 preload.ts 一致
    updateConfig(styleId: string, config: Partial<StyleConfig>): Promise<{ success: boolean; error?: string }>
    adoptBranch(branchId: string, resultId?: string): Promise<{ success: boolean; error?: string }>
    adoptResult(result: string, chapterId?: string): Promise<{ success: boolean; error?: string }>
    // Task 112: 风格历史记录数据（结构动态），用 Record<string, unknown> 替代 any
    loadHistory(historyId?: string, limit?: number, styleId?: string): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }>
    // D12: 从 JSON 文件导入风格卡(UPSERT 到 style_roles 表)
    import(filePath: string, projectId: string): Promise<{ success: boolean; id?: string; error?: string }>
    // D13: 导出风格卡到 JSON 文件
    export(styleId: string, filePath: string): Promise<{ success: boolean; error?: string }>
    // deep-style-engine Task 2: 调用 LLM 分析文本写作风格,返回四层风格指纹
    // 四层风格指纹升级: fingerprint(必填) + structuralStyle?(可选) + authorFingerprint?(可选) + narrativeConstraint?(可选)
    analyze(text: string): Promise<{
      success: boolean
      fingerprint?: StyleFingerprint
      // 三层风格指纹升级: 第二层结构性子风格(LLM 未返回时为 undefined)
      structuralStyle?: StructuralStyle
      // 三层风格指纹升级: 第三层作者思想指纹(LLM 未返回时为 undefined)
      authorFingerprint?: AuthorFingerprint
      // 四层风格指纹升级: 第四层叙事约束指纹(LLM 未返回时为 undefined)
      narrativeConstraint?: NarrativeConstraint
      error?: string
    }>
    // P2 修复:从文本自动生成完整风格卡
    generateFromText(text: string, name?: string): Promise<{ success: boolean; styleCard?: StyleCard; error?: string }>
  }
  // 创作模块:草稿持久化(Task 1)
  creation: {
    saveDraft: (projectId: string, draft: CreationDraft) => Promise<{ success: boolean; error?: string }>
    loadDraft: (projectId: string) => Promise<{ success: boolean; draft?: CreationDraft | null; error?: string }>
  }
  // 交互剧场(Task B4)
  theater: {
    // 发送消息,调用 ContextWeaver + LLM 处理,返回响应及触发的世界书条目 ID
    send(payload: {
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
    }): Promise<{
      success: boolean
      response?: string
      triggeredEntries?: string[]
      error?: string
    }>
    // 保存对话示例到角色卡
    saveDialogueExample(data: { characterId: string; speaker: string; text: string }): Promise<{ success: boolean; error?: string }>
    // 插入对话到当前章节正文
    insertToEditor(data: { text: string; chapterId: string }): Promise<{ success: boolean; error?: string }>
    // 清空对话历史
    clearHistory(projectId: string): Promise<{ success: boolean; error?: string }>
    // §9.3 交互剧场 IPC 补全
    // 加载章节的对话历史(chat_messages 表)
    loadMessages(chapterId: string): Promise<{ success: boolean; messages: ChatMessage[]; error?: string }>
    // 批量插入消息到章节正文
    insertAll(messageIds: string[], chapterId: string): Promise<{ success: boolean; count?: number; error?: string }>
    // 更新场景状态(持久化到 chapters.tags 的 __scene__: 标记)
    // Task 112: scene 为场景上下文对象，使用 SceneContext 类型替代 any
    updateScene(chapterId: string, scene: SceneContext): Promise<{ success: boolean; error?: string }>
    // 添加角色到场景的在场角色列表
    addCharacter(chapterId: string, characterId: string): Promise<{ success: boolean; presentCharacters?: string[]; error?: string }>
  }
  // 世界书触发事件监听(Task B5)
  // 注册回调,当 AI 调用触发世界书条目时推送触发的条目 ID 数组
  // 返回取消监听的函数
  onWorldbookTriggered(callback: (entryIds: string[]) => void): () => void

  // ============================================================
  // Phase D: P2 IPC 命名空间补全
  // ============================================================

  // Task D1: character:* 补全 IPC
  character: {
    // 按 ID 单条读取角色(含字段组和关系)
    load(id: string): Promise<{ success: boolean; data?: CharacterCard; error?: string }>
    // 创建空角色卡(生成新 ID,默认字段,project_id 默认 'default-project')
    create(options?: {
      name?: string
      role?: string
      projectId?: string
    }): Promise<{ success: boolean; id?: string; error?: string }>
    // 单字段更新(更新 character_fields 表中指定 field_key 的 content)
    updateField(data: {
      characterId: string
      fieldKey: string
      content?: string
      preview?: string
      dialogues?: Dialogue[]
    }): Promise<{ success: boolean; error?: string }>
    // 触发蒸馏流程(已废弃,内部转发到 distill:run mode='character')
    // Task 8:仅为向后兼容保留,新代码请使用 distill.run(text, { mode: 'character', selectedModel })
    // Task 14 / A3:selectedModel 参数透传到主进程覆盖 apiConfig.model
    // Task 2:projectId 透传到主进程,避免蒸馏中切换项目导致结果写入错误项目
    // Task 5:返回 { success, result?, error? } — result 为 CharacterCard[]
    // Task 112: result 类型从 any 改为 CharacterCard[]
    distill(text: string, selectedModel?: string, projectId?: string): Promise<{
      success: boolean
      result?: CharacterCard[]
      error?: string
    }>
    // 保存对话示例(写入 character_fields 中 type='dialogue' 的字段)
    saveDialogueExample(data: {
      characterId: string
      speaker: string
      text: string
    }): Promise<{ success: boolean; error?: string }>
  }

  // Task D2: chapter:load/close IPC
  chapter: {
    // 按 chapterId 加载章节内容
    load(chapterId: string): Promise<{ success: boolean; data?: ChapterRow; error?: string }>
    // 关闭章节(释放资源,当前为 no-op)
    close(chapterId: string): Promise<{ success: boolean; error?: string }>
  }

  // Task D3: search:open/query IPC
  search: {
    // 打开全局搜索 overlay(通知前端)
    open(): Promise<{ success: boolean; error?: string }>
    // 执行搜索,返回聚合结果
    query(query: string, projectId?: string): Promise<{
      success: boolean
      results: Array<{
        type: string
        id: string
        title: string
        preview: string
        route: string
      }>
      error?: string
    }>
    // 监听主进程推送的 search:open 事件
    // 返回取消监听的函数
    onOpen(callback: () => void): () => void
  }

  // Task D4: shortcut:register/unregister IPC
  shortcut: {
    // 注册全局快捷键
    register(accelerator: string): Promise<{ success: boolean; error?: string }>
    // 注销快捷键
    unregister(accelerator: string): Promise<{ success: boolean; error?: string }>
    // 监听快捷键触发事件
    // 返回取消监听的函数
    onTriggered(callback: (accelerator: string) => void): () => void
  }

  // Task D5: project:switch/create/open IPC
  project: {
    // 切换当前项目(更新 ConfigStore 的 lastOpenedProjectId)
    switch(projectId: string): Promise<{ success: boolean; error?: string }>
    // 创建新项目(INSERT 到 projects 表,B4/B5 修复:同时创建默认卷和第一章)
    create(data: {
      name: string
      path?: string
      targetWordCount?: number
    }): Promise<{ success: boolean; id?: string; chapterId?: string; error?: string }>
    // 打开项目(同 switch,但可触发文件选择对话框)
    open(projectId?: string): Promise<{ success: boolean; id?: string; error?: string }>
    // 删除项目(软删除,可从回收站恢复)
    delete(projectId: string): Promise<{ success: boolean; error?: string }>
    // 重命名项目(UPDATE projects SET name = ? WHERE id = ?)
    rename(projectId: string, newName: string): Promise<{ success: boolean; name?: string; error?: string }>
    // S-01: 导出项目为 .sillynovel(ZIP)文件
    // mode: 'default'(默认目录保存) | 'custom'(另存为对话框)
    exportProject(projectId: string, options?: { mode?: 'default' | 'custom' }): Promise<{ success: boolean; path?: string; mode?: string; error?: string; code?: string }>
    // S-01: 查询项目统计数据（供导出预览展示）
    getStats(projectId: string): Promise<{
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
    }>
    // S-01: 读取 .sillynovel 文件,校验并返回冲突状态
    importProject(filePath: string): Promise<{
      success: boolean
      conflict?: boolean
      projectId?: string
      projectName?: string
      error?: string
    }>
    // S-01: 确认导入,执行事务化导入
    importProjectConfirm(filePath: string, strategy: 'overwrite' | 'new'): Promise<{
      success: boolean
      projectId?: string
      error?: string
    }>
  }

  // Task D6: worldbook:* 补全 IPC
  worldbook: {
    // 单条读取世界书条目
    loadEntry(id: string): Promise<{ success: boolean; data?: WorldbookEntry; error?: string }>
    // 创建空条目
    createEntry(options?: {
      title?: string
      projectId?: string
      priority?: string
    }): Promise<{ success: boolean; id?: string; error?: string }>
    // AI 提取世界书(调用 LLM,解析 JSON,批量插入)
    extractFromText(data: {
      text: string
      projectId?: string
    }): Promise<{
      success: boolean
      entries?: string[]
      count?: number
      error?: string
    }>
    // 导出世界书为 JSON 文件
    export(options?: {
      projectId?: string
      filePath?: string
    }): Promise<{
      success: boolean
      count?: number
      filePath?: string
      error?: string
    }>
    // Task 4.1: P2 关系网络 API(三级架构升级)
    // relationList 直接返回数组,与 db.worldbook.list 风格一致
    relationList(projectId?: string): Promise<WorldbookRelation[]>
    createRelation(relation: WorldbookRelation): Promise<{ success: boolean; id?: string; error?: string }>
    updateRelation(relation: WorldbookRelation): Promise<{ success: boolean; error?: string }>
    deleteRelation(id: string): Promise<{ success: boolean; error?: string }>
  }

  // Task D7: log:write IPC
  log: {
    // 前端写入日志(根据 level 调用对应的 logger 方法)
    write(data: {
      level: 'info' | 'debug' | 'warn' | 'error'
      module: string
      message: string
      stack?: string
    }): Promise<{ success: boolean; error?: string }>
  }

  // 回收站(Task 3 SubTask 3.5-3.6)
  trash: {
    // 按类型查询已软删除的实体
    // type: 'character' | 'worldbook' | 'style' | 'chapter' | 'project'
    list(type: string, projectId?: string): Promise<{
      success: boolean
      items: Array<{ id: string; name?: string; title?: string; role?: string; deleted_at?: string }>
      error?: string
    }>
    // 按 ID 恢复已软删除的实体
    restore(data: { type: string; id: string }): Promise<{ success: boolean; error?: string }>
  }
}

declare global {
  interface Window {
    silly: SillyAPI
  }
}

export {}
