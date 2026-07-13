import { defineStore } from 'pinia'
import { ref, computed, onScopeDispose } from 'vue'
import { createDiscreteApi } from 'naive-ui'
import { useSettingsStore } from '@/stores/settings'
// OMNI-H0017: 静态导入 creationStore 用于 abortInFlightRequests 中 acquire generationGuard
// 注意:存在循环依赖(creation.ts 已导入 writing.ts),但 ES 模块 live binding 机制下函数体内调用安全
import { useCreationStore } from '@/stores/creation'
// O-17: projectContext store 托管 currentProjectId / currentChapterId,消除子 store 动态 import
import { useProjectContextStore } from '@/stores/projectContext'
import type { StyleCard } from '@/stores/style'
// Task 136: 从 electron-main/types 导入 ChapterRow 和 ProjectInfo,消除重复定义
import type { ChapterRow, ProjectInfo } from '../../electron-main/types'
// Task 5: 编排引擎请求类型
import type { OrchestrationRequest } from '../../electron-main/agents/types'
// O-10: 竞态保护工具
import { createRaceGuard } from '@/utils/raceGuard'
// O-11: 响应式对象深拷贝工具
import { toPlain } from '@/utils/reactive'
// O-12: 统一错误报告工具
import { reportError } from '@/utils/errorReport'

// NaiveUI 离散消息 API（store 中向用户提示错误/确认对话框）
const { message, dialog } = createDiscreteApi(['message', 'dialog'])

// P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果(竞态保护)
const loadRequestGuard = createRaceGuard()

// Task 8: 仿写请求版本号,用于丢弃项目切换时的过期仿写结果
const polishGuard = createRaceGuard()
// 智能排版请求版本号，用于丢弃项目切换时的过期排版结果
const formatGuard = createRaceGuard()
// 分支生成请求版本号，用于丢弃项目切换时的过期分支结果
const generateBranchesGuard = createRaceGuard()
// Task 9: 续写请求版本号，用于丢弃项目切换时的过期续写结果
const continueGuard = createRaceGuard()
// loadProject 竞态保护:快速连续切换项目时丢弃过期 loadProject 回调
const loadProjectGuard = createRaceGuard()

// Task 146: 光标上下文最大字符数（分支生成时截取光标前内容的尾部字符数）
const CURSOR_CONTEXT_MAX_CHARS = 2000

interface Chapter {
  id: string
  title: string
  content: string
  wordCount: number
}

// Task 136: ChapterRow 和 ProjectInfo 已从 electron-main/types 导入,此处不再重复定义
// ChapterRow: chapters 表的 DB 行类型（snake_case），对应 electron-main/types/common.ts
// ProjectInfo: 项目信息（camelCase），对应 electron-main/types/common.ts

/**
 * 基于公共前后缀估算两段文本的编辑幅度（字符数）
 * 用于 getPendingChangesInfo：等长替换（如 "abc"→"xyz"）也能正确反映变更量
 */
function computeEditSize(a: string, b: string): number {
  if (a === b) return 0
  let prefix = 0
  const maxPrefix = Math.min(a.length, b.length)
  while (prefix < maxPrefix && a[prefix] === b[prefix]) prefix++
  let suffix = 0
  const maxSuffix = Math.min(a.length - prefix, b.length - prefix)
  while (suffix < maxSuffix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++
  return (a.length - prefix - suffix) + (b.length - prefix - suffix)
}

// ============================================================
// Task 9: 崩溃恢复快照机制
// ============================================================
// 崩溃恢复快照：每 5 秒将 editorContent 写入 localStorage（独立于 3s 防抖 DB 自动保存）
// 用于应用崩溃或异常关闭后恢复未保存的编辑内容
let crashRecoveryTimer: ReturnType<typeof setInterval> | null = null

/**
 * 启动崩溃恢复快照定时器
 * 每 5 秒将当前编辑器内容和章节 ID 写入 localStorage
 * @param getEditorContent 获取当前编辑器内容的函数
 * @param getChapterId 获取当前章节 ID 的函数
 * @param getCurrentProjectId 获取当前项目 ID 的函数（Task 144: 快照包含 projectId 用于恢复时校验项目归属）
 */
export function startCrashRecoverySnapshot(
  getEditorContent: () => string,
  getChapterId: () => string | null,
  getCurrentProjectId: () => string | null,
): void {
  if (crashRecoveryTimer) clearInterval(crashRecoveryTimer)
  crashRecoveryTimer = setInterval(() => {
    try {
      const content = getEditorContent()
      const chapterId = getChapterId()
      const currentProjectId = getCurrentProjectId()
      if (content && chapterId) {
        localStorage.setItem('crashRecovery:snapshot', JSON.stringify({
          content,
          chapterId,
          currentProjectId,
          timestamp: Date.now(),
        }))
      }
    } catch {
      // localStorage 满或禁用时静默处理
    }
  }, 5000)
}

/** 停止崩溃恢复快照定时器 */
export function stopCrashRecoverySnapshot(): void {
  if (crashRecoveryTimer) {
    clearInterval(crashRecoveryTimer)
    crashRecoveryTimer = null
  }
}

/** 清除崩溃恢复快照（用户主动放弃或成功恢复后调用） */
export function clearCrashRecoverySnapshot(): void {
  localStorage.removeItem('crashRecovery:snapshot')
}

/**
 * 读取崩溃恢复快照
 * @returns 快照对象（含 currentProjectId），无快照或解析失败时返回 null
 */
// Task 144: 返回类型添加 currentProjectId 字段
export function getCrashRecoverySnapshot(): { content: string; chapterId: string; currentProjectId?: string | null; timestamp: number } | null {
  try {
    const raw = localStorage.getItem('crashRecovery:snapshot')
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export const useWritingStore = defineStore('writing', () => {
  const editorContent = ref('# 新章节\n\n开始写作...')
  const activeChapter = ref('新章节')
  const isGenerating = ref(false)
  const generationProgress = ref(0)
  const generationTotal = ref(0)
  const isDirty = ref(false)
  const branches = ref<Array<{ id: string; title: string; content: string }>>([])
  // P1 修复: humanityLevel 从 settings store 同步读取，避免设置页修改后 writing store 仍用旧值
  const settingsStore = useSettingsStore()
  // O-17: projectContext store 托管 currentProjectId / currentChapterId,本 store 通过 computed 委托读取
  // 子 store(character/theater/style/worldbook)直接静态 import projectContext,不再动态 import writing
  const projectCtx = useProjectContextStore()
  const humanityLevel = computed<'off' | 'light' | 'medium' | 'heavy'>(() => settingsStore.humanityLevel || 'light')
  const currentTaskId = ref<string | null>(null)
  // 当前章节 ID（用于自动保存定位数据库章节记录，无值时跳过自动保存）
  // O-17: 委托给 projectContext store,写入通过 projectCtx.setCurrentChapter
  const currentChapterId = computed(() => projectCtx.currentChapterId)
  // 当前项目 ID（用于 ContextWeaver 构建上下文，默认 'default-project' 由主进程确保存在）
  // O-17: 委托给 projectContext store,写入通过 projectCtx.setCurrentProject
  const currentProjectId = computed(() => projectCtx.currentProjectId)
  // 项目列表（从数据库加载）
  const projects = ref<ProjectInfo[]>([])
  // 标签栏显示的项目 ID 列表
  const openProjectIds = ref<string[]>([])
  // Task 4: 大纲点击跳转的待跳转标题（由 EditorSurface 监听并消费）
  const pendingJumpHeading = ref<string | null>(null)

  // 当前项目下的章节列表（从数据库加载）
  const chapters = ref<Chapter[]>([])
  // 已打开的标签页 ID 列表
  const openChapterIds = ref<string[]>([])

  // ===== C12/C13: 仿写对比面板状态 =====
  // 仿写对比面板是否可见
  const polishCompareVisible = ref(false)
  // 原文（用户选中的待润色文本）
  const polishOriginal = ref('')
  // 仿写结果（AI 返回的润色后文本）
  const polishResult = ref('')
  // 原文在 editorContent 中的字符范围（用于"替换原文"功能），null 表示无有效选区
  const polishRange = ref<{ start: number; end: number } | null>(null)

  // P1-08: 续写内容被截断时的警告文本（null 表示无警告），由 onTruncated 监听器写入
  // DYN-0002 修复：10 秒后自动清空，组件可读取并展示为黄色横幅
  const truncatedWarning = ref<string | null>(null)
  // DYN-0002: truncatedWarning 自动清空定时器，防止黄色横幅永久驻留
  let truncatedWarningTimer: ReturnType<typeof setTimeout> | null = null

  // ===== Task 1.1: 智能排版助手 =====
  // 是否正在排版
  const formatting = ref(false)
  // 撤销支持：排版前的内容
  const previousContent = ref<string | null>(null)

  // ===== Task 2.1: 项目移植包 =====
  // 导入成功横幅文本（null 表示不显示）
  const importBanner = ref<string | null>(null)

  // ===== Task 3.1: 守护式关闭确认 =====
  // 上次保存时的编辑器内容（用于计算未保存差异）
  const lastSavedContent = ref<string>('')
  // 未保存变更信息（字符差异数、是否有变更、是否为少量变更）
  const getPendingChangesInfo = computed(() => {
    const current = editorContent.value
    const saved = lastSavedContent.value
    // 计算差异字符数（基于公共前后缀的编辑幅度，等长替换也能正确反映变更量）
    const diff = computeEditSize(current, saved)
    return {
      charCount: diff,
      hasChanges: current !== saved,
      isMinor: diff <= 50,
    }
  })

  // 字数统计
  const wordCount = computed(() => {
    const text = editorContent.value.replace(/[#*\-\n\r\s]/g, '')
    return text.length
  })

  // 设置编辑器内容(标记为脏)
  function setEditorContent(content: string) {
    editorContent.value = content
    isDirty.value = true
  }

  // 标记已保存
  function markSaved() {
    isDirty.value = false
  }

  // H0006 修复: 统一清除脏标记入口,同时同步 lastSavedContent
  // 用于加载章节/创建章节/切换项目等"内容已就绪,无需标记为修改"的场景
  function clearDirty() {
    isDirty.value = false
    lastSavedContent.value = editorContent.value
  }

  // ===== 防抖自动保存（3 秒）=====
  // 自动保存定时器句柄，null 表示无待执行的保存
  let autoSaveTimer: ReturnType<typeof setTimeout> | null = null
  // 自动保存防抖延迟（毫秒）
  const AUTO_SAVE_DEBOUNCE_MS = 3_000
  // DYN-0038/RACE-0001 修复：串行化保存锁，防止并发 autoSave 用旧内容覆盖新内容
  let savePromise: Promise<void> | null = null
  const isSaving = ref(false)

  /**
   * 触发防抖自动保存
   * 由 EditorSurface 在 editorContent 变化时调用，
   * 3 秒后若内容仍有变更则落盘到 DB；期间再次调用会重置计时器
   */
  function scheduleAutoSave() {
    if (autoSaveTimer) clearTimeout(autoSaveTimer)
    autoSaveTimer = setTimeout(() => {
      autoSaveTimer = null
      void autoSave()
    }, AUTO_SAVE_DEBOUNCE_MS)
  }

  // Task 58: store 作用域销毁时清理 autoSaveTimer,防止定时器泄漏
  // DYN-0002: 同时清理 truncatedWarningTimer,防止定时器泄漏
  onScopeDispose(() => {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer)
      autoSaveTimer = null
    }
    if (truncatedWarningTimer) {
      clearTimeout(truncatedWarningTimer)
      truncatedWarningTimer = null
    }
  })

  /**
   * 立即执行自动保存（跳过防抖）
   * 将当前 editorContent 写入 db.chapters 表（仅当 currentChapterId 存在）
   * 无 currentChapterId 时静默跳过，不阻塞用户写作
   * Task D2.4: 自动保存仍走 db:chapter:save（旧 IPC），保持向后兼容
   * DYN-0038/RACE-0001 修复：通过 savePromise 串行化，避免并发保存竞态
   */
  async function autoSave(): Promise<boolean> {
    // 无章节 ID 时静默跳过，但仍等待在途保存完成，确保调用方获得一致性保证
    if (savePromise) {
      await savePromise
    }
    if (!currentChapterId.value) return false
    isSaving.value = true
    savePromise = doSave()
    try {
      await savePromise
      return true
    } catch (e) {
      reportError('WritingStore', 'autoSave', e)
      return false
    } finally {
      isSaving.value = false
      savePromise = null
    }
  }

  /**
   * 实际执行保存的逻辑（由 autoSave 串行化调用）
   * DYN-0037 修复：使用捕获的 content 而非 await 后重新读取 editorContent.value，
   * 避免 switchChapter 期间 await 完成时读到新章节内容污染 lastSavedContent
   */
  async function doSave(): Promise<void> {
    if (!currentChapterId.value) return
    // 捕获当前内容快照，避免 await IPC 期间 editorContent 被切换章节覆写
    const content = editorContent.value
    const payload = {
      id: currentChapterId.value,
      content,
      wordCount: wordCount.value,
    }
    await window.silly.db.chapter.save(toPlain(payload))
    markSaved()
    // 使用捕获的 content，避免读取被覆写的 editorContent.value
    lastSavedContent.value = content
  }

  /**
   * Task 9: 从崩溃恢复快照恢复编辑器内容
   * 将快照内容写入当前编辑器并立即保存到数据库
   * @param snapshot 崩溃恢复快照（含可选的 currentProjectId）
   */
  // Task 144: 签名添加 currentProjectId 可选字段,用于恢复时校验项目归属
  async function restoreFromSnapshot(snapshot: { content: string; chapterId: string; currentProjectId?: string | null; timestamp: number }): Promise<void> {
    editorContent.value = snapshot.content
    // O-17: 委托给 projectContext store 设置当前章节
    projectCtx.setCurrentChapter(snapshot.chapterId)
    // Task 144: 若快照包含 currentProjectId 且与当前项目不同,切换到快照的项目（确保恢复内容归属正确项目）
    if (snapshot.currentProjectId && snapshot.currentProjectId !== projectCtx.currentProjectId) {
      projectCtx.setCurrentProject(snapshot.currentProjectId)
    }
    await autoSave()
  }

  // ============================================================
  // Task 3: 章节标签页与真实章节绑定
  // ============================================================

  /**
   * 加载当前项目的章节列表
   * @param projectId 项目 ID，未传入时使用 currentProjectId
   */
  async function loadChapters(projectId?: string): Promise<void> {
    // P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果
    const reqId = loadRequestGuard.acquire()
    const pid = projectId || currentProjectId.value
    if (!pid) {
      // P0-04: 此分支位于 await 之前,但保持检查以与统一模式一致
      if (!loadRequestGuard.isValid(reqId)) return
      chapters.value = []
      return
    }
    try {
      const rows = await window.silly.db.chapter.list({ projectId: pid })
      // P0-04: 丢弃过期结果,避免项目切换竞态导致旧数据覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      chapters.value = Array.isArray(rows)
        ? rows.map((r: ChapterRow) => ({
            id: r.id,
            title: r.title || '未命名章节',
            content: r.content || '',
            wordCount: typeof r.word_count === 'number' ? r.word_count : 0,
          }))
        : []
    } catch (e) {
      // P0-04: catch 块首行检查 reqId,避免过期失败覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      reportError('WritingStore', '加载章节列表', e)
      chapters.value = []
    }
  }

  /**
   * 打开指定章节标签页并切换为活动章节
   * @param chapterId 章节 ID
   */
  async function openChapter(chapterId: string): Promise<boolean> {
    if (!chapterId) return false
    if (!openChapterIds.value.includes(chapterId)) {
      openChapterIds.value.push(chapterId)
    }
    return switchChapter(chapterId)
  }

  /**
   * 切换活动章节：先保存当前未保存内容，再从数据库加载目标章节内容
   * @param chapterId 目标章节 ID
   * DYN-0038/RACE-0001 修复：始终 await autoSave() 确保在途保存完成，避免旧内容污染新章节
   * DYN-0006 修复：切换章节时复位 currentTaskId/isGenerating，避免残留阻塞续写
   */
  async function switchChapter(chapterId: string): Promise<boolean> {
    if (!chapterId) return false
    if (currentChapterId.value === chapterId) return true

    // 切换前始终 await autoSave()，确保在途保存完成（串行化锁保证一致性）
    // 即使 isDirty 为 false，也需等待 savePromise 完成，避免旧章节保存覆写新章节内容
    try {
      await autoSave()
    } catch {
      // autoSave 已提示错误，继续切换
    }

    // DYN-0006 修复：切换章节时复位生成状态，避免返回原章节时续写被阻塞
    currentTaskId.value = null
    isGenerating.value = false

    try {
      const result = await window.silly.chapter.load(chapterId)
      if (!result.success || !result.data) {
        reportError('WritingStore', '加载章节', new Error(result.error || '未知错误'))
        return false
      }
      const chapter = result.data
      // RACE-0001 修复：先 setCurrentChapter 再 setEditorContent，
      // 同步更新避免在途 autoSave 读到不一致的 chapter/content 组合
      // O-17: 委托给 projectContext store
      projectCtx.setCurrentChapter(chapter.id)
      editorContent.value = chapter.content || ''
      activeChapter.value = chapter.title || '未命名章节'
      clearDirty()
      // 清理排版相关状态，防止跨章节残留
      formatting.value = false
      // 加载该章节关联的剧场场景（动态 import 避免循环依赖）
      try {
        const { useTheaterStore } = await import('@/stores/theater')
        await useTheaterStore().loadScene(chapterId)
      } catch (e) {
        reportError('WritingStore', '加载剧场场景', e, false)
      }
      return true
    } catch (e) {
      reportError('WritingStore', '加载章节', e)
      return false
    }
  }

  /**
   * 创建新章节并自动打开标签页
   * @param title 章节标题，未提供时自动生成
   * @returns 创建成功返回新章节 ID，失败返回 null
   */
  async function createChapter(title?: string): Promise<string | null> {
    if (!currentProjectId.value) {
      message.warning('未选择项目，无法创建章节')
      return null
    }
    try {
      const now = Date.now()
      const id = `ch-${now}-${Math.random().toString(36).slice(2, 8)}`
      const newTitle = title || `新章节 ${chapters.value.length + 1}`
      const payload = {
        id,
        title: newTitle,
        content: '',
        wordCount: 0,
        projectId: currentProjectId.value,
      }
      const result = await window.silly.db.chapter.save(toPlain(payload))
      if (!result.success) {
        reportError('WritingStore', '创建章节', new Error(result.error || '未知错误'))
        return null
      }
      await loadChapters()
      await openChapter(id)
      return id
    } catch (e) {
      reportError('WritingStore', '创建章节', e)
      return null
    }
  }

  /**
   * 重命名章节
   * @param chapterId 章节 ID
   * @param newTitle 新标题
   */
  async function renameChapter(chapterId: string, newTitle: string): Promise<boolean> {
    if (!chapterId || !newTitle.trim()) {
      message.warning('章节标题不能为空')
      return false
    }
    try {
      const existing = chapters.value.find((c) => c.id === chapterId)
      const payload = {
        id: chapterId,
        title: newTitle.trim(),
        content: currentChapterId.value === chapterId ? editorContent.value : (existing?.content || ''),
        wordCount: currentChapterId.value === chapterId ? wordCount.value : (existing?.wordCount || 0),
        projectId: currentProjectId.value,
      }
      const result = await window.silly.db.chapter.save(toPlain(payload))
      if (!result.success) {
        reportError('WritingStore', '重命名章节', new Error(result.error || '未知错误'))
        return false
      }
      if (currentChapterId.value === chapterId) {
        activeChapter.value = newTitle.trim()
      }
      await loadChapters()
      message.success('章节已重命名')
      return true
    } catch (e) {
      reportError('WritingStore', '重命名章节', e)
      return false
    }
  }

  /**
   * 删除章节（软删除）
   * @param chapterId 章节 ID
   */
  async function deleteChapter(chapterId: string): Promise<boolean> {
    if (!chapterId) return false
    try {
      const result = await window.silly.db.chapter.delete(chapterId)
      if (!result.success) {
        reportError('WritingStore', '删除章节', new Error(result.error || '未知错误'))
        return false
      }
      await closeChapter(chapterId)
      await loadChapters()
      message.success('章节已删除')
      return true
    } catch (e) {
      reportError('WritingStore', '删除章节', e)
      return false
    }
  }

  /**
   * 初始化写作视图：加载当前项目，若不存在则创建默认项目并打开第一章
   */
  async function initWriter(): Promise<boolean> {
    try {
      // 加载项目列表
      await loadProjects()

      if (currentProjectId.value && chapters.value.length > 0) return true

      const current = await window.silly.db.project.current()
      let projectId = current?.id || ''
      if (!projectId) {
        projectId = (await createProject('我的第一本小说')) || ''
        if (!projectId) {
          reportError('WritingStore', '初始化写作视图', new Error('无法创建默认项目'))
          return false
        }
        return true
      }
      return await loadProject(projectId)
    } catch (e) {
      reportError('WritingStore', '初始化写作视图', e)
      return false
    }
  }

  // ============================================================
  // Task D2.4: 新增 chapter:* 命名空间的方法
  // ============================================================

  /**
   * 加载章节内容（使用新 chapter:load IPC）
   * 加载成功后同步更新 editorContent / activeChapter / currentChapterId
   * 失败时返回 false
   */
  async function loadChapter(chapterId: string): Promise<boolean> {
    if (!chapterId) return false
    try {
      const result = await window.silly.chapter.load(chapterId)
      if (result.success && result.data) {
        const chapter = result.data
        editorContent.value = chapter.content || '# 新章节\n\n开始写作...'
        activeChapter.value = chapter.title || '新章节'
        // O-17: 委托给 projectContext store
        projectCtx.setCurrentChapter(chapter.id)
        clearDirty()
        return true
      }
      reportError('WritingStore', '加载章节', new Error(result.error || '未知错误'))
      return false
    } catch (e) {
      reportError('WritingStore', '加载章节', e)
      return false
    }
  }

  /**
   * Task 8: 中止所有在途请求(续写/仿写/蒸馏/剧场),用于项目切换时清理旧项目状态
   * 原则:fire-and-forget,不 await;通过 token 守卫丢弃过期回调结果
   */
  function abortInFlightRequests() {
    // 自增 token,使在途 polishText 回调检测到过期后静默丢弃
    polishGuard.acquire()
    formatGuard.acquire()
    generateBranchesGuard.acquire()
    // Task 9: 中止在途续写请求,丢弃过期回调结果
    continueGuard.acquire()
    // OMNI-H0017: 同步 acquire creationStore 的 generationGuard,丢弃在途创作生成回调
    useCreationStore().acquireGenerationGuard()
    // 重置生成状态,UI 立即反映"已取消"
    isGenerating.value = false
    formatting.value = false
    // 通过 IPC 取消主进程中的 AI 流式调用(fire-and-forget)
    if (currentTaskId.value) {
      const tid = currentTaskId.value
      currentTaskId.value = null
      // Task 10: 本地标记表示流式尚未真正开始，无真实 taskId，跳过 IPC 取消
      if (!tid.startsWith('local-')) {
        void window.silly.ai.cancel(tid).catch(() => { /* 静默:任务可能已完成 */ })
        // Task 7: 联动取消编排引擎在途任务(orch- 前缀),与 ai.cancel 并行
        void window.silly.orchestration.cancel(tid).catch(() => { /* 静默:任务可能已完成 */ })
      }
    }
    // 关闭仿写对比面板,丢弃过期选区范围
    closePolishCompare()
    // 通过 IPC 取消主进程中的蒸馏 Worker(fire-and-forget)
    if (window.silly.distill?.cancel) {
      void window.silly.distill.cancel().catch(() => { /* 静默:可能无在途蒸馏 */ })
    }
  }

  /**
   * B7 修复: 加载/切换当前项目
   * 调用 project:switch IPC 通知主进程更新 lastOpenedProjectId,
   * 同步更新 currentProjectId,并尝试加载项目的第一章
   * @param projectId 目标项目 ID
   * @returns 切换成功返回 true
   */
  async function loadProject(projectId: string): Promise<boolean> {
    if (!projectId) {
      message.warning('项目 ID 不能为空')
      return false
    }
    const myToken = loadProjectGuard.acquire()
    try {
      const result = await window.silly.project.switch(projectId)
      if (!loadProjectGuard.isValid(myToken)) return false
      if (!result.success) {
        reportError('WritingStore', '切换项目', new Error(result.error || '未知错误'))
        return false
      }

      // 保存当前未保存内容
      if (isDirty.value && currentChapterId.value) {
        try {
          await autoSave()
          if (!loadProjectGuard.isValid(myToken)) return false
        } catch {
          // autoSave 已提示错误
        }
      }

      // Task 8: 中止所有在途请求(续写/仿写/蒸馏),避免旧项目结果污染新项目
      abortInFlightRequests()

      // 同步更新 store 中的项目 ID
      // O-17: 委托给 projectContext store
      projectCtx.setCurrentProject(projectId)
      // SYNC-0005 修复：立即清空/加载 creationStore，避免旧项目创作设置(controlItems 等)残留
      // loadDraft 会加载新项目的草稿；无草稿时重置为默认值，消除残留窗口
      try {
        await useCreationStore().loadDraft(projectId)
        if (!loadProjectGuard.isValid(myToken)) return false
      } catch (e) {
        reportError('WritingStore', '加载创作草稿', e, false)
      }
      // 确保目标项目加入 openProjectIds
      if (!openProjectIds.value.includes(projectId)) {
        openProjectIds.value.push(projectId)
      }
      // 重置编辑器状态，准备加载新项目的章节
      // O-17: 委托给 projectContext store
      projectCtx.setCurrentChapter(null)
      activeChapter.value = '新章节'
      editorContent.value = '# 新章节\n\n开始写作...'
      clearDirty()
      openChapterIds.value = []
      chapters.value = []
      // 清理排版相关状态，防止跨项目残留
      formatting.value = false
      previousContent.value = null
      importBanner.value = null

      // 加载章节列表并打开第一章
      await loadChapters(projectId)
      if (!loadProjectGuard.isValid(myToken)) return false
      if (chapters.value.length > 0) {
        await openChapter(chapters.value[0].id)
        if (!loadProjectGuard.isValid(myToken)) return false
      } else {
        await createChapter('第一章')
        if (!loadProjectGuard.isValid(myToken)) return false
      }

      // 剧场刷新（角色/世界书/风格卡由各视图 watcher 监听 currentProjectId 触发加载，避免重复）
      try {
        const { useTheaterStore } = await import('@/stores/theater')
        if (!loadProjectGuard.isValid(myToken)) return false
        await useTheaterStore().refreshForProject(projectId)
        if (!loadProjectGuard.isValid(myToken)) return false
      } catch (e) {
        reportError('WritingStore', '刷新子模块', e, false)
      }

      // 刷新项目列表
      await loadProjects()
      if (!loadProjectGuard.isValid(myToken)) return false

      return true
    } catch (e) {
      reportError('WritingStore', '切换项目', e)
      return false
    }
  }

  /**
   * 加载所有项目列表
   */
  async function loadProjects(): Promise<void> {
    try {
      const list = await window.silly.db.project.list()
      projects.value = Array.isArray(list) ? list : []
    } catch (e) {
      reportError('WritingStore', '加载项目列表', e, false)
      projects.value = []
    }
  }

  /**
   * 关闭项目标签（不删除数据库；若关闭当前项目则切换到相邻项目）
   * @param projectId 要关闭的项目 ID
   */
  async function closeProjectTag(projectId: string): Promise<void> {
    const idx = openProjectIds.value.indexOf(projectId)
    if (idx === -1) return  // 不存在则跳过，避免误删其他项目标签
    openProjectIds.value.splice(idx, 1)
    // 若关闭的是当前项目，切换到相邻项目
    if (currentProjectId.value === projectId && openProjectIds.value.length > 0) {
      const nextIndex = Math.min(idx, openProjectIds.value.length - 1)
      await loadProject(openProjectIds.value[nextIndex])
    }
  }

  /**
   * B7 修复: 创建新项目并切换到该项目
   * @param name 项目名称
   * @param targetWordCount 目标字数(默认 200000)
   * @returns 创建成功返回新项目 ID,失败返回 null
   */
  async function createProject(name: string, targetWordCount: number = 200000): Promise<string | null> {
    if (!name) {
      message.warning('项目名称不能为空')
      return null
    }
    try {
      const result = await window.silly.project.create(toPlain({ name, targetWordCount }))
      if (!result.success || !result.id) {
        reportError('WritingStore', '创建项目', new Error(result.error || '未知错误'))
        return null
      }
      // 创建成功后自动切换到新项目
      await loadProject(result.id)
      return result.id
    } catch (e) {
      reportError('WritingStore', '创建项目', e)
      return null
    }
  }

  /**
   * 删除项目（软删除）。若删除的是当前项目，自动切换到剩余项目第一个；无剩余时自动创建新项目。
   * @param projectId 要删除的项目 ID
   * @returns 删除成功返回 true
   */
  async function deleteProject(projectId: string): Promise<boolean> {
    if (!projectId) {
      message.warning('项目 ID 不能为空')
      return false
    }
    try {
      const result = await window.silly.project.delete(projectId)
      if (!result?.success) {
        reportError('WritingStore', '删除项目', new Error(result?.error || '未知错误'))
        return false
      }
      message.success('项目已删除')
      // 从 openProjectIds 移除被删除的项目
      const delIdx = openProjectIds.value.indexOf(projectId)
      if (delIdx > -1) {
        openProjectIds.value.splice(delIdx, 1)
      }
      // 若删除的是当前项目，自动切换到剩余项目第一个
      if (currentProjectId.value === projectId) {
        const remaining = await window.silly.db.project.list()
        if (remaining && remaining.length > 0) {
          await loadProject(remaining[0].id)
        } else {
          // 无剩余项目，自动创建新空白项目
          await createProject('新项目')
        }
      }
      return true
    } catch (e) {
      reportError('WritingStore', '删除项目', e)
      return false
    }
  }

  /**
   * 重命名项目。更新数据库中的项目名称,并同步刷新 projects 列表和当前项目名。
   * @param projectId 要重命名的项目 ID
   * @param newName 新项目名称
   * @returns 重命名成功返回 true
   */
  async function renameProject(projectId: string, newName: string): Promise<boolean> {
    if (!projectId) {
      message.warning('项目 ID 不能为空')
      return false
    }
    const trimmedName = (newName || '').trim()
    if (!trimmedName) {
      message.warning('项目名称不能为空')
      return false
    }
    try {
      const result = await window.silly.project.rename(projectId, trimmedName)
      if (!result?.success) {
        reportError('WritingStore', '重命名项目', new Error(result?.error || '未知错误'))
        return false
      }
      message.success('项目已重命名')
      // 同步刷新 projects 列表(更新 UI 中的项目名)
      await loadProjects()
      return true
    } catch (e) {
      reportError('WritingStore', '重命名项目', e)
      return false
    }
  }

  /**
   * 关闭章节标签页（使用新 chapter:close IPC）
   * 关闭前保存未保存内容；若关闭的是活动标签，则切换到下一个可用标签或清空编辑器
   * @param chapterId 要关闭的章节 ID，未传入时关闭当前活动章节
   */
  async function closeChapter(chapterId?: string): Promise<void> {
    const targetId = chapterId || currentChapterId.value
    if (!targetId) return

    const idx = openChapterIds.value.indexOf(targetId)
    if (idx > -1) {
      openChapterIds.value.splice(idx, 1)
    }

    if (currentChapterId.value === targetId) {
      // 关闭前保存未保存内容
      if (isDirty.value) {
        try {
          await autoSave()
        } catch {
          // autoSave 已提示错误
        }
      }
      try {
        await window.silly.chapter.close(targetId)
      } catch (e) {
        reportError('WritingStore', '关闭章节', e, false)
      }

      if (openChapterIds.value.length > 0) {
        const nextIndex = Math.min(idx, openChapterIds.value.length - 1)
        await switchChapter(openChapterIds.value[nextIndex])
      } else {
        // O-17: 委托给 projectContext store
        projectCtx.setCurrentChapter(null)
        editorContent.value = '# 新章节\n\n开始写作...'
        activeChapter.value = '新章节'
        clearDirty()
      }
    }
  }

  // 仿写 — 非流式调用
  // 复用 creationStore.buildWeaverInput 构建完整 ContextWeaverInput，确保仿写时
  // 角色卡/世界书/关系网络/创作控制项/禁止元素/强制世界书等字段完整传递
  async function polishText(selectedText: string, _styleCard: StyleCard | null): Promise<string> {
    // Task 8: 捕获当前 token,用于在项目切换后丢弃过期仿写结果
    const myToken = polishGuard.acquire()
    try {
      // 复用 creationStore 的 buildWeaverInput，确保所有创作控制项完整传递
      // styleCard 参数保留为 _styleCard（兼容旧调用方），实际风格卡由 creationStore 内部从 styleStore 读取
      const { useCreationStore } = await import('@/stores/creation')
      const creationStore = useCreationStore()
      // 设置仿写源文本（buildWeaverInput 会读取该状态）
      // OMNI-H0016: 通过 creationStore action 修改 rewriteSourceText，避免直接变更 store 状态
      const prevSource = creationStore.rewriteSourceText
      creationStore.setRewriteSourceText(selectedText)
      try {
        const input = await creationStore.buildWeaverInput(selectedText, 'rewrite')
        // 深拷贝避免 Vue reactive proxy 无法跨 IPC 序列化
        const plainInput = JSON.parse(JSON.stringify(input))
        const result = await window.silly.ai.call({ type: 'rewrite', input: plainInput, maxTokens: 8192 })
        // Task 8: 项目已切换时静默丢弃过期结果,返回空字符串
        if (!polishGuard.isValid(myToken)) return ''
        if (result.success && result.text) {
          return result.text
        }
        throw new Error(result.error || '仿写失败')
      } finally {
        // 恢复 creationStore 原状态，避免污染创作页面
        creationStore.setRewriteSourceText(prevSource)
      }
    } catch (e) {
      // Task 8: 项目已切换时静默丢弃过期异常
      if (!polishGuard.isValid(myToken)) return ''
      reportError('WritingStore', '仿写', e)
      throw e
    }
  }

  // 分支生成 — 生成 3 个方向(§7 阶段 4 任务 8:3 次独立 LLM 调用)
  // 复用 creationStore.buildWeaverInput 构建完整 ContextWeaverInput，确保分支生成时
  // 角色卡/世界书/关系网络/创作控制项等字段完整传递，让分支与项目设定保持一致
  async function generateBranches(cursorContext: string): Promise<Array<{ id: string; title: string; content: string }>> {
    if (isGenerating.value) return []
    isGenerating.value = true
    // C0002 修复: 超时兜底,120s 后强制释放 isGenerating
    const guardTimer = setTimeout(() => {
      if (isGenerating.value) {
        isGenerating.value = false
        message.error('分支生成操作超时，已自动释放锁。')
      }
    }, 120_000)
    // 捕获当前 token,用于在项目切换后丢弃过期回调结果
    const currentToken = generateBranchesGuard.acquire()
    try {
      // 复用 creationStore.buildWeaverInput，让分支生成继承项目设定（角色/世界书/关系网络/创作控制项）
      const { useCreationStore } = await import('@/stores/creation')
      const creationStore = useCreationStore()
      // 构建基础输入（分支生成使用 writing 模式，不触发 rewrite 前缀）
      const baseInput = await creationStore.buildWeaverInput(cursorContext.slice(-CURSOR_CONTEXT_MAX_CHARS), 'writing')
      // 深拷贝基础输入，避免后续 3 个分支并发修改同一对象
      const plainBaseInput: any = JSON.parse(JSON.stringify(baseInput))

      // 3 个不同的方向 prompt,触发独立 LLM 调用
      const directions = [
        '请沿当前情节自然推进,生成一个平实连贯的续写方向。',
        '请在保持人物设定的前提下,引入一个意外转折,生成一个出乎意料的续写方向。',
        '请侧重人物心理描写,生成一个内向深度的续写方向。',
      ]

      // 并发发起 3 次独立 LLM 调用
      // RACE-0002 修复：每个分支使用独立 taskId，避免 3 分支覆盖同一 currentTaskId 导致取消时无法区分
      const branchTaskIds: string[] = []
      const branchPromises = directions.map(async (dir, idx) => {
        // 每个分支基于 buildWeaverInput 重新构建输入，传入方向 prompt 到 userInput
        const input = await creationStore.buildWeaverInput(plainBaseInput.userInput + '\n\n' + dir, 'writing')
        let text = ''
        try {
          const result = await window.silly.ai.callStream(
            { type: 'generate' as const, input: toPlain(input), maxTokens: 4096 },
            (chunk: string) => {
              // 项目已切换时丢弃过期 chunk,避免旧结果写入新项目
              if (!generateBranchesGuard.isValid(currentToken)) return
              text += chunk
            },
            (done: string) => {
              // 项目已切换时丢弃过期结果
              if (!generateBranchesGuard.isValid(currentToken)) return
              text = done
            },
            (error: string) => {
              // 项目已切换时静默丢弃过期错误
              if (!generateBranchesGuard.isValid(currentToken)) return
              reportError('WritingStore', `分支 ${idx + 1} 生成`, new Error(error), false)
            }
          )
          // 项目已切换时丢弃过期结果
          if (!generateBranchesGuard.isValid(currentToken)) {
            return { id: `branch-${Date.now()}-${idx}`, title: `方向 ${idx + 1}`, content: '' }
          }
          // RACE-0002 修复：收集独立 taskId 到 branchTaskIds，不覆盖 currentTaskId
          // currentTaskId 只在主任务(continueWriting)时设置，分支任务不覆盖
          branchTaskIds[idx] = result.taskId
        } catch (e) {
          // 项目已切换时静默丢弃过期异常
          if (!generateBranchesGuard.isValid(currentToken)) {
            return { id: `branch-${Date.now()}-${idx}`, title: `方向 ${idx + 1}`, content: '' }
          }
          reportError('WritingStore', `分支 ${idx + 1} 异常`, e, false)
        }
        return {
          id: `branch-${Date.now()}-${idx}`,
          title: `方向 ${idx + 1}`,
          content: text.trim(),
        }
      })

      const results = await Promise.all(branchPromises)
      // 项目已切换时丢弃过期结果,不更新 branches
      if (!generateBranchesGuard.isValid(currentToken)) return []
      // 过滤掉空内容
      branches.value = results.filter(b => b.content.length > 0)
      // P2 修复: 所有分支都失败时给用户提示
      if (branches.value.length === 0) {
        reportError('WritingStore', '分支生成', new Error('所有方向均未返回有效内容，请重试'))
      }
      return branches.value
    } catch (e) {
      // 项目已切换时静默丢弃过期异常
      if (!generateBranchesGuard.isValid(currentToken)) return []
      reportError('WritingStore', '分支生成', e)
      throw e
    } finally {
      clearTimeout(guardTimer)
      // 仅当当前 token 仍为本次请求时重置 isGenerating,
      // 避免过期请求的 finally 覆盖新请求的状态
      if (generateBranchesGuard.isValid(currentToken)) {
        isGenerating.value = false
      }
    }
  }

  /**
   * Task 9: 续写功能
   * 读取编辑器当前内容作为上下文，调用 AI 流式生成后续文本，完成后追加到编辑器
   * 复用 creationStore.buildWeaverInput 构建完整 ContextWeaverInput，确保角色卡/世界书/关系网络等完整传递
   * @param cursorContext 可选的自定义上下文，未提供时使用 editorContent
   */
  async function continueWriting(cursorContext?: string): Promise<void> {
    // 重入保护：已在生成中则拒绝新请求
    // DYN-0007 修复：拦截时给出用户反馈，避免无响应
    if (isGenerating.value) {
      message.warning('正在生成中，请稍候')
      return
    }
    const context = cursorContext || editorContent.value || ''
    if (!context.trim()) {
      message.warning('编辑器中没有内容，无法续写')
      return
    }
    // 竞态保护：捕获当前 token，用于在项目切换后丢弃过期回调结果
    const myToken = continueGuard.acquire()
    isGenerating.value = true
    // C0002 修复: 超时兜底,120s 后强制释放 isGenerating,防止 IPC 卡死导致 UI 锁死
    const guardTimer = setTimeout(() => {
      if (isGenerating.value) {
        isGenerating.value = false
        message.error('续写操作超时，已自动释放锁。如持续出现此问题请重启应用。')
      }
    }, 120_000)
    // Task 9: 开始新续写时清除上一次的截断警告
    // DYN-0002: 同时清除待执行的自动清空 timer，避免过期回调干扰
    truncatedWarning.value = null
    if (truncatedWarningTimer) {
      clearTimeout(truncatedWarningTimer)
      truncatedWarningTimer = null
    }
    // 编排引擎事件监听器取消订阅函数：在 try 之前声明,使 finally 块可访问
    let unsubChunk: (() => void) | undefined
    let unsubPrimary: (() => void) | undefined
    let unsubError: (() => void) | undefined
    // 标记 onError 是否已处理错误，避免 catch 块重复上报
    let errorHandled = false
    try {
      // 复用 creationStore.buildWeaverInput，让续写继承项目设定（角色/世界书/关系网络/创作控制项）
      const { useCreationStore } = await import('@/stores/creation')
      const creationStore = useCreationStore()
      const input = await creationStore.buildWeaverInput(context, 'continue')
      // 深拷贝避免 Vue reactive proxy 无法跨 IPC 序列化
      const plainInput = JSON.parse(JSON.stringify(input))
      let fullText = ''
      // Task 9: 续写 maxTokens，用于截断检测
      const maxTokens = 8192
      // 初始化进度状态
      generationTotal.value = maxTokens
      generationProgress.value = 0
      // 构造编排请求（orchestrator 内部从 apiConfig 读取模型配置）
      const requestId = `orch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const request: OrchestrationRequest = {
        requestId,
        action: 'continue',
        params: {
          novelId: currentProjectId.value,
          chapterId: currentChapterId.value || '',
          context,
          weaverInput: plainInput,
        },
        model: '',
        temperature: 0.7,
        maxTokens,
      }
      // 编排引擎立即返回 requestId，设置 currentTaskId 供 cancelGeneration 使用
      currentTaskId.value = requestId
      // Promise 桥接：等待 primary-done 或 error 事件
      let resolveFn!: () => void
      let rejectFn!: (e: Error) => void
      const done = new Promise<void>((res, rej) => {
        resolveFn = res
        rejectFn = rej
      })
      // 注册 onStreamChunk 监听器 — 累积生成文本并更新进度
      unsubChunk = window.silly.orchestration.onStreamChunk((data) => {
        if (data.requestId !== requestId) return
        if (!continueGuard.isValid(myToken)) return
        fullText += data.chunk
        generationProgress.value += data.chunk.length
      })
      // 注册 onPrimaryDone 监听器 — 清理占位符并追加到编辑器
      unsubPrimary = window.silly.orchestration.onPrimaryDone((data) => {
        if (data.requestId !== requestId) return
        if (!continueGuard.isValid(myToken)) return
        const text = data.text || fullText
        if (text) {
          // 用正则清除 {{char:XX}} 占位符（已展开为角色描写，不应保留在正文中）
          const cleaned = text.replace(/\{\{char:[^}]+\}\}/g, '')
          setEditorContent(editorContent.value + '\n\n' + cleaned)
        }
        // Task 9: 检测截断（生成文本长度接近 maxTokens 上限），提示用户手动续写
        if (text.length >= maxTokens * 0.95) {
          truncatedWarning.value = '内容被截断，请检查并手动续写'
          // DYN-0002 修复：10 秒后自动清空警告，防止黄色横幅永久驻留
          if (truncatedWarningTimer) clearTimeout(truncatedWarningTimer)
          truncatedWarningTimer = setTimeout(() => {
            truncatedWarning.value = null
            truncatedWarningTimer = null
          }, 10000)
        }
        resolveFn()
      })
      // 注册 onError 监听器
      unsubError = window.silly.orchestration.onError((data) => {
        if (data.requestId !== requestId) return
        if (!continueGuard.isValid(myToken)) return
        reportError('WritingStore', '续写', data.error)
        errorHandled = true
        rejectFn(new Error(data.error))
      })
      // 启动编排引擎
      const startResult = await window.silly.orchestration.start(request)
      if (!startResult.success) {
        throw new Error(startResult.error || '编排引擎启动失败')
      }
      // 等待 primary-done 或 error 事件
      await done
    } catch (e) {
      // 项目已切换时静默丢弃过期异常
      if (!continueGuard.isValid(myToken)) return
      // onError 回调已上报的错误不重复上报
      if (!errorHandled) {
        reportError('WritingStore', '续写', e)
      }
    } finally {
      clearTimeout(guardTimer)
      if (unsubChunk) unsubChunk()
      if (unsubPrimary) unsubPrimary()
      if (unsubError) unsubError()
      // 仅当当前 token 仍为本次请求时重置 isGenerating，
      // 避免过期请求的 finally 覆盖新请求的状态
      if (continueGuard.isValid(myToken)) {
        isGenerating.value = false
        generationProgress.value = 0
        generationTotal.value = 0
      }
    }
  }

  // 插入分支到编辑器
  function insertBranch(index: number) {
    const branch = branches.value[index]
    if (branch) {
      // DYN-0003 修复：通过 setEditorContent 修改内容并立即触发防抖保存，
      // 避免仅依赖 EditorSurface watcher 的 3 秒防抖窗口内崩溃丢失内容
      setEditorContent(editorContent.value + '\n\n' + branch.content)
      // 移除已采用的分支
      branches.value.splice(index, 1)
      // 立即触发防抖保存，缩短崩溃丢失窗口
      scheduleAutoSave()
    }
  }

  // 取消生成
  async function cancelGeneration() {
    if (currentTaskId.value) {
      const tid = currentTaskId.value
      try {
        await window.silly.orchestration.cancel(tid)
      } catch (e) {
        reportError('WritingStore', '取消生成', e)
      }
      isGenerating.value = false
      currentTaskId.value = null
    }
  }

  // ===== C12/C13: 仿写对比面板方法 =====

  /**
   * C12: 打开仿写对比面板
   * 设置原文、仿写结果和选区范围，显示并排对比面板
   * @param original 用户选中的原文
   * @param result AI 仿写后的结果
   * @param range 原文在 editorContent 中的字符范围，null 表示无有效选区
   */
  function setPolishCompare(
    original: string,
    result: string,
    range: { start: number; end: number } | null,
  ) {
    polishOriginal.value = original
    polishResult.value = result
    polishRange.value = range
    polishCompareVisible.value = true
  }

  /**
   * C12: 关闭仿写对比面板，清空所有状态
   */
  function closePolishCompare() {
    polishCompareVisible.value = false
    polishOriginal.value = ''
    polishResult.value = ''
    polishRange.value = null
  }

  /**
   * C13: 用仿写结果替换原文
   * 根据 polishRange 将 editorContent 中 [start, end] 范围的文本替换为 polishResult
   * @returns 替换成功返回 true，polishRange 为 null 或范围非法时返回 false
   */
  function replacePolishOriginal(): boolean {
    if (!polishRange.value) return false
    const { start, end } = polishRange.value
    const content = editorContent.value
    // 范围合法性校验
    if (start < 0 || end > content.length || start >= end) return false
    // 用仿写结果替换 [start, end) 范围的文本
    const newContent = content.slice(0, start) + polishResult.value + content.slice(end)
    setEditorContent(newContent)
    closePolishCompare()
    // DYN-0003 修复：替换后立即触发防抖保存，避免 3 秒窗口内崩溃丢失内容
    scheduleAutoSave()
    return true
  }

  /**
   * C13: 追加仿写结果到编辑器末尾（保持原有"追加到末尾"行为）
   * DYN-0003 修复：追加后立即触发防抖保存，避免 3 秒窗口内崩溃丢失内容
   */
  function appendPolishResult() {
    setEditorContent(editorContent.value + '\n\n' + polishResult.value)
    closePolishCompare()
    // 立即触发防抖保存，缩短崩溃丢失窗口
    scheduleAutoSave()
  }

  // ============================================================
  // Task 1.1: 智能排版助手
  // ============================================================

  /**
   * 调用 AI 对当前编辑器内容进行智能排版
   * 支持超长文本分段排版：按段落拆分为 ≤5000 字的块，逐块排版后合并
   * 排版结果直接应用回编辑器，可通过 Ctrl+Z 撤销
   */
  async function formatDocument() {
    // 空内容直接返回
    if (!editorContent.value.trim()) return

    // 重入保护：已在排版中则拒绝新请求
    if (formatting.value) return
    const myToken = formatGuard.acquire()

    // 快速扫描：已有超过 5 个空行或存在 Markdown 标题时，弹出确认提示
    const blankLineMatches = editorContent.value.match(/\n\s*\n/g) || []
    const hasMarkdownHeading = /^#{1,3}\s+/m.test(editorContent.value)
    if (blankLineMatches.length > 5 || hasMarkdownHeading) {
      const confirmed = await new Promise<boolean>((resolve) => {
        dialog.warning({
          title: '排版确认',
          content: '检测到文本中已存在较多空行或 Markdown 标题，是否仍要进行智能排版？',
          positiveText: '继续排版',
          negativeText: '取消',
          onPositiveClick: () => resolve(true),
          onNegativeClick: () => resolve(false),
          onMaskClick: () => resolve(false),
        })
      })
      if (!confirmed) return
    }

    /** 单次排版的最大字符数（控制 LLM 输出在 maxTokens=8192 范围内） */
    const CHUNK_SIZE = 5000

    /**
     * 将文本按段落边界拆分为 ≤maxLen 的块
     * 优先在双换行（段落边界）处切分，避免从段落中间截断
     */
    function splitIntoChunks(text: string, maxLen: number): string[] {
      if (text.length <= maxLen) return [text]
      const chunks: string[] = []
      const paragraphs = text.split(/\n\s*\n/)
      let current = ''
      for (const para of paragraphs) {
        // 当前块为空时直接放入
        if (!current) {
          current = para
          continue
        }
        // 追加后未超限
        if (current.length + '\n\n'.length + para.length <= maxLen) {
          current += '\n\n' + para
          continue
        }
        // 追加后超限：当前块入库，para 作为新块开头
        chunks.push(current)
        // 单个段落本身超长时硬切分
        if (para.length > maxLen) {
          for (let i = 0; i < para.length; i += maxLen) {
            const slice = para.slice(i, i + maxLen)
            if (i + maxLen >= para.length) {
              current = slice
            } else {
              chunks.push(slice)
            }
          }
        } else {
          current = para
        }
      }
      if (current) chunks.push(current)
      return chunks
    }

    /** 对单块文本调用 AI 排版 */
    async function formatChunk(chunk: string): Promise<string> {
      // 排版指令通过 freeCreationInstruction 注入到 ContextWeaver L2 指令块（【用户特别指令·必须遵守】）
      // 避免与 ContextWeaver 追加的场景状态/author_note 世界书等内容混在 userInput 中
      const formattingInstruction = '请对以下小说文本进行排版优化，并直接返回排版后的全文。规则：\n1. 智能分段：根据情节转折、场景切换，将大段文字拆分为逻辑段落，段落间用空行分隔。\n2. 对话换行：每个角色的一句对白独占一行。新的说话人必须另起一行。\n3. 标题层级识别（与目录联动，严格按层级格式化）：\n   - 卷标识（如"第X卷""卷X""上卷/下卷"）格式化为 `# 卷标题`，其前插入两个空行\n   - 章节标识（如"第X章""章X""楔子/序章/尾声"）格式化为 `## 章节标题`，其前插入一个空行\n   - 小节标识（如"第X节""节X"）格式化为 `### 小节标题`\n   - 同一文本中卷/章/节三级可同时存在，严格按层级嵌套\n4. 保留原文所有文字，不增删任何词汇（标题格式化除外）。\n5. 若原文已有Markdown标题（# ## ###），保留它们的层级不变。'
      const input = {
        projectId: currentProjectId.value,
        chapterId: currentChapterId.value || '',
        userInput: chunk,  // userInput 只保留待排版文本，排版指令通过 freeCreationInstruction 注入
        history: [],
        worldbookEntries: [],
        activeCharacters: [],
        scene: {
          chapterId: currentChapterId.value || '',
          chapterTitle: activeChapter.value,
          location: '',
          presentCharacters: [] as string[],
          mode: 'ask' as const,
        },
        styleRole: undefined,
        aiLevel: 'off' as const,  // 排版是格式化操作，不应应用 L2/L3 扰动，避免改写文本内容
        freeCreationInstruction: formattingInstruction,
      }
      const result = await window.silly.ai.call({ type: 'generate', input: toPlain(input), maxTokens: 8192 })
      if (!formatGuard.isValid(myToken)) throw new Error('排版已取消')
      if (!result.success || !result.text) {
        throw new Error(result.error || 'AI 返回空结果')
      }
      // 截断校验：结果明显短于原文时拒绝应用
      if (result.text.length < chunk.length * 0.7) {
        throw new Error(`AI 返回内容可能被截断（原文 ${chunk.length} 字，结果 ${result.text.length} 字）`)
      }
      return result.text
    }

    formatting.value = true
    // C0002 修复: 超时兜底,60s 后强制释放 formatting 锁,防止 IPC 卡死导致排版状态永久卡住
    const formatGuardTimer = setTimeout(() => {
      if (formatting.value) {
        formatting.value = false
        message.error('排版操作超时，已自动释放锁。')
      }
    }, 60_000)
    const totalLength = editorContent.value.length
    const chunks = splitIntoChunks(editorContent.value, CHUNK_SIZE)
    const isMultiChunk = chunks.length > 1

    if (isMultiChunk) {
      message.info(`文本较长（${totalLength} 字），将分 ${chunks.length} 段排版...`)
    }

    try {
      const formattedChunks: string[] = []
      for (let i = 0; i < chunks.length; i++) {
        if (!formatGuard.isValid(myToken)) return
        if (isMultiChunk) {
          message.info(`正在排版第 ${i + 1}/${chunks.length} 段...`)
        }
        const formatted = await formatChunk(chunks[i])
        formattedChunks.push(formatted)
      }
      if (!formatGuard.isValid(myToken)) return

      const finalText = formattedChunks.join('\n\n')
      applyFormatting(finalText, 'all')
      message.success(`排版完成${isMultiChunk ? `（${chunks.length} 段合并）` : ''}，可按 Ctrl+Z 撤销`)
    } catch (e) {
      if (!formatGuard.isValid(myToken)) return
      reportError('WritingStore', '排版', e)
    } finally {
      clearTimeout(formatGuardTimer)
      if (formatGuard.isValid(myToken)) {
        formatting.value = false
      }
    }
  }

  /**
   * 应用排版结果到编辑器
   * @param formattedText AI 排版后的文本
   * @param applyType 'all'=全部应用，'paragraphs'=仅应用段落排版（移除标题标记）
   */
  function applyFormatting(formattedText: string, applyType: 'all' | 'paragraphs') {
    previousContent.value = editorContent.value
    let textToApply = formattedText
    if (applyType === 'paragraphs') {
      textToApply = formattedText.replace(/^##\s+/gm, '')
    }
    setEditorContent(textToApply)
  }

  // ============================================================
  // Task 2.1: 项目移植包
  // ============================================================

  /** 导出当前项目为 .sillynovel 文件
   * @param mode 'default'(默认目录保存) | 'custom'(另存为对话框)
   */
  async function exportProject(mode: 'default' | 'custom' = 'default') {
    if (!currentProjectId.value || currentProjectId.value === 'default-project') {
      message.warning('请先打开一个实际项目再导出')
      return
    }
    try {
      const result = await window.silly.project.exportProject(currentProjectId.value, { mode }) as { success: boolean; path?: string; mode?: string; error?: string; code?: string }
      // 用户取消保存对话框，静默处理
      if (!result.success && result.code === 'USER_CANCELLED') {
        return
      }
      if (!result.success) {
        reportError('WritingStore', '导出', new Error(result.error || '导出失败'))
        return
      }
      message.success(`导出成功，文件已保存到：${result.path}`, { duration: 6000 })
    } catch (e) {
      reportError('WritingStore', '导出', e)
    }
  }

  /**
   * 选择并读取 .sillynovel 文件，返回冲突信息供 SettingsView 决策
   * @returns 冲突信息对象，用户取消或失败时返回 null
   */
  async function importProject(): Promise<{ conflict: boolean; projectId: string; projectName: string; filePath: string; error?: string } | null> {
    try {
      const result = await window.silly.dialog.showOpenDialog({
        title: '导入项目',
        filters: [{ name: 'SillyNovel 项目', extensions: ['sillynovel'] }],
        properties: ['openFile'],
      })
      if (result.canceled) return null
      const filePath = result.filePaths[0]
      if (!filePath) return null
      const importResult = await window.silly.project.importProject(filePath)
      if (!importResult.success) {
        reportError('WritingStore', '导入', new Error(importResult.error || '导入失败'))
        // 返回包含错误信息的对象,让调用方(SettingsView)向用户显示错误提示
        // 而非静默返回 null 导致用户看不到任何反馈
        return { conflict: false, projectId: '', projectName: '', filePath, error: importResult.error || '导入失败' }
      }
      return {
        conflict: !!importResult.conflict,
        projectId: importResult.projectId || '',
        projectName: importResult.projectName || '',
        filePath,
      }
    } catch (e) {
      reportError('WritingStore', '导入', e)
      return null
    }
  }

  /**
   * 确认导入项目（执行事务化导入）
   * @param filePath .sillynovel 文件路径
   * @param strategy 'overwrite'=覆盖冲突项目，'new'=创建新项目
   * @returns 导入并切换成功返回 true，失败返回 false
   */
  async function importProjectConfirm(filePath: string, strategy: 'overwrite' | 'new'): Promise<boolean> {
    try {
      const result = await window.silly.project.importProjectConfirm(filePath, strategy)
      if (!result.success || !result.projectId) {
        reportError('WritingStore', '导入', new Error(result.error || '导入失败'))
        return false
      }
      const loadOk = await loadProject(result.projectId)
      if (!loadOk) {
        reportError('WritingStore', '切换项目', new Error('导入数据已写入数据库，但切换到该项目失败，请手动切换'))
        return false
      }
      const proj = projects.value.find((p) => p.id === result.projectId)
      const projectName = proj?.name || '项目'
      importBanner.value = `「${projectName}」已成功导入`
      return true
    } catch (e) {
      reportError('WritingStore', '导入', e)
      return false
    }
  }

  return {
    editorContent, activeChapter, isGenerating, generationProgress, generationTotal, isDirty, branches, humanityLevel, wordCount,
    currentTaskId, currentChapterId, currentProjectId, pendingJumpHeading, chapters, openChapterIds,
    projects, openProjectIds,
    scheduleAutoSave, autoSave,
    // Task 9: 崩溃恢复
    restoreFromSnapshot,
    setEditorContent, markSaved, setGenerating: (value: boolean) => { isGenerating.value = value }, polishText, generateBranches, continueWriting, insertBranch, cancelGeneration,
    // Task 8: 中止所有在途请求(项目切换时调用)
    abortInFlightRequests,
    // Task D2.4: 新增 chapter:* 命名空间方法
    loadChapter, closeChapter,
    // B7 修复: 新增 project:* 命名空间方法
    loadProject, createProject, deleteProject, renameProject, loadProjects, closeProjectTag,
    // Task 3: 章节标签页方法
    loadChapters, openChapter, switchChapter, createChapter, renameChapter, deleteChapter, initWriter,
    // C12/C13: 仿写对比面板状态与方法
    polishCompareVisible, polishOriginal, polishResult, polishRange,
    setPolishCompare, closePolishCompare, replacePolishOriginal, appendPolishResult,
    // P1-08: 截断警告文本（供编辑器组件展示黄色横幅）
    truncatedWarning,
    // Task 1.1: 智能排版助手
    formatting, previousContent, formatDocument, applyFormatting,
    // Task 2.1: 项目移植包
    importBanner, exportProject, importProject, importProjectConfirm,
    // Task 3.1: 守护式关闭确认
    lastSavedContent, getPendingChangesInfo,
  }
})
