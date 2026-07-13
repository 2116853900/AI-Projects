// preload.cjs — Electron 预加载脚本(CommonJS 格式)
// 注意:Electron preload 必须使用 CommonJS,不能使用 ESM import 语法
// 此文件与 preload.ts 保持同步,preload.ts 仅用于 TypeScript 类型导出
const { contextBridge, ipcRenderer } = require('electron')

const api = {
  // 设置
  settings: {
    get: (key) => ipcRenderer.invoke('settings:get', key),
    set: (key, value) => ipcRenderer.invoke('settings:set', key, value),
  },
  // 数据库(仅开发环境 query;CRUD 命名空间生产环境也可用)
  db: {
    // P1 修复:db.query 仅在开发环境暴露,与 main.ts 中 dev-only handler 对齐
    ...(process.env.NODE_ENV === 'development'
      ? { query: (sql, params) => ipcRenderer.invoke('db:query', sql, params) }
      : {}),
    // 角色 CRUD
    character: {
      // 支持按 projectId 过滤,实现项目级角色隔离(与 worldbook.list 对称)
      list: (projectId) => ipcRenderer.invoke('db:character:list', projectId),
      save: (character) => ipcRenderer.invoke('db:character:save', character),
      delete: (id) => ipcRenderer.invoke('db:character:delete', id),
      export: (id) => ipcRenderer.invoke('db:character:export', id),
      import: (data) => ipcRenderer.invoke('db:character:import', data),
    },
    // 世界书 CRUD
    worldbook: {
      // Task B19: list 支持按 projectId 过滤,实现项目级世界书隔离
      list: (projectId) => ipcRenderer.invoke('db:worldbook:list', projectId),
      save: (entry) => ipcRenderer.invoke('db:worldbook:save', entry),
      delete: (id) => ipcRenderer.invoke('db:worldbook:delete', id),
    },
    // 项目 CRUD
    project: {
      list: () => ipcRenderer.invoke('db:project:list'),
      save: (project) => ipcRenderer.invoke('db:project:save', project),
      current: () => ipcRenderer.invoke('db:project:current'),
      get: (id) => ipcRenderer.invoke('db:project:get', id),
    },
    // 章节 CRUD（B4/B5 修复: 补全 db.chapter 命名空间）
    chapter: {
      list: (params) => ipcRenderer.invoke('db:chapter:list', params),
      save: (chapter) => ipcRenderer.invoke('db:chapter:save', chapter),
      delete: (id) => ipcRenderer.invoke('db:chapter:delete', id),
      get: (id) => ipcRenderer.invoke('db:chapter:get', id),
    },
    // 聊天历史
    chatHistory: {
      list: (projectId, limit) => ipcRenderer.invoke('db:chat-history:list', projectId, limit),
      save: (msg) => ipcRenderer.invoke('db:chat-history:save', msg),
      clear: (projectId) => ipcRenderer.invoke('db:chat-history:clear', projectId),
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
    run: (text, options) => {
      const opts = typeof options === 'string' ? { selectedModel: options } : options
      return ipcRenderer.invoke('distill:run', text, opts)
    },
    // Task 8.3: 主动取消在途蒸馏任务(项目切换/卸载时调用,防止旧结果污染新项目)
    // 返回 { success: true, cancelled: boolean } — cancelled=false 表示无在途任务
    cancel: () => ipcRenderer.invoke('distill:cancel'),
    // Task 10: 监听蒸馏阶段进度 { stage, percent, message }
    // 返回取消监听的函数,组件 onUnmounted 时调用避免泄漏
    onProgress: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('distill:progress', listener)
      return () => ipcRenderer.removeListener('distill:progress', listener)
    },
  },

  // 深度蒸馏自动比对评估(Task 12)
  // 通过 spawn 执行 scripts/evaluate_distillation.js,进行多轮迭代评估
  // 进度通过 onDistillProgress / onEvaluateProgress 回调实时推送
  deep: {
    // 启动评估,传入当前蒸馏出的角色卡/世界书/风格指纹
    evaluate: (params) => ipcRenderer.invoke('deep:evaluate', params),
    // 监听蒸馏进度 { current, total }
    onDistillProgress: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('deep:distill-progress', listener)
      return () => ipcRenderer.removeListener('deep:distill-progress', listener)
    },
    // 监听评估进度 { round, maxRounds, metrics }
    onEvaluateProgress: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('deep:evaluate-progress', listener)
      return () => ipcRenderer.removeListener('deep:evaluate-progress', listener)
    },
  },
  // 创作预设方案（深度分析提取，与角色卡/世界书/风格卡并列）
  preset: {
    list: (projectId) => ipcRenderer.invoke('preset:list', projectId),
    save: (card) => ipcRenderer.invoke('preset:save', card),
    delete: (id) => ipcRenderer.invoke('preset:delete', id),
  },
  // 导出(错误报告等)
  // B6 修复:errorReport 支持可选 options.filePath,传入时跳过保存对话框(自动化测试场景)
  export: {
    errorReport: (options) => ipcRenderer.invoke('export:error-report', options),
  },
  // 对话框
  dialog: {
    showOpenDialog: (options) => ipcRenderer.invoke('dialog:open', options),
    showSaveDialog: (options) => ipcRenderer.invoke('dialog:save', options),
  },
  // 窗口控制
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    // S-02: 监听主进程的脏数据检查请求（关闭窗口前触发）
    onCheckDirty: (callback) => {
      const listener = async () => {
        try {
          const result = await callback()
          ipcRenderer.send('window:check-dirty-reply', result)
        } catch (e) {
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
    getUserDataPath: () => ipcRenderer.invoke('app:get-user-data-path'),
  },
  // AI 调用
  ai: {
    // 非流式调用
    call: (payload) => ipcRenderer.invoke('ai:call', payload),

    // 流式调用 — 返回 taskId,通过回调推送 chunk/done/error
    // B1 修复: Promise 在 ai:stream-done/ai:stream-error 事件后才 resolve/reject,
    // 使调用方 await callStream(...) 能正确等待流式完成。
    // 返回 { taskId, fullText },taskId 供取消使用,fullText 为完整文本。
    // 注意:必须先 await invoke 拿到 taskId,再注册监听器,监听器内部按 taskId 过滤,
    // 避免多个并发 callStream 调用收到彼此的事件(串扰)
    callStream: async (payload, onChunk, onDone, onError) => {
      // 先发起调用获取 taskId
      const { taskId } = await ipcRenderer.invoke('ai:call-stream', payload)

      // 安全超时: 5 分钟(防御主进程未发送 done/error 的异常场景)
      const SAFETY_TIMEOUT_MS = 5 * 60 * 1000

      // 返回一个 Promise,在 done/error 事件时 resolve/reject
      return new Promise((resolve, reject) => {
        let settled = false

        // 监听器内部按 taskId 过滤,不是当前任务的事件直接忽略
        const chunkListener = (_event, data) => {
          if (data.taskId !== taskId) return
          if (onChunk && typeof onChunk === 'function') onChunk(data.chunk)
        }
        const doneListener = (_event, data) => {
          if (data.taskId !== taskId || settled) return
          settled = true
          if (onDone && typeof onDone === 'function') onDone(data.fullText)
          cleanup()
          resolve({ taskId, fullText: data.fullText })
        }
        const errorListener = (_event, data) => {
          if (data.taskId !== taskId || settled) return
          settled = true
          if (onError && typeof onError === 'function') onError(data.error)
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
    onStreamChunk: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('ai:stream-chunk', listener)
      return () => ipcRenderer.removeListener('ai:stream-chunk', listener)
    },

    // 注册 done 监听(独立 API)
    // 返回取消监听的函数
    onStreamDone: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('ai:stream-done', listener)
      return () => ipcRenderer.removeListener('ai:stream-done', listener)
    },

    // 注册 error 监听(独立 API,监听新的 ai:stream-error 事件)
    // 返回取消监听的函数
    onStreamError: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('ai:stream-error', listener)
      return () => ipcRenderer.removeListener('ai:stream-error', listener)
    },

    // 注册 progress 监听(独立 API,监听 ai:stream-progress 事件)
    // 返回取消监听的函数
    onStreamProgress: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('ai:stream-progress', listener)
      return () => ipcRenderer.removeListener('ai:stream-progress', listener)
    },

    // P1-08: 注册 truncated 监听(独立 API,监听 ai:truncated 事件)
    // 当 LLM 因 max_tokens 截断时推送 { taskId },供前端显示黄色警告
    // 返回取消监听的函数
    onTruncated: (callback) => {
      const listener = (_event, data) => {
        if (callback && typeof callback === 'function') callback(data)
      }
      ipcRenderer.on('ai:truncated', listener)
      return () => ipcRenderer.removeListener('ai:truncated', listener)
    },

    // 取消调用
    cancel: (taskId) => ipcRenderer.invoke('ai:cancel', taskId),

    // S-04: AI 写作建议 —— 分析当前章节,返回剧情矛盾与角色偏离
    analyzeWriting: (projectId, chapterId) => ipcRenderer.invoke('ai:analyze-writing', projectId, chapterId),
  },

  // 上下文编织器(调试用)
  weaver: {
    build: (input) => ipcRenderer.invoke('weaver:build', input),
  },

  // 风格卡 CRUD(Task B3: 数据源迁移到 style_roles 表)
  style: {
    list: (projectId) => ipcRenderer.invoke('style:list', projectId),
    save: (card) => ipcRenderer.invoke('style:save', card),
    delete: (id) => ipcRenderer.invoke('style:delete', id),
    apply: (id) => ipcRenderer.invoke('style:apply', id),
    // D5: 读取持久化的 activeStyleId,供前端恢复上次选中的风格卡
    getActive: () => ipcRenderer.invoke('style:get-active'),
    // P1-04: 按项目持久化激活风格卡(写入 projects.active_style_id)
    setActiveForProject: (projectId, styleId) => ipcRenderer.invoke('style:set-active-for-project', projectId, styleId),
    // P1-04: 读取指定项目的激活风格卡 ID
    getActiveForProject: (projectId) => ipcRenderer.invoke('style:get-active-for-project', projectId),
    // §9.3 风格管理 IPC 补全
    updateConfig: (styleId, config) => ipcRenderer.invoke('style:update-config', { styleId, config }),
    adoptBranch: (branchId, resultId) => ipcRenderer.invoke('style:adopt-branch', { branchId, resultId }),
    adoptResult: (result, chapterId) => ipcRenderer.invoke('style:adopt-result', { result, chapterId }),
    loadHistory: (historyId, limit, styleId) => ipcRenderer.invoke('style:load-history', { historyId, limit, styleId }),
    // D12: 从 JSON 文件导入风格卡(UPSERT 到 style_roles 表)
    import: (filePath, projectId) => ipcRenderer.invoke('style:import', { filePath, projectId }),
    // D13: 导出风格卡到 JSON 文件
    export: (styleId, filePath) => ipcRenderer.invoke('style:export', { styleId, filePath }),
    // deep-style-engine Task 2: 调用 LLM 分析文本写作风格,返回 StyleFingerprint
    analyze: (text) => ipcRenderer.invoke('style:analyze', text),
    // P2 修复:从文本自动生成完整风格卡
    generateFromText: (text, name) => ipcRenderer.invoke('style:generate-from-text', text, name),
  },

  // 创作模块:草稿持久化(Task 1)
  creation: {
    saveDraft: (projectId, draft) => ipcRenderer.invoke('creation:save-draft', projectId, draft),
    loadDraft: (projectId) => ipcRenderer.invoke('creation:load-draft', projectId),
  },

  // 交互剧场(Task B4)
  theater: {
    // 发送消息,调用 ContextWeaver + LLM 处理
    send: (payload) => ipcRenderer.invoke('theater:send', payload),
    // 保存对话示例到角色卡
    saveDialogueExample: (data) => ipcRenderer.invoke('theater:save-dialogue-example', data),
    // 插入对话到当前章节正文
    insertToEditor: (data) => ipcRenderer.invoke('theater:insert-to-editor', data),
    // 清空对话历史
    clearHistory: (projectId) => ipcRenderer.invoke('theater:clear-history', projectId),
    // §9.3 交互剧场 IPC 补全
    loadMessages: (chapterId) => ipcRenderer.invoke('theater:load-messages', { chapterId }),
    insertAll: (messageIds, chapterId) => ipcRenderer.invoke('theater:insert-all', { messageIds, chapterId }),
    updateScene: (chapterId, scene) => ipcRenderer.invoke('theater:update-scene', { chapterId, scene }),
    addCharacter: (chapterId, characterId) => ipcRenderer.invoke('theater:add-character', { chapterId, characterId }),
  },

  // 世界书触发事件监听(Task B5)
  // 注册回调,当 AI 调用触发世界书条目时推送触发的条目 ID 数组
  // 返回取消监听的函数
  onWorldbookTriggered: (callback) => {
    const listener = (_event, entryIds) => {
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
    list: (type, projectId) => ipcRenderer.invoke('trash:list', type, projectId),
    // 按 ID 恢复已软删除的实体
    restore: (data) => ipcRenderer.invoke('trash:restore', data),
  },

  // ============================================================
  // Phase D: P2 IPC 命名空间补全
  // ============================================================

  // Task D1: character:* 补全 IPC
  character: {
    // 按 ID 单条读取角色(含字段组和关系)
    load: (id) => ipcRenderer.invoke('character:load', id),
    // 创建空角色卡(生成新 ID,默认字段,project_id 默认 'default-project')
    create: (options) => ipcRenderer.invoke('character:create', options),
    // 单字段更新(更新 character_fields 表中指定 field_key 的 content)
    updateField: (data) => ipcRenderer.invoke('character:update-field', data),
    // 保存对话示例(写入 character_fields 中 type='dialogue' 的字段)
    saveDialogueExample: (data) => ipcRenderer.invoke('character:save-dialogue-example', data),
  },

  // Task D2: chapter:load/close IPC
  chapter: {
    // 按 chapterId 加载章节内容
    load: (chapterId) => ipcRenderer.invoke('chapter:load', chapterId),
    // 关闭章节(释放资源,当前为 no-op)
    close: (chapterId) => ipcRenderer.invoke('chapter:close', chapterId),
  },

  // Task D3: search:open/query IPC
  search: {
    // 打开全局搜索 overlay(通知前端)
    open: () => ipcRenderer.invoke('search:open'),
    // 执行搜索,返回聚合结果(可选 projectId 限定到当前项目)
    query: (query, projectId) => ipcRenderer.invoke('search:query', query, projectId),
    // 监听主进程推送的 search:open 事件
    // 返回取消监听的函数
    onOpen: (callback) => {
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
    register: (accelerator) => ipcRenderer.invoke('shortcut:register', accelerator),
    // 注销快捷键
    unregister: (accelerator) => ipcRenderer.invoke('shortcut:unregister', accelerator),
    // 监听快捷键触发事件
    // 返回取消监听的函数
    onTriggered: (callback) => {
      const listener = (_event, accelerator) => {
        if (callback && typeof callback === 'function') callback(accelerator)
      }
      ipcRenderer.on('shortcut:triggered', listener)
      return () => ipcRenderer.removeListener('shortcut:triggered', listener)
    },
  },

  // Task D5: project:switch/create/open IPC
  project: {
    // 切换当前项目(更新 ConfigStore 的 lastOpenedProjectId)
    switch: (projectId) => ipcRenderer.invoke('project:switch', projectId),
    // 创建新项目(INSERT 到 projects 表)
    create: (data) => ipcRenderer.invoke('project:create', data),
    // 打开项目(同 switch,但可触发文件选择对话框)
    open: (projectId) => ipcRenderer.invoke('project:open', projectId),
    // 删除项目(软删除,可从回收站恢复)
    delete: (projectId) => ipcRenderer.invoke('project:delete', projectId),
    // S-01: 导出项目为 .sillynovel(ZIP)文件
    // mode: 'default'(默认目录保存) | 'custom'(另存为对话框)
    exportProject: (projectId, options) => ipcRenderer.invoke('project:export', projectId, options),
    // S-01: 查询项目统计数据（供导出预览展示）
    getStats: (projectId) => ipcRenderer.invoke('project:stats', projectId),
    // S-01: 读取 .sillynovel 文件,校验并返回冲突状态
    importProject: (filePath) => ipcRenderer.invoke('project:import', filePath),
    // S-01: 确认导入,执行事务化导入
    importProjectConfirm: (filePath, strategy) => ipcRenderer.invoke('project:import-confirm', filePath, strategy),
  },

  // Task D6: worldbook:* 补全 IPC
  worldbook: {
    // 单条读取世界书条目
    loadEntry: (id) => ipcRenderer.invoke('worldbook:load-entry', id),
    // 创建空条目
    createEntry: (options) => ipcRenderer.invoke('worldbook:create-entry', options),
    // AI 提取世界书(调用 LLM,解析 JSON,批量插入)
    extractFromText: (data) => ipcRenderer.invoke('worldbook:extract-from-text', data),
    // 导出世界书为 JSON 文件
    export: (options) => ipcRenderer.invoke('worldbook:export', options),
    // Task 4.1: P2 关系网络 API(三级架构升级)
    relationList: (projectId) => ipcRenderer.invoke('worldbook:relation-list', projectId),
    createRelation: (relation) => ipcRenderer.invoke('worldbook:relation-create', relation),
    updateRelation: (relation) => ipcRenderer.invoke('worldbook:relation-update', relation),
    deleteRelation: (id) => ipcRenderer.invoke('worldbook:relation-delete', id),
  },

  // Task D7: log:write IPC
  log: {
    // 前端写入日志(根据 level 调用对应的 logger 方法)
    write: (data) => ipcRenderer.invoke('log:write', data),
  },
}

// 通过 contextBridge 暴露到渲染进程
contextBridge.exposeInMainWorld('silly', api)
