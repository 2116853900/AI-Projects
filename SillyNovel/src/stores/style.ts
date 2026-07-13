import { defineStore } from 'pinia'
import { ref, computed, watch, nextTick } from 'vue'
// Task 3: 统一类型源 —— 从 electron-main/types 导入风格相关类型,消除类型双源
import type { StyleCard, StructuralStyle, AuthorFingerprint, NarrativeConstraint } from '../../electron-main/types'
// Re-export 保持外部导入路径(@/stores/style)不变
export type { StyleCard, StructuralStyle, AuthorFingerprint, NarrativeConstraint }
// O-08: sampleTextToMessages 提取到 shared,re-export 保持外部导入路径不变
export { sampleTextToMessages } from '../shared/sampleText'
// O-10: 竞态保护工具
import { createRaceGuard } from '@/utils/raceGuard'
// O-11: 响应式对象深拷贝工具
import { toPlain } from '@/utils/reactive'
// O-12: 统一错误报告工具
import { reportError } from '@/utils/errorReport'
// O-17: projectContext store 静态 import,替代动态 import('@/stores/writing') 获取 currentProjectId
import { useProjectContextStore } from './projectContext'

// P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果(竞态保护)
const loadRequestGuard = createRaceGuard()
// Task 11: 首次加载标志,用于抑制 watch(currentStyleId) 在 loadStyleCards 期间的冗余 setActiveForProject 写入
let isInitialLoad = true
// 竞态保护: watch(currentStyleId) 异步回调 token,丢弃项目快速切换时的过期回调
const watchStyleIdGuard = createRaceGuard()
// 竞态保护: analyzeStyle token,丢弃快速触发多次分析时的过期结果
const analyzeStyleGuard = createRaceGuard()

export const useStyleStore = defineStore('style', () => {
  // ===== 状态 =====
  const styleCards = ref<StyleCard[]>([])
  const currentStyleId = ref<string | null>(null)

  // 生成控制开关（与 ControlsWrapper 中的 CtrlToggle 双向同步）
  const worldBook = ref(true)        // 是否启用世界书
  const characterCard = ref(true)    // 是否启用角色卡
  // Task 73: coherence 为 0-1 数值（0.5 默认），与 StyleConfig.coherence: number 类型一致
  const coherence = ref(0.5)         // 上下文连贯强度（0-1 数值）

  // D14: 风格卡搜索查询字符串(实时过滤风格卡列表)
  const searchQuery = ref('')

  // ===== 计算属性 =====
  /** 当前选中的风格卡 */
  const currentStyle = computed(() =>
    styleCards.value.find(s => s.id === currentStyleId.value) || null
  )

  // D5/P1-04: 当 currentStyleId 变化时,按当前项目持久化激活风格卡
  // Task 11: 首次 loadStyleCards 设置 currentStyleId 时跳过写入,避免冗余 setActiveForProject IPC
  watch(currentStyleId, async (newId) => {
    if (isInitialLoad) return
    // 竞态保护: 捕获 token,await 后检查,避免快速切换项目时旧回调覆盖新状态
    const token = watchStyleIdGuard.acquire()
    // 风格卡切换时 abort 进行中的深度分析请求,避免分析结果写入错误卡片
    analyzeStyleGuard.acquire()
    // O-17: 静态 import projectContext,替代动态 import writing store
    const projectCtx = useProjectContextStore()
    if (!watchStyleIdGuard.isValid(token)) return
    const projectId = projectCtx.currentProjectId
    if (!projectId) return
    try {
      await window.silly.style.setActiveForProject(projectId, newId)
    } catch (e) {
      reportError('StyleStore', '持久化激活风格卡', e, false)
    }
  })

  // ===== Actions =====

  /** 从 style_roles 表加载风格卡列表（支持按 projectId 过滤，与 character.loadCharacters 对称） */
  async function loadStyleCards(projectId?: string) {
    // P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果
    const reqId = loadRequestGuard.acquire()
    // Task 11: 标记首次加载,抑制 watch(currentStyleId) 在加载期间的冗余写入
    isInitialLoad = true
    try {
      // P1-04: 重置 cross-project 残留的 currentStyleId,避免切换项目后旧激活风格卡短暂残留
      currentStyleId.value = null
      let resolvedProjectId = projectId
      if (!resolvedProjectId) {
        // O-17: 静态 import projectContext,替代动态 import writing store
        const projectCtx = useProjectContextStore()
        resolvedProjectId = projectCtx.currentProjectId || undefined
      }
      if (!resolvedProjectId) {
        // P0-04: 此分支位于 await 之后,丢弃过期请求避免旧失败覆盖新状态
        if (!loadRequestGuard.isValid(reqId)) return
        reportError('StyleStore', '加载风格卡', new Error('缺失 projectId'), false)
        styleCards.value = []
        return
      }
      try {
        const data = await window.silly.style.list(resolvedProjectId)
        // P0-04: 丢弃过期结果,避免项目切换竞态导致旧数据覆盖新状态
        if (!loadRequestGuard.isValid(reqId)) return
        styleCards.value = data || []
        // D5/P1-04: 读取当前项目持久化的 activeStyleId,若存在且仍在列表中则恢复选中
        const activeResult = await window.silly.style.getActiveForProject(resolvedProjectId)
        // P0-04: 第二个 await 后再次检查,避免过期响应覆盖新状态
        if (!loadRequestGuard.isValid(reqId)) return
        const persistedId = activeResult.success ? activeResult.activeStyleId : null
        if (persistedId && styleCards.value.some(s => s.id === persistedId)) {
          currentStyleId.value = persistedId
        } else if (styleCards.value.length > 0 && !currentStyleId.value) {
          // 无持久化 ID 或 ID 已失效时,默认选中第一张
          currentStyleId.value = styleCards.value[0].id
        }
      } catch (e) {
        // P0-04: catch 块首行检查 reqId,避免过期失败覆盖新状态
        if (!loadRequestGuard.isValid(reqId)) return
        reportError('StyleStore', '加载风格卡', e)
        styleCards.value = []
      }
    } finally {
      // Task 11: 加载完成(或提前返回),等待 watch 回调刷新后解除首屏标记
      // 仅当前请求为最新时才解除,避免过期请求覆盖新请求的标记
      if (loadRequestGuard.isValid(reqId)) {
        await nextTick()
        isInitialLoad = false
      }
    }
  }

  /** 重置当前激活的风格卡（用于项目切换时） */
  function deactivateCurrentStyle() {
    currentStyleId.value = null
  }

  /** SYNC-0003: 设置当前激活风格卡 ID（封装 state 赋值，避免组件直接操作 store state） */
  function setCurrentStyleId(id: string | null) {
    currentStyleId.value = id
  }

  /** 保存风格卡（新建或更新）。成功返回 true，失败返回 false（不抛出，避免泄漏 rejection） */
  async function saveStyleCard(card: StyleCard): Promise<boolean> {
    try {
      // Bug 修复:Vue reactive proxy 无法跨 IPC 序列化,深拷贝为普通对象
      const plain = toPlain(card)
      const result = await window.silly.style.save(plain)
      if (!result.success) {
        throw new Error(result.error || '保存风格卡失败')
      }
      // 更新本地状态
      const idx = styleCards.value.findIndex(s => s.id === card.id)
      const saved = { ...card, updatedAt: Date.now() }
      if (idx >= 0) {
        // 更新已有风格卡
        styleCards.value[idx] = saved
      } else {
        // 新增风格卡
        styleCards.value.push({ ...saved, createdAt: card.createdAt || Date.now() })
      }
      return true
    } catch (e) {
      reportError('style', '保存风格卡', e)
      return false
    }
  }

  /** 删除风格卡 */
  async function deleteStyleCard(id: string) {
    try {
      const result = await window.silly.style.delete(id)
      if (!result.success) {
        throw new Error(result.error || '删除风格卡失败')
      }
      styleCards.value = styleCards.value.filter(s => s.id !== id)
      // 若删除的是当前选中项，切换到第一张
      if (currentStyleId.value === id) {
        currentStyleId.value = styleCards.value[0]?.id || null
      }
    } catch (e) {
      reportError('StyleStore', '删除风格卡', e)
      throw e
    }
  }

  /** 创建空风格卡（不保存，需调用 saveStyleCard 持久化） */
  async function createEmptyStyleCard(projectId?: string): Promise<StyleCard> {
    let resolvedProjectId = projectId
    if (!resolvedProjectId) {
      // O-17: 静态 import projectContext,替代动态 import writing store
      const projectCtx = useProjectContextStore()
      resolvedProjectId = projectCtx.currentProjectId
    }
    return {
      id: `style-${Date.now()}`,
      name: '新风格',
      description: '',
      sampleText: '',
      projectId: resolvedProjectId,
      parameters: { length: 500, creativity: 0.7, temperature: 0.7, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0, coherence: 5 },
      styleFingerprint: {
        sentenceRhythm: '',
        endingRule: '',
        dialogueStyle: '',
        blankRule: '',
        philosophyExposure: '',
        narrativeTemperature: 0,
        technicalMode: false,
        additionalConstraints: [],
        emotionalResonance: '',
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
  }

  // deep-style-engine Task 8: 调用 style:analyze IPC 分析文本写作风格,返回四层风格指纹
  // 四层风格指纹升级: 将 fingerprint(必填) + structuralStyle?(可选) + authorFingerprint?(可选) + narrativeConstraint?(可选) 写入当前选中风格卡
  async function analyzeStyle(text: string) {
    // 竞态保护: 捕获 token,await 后检查,丢弃过期结果避免覆盖新结果
    const token = analyzeStyleGuard.acquire()
    try {
      const result = await window.silly.style.analyze(text)
      // 过期结果不写入 currentStyle.value
      if (!analyzeStyleGuard.isValid(token)) return
      if (result.success && result.fingerprint) {
        if (currentStyle.value) {
          currentStyle.value.styleFingerprint = result.fingerprint
          // 三层风格指纹升级: 写入第二层 structuralStyle(LLM 未返回时为 undefined,清空旧值)
          currentStyle.value.structuralStyle = result.structuralStyle as StructuralStyle | undefined
          // 三层风格指纹升级: 写入第三层 authorFingerprint(LLM 未返回时为 undefined,清空旧值)
          currentStyle.value.authorFingerprint = result.authorFingerprint as AuthorFingerprint | undefined
          // 四层风格指纹升级: 写入第四层 narrativeConstraint(LLM 未返回时为 undefined,清空旧值)
          currentStyle.value.narrativeConstraint = result.narrativeConstraint as NarrativeConstraint | undefined
          await saveStyleCard(currentStyle.value)
        }
        return result.fingerprint
      } else {
        throw new Error(result.error || '风格分析失败')
      }
    } catch (e) {
      reportError('StyleStore', '风格分析', e)
      throw e
    }
  }

  // P2 修复:从文本自动生成完整风格卡(分析风格+生成描述+保存到 DB)
  async function generateFromText(text: string, name?: string) {
    try {
      const result = await window.silly.style.generateFromText(text, name)
      if (result.success && result.styleCard) {
        // 刷新风格卡列表
        await loadStyleCards()
        // 自动选中新生成的风格卡
        currentStyleId.value = result.styleCard.id
        return result.styleCard
      } else {
        throw new Error(result.error || '生成风格卡失败')
      }
    } catch (e) {
      reportError('StyleStore', '生成风格卡', e)
      throw e
    }
  }

  return {
    styleCards, currentStyleId, currentStyle,
    worldBook, characterCard, coherence,
    searchQuery,
    loadStyleCards, saveStyleCard, deleteStyleCard, createEmptyStyleCard,
    deactivateCurrentStyle, setCurrentStyleId,
    // deep-style-engine Task 8: 风格指纹分析
    analyzeStyle,
    // P2 修复:从文本自动生成风格卡
    generateFromText,
  }
})
