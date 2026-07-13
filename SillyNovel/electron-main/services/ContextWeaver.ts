// electron-main/services/ContextWeaver.ts
// 上下文编织器入口:纯函数,负责将场景、角色、世界书、历史等组装为 LLM 可用的 system/user 消息
// 与研发纲要 §5.2 一致
// O-16: 子模块化拆分,实现迁移至 context-weaver/ 子目录,本文件仅保留 weaveContext 编排逻辑

import type {
  ChatMessage, CharacterCard, WorldbookEntry, WorldbookRelation,
  ContextWeaverInput, ContextWeaverOutput,
} from '../types'
import { logger } from './Logger'
// H0001 修复: 移除 ConfigStore 直读依赖,prefix 配置由 IPC 层注入到 ContextWeaverInput
// O-08: sampleTextToMessages 提取到 shared(主进程跨上下文导入)
import { sampleTextToMessages } from '../../src/shared/sampleText'

// O-16: 从子模块导入
import {
  MODULE_NAME, MAX_TOKENS, GLOBAL_DIRECTIVE, L1_DIRECTIVES,
  sortWorldbook, estimateTokens,
} from './context-weaver/utils'
// H0001 修复: 世界书触发逻辑提取到独立选择器,ContextWeaver 仅负责消息编排
import { triggerWorldbookEntries } from './context-weaver/worldbookSelector'
import {
  buildSceneState, buildL1Block, buildL2Block, buildL3Block,
  buildGuidanceLayer, buildTempInstructions, buildTheaterInstructions,
} from './context-weaver/system-builders'
import { buildSliderInstruction } from './context-weaver/slider-instructions'
import {
  ARBITRATION_FRAMEWORK_PREAMBLE, ARBITRATION_FRAMEWORK_L2_HEADER,
  ARBITRATION_FRAMEWORK_L3_HEADER, ARBITRATION_FRAMEWORK_L4_EPILOGUE,
  shouldInjectArbitrationFramework,
} from './context-weaver/arbitration'
import {
  replacePlaceholders, buildUserNonHistoryParts,
} from './context-weaver/user-message'

// 对外重新导出(保持入口完整性)
export type { ContextWeaverInput, ContextWeaverOutput }
export { replacePlaceholders }

// H0001 修复: triggerWorldbookEntries 已提取到 ./context-weaver/worldbookSelector.ts

/**
 * 构建 system 消息(12 层组装)
 * System 消息 12 层组装顺序（project_memory 规定）：
 * 1. 全局指令（globalInstructions）          → GLOBAL_DIRECTIVE 常量
 * 2. 自定义前缀（customSystemPrefix）         → input.customSystemPrefix (IPC层注入)
 * 3. L1 去 AI 指令                            → L1_DIRECTIVES[safeAiLevel]
 * 4. 风格角色描述（styleRole）                → input.styleRole.description
 * 5. 裁决框架 PREAMBLE                        → ARBITRATION_FRAMEWORK_PREAMBLE
 * 6. L1 block（叙事约束指纹五字段）            → buildL1Block
 * 7. L2 HEADER                                → ARBITRATION_FRAMEWORK_L2_HEADER
 * 8. L2 block（角色卡 + system 世界书 + 临时指令）→ buildL2Block
 * 9. L3 HEADER                                → ARBITRATION_FRAMEWORK_L3_HEADER
 * 10. L3 block（技术性/结构性/作者思想指纹）    → buildL3Block
 * 11. L4 EPILOGUE                             → ARBITRATION_FRAMEWORK_L4_EPILOGUE
 * 12. guidance 层（理念传递指导）              → buildGuidanceLayer
 * @returns 拼接后的 system 消息字符串
 */
function buildSystemMessages(
  input: ContextWeaverInput,
  safeActiveCharacters: CharacterCard[],
  safeAiLevel: 'off' | 'light' | 'medium' | 'heavy',
  triggeredEntries: WorldbookEntry[]
): string {
  const systemParts: string[] = []

  // 1. 全局指令(固定文本常量)
  systemParts.push(GLOBAL_DIRECTIVE)

  // 2. 自定义系统前缀（H0001 修复: 由 IPC 层从 ConfigStore 读取后注入到 input）
  const prefixEnabled = input.customPrefixEnabled ?? false
  const prefixText = input.customSystemPrefix ?? ''
  if (prefixEnabled && prefixText && prefixText.trim()) {
    systemParts.push(prefixText.trim())
    logger.debug(MODULE_NAME, `customSystemPrefix injected, length=${prefixText.length}`)
  }

  // 3. L1 去 AI 注入(按 aiLevel 强度选择固定文本块,空字符串时跳过)
  const l1Directive = L1_DIRECTIVES[safeAiLevel]
  if (l1Directive) {
    systemParts.push(l1Directive)
  }

  // 4. 风格角色描述(仅当非空时注入)
  if (input.styleRole && input.styleRole.description) {
    systemParts.push(input.styleRole.description)
  }

  // 5-11. 裁决框架 + 各层级指令块注入
  const shouldInjectFramework = shouldInjectArbitrationFramework(input, triggeredEntries.length, prefixEnabled, prefixText)

  // 预处理 system 位置世界书条目（按 priority 降序 + title 字母序升序稳定排序）
  const systemEntries = sortWorldbook(
    triggeredEntries.filter(e => e.injectPos === 'system')
  )

  // 创作模块:构建临时创作指令文本(供 L2 指令块注入)
  const tempInstructions = buildTempInstructions(input.tempCreationInstructions, input.freeCreationInstruction, input.activeCharacters)

  // 剧场模块:构建推演临时指令文本(供 L2 指令块注入)
  const theaterInstructions = buildTheaterInstructions(input.theaterControls, input.activeCharacters)

  if (shouldInjectFramework) {
    // 5. 注入裁决框架前半部分（到 L1 说明）
    systemParts.push(ARBITRATION_FRAMEWORK_PREAMBLE)

    // 6. L1 指令块（叙事约束指纹五字段 + 禁止元素临时补充约束）
    systemParts.push(buildL1Block(input.styleRole, input.forbiddenElements))

    // 7. L2 说明
    systemParts.push(ARBITRATION_FRAMEWORK_L2_HEADER)

    // 8. L2 指令块（角色卡信息 + system 位置世界书条目 + 临时创作指令 + 剧场推演指令）
    systemParts.push(buildL2Block(safeActiveCharacters, systemEntries, input.scene, tempInstructions, theaterInstructions))

    // 9. L3 说明
    systemParts.push(ARBITRATION_FRAMEWORK_L3_HEADER)

    // 10. L3 指令块（技术性风格指纹 + 结构性子风格 + 作者思想指纹）
    systemParts.push(buildL3Block(input.styleRole))

    // 11. L4 说明 + 最高原则
    systemParts.push(ARBITRATION_FRAMEWORK_L4_EPILOGUE)
  } else {
    // 不注入裁决框架，但仍按 L1→L2→L3 顺序注入各层级指令块（无层级标题包裹）
    // 注意：当 shouldInjectFramework 为 false 时，各层级实际上都为空
    // 但为安全起见仍尝试注入
    const l1 = buildL1Block(input.styleRole, input.forbiddenElements)
    if (l1 && l1 !== '本层级无指令') systemParts.push(l1)
    const l2 = buildL2Block(safeActiveCharacters, systemEntries, input.scene, tempInstructions, theaterInstructions)
    if (l2 && l2 !== '本层级无指令') systemParts.push(l2)
    const l3 = buildL3Block(input.styleRole)
    if (l3 && l3 !== '本层级无指令') systemParts.push(l3)
  }

  // 12. 理念传递指导层（功能一，在 L3 之后、user 消息之前）
  const guidanceLayer = buildGuidanceLayer(input.styleRole)
  if (guidanceLayer) {
    systemParts.push(guidanceLayer)
  }

  // 13. 创作风格指令（滑块档位化提示词，独立 system 消息块）
  // OMNI-H0019: 剧场模式(theaterControls 存在)时代码层面强制跳过滑块注入，不依赖 IPC 层兜底
  if (!input.theaterControls) {
    const sliderInstruction = buildSliderInstruction(input.tempCreationInstructions)
    if (sliderInstruction) {
      systemParts.push(sliderInstruction)
    }
  }

  // Task 10 (DYN-0027): 注入 coherence 连贯性指令
  // 读取 styleRole.config.coherence (0-10, 默认 5)，仅在偏离中值时注入指令
  const coherence = input.styleRole?.config?.coherence
  if (typeof coherence === 'number' && !Number.isNaN(coherence)) {
    if (coherence >= 7.5) {
      systemParts.push('- 文本连贯性要求：高，保持段落间逻辑紧密衔接，避免跳跃')
    } else if (coherence <= 2.5) {
      systemParts.push('- 文本连贯性要求：低，允许意识流式跳跃叙述')
    }
  }

  // Task 51: 过滤掉空字符串/纯空白字符串,避免 LLM 收到空消息段落
  return systemParts.filter(s => s && s.trim()).join('\n\n')
}

/**
 * 截断历史消息(totalTokens 超限时从最早条目移除,保留最新 10 轮 = 20 条消息)
 * @param history 原始历史消息
 * @param maxTokens history 可用 token 预算(MAX_TOKENS - systemTokens - userNonHistoryTokens)
 * @returns 截断后的历史消息数组
 */
function truncateHistory(history: ChatMessage[], maxTokens: number): ChatMessage[] {
  let recentHistory: ChatMessage[] = [...history]
  let historyTokens = 0
  for (const msg of recentHistory) {
    historyTokens += Math.ceil(`${msg?.speaker || msg?.role || 'unknown'}: ${msg?.content || ''}`.length / 4)
  }

  // 若 history token 超过可用预算,从 history 最早开始截断,保留最近 10 轮（20 条消息）以留出更多截断空间
  if (historyTokens > maxTokens && recentHistory.length > 0) {
    const minKeep = Math.min(20, recentHistory.length)
    let removedCount = 0
    let savedTokens = 0
    while (recentHistory.length > minKeep && historyTokens > maxTokens) {
      const removed = recentHistory.shift()!
      const removedTokens = Math.ceil(`${removed?.speaker || removed?.role || 'unknown'}: ${removed?.content || ''}`.length / 4)
      historyTokens -= removedTokens
      savedTokens += removedTokens
      removedCount++
    }
    logger.info(
      MODULE_NAME,
      `Token 超限(total > ${MAX_TOKENS}),已从最早历史截断:移除 ${removedCount} 条,节省 ${savedTokens} tokens,剩余 history=${recentHistory.length} 条`
    )
  }

  return recentHistory
}

/**
 * 打包最终 ChatMessage[] 数组(三区架构)
 * 第一区:不可变前缀(system 消息)
 * 第二区:半稳定区(sampleText few-shot 示例)
 * 第三区:只追加日志(历史消息原样 + 当前 user 消息)
 */
function assembleMessages(
  systemMessage: string,
  sampleText: string | undefined,
  history: ChatMessage[],
  userMessage: string
): ChatMessage[] {
  const messages: ChatMessage[] = []
  if (systemMessage) {
    messages.push({ role: 'system', content: systemMessage })
  }
  // D11: 若 styleRole.sampleText 非空,解析为 user/assistant 对话消息并注入(few-shot 示例)
  // 注入位置在 system 之后、历史消息之前,作为风格示范
  if (sampleText) {
    const sampleMessages = sampleTextToMessages(sampleText)
    for (const msg of sampleMessages) {
      messages.push(msg)
    }
  }
  // 历史消息原样追加(不重新拼接,保持字节稳定以命中前缀缓存)
  for (const msg of history) {
    messages.push({
      role: (msg.role as 'user' | 'assistant' | 'system') || 'user',
      content: msg.content || '',
    })
  }
  // 当前 user 消息(含场景 + author_note + userInput)
  messages.push({ role: 'user', content: userMessage })
  return messages
}

/**
 * 上下文编织主入口
 * 纯函数,仅通过 logger 产生副作用
 * @param input 上下文输入
 * @returns 编织后的 system/user 消息及元数据
 */
export function weaveContext(input: ContextWeaverInput): ContextWeaverOutput {
  const startTime = Date.now()

  // 防御性检查:input 为 undefined/null 时使用最小有效上下文兜底,避免崩溃
  if (!input) {
    logger.warn(MODULE_NAME, 'weaveContext 接收到空 input,使用最小有效上下文兜底')
    input = {
      projectId: '', chapterId: '',
      scene: { chapterId: '', chapterTitle: '未命名章节', location: '', presentCharacters: [], mode: 'ask' },
      activeCharacters: [], worldbookEntries: [], history: [],
      userInput: '', aiLevel: 'light', creationMode: 'writing',
    }
  }

  // 创作模块:creationMode 默认 'writing'(兼容现有调用方,创作模块显式传递)
  const creationMode: 'writing' | 'continue' | 'rewrite' =
    input.creationMode === 'continue' || input.creationMode === 'rewrite' ? input.creationMode : 'writing'

  // 防御性检查:确保关键字段为数组,避免 .map()/.filter() 崩溃
  const safeHistory = Array.isArray(input.history) ? input.history : []
  const safeActiveCharacters = Array.isArray(input.activeCharacters) ? input.activeCharacters : []
  const safeWorldbookEntries = Array.isArray(input.worldbookEntries) ? input.worldbookEntries : []
  const safeUserInput = typeof input.userInput === 'string' ? input.userInput : ''
  // C19: 兼容 'off' 档位,非有效值时降级为 'light'
  const safeAiLevel: 'off' | 'light' | 'medium' | 'heavy' =
    input.aiLevel === 'off' || input.aiLevel === 'medium' || input.aiLevel === 'heavy' ? input.aiLevel : 'light'

  logger.info(MODULE_NAME, `开始编织上下文:project=${input.projectId || 'undefined'}, chapter=${input.chapterId || 'undefined'}`)

  // ===== 预处理:将历史转换为字符串数组,用于世界书触发判断 =====
  const historyStrings: string[] = safeHistory.map(m => `${m?.speaker || m?.role || 'unknown'}: ${m?.content || ''}`)
  const triggerContext = { userInput: safeUserInput, history: historyStrings, sceneLocation: input.scene?.location || '' }

  // ===== 收集所有被触发的世界书条目 =====
  const triggeredEntries = triggerWorldbookEntries(input, safeWorldbookEntries, triggerContext)

  // ===== 构建系统消息(12 层组装) =====
  const systemMessage = buildSystemMessages(input, safeActiveCharacters, safeAiLevel, triggeredEntries)

  // ===== 准备用户消息各部分(缓存命中率优化:三区架构第三区——只追加日志) =====
  const sceneState = buildSceneState(input.scene)
  const authorNoteEntries = sortWorldbook(
    triggeredEntries.filter(e => e.injectPos === 'author_note')
  )
  let userInputProcessed = replacePlaceholders(safeUserInput, input)
  // 创作模块:rewrite 模式在 userInput 前追加系统风格转换指令
  if (creationMode === 'rewrite' && userInputProcessed.trim()) {
    userInputProcessed = `【仿写任务】请按照当前风格指纹和叙事约束重写以下文本，保留核心信息和结构，用当前项目的角色和世界观重新表达。\n\n【待仿写原文】\n${userInputProcessed}`
  }

  // ===== P2 关系网络触发性检索:遍历 activeCharacters 两两组合,检索关系连线 =====
  const relations = Array.isArray(input.worldbookRelations) ? input.worldbookRelations : []
  const activeCharIds = safeActiveCharacters.map(c => c.id).filter(Boolean)
  const activeCharNames = safeActiveCharacters.map(c => c.name).filter(Boolean)
  const matchedRelations: WorldbookRelation[] = []
  for (const rel of relations) {
    // 检查两个角色是否都在 activeCharacters 中(按 ID 或名称匹配)
    const aInScene = activeCharIds.includes(rel.charAId) || activeCharNames.includes(rel.charAName)
    const bInScene = activeCharIds.includes(rel.charBId) || activeCharNames.includes(rel.charBName)
    if (aInScene && bInScene) {
      matchedRelations.push(rel)
    }
  }
  if (matchedRelations.length > 0) {
    logger.debug(MODULE_NAME, `P2 关系网络注入: ${matchedRelations.length} 条连线`)
  }

  // ===== Token 估算与截断(SubTask 11.3: 实际截断,而非仅记日志) =====
  const systemTokens = estimateTokens(systemMessage)
  // 非 history 部分的用户内容 token(场景 + author_note 条目 + 用户输入)
  // P0 宪法层裁决应覆盖所有触发的 P0 条目(含 system 与 author_note 位置),而非仅 system 位置
  const p0Entries = triggeredEntries.filter(e => e.priority === 'p0')
  const userNonHistoryParts = buildUserNonHistoryParts(sceneState, authorNoteEntries, matchedRelations, p0Entries, userInputProcessed)
  const userNonHistoryTokens = estimateTokens(userNonHistoryParts.join('\n\n'))
  // history 可用 token 预算 = MAX_TOKENS - system - userNonHistory
  const availableTokensForHistory = MAX_TOKENS - systemTokens - userNonHistoryTokens
  if (availableTokensForHistory <= 0) {
    logger.warn(MODULE_NAME, `System + user tokens (${systemTokens + userNonHistoryTokens}) already exceed MAX_TOKENS (${MAX_TOKENS}), returning minKeep history only`)
  }
  const recentHistory = truncateHistory(safeHistory, availableTokensForHistory)

  // ===== 拼接最终 user 消息(不含 history,history 作为独立 messages 元素追加) =====
  const userMessage = userNonHistoryParts.join('\n\n')

  // 最终汇总:对截断后的完整 history 做一次精确 encode,得到准确 historyTokens
  const historyFullText = recentHistory
    .map(m => `${m?.speaker || m?.role || 'unknown'}: ${m?.content || ''}`)
    .join('\n')
  const historyTokens = estimateTokens(historyFullText)
  // 重新精确计算最终 user 消息 token(含 \n\n 分隔符)
  const userTokens = estimateTokens(userMessage)
  const totalTokens = systemTokens + userTokens + historyTokens

  const weaverDurationMs = Date.now() - startTime
  logger.info(
    MODULE_NAME,
    `上下文编织完成:system=${systemTokens}t, user=${userTokens}t, history=${historyTokens}t, total=${totalTokens}t, 耗时=${weaverDurationMs}ms`
  )

  // ===== 打包为 ChatMessage[] 数组 =====
  const messages = assembleMessages(systemMessage, input.styleRole?.sampleText, recentHistory, userMessage)

  return {
    messages,
    triggeredEntries,
    estimatedTokens: totalTokens,
    metadata: {
      totalTokens,
      systemTokens,
      userTokens,
      weaverDurationMs,
    },
  }
}
