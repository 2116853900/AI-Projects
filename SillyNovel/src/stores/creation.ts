import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { createDiscreteApi } from 'naive-ui'
import type {
  ContextWeaverInput,
  TempCreationInstructions,
  AiTaskType,
  CharacterCard,
  WorldbookEntry,
  WorldbookRelation,
} from '../../electron-main/types'
import { useWritingStore } from './writing'
import { useCharacterStore } from './character'
import { useWorldbookStore } from './worldbook'
import { useStyleStore } from './style'
import { useSettingsStore } from './settings'
import { toStyleRole } from '@/utils/styleAdapter'
// O-10: 竞态保护工具
import { createRaceGuard } from '@/utils/raceGuard'
// O-12: 统一错误报告工具
import { reportError } from '@/utils/errorReport'
// 档位吸附工具
import { snapToTier } from '@/utils/sliderTiers'

// NaiveUI 离散消息 API（store 中向用户提示错误，与 writing/character/worldbook/style store 一致）
const { message } = createDiscreteApi(['message'])

export type CreationMode = 'writing' | 'continue' | 'rewrite'

// Task 146: 魔法数字提取为常量
// 输出区上下文最大字符数（微调时截取输出区内容的尾部字符数）
const OUTPUT_CONTEXT_MAX_CHARS = 2000
// 草稿自动保存防抖延迟（毫秒）
const SAVE_DRAFT_DEBOUNCE_MS = 3000

// 默认控制项状态（19 个高阶创作控制项）
const DEFAULT_CONTROL_ITEMS = {
  wordCount: '',                     // 字数目标，空=AI自行判断
  narrativePace: 5,                  // 叙事节奏 0-10，默认5
  characterPerspective: '自动',       // 视角角色（当 perspectiveType 为第一人称/第三人称有限时选择具体角色）
  perspectiveType: '自动',            // 视角类型（自动/第一人称/第三人称有限/第三人称全知/第二人称/多视角切换）
  perspectiveLimitation: '',          // 视角限制说明，如"不能看到反派内心"
  emotionalTone: '自动',              // 情绪基调
  emotionalIntensity: 5,             // 情绪强度 0-10，默认5
  infoDensity: 5,                    // 信息释放密度 0-10，默认5
  dialogueRatio: 5,                  // 对话与叙述比例 0-10，默认5
  plotDirection: '自动',              // 剧情走向选择
  plotTwistIntensity: 5,             // 情节转折强度 0-10，默认5
  characterIntentions: {} as Record<string, { enabled: boolean, intention: string }>,  // 角色行为意图
  characterRelationPairs: [] as Array<{ charA: string, charB: string, dynamic: string }>,  // 角色关系动态(角色对)
  suspensePosition: '自动',           // 悬念设置位置
  foreshadowing: '',                 // 伏笔埋设
  paragraphLengthPreference: '自动',  // 段落长度偏好
  cohesionDensity: 5,                // 衔接紧密度 0-10，默认5（档位3·紧密·默认衔接，仅续写）
  timelineControl: '自动',            // 时间线控制（仅续写）
  sceneSwitch: '自动',                // 场景切换（仅续写）
  freeCreationInstruction: '',        // 自由创作指令
  forbiddenElements: [] as string[],  // 禁止元素列表
  forcedWorldbookEntryIds: [] as string[],  // 引用指定设定
}

// 滑块字段键（数值需吸附到档位 0/2.5/5/7.5/10）
const SLIDER_KEYS = ['narrativePace', 'emotionalIntensity', 'infoDensity', 'dialogueRatio', 'cohesionDensity', 'plotTwistIntensity'] as const

// SubTask 2.3: 预设方案（仅设置控制项值，不覆盖自由指令/禁止元素/引用设定/角色意图/角色关系）
const PRESETS: Record<string, Partial<typeof DEFAULT_CONTROL_ITEMS>> = {
  '快节奏情节推进': { narrativePace: 7.5, infoDensity: 7.5, dialogueRatio: 5, plotDirection: '情节推进', plotTwistIntensity: 7.5, paragraphLengthPreference: '短段落为主' },
  '细腻心理描写': { narrativePace: 2.5, infoDensity: 2.5, dialogueRatio: 2.5, plotDirection: '内心独白', paragraphLengthPreference: '长段落为主' },
  '悬疑氛围渲染': { narrativePace: 5, emotionalTone: '悬疑', infoDensity: 5, plotDirection: '悬念铺垫', suspensePosition: '结尾设悬念', plotTwistIntensity: 5 },
  '对话密集场景': { narrativePace: 5, dialogueRatio: 10, plotDirection: '对话展开', paragraphLengthPreference: '短段落为主' },
  '环境氛围渲染': { narrativePace: 2.5, infoDensity: 5, dialogueRatio: 0, plotDirection: '环境渲染', paragraphLengthPreference: '长段落为主' },
}

export const useCreationStore = defineStore('creation', () => {
  // ===== State =====
  const currentMode = ref<CreationMode>('writing')
  const controlItems = ref({ ...DEFAULT_CONTROL_ITEMS })
  const isGenerating = ref(false)
  // 竞态保护 token：每次生成请求自增，回调中检查是否为最新请求
  const generationGuard = createRaceGuard()

  // P1 修复(H-03/M-21): humanityLevel 从 settings store 同步读取，避免设置页修改后 creation store 仍用旧值
  // A-10: 前端只传 aiLevel 字符串(L1/L3)，后端统一转换为 humanityLevel 数值(L2)
  const settingsStore = useSettingsStore()
  const humanityLevel = computed<'off' | 'light' | 'medium' | 'heavy'>(() => settingsStore.humanityLevel || 'light')

  // 输入文本
  const writingInstruction = ref('')    // 写作模式：创作指令
  const rewriteSourceText = ref('')     // 仿写模式：待仿写文本

  // SubTask 2.4: 配置快照栈（最多保留 10 个，供编辑器撤销使用）
  const configSnapshots = ref<Array<typeof DEFAULT_CONTROL_ITEMS>>([])
  // SubTask 2.5: 实时字数统计（流式生成期间累计 chunk 长度，完成/取消时清零）
  const generatedWordCount = ref(0)
  // SubTask 2.6: 取消生成 — 当前 taskId
  const currentTaskId = ref('')
  // SubTask 2.7: 结果评估
  const evaluationResult = ref<'satisfied' | 'neutral' | 'unsatisfied' | null>(null)
  const evaluationSuggestion = ref('')
  // SubTask 2.8: 微调进行中标记
  const isRefining = ref(false)

  // Task 2: 草稿持久化 — 加载竞态保护
  const loadDraftId = ref(0)
  const isLoadingDraft = ref(false)
  // Task 2 BUG-1: 取消生成标志（取消后不显示评估条）
  const wasCancelled = ref(false)
  // Task 2 ISSUE-4: 评估条显示控制与生成模式追踪
  const showEvaluation = ref(false)
  const generatingMode = ref<CreationMode | null>(null)
  // Task 2 BUG-3: 微调竞态保护 token
  const refineGuard = createRaceGuard()
  // 输出区内容（流式生成实时显示，用户确认后插入到编辑器）
  const outputContent = ref('')
  // DYN-0023: 场景地点（用户手动设置，用于 P1 世界书条目的场景触发；空字符串时回退到关键词触发）
  const sceneLocation = ref('')
  // 深度分析提取的预设方案（从 preset:list 加载，供 ControlPanel 预设选择器使用）
  const extractedPresets = ref<Array<{ id: string; name: string; description: string; controlItems: Record<string, unknown> }>>([])

  // ===== Computed =====
  // SubTask 2.2: 冲突检测 — 基于当前 controlItems 实时计算冲突列表
  const conflicts = computed<Array<{ items: string[], message: string }>>(() => {
    const items = controlItems.value
    const result: Array<{ items: string[], message: string }> = []

    // 规则1: 纯对话(比例=10) + 场景描写/环境渲染
    if (
      items.dialogueRatio === 10 &&
      (items.plotDirection === '场景描写' || items.plotDirection === '环境渲染')
    ) {
      result.push({
        items: ['dialogueRatio', 'plotDirection'],
        message: '纯对话模式下不建议选择场景描写或环境渲染',
      })
    }

    // 规则2: 高强度转折(≥7.5,档位4及以上) + 舒缓基调
    if (items.plotTwistIntensity >= 7.5 && items.emotionalTone === '舒缓') {
      result.push({
        items: ['plotTwistIntensity', 'emotionalTone'],
        message: '高强度转折与舒缓基调冲突，建议调整其一',
      })
    }

    // 规则3: 低信息密度(=0) + 情节推进
    if (items.infoDensity === 0 && items.plotDirection === '情节推进') {
      result.push({
        items: ['infoDensity', 'plotDirection'],
        message: '低信息密度无法推进情节',
      })
    }

    return result
  })

  // ===== Actions =====

  function setMode(mode: CreationMode) {
    currentMode.value = mode
  }

  /**
   * 重置全部控制项为默认状态
   * 注意：数组和对象类型必须创建新实例，避免多个引用共享同一默认对象
   */
  function resetControlItems() {
    controlItems.value = {
      ...DEFAULT_CONTROL_ITEMS,
      characterIntentions: {},
      characterRelationPairs: [],
      forbiddenElements: [],
      forcedWorldbookEntryIds: [],
    }
    // Task 2.5: 重置后触发草稿保存
    void saveDraft()
  }

  /**
   * 判断指定控制项是否被用户修改（非默认值）
   * - 字符串类型：与默认值不同即为已修改（空字符串=默认=未修改）
   * - 数值类型：与默认值不同即为已修改
   * - 数组/对象类型：长度>0 即为已修改
   */
  function isControlModified(key: keyof typeof DEFAULT_CONTROL_ITEMS): boolean {
    const current = controlItems.value[key]
    const defaultVal = DEFAULT_CONTROL_ITEMS[key]
    if (typeof defaultVal === 'string') {
      return current !== defaultVal
    }
    if (typeof defaultVal === 'number') {
      return current !== defaultVal
    }
    if (Array.isArray(defaultVal)) {
      return (current as unknown[]).length > 0
    }
    // characterIntentions 特殊处理:只要有一个 enabled=true 即算已修改（开关控制角色参与创作）
    if (key === 'characterIntentions') {
      const intentions = current as Record<string, { enabled: boolean, intention: string }>
      return Object.values(intentions).some(v => v && v.enabled)
    }
    if (typeof defaultVal === 'object' && defaultVal !== null) {
      return Object.keys(current as object).length > 0
    }
    return false
  }

  /**
   * 构建 ContextWeaverInput 的公共逻辑
   * 从各 store 收集当前项目的创作资产（角色卡/世界书/风格卡），组装临时创作指令
   * @param userInput 用户输入文本（写作=创作指令，续写=光标前文本，仿写=待仿写文本）
   * @returns 可传给 IPC 的 ContextWeaverInput（已深拷贝为普通对象）
   */
  async function buildWeaverInput(userInput: string, overrideMode?: CreationMode): Promise<ContextWeaverInput> {
    const writingStore = useWritingStore()
    const characterStore = useCharacterStore()
    const worldbookStore = useWorldbookStore()
    const styleStore = useStyleStore()

    // 捕获当前项目 ID，避免 await 期间项目切换导致跨项目数据混用
    const projectId = writingStore.currentProjectId
    const chapterId = writingStore.currentChapterId || ''
    const chapterTitle = writingStore.activeChapter

    // 收集已激活角色卡（仅 characterIntentions 中 enabled=true 的角色参与创作）
    let activeCharacters: CharacterCard[] = []
    try {
      await characterStore.loadCharacters(projectId)
      const intentions = controlItems.value.characterIntentions
      activeCharacters = (characterStore.characters || [])
        .filter((c: CharacterCard) => intentions[c.id]?.enabled === true)
        .map((c: CharacterCard) => JSON.parse(JSON.stringify(c)))
    } catch (e) {
      reportError('CreationStore', '加载角色卡', e, false)
    }

    // 收集世界书条目（当前项目下全部条目，后端 ContextWeaver 负责关键词匹配 + 强制注入）
    let worldbookEntries: WorldbookEntry[] = []
    try {
      await worldbookStore.loadEntries(projectId)
      worldbookEntries = (worldbookStore.entries || [])
        .map((e: WorldbookEntry) => JSON.parse(JSON.stringify(e)))
    } catch (e) {
      reportError('CreationStore', '加载世界书条目', e, false)
    }

    // 加载 P2 关系网络（三级架构升级，与 writing.ts continueWriting 一致）
    // 漏传会导致 ContextWeaver 中 matchedRelations 始终为空，P2 关系互动模式不会被注入
    let worldbookRelations: WorldbookRelation[] = []
    try {
      const result = await window.silly.worldbook.relationList(projectId)
      worldbookRelations = Array.isArray(result) ? result : []
    } catch (e) {
      reportError('CreationStore', '加载关系网络', e, false)
    }

    // 获取当前激活风格卡并转换为 StyleRole 格式（与 writing.ts continueWriting 一致）
    const activeStyle = styleStore.currentStyle
    const styleRole = toStyleRole(activeStyle, projectId)

    // 构建场景上下文（与 writing.ts continueWriting 一致）
    // DYN-0023: location 从 sceneLocation ref 读取（用户手动设置），空字符串时 P1 回退到关键词触发
    const scene = {
      chapterId,
      chapterTitle,
      location: sceneLocation.value,
      presentCharacters: activeCharacters.map((c) => c.name),
      mode: 'ask' as const,
    }

    // 构建临时创作指令（仅包含用户已修改的控制项，未修改的不注入）
    const items = controlItems.value
    const mode = overrideMode ?? currentMode.value
    const temp: TempCreationInstructions = {}
    if (items.wordCount.trim()) temp.wordCount = items.wordCount.trim()
    if (items.narrativePace !== 5) temp.narrativePace = items.narrativePace
    if (items.perspectiveType !== '自动' && items.characterPerspective !== '自动') temp.characterPerspective = items.characterPerspective
    if (items.perspectiveType !== '自动') temp.perspectiveType = items.perspectiveType
    if (items.perspectiveLimitation.trim()) temp.perspectiveLimitation = items.perspectiveLimitation.trim()
    if (items.emotionalTone !== '自动') temp.emotionalTone = items.emotionalTone
    if (items.emotionalIntensity !== 5) temp.emotionalIntensity = items.emotionalIntensity
    if (items.infoDensity !== 5) temp.infoDensity = items.infoDensity
    if (items.dialogueRatio !== 5) temp.dialogueRatio = items.dialogueRatio
    if (items.plotDirection !== '自动') temp.plotDirection = items.plotDirection
    if (items.plotTwistIntensity !== 5) temp.plotTwistIntensity = items.plotTwistIntensity
    if (Object.keys(items.characterIntentions).length > 0) temp.characterIntentions = { ...items.characterIntentions }
    if (items.characterRelationPairs.length > 0) temp.characterRelationPairs = [...items.characterRelationPairs]
    if (items.suspensePosition !== '自动') temp.suspensePosition = items.suspensePosition
    if (items.foreshadowing.trim()) temp.foreshadowing = items.foreshadowing.trim()
    if (items.paragraphLengthPreference !== '自动') temp.paragraphLengthPreference = items.paragraphLengthPreference
    if ((mode === 'continue' || mode === 'rewrite') && items.cohesionDensity !== 5) temp.cohesionDensity = items.cohesionDensity
    if ((mode === 'continue' || mode === 'rewrite') && items.timelineControl !== '自动') temp.timelineControl = items.timelineControl
    if ((mode === 'continue' || mode === 'rewrite') && items.sceneSwitch !== '自动') temp.sceneSwitch = items.sceneSwitch

    // 构建 ContextWeaverInput
    // A-10: 前端只传 aiLevel 字符串,后端统一转换为 L2 数值
    const input: ContextWeaverInput = {
      projectId,
      chapterId,
      scene,
      activeCharacters,
      worldbookEntries,
      worldbookRelations,
      styleRole,
      history: [],
      userInput,
      aiLevel: humanityLevel.value,
      creationMode: mode,
      tempCreationInstructions: Object.keys(temp).length > 0 ? temp : undefined,
      freeCreationInstruction: items.freeCreationInstruction.trim() || undefined,
      forbiddenElements: items.forbiddenElements.length > 0 ? [...items.forbiddenElements] : undefined,
      forcedWorldbookEntryIds: items.forcedWorldbookEntryIds.length > 0 ? [...items.forcedWorldbookEntryIds] : undefined,
    }
    return input
  }

  /**
   * 流式输出到编辑器的公共逻辑
   * 调用 ai.callStream，在 onDone 中一次性追加生成文本到 editorContent（与 writing.ts continueWriting 一致）
   * 竞态保护：每次请求自增 token，回调中检查 token 是否匹配，丢弃过期请求结果
   * @param input 已构建的 ContextWeaverInput
   */
  async function streamToEditor(input: ContextWeaverInput): Promise<void> {
    const myToken = generationGuard.acquire()
    const writingStore = useWritingStore()

    // 锁定创作 store 和编辑器，防止重入
    isGenerating.value = true
    writingStore.setGenerating(true)
    // C0002 修复: 超时兜底,120s 后强制释放 isGenerating 锁,防止 IPC 卡死导致 UI 锁死
    const guardTimer = setTimeout(() => {
      if (isGenerating.value) {
        isGenerating.value = false
        writingStore.setGenerating(false)
        message.error('创作生成操作超时，已自动释放锁。')
      }
    }, 120_000)

    // 输出区清空，准备接收流式输出
    outputContent.value = ''
    // SubTask 2.5: 字数统计清零
    generatedWordCount.value = 0
    // SubTask 2.6: 清空上一个 taskId
    // Task 10: 设置本地标记，确保流式期间 cancelGeneration 可生效（callStream 返回后替换为真实 taskId）
    const localMarker = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    currentTaskId.value = localMarker
    // SubTask 2.7: 重置评估状态
    evaluationResult.value = null
    evaluationSuggestion.value = ''
    // Task 2 BUG-1/ISSUE-4: 重置取消标志和评估条状态
    wasCancelled.value = false
    showEvaluation.value = false
    generatingMode.value = currentMode.value

    try {
      // 深拷贝避免 Vue reactive proxy 无法跨 IPC 序列化
      const plainInput = JSON.parse(JSON.stringify(input))

      const result = await window.silly.ai.callStream(
        { type: 'create' as AiTaskType, input: plainInput, maxTokens: 8192 },
        // onChunk — 实时追加到输出区，累计字数
        (chunk: string) => {
          if (!generationGuard.isValid(myToken)) return
          outputContent.value += chunk
          generatedWordCount.value += chunk.length
        },
        // onDone — 完整文本写入输出区（onChunk 已实时追加，此处处理清理和状态）
        (fullText: string) => {
          if (!generationGuard.isValid(myToken)) return
          // BUG-1: 取消导致的 onDone，不显示评估条，不注册撤销监听
          if (wasCancelled.value) {
            wasCancelled.value = false
            generatedWordCount.value = 0
            return
          }
          if (fullText) {
            // 清理 {{char:XX}} 占位符（已展开为角色描写，不应保留在正文中）
            const cleaned = fullText.replace(/\{\{char(?::[^}]+)?\}\}/g, '')
            outputContent.value = cleaned
          }
          // SubTask 2.5: 生成完成时清零字数统计
          generatedWordCount.value = 0
          // ISSUE-4: 生成成功后显示评估条
          showEvaluation.value = true
          // BUG-2: 注册撤销监听，Ctrl+Z 时恢复上一个配置快照
          setupUndoListener()
        },
        // onError
        (error: string) => {
          if (!generationGuard.isValid(myToken)) return
          reportError('CreationStore', '创作生成', error)
        }
      )
      // SubTask 2.6: 保存 taskId（从 callStream 返回值获取）
      // Task 10: callStream 返回后替换为真实 taskId（仅当仍是本次本地标记时）
      if (currentTaskId.value === localMarker) {
        currentTaskId.value = result.taskId
      }
    } catch (err) {
      if (!generationGuard.isValid(myToken)) return
      reportError('CreationStore', '创作生成', err)
    } finally {
      clearTimeout(guardTimer)
      // 仅当当前 token 仍为本次请求时重置 isGenerating，
      // 避免过期请求的 finally 覆盖新请求的状态
      if (generationGuard.isValid(myToken)) {
        isGenerating.value = false
        writingStore.setGenerating(false)
      }
    }
  }

  /**
   * 写作模式生成（从无到有）
   * 用户提供创作指令，AI 基于当前项目创作资产从零生成原创文本
   * 编辑器已有内容不被读取，生成结果追加到编辑器末尾
   */
  async function generateWriting() {
    if (isGenerating.value) return
    if (!writingInstruction.value.trim()) {
      message.warning('请输入创作指令')
      return
    }
    pushSnapshot()
    const input = await buildWeaverInput(writingInstruction.value)
    await streamToEditor(input)
  }

  /**
   * 续写模式生成（从有到更多）
   * 读取编辑器当前内容作为上下文，生成风格一致、情节连贯的后续文本
   * 生成期间编辑器锁定
   */
  async function generateContinue(customContext?: string) {
    if (isGenerating.value) return
    const cursorContext = customContext || useWritingStore().editorContent || ''
    if (!cursorContext.trim()) {
      message.warning('编辑器中没有内容，无法续写')
      return
    }
    pushSnapshot()
    const input = await buildWeaverInput(cursorContext)
    await streamToEditor(input)
  }

  /**
   * 仿写模式生成（从彼到此）
   * 用户提供外部文本，AI 在保留核心信息和情节结构前提下用当前项目设定和风格改写
   * 编辑器已有内容不被参考，生成结果追加到编辑器末尾
   */
  async function generateRewrite() {
    if (isGenerating.value) return
    if (!rewriteSourceText.value.trim()) {
      message.warning('请粘贴待仿写的文本')
      return
    }
    pushSnapshot()
    const input = await buildWeaverInput(rewriteSourceText.value)
    await streamToEditor(input)
  }

  // ===== SubTask 2.3: 预设方案 =====
  /**
   * 应用预设方案，仅设置预设中包含的控制项值
   * 不覆盖 freeCreationInstruction / forbiddenElements / forcedWorldbookEntryIds / characterIntentions / characterRelationPairs
   * 支持内置预设（PRESETS）和深度分析提取的预设（extractedPresets）
   */
  function applyPreset(name: string) {
    // 优先匹配内置预设
    const builtin = PRESETS[name]
    if (builtin) {
      Object.entries(builtin).forEach(([key, value]) => {
        if ((SLIDER_KEYS as readonly string[]).includes(key)) {
          value = snapToTier(Number(value))
        }
        ;(controlItems.value as Record<string, unknown>)[key] = value
      })
      return
    }
    // 其次匹配深度分析提取的预设
    const extracted = extractedPresets.value.find(p => p.name === name)
    if (extracted && extracted.controlItems) {
      Object.entries(extracted.controlItems).forEach(([key, value]) => {
        if ((SLIDER_KEYS as readonly string[]).includes(key)) {
          value = snapToTier(Number(value))
        }
        ;(controlItems.value as Record<string, unknown>)[key] = value
      })
    }
  }

  /**
   * 加载深度分析提取的预设方案列表（项目切换时调用）
   * @param projectId 当前项目 ID
   */
  async function loadExtractedPresets(projectId: string) {
    if (!projectId || projectId === 'default-project') {
      extractedPresets.value = []
      return
    }
    try {
      const list = await window.silly.preset.list(projectId)
      extractedPresets.value = (list || []).map(p => ({
        id: p.id,
        name: p.name,
        description: p.description || '',
        controlItems: p.controlItems || {},
      }))
    } catch (e) {
      reportError('CreationStore', '加载提取的预设', e, false)
      extractedPresets.value = []
    }
  }

  // ===== SubTask 2.4: 配置快照 =====
  /**
   * 深拷贝当前 controlItems 推入快照栈，最多保留 10 个
   */
  function pushSnapshot() {
    const snapshot = JSON.parse(JSON.stringify(controlItems.value)) as typeof DEFAULT_CONTROL_ITEMS
    configSnapshots.value.push(snapshot)
    if (configSnapshots.value.length > 10) {
      configSnapshots.value.shift()
    }
  }

  /**
   * 弹出并返回最近一个快照（供编辑器撤销时调用），栈空返回 null
   */
  function popSnapshot(): typeof DEFAULT_CONTROL_ITEMS | null {
    if (configSnapshots.value.length === 0) return null
    return configSnapshots.value.pop() ?? null
  }

  // ===== SubTask 2.6: 取消生成 =====
  /**
   * 取消当前生成：终止 IPC 流、恢复编辑器到生成前状态、重置标志
   */
  function cancelGeneration() {
    // 自增 token 使在途回调失效，防止 onDone 追加内容到输出区
    generationGuard.acquire()
    // Task 2 BUG-1: 标记取消，onDone 中据此跳过评估条显示
    wasCancelled.value = true
    // Task 2 BUG-3: 自增微调 token，丢弃在途微调回调
    refineGuard.acquire()

    // Task 10: 本地标记表示流式尚未真正开始（无真实 taskId），跳过 IPC 取消
    if (currentTaskId.value && !currentTaskId.value.startsWith('local-')) {
      if (window.silly.ai.cancel) {
        window.silly.ai.cancel(currentTaskId.value).catch((e: unknown) => {
          reportError('CreationStore', '取消生成', e, false)
        })
      } else {
        console.warn('[CreationStore] window.silly.ai.cancel 不可用，无法终止生成')
      }
    }

    // 输出区模式下取消只需清空输出区，无需恢复编辑器（生成期间未修改 editorContent）
    outputContent.value = ''
    isGenerating.value = false
    const writingStore = useWritingStore()
    writingStore.setGenerating(false)
    generatedWordCount.value = 0
    currentTaskId.value = ''
  }

  // ===== SubTask 2.7: 结果评估 =====
  /**
   * 设置评估结果；不满意时基于当前 controlItems 生成启发式建议。
   *
   * Task 77: 设计说明 — 此处采用本地启发式评估而非调用 LLM，原因如下：
   * 1. controlItems 是确定性数值/枚举，规则冲突可在本地高效检测（如"快节奏+长段落"冲突）
   * 2. 评估反馈需要即时响应（<100ms），LLM 调用会引入 3-10s 延迟，影响用户体验
   * 3. 深度分析模块（DeepAnalysisPanel）已提供完整的 LLM 评估能力（runEvaluate），
   *    包含角色字段完整率、深度达标率、世界书 P0/P1/P2 分布等多维度评估
   * 4. 本地启发式评估专注于控制项冲突检测，与 LLM 评估互补而非替代
   */
  function evaluateResult(rating: 'satisfied' | 'neutral' | 'unsatisfied') {
    evaluationResult.value = rating
    if (rating === 'unsatisfied') {
      const items = controlItems.value
      let suggestion = '建议尝试调整叙事节奏或情绪基调后重新生成'
      if (items.dialogueRatio >= 10 && items.plotDirection === '场景描写') {
        suggestion = "当前对话比例极高但剧情走向为场景描写，建议降低对话比例或切换为'对话展开'"
      } else if (items.infoDensity <= 0 && items.plotDirection === '情节推进') {
        suggestion = '当前信息释放密度极低但剧情走向为情节推进，建议提高信息释放密度以支撑情节推进'
      } else if (items.dialogueRatio > 7 && items.emotionalTone === '悬疑') {
        suggestion = '对话过多可能削弱悬疑感，建议降低对话比例'
      } else if (items.narrativePace >= 7.5 && items.paragraphLengthPreference === '长段落为主') {
        suggestion = '快节奏与长段落冲突，建议改为短段落'
      } else if (items.plotTwistIntensity >= 7.5 && items.emotionalTone === '舒缓') {
        suggestion = '高强度转折与舒缓基调冲突，建议调整其一'
      }
      evaluationSuggestion.value = suggestion
    }
  }

  // ===== SubTask 2.8: 微调 =====
  /**
   * 基于当前编辑器内容末尾进行微调，结果追加到 editorContent 末尾
   */
  async function refineResult(instruction: string) {
    if (isGenerating.value || isRefining.value) return
    isRefining.value = true
    // BUG-3: 竞态保护 token，cancelGeneration 中自增以丢弃在途微调
    const myToken = refineGuard.acquire()
    try {
      // 基于输出区内容进行微调，结果写回输出区
      // 微调指令已通过 userInput 显式传递，不需要 ContextWeaver 再注入【仿写任务】前缀
      // （修复：原代码覆写 creationMode='rewrite' 会与微调指令双重冲突，已移除）
      const source = outputContent.value.slice(-OUTPUT_CONTEXT_MAX_CHARS)
      const userInput = `请基于以下内容进行微调：${instruction}\n\n【当前内容】\n${source}`
      const input = await buildWeaverInput(userInput, 'writing')
      // 深拷贝避免 Vue reactive proxy 无法跨 IPC 序列化
      const plainInput = JSON.parse(JSON.stringify(input))
      // 微调前清空输出区，准备接收流式输出
      outputContent.value = ''
      await window.silly.ai.callStream(
        { type: 'create' as AiTaskType, input: plainInput, maxTokens: 8192 },
        (chunk: string) => {
          if (!refineGuard.isValid(myToken)) return
          outputContent.value += chunk
        },
        (fullText: string) => {
          if (!refineGuard.isValid(myToken)) return
          if (fullText) {
            const cleaned = fullText.replace(/\{\{char(?::[^}]+)?\}\}/g, '')
            outputContent.value = cleaned
          }
        },
        (error: string) => {
          if (!refineGuard.isValid(myToken)) return
          reportError('CreationStore', '微调', error)
        }
      )
    } catch (err) {
      if (!refineGuard.isValid(myToken)) return
      reportError('CreationStore', '微调', err)
    } finally {
      if (refineGuard.isValid(myToken)) {
        isRefining.value = false
      }
    }
  }

  // ===== 输出区操作 =====
  /**
   * 将输出区内容追加到编辑器，并清空输出区
   */
  function appendToEditor() {
    if (!outputContent.value.trim()) return
    const writingStore = useWritingStore()
    // OMNI-H0015: 通过 writingStore action 修改 editorContent/isDirty，避免直接变更 store 状态
    writingStore.setEditorContent(writingStore.editorContent + outputContent.value)
    // DYN-0003: 立即触发防抖自动保存，避免依赖 EditorSurface 的 watch（组件卸载期间 watch 失效，3 秒防抖窗口内崩溃会丢失内容）
    writingStore.scheduleAutoSave()
    outputContent.value = ''
  }

  /**
   * 清空输出区
   */
  function clearOutput() {
    outputContent.value = ''
  }

  // OMNI-H0016: 设置仿写源文本的 action，供 writingStore.polishText 调用，避免直接变更 store 状态
  function setRewriteSourceText(text: string) {
    rewriteSourceText.value = text
  }

  // DYN-0023: 设置场景地点的 action，供 ControlPanel 等组件调用，避免直接变更 store 状态
  function setSceneLocation(location: string) {
    sceneLocation.value = location
  }

  // OMNI-H0017: 暴露 generationGuard 的 acquire 方法，供 writingStore.abortInFlightRequests 调用
  function acquireGenerationGuard() {
    generationGuard.acquire()
  }

  // ===== Task 2: 草稿持久化 =====
  /**
   * 保存当前创作状态为草稿到 DB
   * 防抖自动保存 + resetControlItems 调用
   * Vue reactive proxy 对象通过 JSON 深拷贝为普通对象后再 IPC 序列化
   */
  async function saveDraft() {
    const writingStore = useWritingStore()
    const projectId = writingStore.currentProjectId
    if (!projectId || projectId === 'default-project') return
    try {
      const draft = {
        currentMode: currentMode.value,
        controlItems: JSON.parse(JSON.stringify(controlItems.value)),
        writingInstruction: writingInstruction.value,
        rewriteSourceText: rewriteSourceText.value,
      }
      await window.silly.creation.saveDraft(projectId, draft)
    } catch (err) {
      reportError('CreationStore', '保存草稿', err, false)
    }
  }

  /**
   * 从 DB 加载草稿，恢复创作状态
   * 竞态保护：loadDraftId 自增，过期结果丢弃
   * isLoadingDraft 标志在加载期间设为 true，防抖 watch 据此跳过保存
   */
  async function loadDraft(projectId: string) {
    if (!projectId) return
    const reqId = ++loadDraftId.value
    isLoadingDraft.value = true
    try {
      const result = await window.silly.creation.loadDraft(projectId)
      if (reqId !== loadDraftId.value) return  // 丢弃过期结果
      if (result.success && result.draft) {
        currentMode.value = result.draft.currentMode
        // 深度合并：先用默认值兜底，再覆盖草稿中的值
        controlItems.value = { ...DEFAULT_CONTROL_ITEMS, ...result.draft.controlItems }
        // 滑块字段吸附到档位（0/2.5/5/7.5/10），防止旧草稿存有非档位值
        for (const key of SLIDER_KEYS) {
          if (typeof controlItems.value[key] === 'number') {
            controlItems.value[key] = snapToTier(controlItems.value[key])
          }
        }
        writingInstruction.value = result.draft.writingInstruction || ''
        rewriteSourceText.value = result.draft.rewriteSourceText || ''
      } else {
        // 无草稿时重置为默认值（不调用 resetControlItems，避免触发 saveDraft 循环）
        controlItems.value = {
          ...DEFAULT_CONTROL_ITEMS,
          characterIntentions: {},
          characterRelationPairs: [],
          forbiddenElements: [],
          forcedWorldbookEntryIds: [],
        }
        writingInstruction.value = ''
        rewriteSourceText.value = ''
        currentMode.value = 'writing'
      }
    } catch (err) {
      reportError('CreationStore', '加载草稿', err, false)
    } finally {
      if (reqId === loadDraftId.value) {
        isLoadingDraft.value = false
      }
    }
  }

  // ===== Task 2 BUG-2: 撤销监听（popSnapshot 接通）=====
  // 模块级变量保存当前撤销监听器引用，注册新监听前先移除旧的
  let currentUndoListener: ((e: KeyboardEvent) => void) | null = null

  /**
   * 注册一次性 Ctrl+Z 监听，撤销时弹出上一个配置快照
   * 生成成功（非取消）后调用；再次生成前移除旧监听再注册新的
   */
  function setupUndoListener() {
    // 移除旧的监听器
    if (currentUndoListener) {
      window.removeEventListener('keydown', currentUndoListener)
      currentUndoListener = null
    }
    const handleKeydown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        const snapshot = popSnapshot()
        if (snapshot) {
          controlItems.value = JSON.parse(JSON.stringify(snapshot))
        }
        window.removeEventListener('keydown', handleKeydown)
        currentUndoListener = null
      }
    }
    currentUndoListener = handleKeydown
    window.addEventListener('keydown', handleKeydown)
  }

  // ===== Task 2: 监听项目切换，加载草稿 =====
  const writingStore = useWritingStore()
  watch(() => writingStore.currentProjectId, (newId, oldId) => {
    if (newId && newId !== oldId) {
      void loadDraft(newId)
    }
  })

  // ===== Task 2: 防抖自动保存（3 秒静默后落盘）=====
  let saveDraftTimer: ReturnType<typeof setTimeout> | null = null
  watch([controlItems, writingInstruction, rewriteSourceText, currentMode], () => {
    // 加载草稿期间跳过保存，避免循环
    if (isLoadingDraft.value) return
    if (saveDraftTimer) clearTimeout(saveDraftTimer)
    saveDraftTimer = setTimeout(() => { void saveDraft() }, SAVE_DRAFT_DEBOUNCE_MS)
  }, { deep: true })

  return {
    currentMode,
    controlItems,
    isGenerating,
    writingInstruction,
    rewriteSourceText,
    // SubTask 2.2
    conflicts,
    // SubTask 2.4
    configSnapshots,
    // SubTask 2.5
    generatedWordCount,
    // SubTask 2.6
    currentTaskId,
    // SubTask 2.7
    evaluationResult,
    evaluationSuggestion,
    // SubTask 2.8
    isRefining,
    // Task 2: 草稿持久化 & bug 修复
    loadDraftId,
    isLoadingDraft,
    wasCancelled,
    showEvaluation,
    generatingMode,
    // 输出区
    outputContent,
    // DYN-0023: 场景地点
    sceneLocation,
    // 深度分析提取的预设
    extractedPresets,
    // Actions
    setMode,
    resetControlItems,
    isControlModified,
    applyPreset,
    loadExtractedPresets,
    pushSnapshot,
    popSnapshot,
    cancelGeneration,
    evaluateResult,
    refineResult,
    generateWriting,
    generateContinue,
    generateRewrite,
    // 公共构建器（供 writing.ts polishText/generateBranches 复用）
    buildWeaverInput,
    // 输出区操作
    appendToEditor,
    clearOutput,
    // OMNI-H0016: 仿写源文本 setter
    setRewriteSourceText,
    // DYN-0023: 场景地点 setter
    setSceneLocation,
    // OMNI-H0017: generationGuard acquire 暴露
    acquireGenerationGuard,
    // Task 2: 草稿持久化 actions
    loadDraft,
    saveDraft,
  }
})
