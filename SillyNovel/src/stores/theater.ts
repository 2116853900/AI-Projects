import { defineStore } from 'pinia'
import { ref, watch, onScopeDispose } from 'vue'
import { createDiscreteApi } from 'naive-ui'
import { useWritingStore } from './writing'
import { useSettingsStore } from './settings'
// O-17: projectContext store 静态 import,替代动态 import('@/stores/writing') 获取 currentProjectId
// 注意:静态 useWritingStore import 保留(用于 currentChapterId/editorContent/setEditorContent 等其他属性)
import { useProjectContextStore } from './projectContext'
import type { CharacterCard, WorldbookEntry, WorldbookRelation } from '../../electron-main/types'
import { toStyleRole } from '@/utils/styleAdapter'
// O-10: 竞态保护工具
import { createRaceGuard } from '@/utils/raceGuard'
// O-12: 统一错误报告工具
import { reportError } from '@/utils/errorReport'
import { SLIDER_TIERS } from '@/data/sliderTiers'
import { getTierIndex } from '@/utils/sliderTiers'

// P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果(竞态保护)
const loadRequestGuard = createRaceGuard()

// NaiveUI 离散消息 API（store 中向用户提示错误，与 writing/creation store 一致）
const { message } = createDiscreteApi(['message'])

// Task 8: 发送消息请求版本号,用于丢弃项目切换时的过期推演回调结果(竞态保护)
const sendMessageGuard = createRaceGuard()

// 场景加载请求版本号,用于丢弃快速切换场景时的过期加载结果(竞态保护)
const loadSceneGuard = createRaceGuard()

// 场景自动保存请求版本号,用于丢弃快速切换场景时的过期保存回调(竞态保护)
const sceneWatchGuard = createRaceGuard()

// 历史消息自动截断上限:超过此条数时保留最新条数,避免长对话内存泄漏
const MAX_MESSAGES = 200
// Task 146: 剧场历史上下文保留条数（传递给 ContextWeaver 的历史消息条数,即 10 轮对话）
const THEATER_HISTORY_CONTEXT_LIMIT = 20
// Task 146: 插入到编辑器的最近 assistant 消息条数
const RECENT_ASSISTANT_INSERT_COUNT = 5

export interface TheaterMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  speaker?: string
  speakerId?: string
  charClass?: string
  tokens?: number
  insertable?: boolean
  inserted?: boolean
  timestamp: number
}

/**
 * ChatHistoryRow: chat_messages 表的 DB 行类型（字段名与 DB 列名一致，使用 snake_case）
 * 兼容旧版 camelCase 字段（部分代码可能传入 speakerId/charClass 等 camelCase 键）
 * 对应 electron-main/db/migrations/001_init.sql 中的 chat_messages 表
 */
interface ChatHistoryRow {
  id?: string
  chapter_id?: string
  type?: string
  role?: string
  speaker?: string
  speaker_id?: string
  speakerId?: string
  text?: string
  content?: string
  timestamp?: number
  insertable?: number | boolean
  inserted?: number | boolean
  char_class?: string
  charClass?: string
  tokens?: number
}

// 解析推演响应 — 按"角色名："前缀拆分气泡
function parseTheaterResponse(text: string): TheaterMessage[] {
  const lines = text.split('\n').filter(l => l.trim())
  const result: TheaterMessage[] = []
  let currentSpeaker = ''
  let currentContent = ''

  for (const line of lines) {
    // Task 88: 同时匹配全角（：）和半角（:）冒号，LLM 可能返回任一形式
    const match = line.match(/^(.+?)[：:](.+)$/)
    if (match) {
      // 保存之前的消息
      if (currentSpeaker && currentContent) {
        result.push({
          id: `msg-${Date.now()}-${result.length}`,
          role: 'assistant',
          speaker: currentSpeaker,
          content: currentContent,
          timestamp: Date.now(),
        })
      }
      currentSpeaker = match[1].trim()
      currentContent = match[2].trim()
    } else if (currentSpeaker) {
      currentContent += '\n' + line
    }
  }

  // 保存最后一条
  if (currentSpeaker && currentContent) {
    result.push({
      id: `msg-${Date.now()}-${result.length}`,
      role: 'assistant',
      speaker: currentSpeaker,
      content: currentContent,
      timestamp: Date.now(),
    })
  }

  // 如果没有解析出任何消息,作为单条 assistant 消息
  if (result.length === 0 && text.trim()) {
    result.push({
      id: `msg-${Date.now()}`,
      role: 'assistant',
      content: text,
      timestamp: Date.now(),
    })
  }

  return result
}

// 剧场推演控制项（与创作模块 ControlPanel 相似但精简，专注对话推演场景）
export interface TheaterControls {
  // 推演响应长度 0-10，默认5（控制每次推演的字数规模）
  responseLength: number
  // 情绪强度 0-10，默认5（控制角色情绪外露程度）
  emotionalIntensity: number
  // 对话密度 0-10，默认7（对话 vs 动作描写比例，剧场偏对话）
  dialogueDensity: number
  // 旁白比例 0-10，默认3（旁白描述占比，剧场偏少）
  narrationRatio: number
  // 推演风格，默认"自动"
  narrativeStyle: string
  // 续写上下文（可选，补充章节前情）
  contextHint: string
  // 角色行为提示（key=角色ID，value=提示文本）
  characterHints: Record<string, string>
}

const DEFAULT_THEATER_CONTROLS: TheaterControls = {
  responseLength: 5,
  emotionalIntensity: 5,
  dialogueDensity: 7,
  narrationRatio: 3,
  narrativeStyle: '自动',
  contextHint: '',
  characterHints: {},
}

// 推演风格选项
export const THEATER_STYLE_OPTIONS = [
  { label: '自动', value: '自动' },
  { label: '戏剧冲突', value: '戏剧冲突' },
  { label: '日常舒缓', value: '日常舒缓' },
  { label: '悬疑紧张', value: '悬疑紧张' },
  { label: '幽默轻松', value: '幽默轻松' },
  { label: '史诗厚重', value: '史诗厚重' },
]

// 滑块档位文字描述（从 SLIDER_TIERS 获取档位 label）
const SLIDER_TIERS_MAP = SLIDER_TIERS as Record<string, Array<{ label: string }>>
export const THEATER_SLIDER_HINTS: Record<string, (v: number) => string> = {
  responseLength: (v) => SLIDER_TIERS_MAP['responseLength']?.[getTierIndex(v) - 1]?.label || '',
  emotionalIntensity: (v) => SLIDER_TIERS_MAP['emotionalIntensity']?.[getTierIndex(v) - 1]?.label || '',
  dialogueDensity: (v) => SLIDER_TIERS_MAP['dialogueDensity']?.[getTierIndex(v) - 1]?.label || '',
  narrationRatio: (v) => SLIDER_TIERS_MAP['narrationRatio']?.[getTierIndex(v) - 1]?.label || '',
}

export const useTheaterStore = defineStore('theater', () => {
  const messages = ref<TheaterMessage[]>([])
  const mode = ref<'ask' | 'god'>('ask')
  const activeCharacters = ref<string[]>([])  // character IDs
  const sceneContext = ref({
    chapter: '第一章',
    location: '',
    presentCharacters: [] as string[],
    recentEvents: [] as string[],
  })
  // 剧场推演控制项（新增，与创作模块风格一致）
  const theaterControls = ref<TheaterControls>({ ...DEFAULT_THEATER_CONTROLS, characterHints: {} })
  const isGenerating = ref(false)
  // E6: 询问模式目标角色 ID(空表示未选择)
  const targetCharacterId = ref<string>('')

  // Task 90: 分页加载状态
  // HISTORY_PAGE_SIZE 初始加载与每次"加载更多"的条数
  // historyOffset 已加载的总条数;historyAllLoaded 全部历史是否加载完毕(避免重复请求)
  const HISTORY_PAGE_SIZE = 50
  const historyOffset = ref(0)
  const historyAllLoaded = ref(false)
  const historyLoading = ref(false)

  // 发送消息
  // contextText: 续写上下文（可选，由剧场左列开关开启后提供）
  async function sendMessage(text: string, characters: CharacterCard[], contextText?: string) {
    if (isGenerating.value || !text.trim()) return

    // 历史消息自动截断:超过 MAX_MESSAGES 条时保留最新 MAX_MESSAGES 条
    const truncateMessages = () => {
      if (messages.value.length > MAX_MESSAGES) {
        messages.value = messages.value.slice(-MAX_MESSAGES)
      }
    }

    // 零角色防御:剧场模式需要至少一个角色才能推演
    if (!characters || characters.length === 0) {
      messages.value.push({
        id: `msg-err-${Date.now()}`,
        role: 'system',
        content: '请先选择在场角色后再发送消息。',
        timestamp: Date.now(),
      })
      truncateMessages()
      return
    }

    // 先 slice 历史快照（避免后续 push 影响已发送的历史，导致用户消息双重发送）
    // Task 145: 添加类型注解,明确 historySnapshot 为 TheaterMessage[]
    const historySnapshot: TheaterMessage[] = messages.value.slice()

    // 添加用户消息
    messages.value.push({
      id: `msg-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    })
    truncateMessages()

    isGenerating.value = true
    // Task 8: 捕获当前 token,用于在项目切换后丢弃过期推演回调结果
    const myToken = sendMessageGuard.acquire()
    try {
      let userInput = text
      // 推演模式(god)Prompt 追加格式要求
      if (mode.value === 'god') {
        userInput += '\n\n请以"角色名：对话内容"的格式返回推演结果，以角色对话为主。如需旁白，用"旁白："开头，仅用1-2句简述环境或动作，不要写大段叙述。每次回复控制在3-6个发言以内。'
      }

      // 从 writingStore 获取 projectId 和 chapterId
      const writingStore = useWritingStore()
      const chapterId = writingStore.currentChapterId || ''
      const projectId = writingStore.currentProjectId || ''
      if (!projectId) {
        messages.value.push({
          id: `msg-err-${Date.now()}`,
          role: 'system',
          content: '请先打开一个项目再进行推演',
          timestamp: Date.now(),
        })
        truncateMessages()
        return false
      }

      // 从 settingsStore 获取 aiLevel(L1/L3 字符串强度,'off' 必须保留以真正关闭去 AI 味扰动)
      // A-10: 前端只传 aiLevel 字符串,后端统一转换为 L2 数值
      const settingsStore = useSettingsStore()
      const aiLevel: 'off' | 'light' | 'medium' | 'heavy' = settingsStore.humanityLevel

      // 从当前场景构建占位符映射(如 {{char:XX}})
      const placeholders: Record<string, string> = {}
      for (const char of characters) {
        if (char?.name) {
          placeholders[`char:${char.id}`] = char.name
        }
      }

      // D6 修复:从 style store 动态加载当前激活风格卡,构造 styleRole 注入到编织器
      // 参考 writing.ts continueWriting 的 styleRole 构造方式;currentStyle 为 null 时保持 null
      let styleRole: any = null
      try {
        const { useStyleStore } = await import('@/stores/style')
        const styleStore = useStyleStore()
        styleRole = toStyleRole(styleStore.currentStyle, projectId) ?? null
      } catch (e) {
        reportError('TheaterStore', '加载风格卡', e, false)
      }

      // 世界书：当前项目下全部条目传递给后端，由 ContextWeaver 统一关键词匹配 + P0 强制注入
      let worldbookEntries: WorldbookEntry[] = []
      try {
        const { useWorldbookStore } = await import('@/stores/worldbook')
        const worldbookStore = useWorldbookStore()
        await worldbookStore.loadEntries(projectId)
        worldbookEntries = (worldbookStore.entries || [])
          .map((e: WorldbookEntry) => JSON.parse(JSON.stringify(e)))
      } catch (e) {
        reportError('TheaterStore', '加载世界书条目', e, false)
      }

      // 加载 P2 关系网络（三级架构升级，与 writing.ts/creation.ts 一致）
      // 漏传会导致剧场推演时角色关系动态不被注入，互动不符合设定
      let worldbookRelations: WorldbookRelation[] = []
      try {
        const result = await window.silly.worldbook.relationList(projectId)
        worldbookRelations = Array.isArray(result) ? result : []
      } catch (e) {
        reportError('TheaterStore', '加载关系网络', e, false)
      }

      // 从 creationStore 获取 controlItems（与创作页面数据互通）
      // Task 56: 移除 tempCreationInstructions 幽灵数据流,前端不应传递该字段给 IPC
      // ContextWeaver 已在主进程侧隔离该字段,前端不再构建和传递
      const { useCreationStore } = await import('@/stores/creation')
      const creationStore = useCreationStore()
      const items = creationStore.controlItems

      // 调用 theater:send IPC,由主进程统一处理上下文编织 + LLM 调用
      // Bug 修复:Vue reactive proxy 无法跨 IPC 序列化,深拷贝整个参数对象
      const sendParams = {
        userInput,
        // 修复:保留 speaker 字段,主进程需要据此区分旁白/角色发言
        messages: historySnapshot.slice(-THEATER_HISTORY_CONTEXT_LIMIT).map(m => ({ role: m.role, content: m.content, speaker: m.speaker })),
        worldbookEntries: JSON.parse(JSON.stringify(worldbookEntries)),
        worldbookRelations: JSON.parse(JSON.stringify(worldbookRelations)),
        activeCharacters: mode.value === 'god' ? characters : characters.filter(c => c.id === targetCharacterId.value),
        sceneContext: sceneContext.value ? JSON.parse(JSON.stringify(sceneContext.value)) : null,
        // 剧场推演控制项,由 ContextWeaver 注入到系统提示
        theaterControls: JSON.parse(JSON.stringify(theaterControls.value)),
        // Task 56: tempCreationInstructions 已移除,不再向前端传递幽灵字段
        freeCreationInstruction: items.freeCreationInstruction.trim() || undefined,
        forbiddenElements: items.forbiddenElements.length > 0 ? [...items.forbiddenElements] : undefined,
        forcedWorldbookEntryIds: items.forcedWorldbookEntryIds.length > 0 ? [...items.forcedWorldbookEntryIds] : undefined,
        // 仿写文段（如果用户填了，作为参考文本注入）
        rewriteSourceText: creationStore.rewriteSourceText?.trim() || undefined,
        // 续写上下文（由剧场左列开关开启后提供）
        contextText: contextText?.trim() || undefined,
        styleRole,
        aiLevel,
        mode: mode.value,
        projectId,
        chapterId,
        placeholders,
      }
      const result = await window.silly.theater.send(JSON.parse(JSON.stringify(sendParams)))

      // Task 8: 项目已切换时静默丢弃过期推演结果,不写入新项目的消息列表
      if (!sendMessageGuard.isValid(myToken)) return

      if (result.success && result.response) {
        // 解析推演响应为气泡
        const parsed = parseTheaterResponse(result.response)
        messages.value.push(...parsed)
        truncateMessages()
      } else {
        const errMsg = result.error || '生成失败'
        reportError('TheaterStore', '生成', new Error(errMsg), false)
        messages.value.push({
          id: `msg-err-${Date.now()}`,
          role: 'system',
          content: `生成失败: ${errMsg}`,
          timestamp: Date.now(),
        })
        truncateMessages()
      }
    } catch (e) {
      // Task 8: 项目已切换时静默丢弃过期异常
      if (!sendMessageGuard.isValid(myToken)) return false
      reportError('TheaterStore', '发送消息', e)
      messages.value.push({
        id: `msg-err-${Date.now()}`,
        role: 'system',
        content: `发送消息异常: ${e instanceof Error ? e.message : String(e)}`,
        timestamp: Date.now(),
      })
      truncateMessages()
    } finally {
      // Task 8: 仅当当前 token 仍为本次请求时重置 isGenerating
      if (sendMessageGuard.isValid(myToken)) {
        isGenerating.value = false
      }
    }
    return true
  }

  // E13: 消息转 Markdown(旁白无前缀,作为纯段落)
  function toMarkdown(m: TheaterMessage): string {
    if (!m.speaker || m.speaker === '旁白') return m.content
    return `**${m.speaker}**：${m.content}`
  }

  // 插入消息到编辑器(转 Markdown)
  // B3 修复: insertFn 可选,未提供时默认追加到 writingStore.editorContent
  function insertToEditor(insertFn?: (text: string) => void) {
    const recentMessages = messages.value.filter(m => m.role === 'assistant').slice(-RECENT_ASSISTANT_INSERT_COUNT)
    const markdown = recentMessages.map(m => toMarkdown(m)).join('\n\n')
    if (insertFn) {
      insertFn(markdown)
    } else {
      // 默认行为:追加到写作编辑器
      const writingStore = useWritingStore()
      writingStore.setEditorContent(writingStore.editorContent + '\n\n' + markdown)
    }
  }

  // 保存消息为角色对话示例
  async function saveAsDialogueExample(msg: TheaterMessage, characterId: string) {
    try {
      const result = await window.silly.theater.saveDialogueExample({
        characterId,
        speaker: msg.speaker || '',
        text: msg.content,
      })
      if (!result.success) {
        throw new Error(result.error || '保存对话示例失败')
      }
    } catch (e) {
      reportError('TheaterStore', '保存对话示例', e)
      throw e
    }
  }

  // 加载历史消息
  async function loadHistory(projectId?: string) {
    // P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果
    const reqId = loadRequestGuard.acquire()
    let pid = projectId
    if (!pid) {
      // O-17: 静态 import projectContext,替代动态 import writing store
      const projectCtx = useProjectContextStore()
      // P0-04: 此分支位于 await 之后,丢弃过期请求避免旧失败覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      pid = projectCtx.currentProjectId
    }
    if (!pid) {
      // P0-04: 此分支位于 await 之后,丢弃过期请求避免旧失败覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      messages.value = []
      // Task 90: 重置分页状态
      historyOffset.value = 0
      historyAllLoaded.value = false
      return
    }
    try {
      historyLoading.value = true
      // Task 90: 初始加载 HISTORY_PAGE_SIZE 条最新历史
      const history = await window.silly.db.chatHistory.list(pid, HISTORY_PAGE_SIZE)
      // P0-04: 丢弃过期结果,避免项目切换竞态导致旧数据覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      messages.value = (history || []).map((m: ChatHistoryRow) => ({
        id: m.id || `msg-${m.timestamp}`,
        // DB type 字段可能为 'author'/'character'/'god' 等值,运行时已兼容,此处断言为 TheaterMessage 的联合类型
        role: (m.role || m.type || 'user') as TheaterMessage['role'],
        content: m.content || m.text || '',
        speaker: m.speaker,
        speakerId: m.speaker_id || m.speakerId,
        charClass: m.char_class || m.charClass,
        tokens: m.tokens,
        insertable: m.insertable === 1 || m.insertable === true,
        inserted: m.inserted === 1 || m.inserted === true,
        timestamp: m.timestamp ?? 0,
      }))
      // Task 90: 更新分页状态;返回条数 < PAGE_SIZE 表示已加载全部历史
      historyOffset.value = messages.value.length
      historyAllLoaded.value = messages.value.length < HISTORY_PAGE_SIZE
    } catch (e) {
      // P0-04: catch 块首行检查 reqId,避免过期失败覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      reportError('TheaterStore', '加载推演历史', e)
      messages.value = []
      historyOffset.value = 0
      historyAllLoaded.value = false
    } finally {
      historyLoading.value = false
    }
  }

  // Task 90: 加载更早的历史消息(滚动到顶部时调用)
  // 在 messages 数组前部插入更早的消息,保持时间正序
  async function loadMoreHistory(): Promise<boolean> {
    // 已加载全部或正在加载时直接返回,避免重复请求
    if (historyAllLoaded.value || historyLoading.value) return false
    const projectCtx = useProjectContextStore()
    const pid = projectCtx.currentProjectId
    if (!pid) return false
    try {
      historyLoading.value = true
      // 加载 offset 之后的下一页(若返回 < PAGE_SIZE 表示已到最早历史)
      const history = await window.silly.db.chatHistory.list(pid, HISTORY_PAGE_SIZE, historyOffset.value)
      const olderMessages = (history || []).map((m: ChatHistoryRow) => ({
        id: m.id || `msg-${m.timestamp}`,
        role: (m.role || m.type || 'user') as TheaterMessage['role'],
        content: m.content || m.text || '',
        speaker: m.speaker,
        speakerId: m.speaker_id || m.speakerId,
        charClass: m.char_class || m.charClass,
        tokens: m.tokens,
        insertable: m.insertable === 1 || m.insertable === true,
        inserted: m.inserted === 1 || m.inserted === true,
        timestamp: m.timestamp ?? 0,
      }))
      if (olderMessages.length === 0) {
        historyAllLoaded.value = true
        return false
      }
      // 在前部插入更早的消息
      messages.value = [...olderMessages, ...messages.value]
      historyOffset.value += olderMessages.length
      // 返回条数不足一页,说明已到最早历史
      if (olderMessages.length < HISTORY_PAGE_SIZE) {
        historyAllLoaded.value = true
      }
      return true
    } catch (e) {
      reportError('TheaterStore', '加载更多历史', e, false)
      return false
    } finally {
      historyLoading.value = false
    }
  }

  // E3: 加载已保存的场景状态(从 chapters.tags 的 __scene__: 标记回填 sceneContext)
  async function loadScene(chapterId: string) {
    if (!chapterId) return
    // 捕获当前 token,用于在快速切换场景时丢弃过期加载结果
    const myToken = loadSceneGuard.acquire()
    // 切换场景时 abort 进行中的 sendMessage 请求,避免旧章节推演结果写入新章节
    sendMessageGuard.acquire()
    try {
      const res = await window.silly.chapter.load(chapterId)
      // 快速切换场景时丢弃过期结果,避免旧场景覆盖新状态
      if (!loadSceneGuard.isValid(myToken)) return
      if (!res?.success || !res?.data) return
      // 解析 tags 数组,查找场景标记
      let tags: string[] = []
      try { tags = JSON.parse(res.data.tags || '[]'); if (!Array.isArray(tags)) tags = [] } catch { tags = [] }
      const sceneTag = tags.find((t: string) => typeof t === 'string' && t.startsWith('__scene__:'))
      if (!sceneTag) return
      const scene = JSON.parse(sceneTag.slice('__scene__:'.length))
      // 回填场景字段(缺失字段保留默认值)
      sceneContext.value = {
        chapter: scene.chapter ?? sceneContext.value.chapter,
        location: scene.location ?? '',
        presentCharacters: Array.isArray(scene.presentCharacters) ? scene.presentCharacters : [],
        recentEvents: Array.isArray(scene.recentEvents) ? scene.recentEvents : [],
      }
    } catch (e) {
      // 快速切换场景时丢弃过期异常
      if (!loadSceneGuard.isValid(myToken)) return
      reportError('TheaterStore', '加载场景', e, false)
    }
  }

  // 清空消息
  async function clearMessages(projectId?: string) {
    let pid = projectId
    if (!pid) {
      // O-17: 静态 import projectContext,替代动态 import writing store
      const projectCtx = useProjectContextStore()
      pid = projectCtx.currentProjectId
    }
    if (!pid) return
    try {
      const result = await window.silly.theater.clearHistory(pid)
      // DYN-0030: 检查 result.success,失败时弹出错误提示(原 reportError(false) 无用户反馈)
      if (!result.success) {
        message.error('清空历史失败，请重试')
        return
      }
      messages.value = []
    } catch (e) {
      reportError('TheaterStore', '清空消息', e, false)
      message.error('清空历史失败，请重试')
    }
  }

  /** 项目切换时刷新剧场状态：清空消息 + 加载该项目历史 */
  async function refreshForProject(projectId: string) {
    if (!projectId) {
      reportError('TheaterStore', '刷新项目', new Error('缺失 projectId'), false)
      return
    }
    // Task 8: 自增 token,使在途 sendMessage 回调检测到过期后静默丢弃
    sendMessageGuard.acquire()
    // 重置生成状态,UI 立即反映"已取消"
    isGenerating.value = false
    // 清空当前消息列表
    messages.value = []
    // 重置角色选择状态（避免残留旧项目的角色）
    activeCharacters.value = []
    targetCharacterId.value = ''
    // 重置场景上下文，避免旧项目场景残留
    sceneContext.value = {
      chapter: '第一章',
      location: '',
      presentCharacters: [],
      recentEvents: [],
    }
    // 重置推演控制项，避免旧项目设置残留
    theaterControls.value = { ...DEFAULT_THEATER_CONTROLS, characterHints: {} }
    // Task 90: 重置分页状态
    historyOffset.value = 0
    historyAllLoaded.value = false
    // 加载该项目的剧场历史
    await loadHistory(projectId)
  }

  // 重置推演控制项为默认值
  function resetTheaterControls() {
    theaterControls.value = { ...DEFAULT_THEATER_CONTROLS, characterHints: {} }
  }

  // 设置角色行为提示
  function setCharHint(charId: string, hint: string) {
    if (!hint.trim()) {
      const { [charId]: _removed, ...rest } = theaterControls.value.characterHints
      theaterControls.value.characterHints = rest
    } else {
      theaterControls.value.characterHints = { ...theaterControls.value.characterHints, [charId]: hint }
    }
  }

  // 获取角色行为提示
  function getCharHint(charId: string): string {
    return theaterControls.value.characterHints[charId] || ''
  }

  // 切换模式
  function setMode(newMode: 'ask' | 'god') {
    mode.value = newMode
  }

  // 插入单条消息到正文章节（走 writing store，封装 state 操作）
  async function insertToChapter(messageId: string) {
    const msg = messages.value.find(m => m.id === messageId)
    if (!msg) {
      console.warn('[TheaterStore] 未找到消息:', messageId)
      return
    }
    const writingStore = useWritingStore()
    const markdown = toMarkdown(msg)
    writingStore.setEditorContent(writingStore.editorContent + '\n\n' + markdown)
    // 持久化由 EditorSurface 的 scheduleAutoSave 统一处理，避免双重写入
  }

  // 添加在场角色（封装 sceneContext.presentCharacters 操作，避免重复）
  function addCharacter(charId: string) {
    if (!sceneContext.value.presentCharacters.includes(charId)) {
      sceneContext.value.presentCharacters.push(charId)
    }
  }

  // SYNC-0001: 删除角色后清理剧场 activeCharacters 残留引用,避免幽灵角色
  // activeCharacters 为 character ID 数组,直接按 id 过滤即可
  function removeCharacterFromActive(characterId: string) {
    activeCharacters.value = activeCharacters.value.filter(id => id !== characterId)
  }

  // SYNC-0002: 切换角色在场状态（封装 activeCharacters + sceneContext.presentCharacters 双向同步）
  // 避免组件直接操作 store state 数组（splice/push），统一通过 action 修改
  function toggleActiveCharacter(charId: string) {
    const idx = activeCharacters.value.indexOf(charId)
    if (idx >= 0) {
      activeCharacters.value.splice(idx, 1)
      const pIdx = sceneContext.value.presentCharacters.indexOf(charId)
      if (pIdx >= 0) sceneContext.value.presentCharacters.splice(pIdx, 1)
    } else {
      activeCharacters.value.push(charId)
      if (!sceneContext.value.presentCharacters.includes(charId)) {
        sceneContext.value.presentCharacters.push(charId)
      }
    }
  }

  // E3: 场景状态自动保存(debounce 300ms,持久化到 chapters.tags)
  let sceneSaveTimer: ReturnType<typeof setTimeout> | null = null
  watch(sceneContext, () => {
    // 自增 token,使在途保存回调检测到过期后静默丢弃
    sceneWatchGuard.acquire()
    if (sceneSaveTimer) clearTimeout(sceneSaveTimer)
    sceneSaveTimer = setTimeout(async () => {
      // 捕获当前 token,用于在场景快速切换时丢弃过期保存回调
      const myToken = sceneWatchGuard.acquire()
      const writingStore = useWritingStore()
      const chapterId = writingStore.currentChapterId
      if (!chapterId) return
      try {
        await window.silly.theater.updateScene(chapterId, JSON.parse(JSON.stringify(sceneContext.value)))
        // 场景已切换时静默丢弃过期保存结果
        if (!sceneWatchGuard.isValid(myToken)) return
      } catch (e) {
        // 场景已切换时静默丢弃过期异常
        if (!sceneWatchGuard.isValid(myToken)) return
        reportError('TheaterStore', '场景自动保存', e, false)
      }
    }, 300)
  }, { deep: true })

  // Task 60: store 作用域销毁时清理 sceneSaveTimer,防止定时器泄漏
  onScopeDispose(() => {
    if (sceneSaveTimer) {
      clearTimeout(sceneSaveTimer)
      sceneSaveTimer = null
    }
  })

  return {
    messages, mode, activeCharacters, sceneContext, theaterControls, isGenerating, targetCharacterId,
    // Task 90: 暴露分页加载状态与加载更多方法
    historyLoading, historyAllLoaded,
    sendMessage, insertToEditor, saveAsDialogueExample, loadHistory, loadMoreHistory, loadScene, clearMessages, setMode,
    insertToChapter, addCharacter, removeCharacterFromActive, toggleActiveCharacter,
    refreshForProject,
    resetTheaterControls, setCharHint, getCharHint,
  }
})
