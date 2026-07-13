// electron-main/workers/distill-worker-entry.ts
//
// ============================================================
// 研发纲要 R-08 红线约束
// ============================================================
// 本文件运行在 Worker Thread 中,仅执行纯计算任务:
//   - 文本切分(segmentation)
//   - JSON 解析容错(parseCharacterJson/parseWorldbookJson/parseStyleJson)
//   - 结果去重(deduplicateCharacters/deduplicateWorldbookEntries)
//   - 通过 parentPort 请求主进程调用 LLM(不直接联网)
//
// 严禁导入以下模块(违反将导致 Worker 线程崩溃或安全风险):
//   - DatabaseService / ConfigStore / 任何 services 目录下的服务
//   - 任何 Electron API(electron、app、BrowserWindow、ipcMain 等)
//   - Logger(Worker 中只能使用 console.log / console.error)
//   - LLMService / 网络请求模块(纯计算,不触网)
//
// 主进程负责:
//   1. 接收 Worker 的 llm-request 消息,调用 LLMService
//   2. 将 LLM 响应文本通过 llm-response 消息回传 Worker
//   3. Worker 完成解析后,主进程负责写入 DatabaseService
// ============================================================

import { parentPort, type MessagePort } from 'worker_threads'
import type { CharacterCard, WorldbookEntry, StyleFingerprint, StyleDistillResult, NarrativeConstraint, DistillMode, DistillResult, PresetCard } from '../types'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'
// O-09: 类型守卫统一到 electron-main/types/guards
import { isCharacterResult, isWorldbookResult, isStyleResult, isPresetResult } from '../types/guards'
// Re-export 保持 main.ts 导入路径不变
export { isCharacterResult, isWorldbookResult, isStyleResult, isPresetResult }

// Task 12: 追踪活跃的 LLM 请求超时定时器,process.exit 前统一清理避免残留
const pendingTimers = new Set<NodeJS.Timeout>()

// 清理所有 pending 定时器(process.exit 前调用,确保无定时器残留)
function clearAllPendingTimers(): void {
  for (const t of pendingTimers) {
    clearTimeout(t)
  }
  pendingTimers.clear()
}

// ============================================================
// 消息类型定义(Worker ↔ 主进程通信协议)
// ============================================================

// 主进程 → Worker:蒸馏请求(原始小说文本 + 现有角色 + API 配置 + 系统提示词 + 蒸馏模式)
interface DistillRequest {
  sourceText: string
  existingCharacters: CharacterCard[]
  apiConfig: any
  systemPrompt: string
  mode: DistillMode
  existingWorldbook?: WorldbookEntry[]
  // 深度分析动态分段增强:模型提供者,用于决定分段上限
  // 优先从 apiConfig.modelProvider 读取,此字段作为补充透传通道
  modelProvider?: 'cloud' | 'local'
}

// Worker → 主进程:LLM 调用请求
interface LlmRequestMessage {
  type: 'llm-request'
  payload: {
    requestId: string
    messages: Array<{ role: string; content: string }>
    apiConfig: any
  }
}

// 主进程 → Worker:LLM 调用响应
interface LlmResponseMessage {
  type: 'llm-response'
  payload: {
    requestId: string
    text?: string
    error?: string
  }
}

// P0-02: Worker → 主进程:对话示例补全请求
interface DialogueCompletionRequestMessage {
  type: 'dialogue-completion-request'
  payload: {
    requestId: string
    character: { name: string; role?: string; corePersona?: string; alias?: string; appearanceJson?: any; sceneSlices?: any[]; fieldGroups?: any[] }
    apiConfig: any
  }
}

// P0-02: 主进程 → Worker:对话示例补全响应
interface DialogueCompletionResponseMessage {
  type: 'dialogue-completion-response'
  payload: {
    requestId: string
    dialogues?: Array<{ speaker: string; text: string }>
    error?: string
  }
}

// Worker → 主进程:蒸馏最终响应
interface DistillResponse {
  success: boolean
  mode: DistillMode
  result?: DistillResult
  error?: string
}

// Task 2: 三种蒸馏模式返回类型独立接口(主进程按 mode 分派时使用)
export interface CharacterDistillResponse {
  success: boolean
  mode: 'character'
  result?: CharacterCard[]
  error?: string
}
export interface WorldbookDistillResponse {
  success: boolean
  mode: 'worldbuilding'
  result?: WorldbookEntry[]
  error?: string
}
export interface StyleDistillResponse {
  success: boolean
  mode: 'style'
  result?: StyleDistillResult
  error?: string
}

// Task 10: Worker → 主进程:蒸馏阶段进度推送
interface DistillProgressMessage {
  type: 'progress'
  stage: string
  percent: number
  message: string
}

// 分段级进度消息:每个分段 LLM 调用完成后推送,前端可展示 current/total 进度
interface SegmentProgressMessage {
  type: 'segment-progress'
  current: number
  total: number
}

/**
 * Task 10: 发送蒸馏阶段进度消息到主进程
 * 主进程 DistillWorker.on('message') 识别 type='progress' 后转发到渲染进程
 * 向后兼容:旧版 DistillWorker 不识别 progress 消息会走默认分支,不会崩溃
 * (DistillWorker.ts 已在 Task 10 中添加 progress 分支处理)
 */
function sendProgress(stage: string, percent: number, message: string): void {
  const msg: DistillProgressMessage = { type: 'progress', stage, percent, message }
  parentPort?.postMessage(msg)
}

// ============================================================
// 文本切分:将长文本切分为 ≤maxLen 字符的段落
// ============================================================
// 切分策略(优先级从高到低):
//   1. 按段落切分(双换行符 \n\s*\n)
//   2. 段落超长时按行切分(单换行符 \n)
//   3. 行超长时按句子切分(中文句号。感叹号!问号?)
//   4. 短段落合并,尽量接近 maxLen 上限(默认 12000 字)
//
// 设计目标:每个分段尽量完整保留语义边界,
// 避免在句子中间截断导致 LLM 理解错误。
//
// 注:阈值从 6000 提升到 12000(中文约 16000 tokens),
// 加上 system prompt + 8192 输出 tokens ≈ 25000 tokens,
// 远低于 32K 上下文限制,可将 36000 字小说的分段数从 6 降至 3,
// LLM 调用次数减半,显著缩短深度分析耗时。
// ============================================================
function segmentText(text: string, maxLen: number = 12000): string[] {
  const segments: string[] = []
  // 步骤 1:按双换行切分段落
  const paragraphs = text.split(/\n\s*\n/)

  let current = ''
  for (const para of paragraphs) {
    if (para.length > maxLen) {
      // 当前缓冲区非空时先入列,避免跨段落拼接超长
      if (current) {
        segments.push(current)
        current = ''
      }
      // 步骤 2:长段落按单换行切分
      const lines = para.split('\n')
      for (const line of lines) {
        if (line.length > maxLen) {
          // 步骤 3:超长行按中文句子切分(。!?)
          // 使用 lookbehind 保持句末标点跟随前一句
          const sentences = line.split(/(?<=[。！？])/)
          for (const sent of sentences) {
            if ((current + sent).length > maxLen) {
              if (current) segments.push(current)
              current = sent
            } else {
              current += sent
            }
          }
        } else {
          if ((current + '\n' + line).length > maxLen) {
            if (current) segments.push(current)
            current = line
          } else {
            current = current ? current + '\n' + line : line
          }
        }
      }
    } else {
      // 短段落:尝试合并到当前缓冲区,接近 maxLen 上限
      if ((current + '\n\n' + para).length > maxLen) {
        if (current) segments.push(current)
        current = para
      } else {
        current = current ? current + '\n\n' + para : para
      }
    }
  }
  if (current) segments.push(current)
  return segments
}

// ============================================================
// 提取完整的 JSON 对象(处理 LLM 响应被 max_tokens 截断的情况)
// ============================================================
// 逐字符扫描,跟踪花括号深度和字符串边界,只提取深度归零的完整对象。
// 被截断的最后一个对象(深度>0 未归零)会被丢弃,避免 JSON.parse 失败。
// ============================================================
function extractCompleteJsonObjects(text: string): string[] {
  const objects: string[] = []
  let depth = 0
  let start = -1
  let inString = false
  let escape = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (escape) { escape = false; continue }
    if (ch === '\\') { escape = true; continue }
    if (ch === '"') { inString = !inString; continue }
    if (inString) continue

    if (ch === '{') {
      if (depth === 0) start = i
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0 && start >= 0) {
        objects.push(text.substring(start, i + 1))
        start = -1
      }
    }
  }
  // depth > 0 时最后一个对象被截断,丢弃
  return objects
}

// ============================================================
// 通用 JSON 解析重试函数(提取自 4 个解析函数的公共重试逻辑)
// ============================================================
// 重试策略:
//   尝试 1(初始):直接 JSON.parse
//   重试 1:移除 markdown 代码块标记(```json ... ```)后重试
//   重试 2:正则提取首个 JSON 数组([...])或对象({...})后重试
//   重试 3:逐对象提取完整 JSON 对象(处理 max_tokens 截断)后重试
//
// isArray 参数决定:
//   - true(数组模式):重试 2 用 \[[\s\S]*\] 正则;重试 3 重组为 JSON 数组后解析
//   - false(对象模式):重试 2 用 \{[\s\S]*\} 正则;重试 3 逐个对象尝试解析
// ============================================================
/**
 * 通用 JSON 解析重试函数
 * @param jsonText 原始 JSON 文本
 * @param tryParse 尝试解析并归一化的函数，返回 T 或 null
 * @param isArray 是否期望数组格式（影响正则提取策略）
 * @param logTag 日志标签（如 'parseCharacterJson'）
 * @returns 解析结果 T 或 null
 */
function parseJsonWithRetry<T>(
  jsonText: string,
  tryParse: (text: string) => T | null,
  isArray: boolean,
  logTag: string
): T | null {
  // 尝试 1:直接解析
  let result = tryParse(jsonText)
  if (result) return result

  // 重试 1:移除 markdown 代码块标记
  const cleaned = jsonText.replace(/```(?:json)?\s*/g, '').replace(/```\s*/g, '').trim()
  result = tryParse(cleaned)
  if (result) return result

  // 重试 2:正则提取首个 JSON 数组/对象
  const match = jsonText.match(isArray ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/)
  if (match) {
    result = tryParse(match[0])
    if (result) return result
  }

  // 重试 3:逐对象提取完整 JSON 对象(处理 max_tokens 截断)
  const objects = extractCompleteJsonObjects(cleaned)
  if (objects.length > 0) {
    if (isArray) {
      // 数组模式:重组为 JSON 数组后解析
      const reconstructed = '[' + objects.join(',') + ']'
      result = tryParse(reconstructed)
      if (result) {
        console.log(`[${logTag}] 截断容错成功:提取 ${objects.length} 个完整对象(原始文本可能被截断)`)
        return result
      }
    } else {
      // 对象模式:逐个尝试解析
      for (const obj of objects) {
        result = tryParse(obj)
        if (result) {
          console.log(`[${logTag}] 截断容错成功:提取完整对象(原始文本可能被截断)`)
          return result
        }
      }
    }
  }

  // 所有重试失败,打印调试信息
  console.error(`[${logTag}] 解析失败,文本长度=${jsonText.length}`)
  console.error(`[${logTag}] 前300字符: ${jsonText.substring(0, 300)}`)
  console.error(`[${logTag}] 后300字符: ${jsonText.substring(Math.max(0, jsonText.length - 300))}`)

  return null
}

// ============================================================
// JSON 解析容错(最多 3 次重试)
// ============================================================
// 重试策略:
//   尝试 1(初始):直接 JSON.parse
//   重试 1:移除 markdown 代码块标记(```json ... ```)后重试
//   重试 2:正则提取首个 JSON 数组([...])后重试
//   重试 3:逐对象提取完整 JSON 对象(处理 max_tokens 截断)后重组数组重试
//
// 支持两种合法结构:
//   - 直接数组: [{ "name": "张三", ... }, ...]
//   - 对象包裹: { "characters": [{ "name": "张三", ... }, ...] }
// ============================================================
// CharacterCard 字段兜底:确保深度字段有类型安全的默认值(与 normalizeStyleFingerprint 风格一致)
// 字符串字段用 typeof === 'string' 检查,数组字段用 Array.isArray 检查
function normalizeCharacter(c: any): CharacterCard {
  return {
    ...c,
    // 基本字段(CharacterCard 接口要求)
    id: typeof c?.id === 'string' ? c.id : '',
    name: typeof c?.name === 'string' ? c.name : '',
    role: typeof c?.role === 'string' ? c.role : '',
    // 深度字段:字符串
    alias: typeof c?.alias === 'string' ? c.alias : '',
    corePersona: typeof c?.corePersona === 'string' ? c.corePersona : '',
    hiddenPersona: typeof c?.hiddenPersona === 'string' ? c.hiddenPersona : '',
    realPersona: typeof c?.realPersona === 'string' ? c.realPersona : '',
    narrativeStyle: typeof c?.narrativeStyle === 'string' ? c.narrativeStyle : '',
    appearanceJson: typeof c?.appearanceJson === 'string' ? c.appearanceJson : '',
    background: typeof c?.background === 'string' ? c.background : '',
    thoughtFragment: typeof c?.thoughtFragment === 'string' ? c.thoughtFragment : '',
    reactionPattern: typeof c?.reactionPattern === 'string' ? c.reactionPattern : '',
    // 深度字段:数组
    dialogueExamples: Array.isArray(c?.dialogueExamples) ? c.dialogueExamples : [],
    secrets: Array.isArray(c?.secrets) ? c.secrets : [],
    sceneSlices: Array.isArray(c?.sceneSlices) ? c.sceneSlices : [],
    ambiguities: Array.isArray(c?.ambiguities) ? c.ambiguities : [],
  } as CharacterCard
}

function parseCharacterJson(jsonText: string): CharacterCard[] {
  const tryParse = (text: string): CharacterCard[] | null => {
    try {
      const parsed = JSON.parse(text)
      // 情况 1:直接是数组
      // 情况 2:对象包裹,含 characters 字段
      let arr: any[] | null = null
      if (Array.isArray(parsed)) {
        arr = parsed
      } else if (parsed && typeof parsed === 'object' && parsed.characters) {
        arr = Array.isArray(parsed.characters) ? parsed.characters : null
      }
      return arr ? arr.map(normalizeCharacter) : null
    } catch {
      return null
    }
  }

  const result = parseJsonWithRetry(jsonText, tryParse, true, 'parseCharacterJson')
  if (result) return result

  throw new Error('JSON 解析失败,已重试 3 次')
}

// ============================================================
// 角色卡去重:按 name 字段去重
// ============================================================
// 去重规则:
//   1. 与 existingCharacters 中已有同名角色 → 丢弃
//   2. 本次解析结果中重名角色 → 仅保留首个
// ============================================================
function deduplicateCharacters(
  characters: CharacterCard[],
  existing: CharacterCard[]
): CharacterCard[] {
  const existingNames = new Set(existing.map(c => c.name))
  const seen = new Set<string>()
  return characters.filter(c => {
    if (existingNames.has(c.name) || seen.has(c.name)) return false
    seen.add(c.name)
    return true
  })
}

// ============================================================
// 世界书条目 JSON 解析容错(最多 3 次重试)
// ============================================================
// 重试策略同 parseCharacterJson,支持两种合法结构:
//   - 直接数组: [{ "title": "...", ... }, ...]
//   - 对象包裹: { "worldbook": [...] } 或 { "entries": [...] }
// ============================================================
function parseWorldbookJson(jsonText: string): WorldbookEntry[] {
  const tryParse = (text: string): WorldbookEntry[] | null => {
    try {
      const parsed = JSON.parse(text)
      // 情况 1:直接是数组
      // 情况 2:对象包裹,含 worldbook 或 entries 字段
      let arr: any[] | null = null
      if (Array.isArray(parsed)) {
        arr = parsed
      } else if (parsed && typeof parsed === 'object') {
        if (parsed.worldbook) {
          arr = Array.isArray(parsed.worldbook) ? parsed.worldbook : null
        } else if (parsed.entries) {
          arr = Array.isArray(parsed.entries) ? parsed.entries : null
        }
      }
      return arr ? normalizeWorldbookEntries(arr) : null
    } catch {
      return null
    }
  }

  const result = parseJsonWithRetry(jsonText, tryParse, true, 'parseWorldbookJson')
  if (result) return result

  throw new Error('JSON 解析失败,已重试 3 次')
}

// ============================================================
// 风格指纹 JSON 解析容错(最多 3 次重试)
// ============================================================
// 重试策略:
//   尝试 1(初始):直接 JSON.parse
//   重试 1:移除 markdown 代码块标记(```json ... ```)后重试
//   重试 2:正则提取首个 JSON 对象({...})后重试
//   重试 3:逐对象提取完整 JSON 对象(处理 max_tokens 截断)后重试
//
// 支持三种合法结构:
//   - 四层结构(新格式): { "styleFingerprint": { ... }, "structuralStyle": {...}, "authorFingerprint": {...}, "narrativeConstraint": {...} }
//     → 返回完整四层对象,保留 structuralStyle/authorFingerprint/narrativeConstraint
//   - 直接对象(旧格式): { "narrativeTemperature": 2, ... }
//   - 对象包裹(旧格式): { "style": { ... } }
// ============================================================

// narrativeConstraint 清洗:空字符串/"无"/"没有" → "不适用"(与 StyleAnalyzer 保持一致)
function sanitizeNarrativeConstraint(nc: unknown): NarrativeConstraint | undefined {
  if (!nc || typeof nc !== 'object') return undefined
  const raw = nc as Record<string, unknown>
  const sanitized = {} as Record<string, string>
  for (const field of NARRATIVE_CONSTRAINT_FIELDS) {
    const v = raw[field]
    sanitized[field] = typeof v === 'string' && v.trim() !== '' && v !== '无' && v !== '没有' ? v : '不适用'
  }
  return sanitized as NarrativeConstraint
}

// StyleFingerprint 字段兜底:确保必填字段有默认值(与 StyleAnalyzer 保持一致)
function normalizeStyleFingerprint(sf: any): StyleFingerprint {
  return {
    ...sf,
    narrativeTemperature: typeof sf?.narrativeTemperature === 'number' ? sf.narrativeTemperature : 5,
    sentenceRhythm: typeof sf?.sentenceRhythm === 'string' ? sf.sentenceRhythm : '',
    endingRule: typeof sf?.endingRule === 'string' ? sf.endingRule : '',
    dialogueStyle: typeof sf?.dialogueStyle === 'string' ? sf.dialogueStyle : '',
    blankRule: typeof sf?.blankRule === 'string' ? sf.blankRule : '',
    philosophyExposure: typeof sf?.philosophyExposure === 'string' ? sf.philosophyExposure : '',
    technicalMode: typeof sf?.technicalMode === 'boolean' ? sf.technicalMode : false,
    additionalConstraints: Array.isArray(sf?.additionalConstraints) ? sf.additionalConstraints : [],
    emotionalResonance: typeof sf?.emotionalResonance === 'string' ? sf.emotionalResonance : '',
  } as StyleFingerprint
}

function parseStyleJson(jsonText: string): StyleFingerprint | StyleDistillResult {
  const tryParse = (text: string): StyleFingerprint | StyleDistillResult | null => {
    try {
      const parsed = JSON.parse(text)
      // 情况 1:直接是对象(非数组)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        // 四层风格指纹升级(新格式): 返回完整四层对象,保留 structuralStyle/authorFingerprint/narrativeConstraint
        if (parsed.styleFingerprint && typeof parsed.styleFingerprint === 'object') {
          return {
            styleFingerprint: normalizeStyleFingerprint(parsed.styleFingerprint),
            structuralStyle: parsed.structuralStyle,
            authorFingerprint: parsed.authorFingerprint,
            narrativeConstraint: sanitizeNarrativeConstraint(parsed.narrativeConstraint),
          } as StyleDistillResult
        }
        // 旧格式: 包裹对象 { style: {...} } — 同时检查是否携带三层指纹
        if (parsed.style && typeof parsed.style === 'object') {
          // 如果同时包含三层指纹,返回四层结构(避免数据丢失)
          if (parsed.structuralStyle || parsed.authorFingerprint || parsed.narrativeConstraint) {
            return {
              styleFingerprint: normalizeStyleFingerprint(parsed.style),
              structuralStyle: parsed.structuralStyle,
              authorFingerprint: parsed.authorFingerprint,
              narrativeConstraint: sanitizeNarrativeConstraint(parsed.narrativeConstraint),
            } as StyleDistillResult
          }
          return normalizeStyleFingerprint(parsed.style)
        }
        // 旧格式: 直接对象
        return normalizeStyleFingerprint(parsed)
      }
      return null
    } catch {
      return null
    }
  }

  const result = parseJsonWithRetry(jsonText, tryParse, false, 'parseStyleJson')
  if (result) return result

  throw new Error('JSON 解析失败,已重试 3 次')
}

// ============================================================
// 世界书条目去重:按 title 字段去重
// ============================================================
// 去重规则同 deduplicateCharacters:
//   1. 与 existing 中已有同名条目 → 丢弃
//   2. 本次解析结果中重名条目 → 仅保留首个
// ============================================================
function deduplicateWorldbookEntries(
  entries: WorldbookEntry[],
  existing: WorldbookEntry[]
): WorldbookEntry[] {
  const existingTitles = new Set(existing.map(e => e.title))
  const seen = new Set<string>()
  return entries.filter(e => {
    if (existingTitles.has(e.title) || seen.has(e.title)) return false
    seen.add(e.title)
    return true
  })
}

// ============================================================
// 字段名归一化:dialogueExamples {user, char} → {speaker, text}[]
// ============================================================
// 问题:Prompt 要求 dialogueExamples 数组元素含 user 和 char 字段,
// 但 Dialogue 接口为 {speaker, text}。LLM 输出的 {user, char} 结构无法直接使用。
// 修复:将每个 {user, char} 元素展平为两条 Dialogue:
//   {speaker: '用户', text: d.user} 和 {speaker: c.name, text: d.char}
// 注:已经是 {speaker, text} 格式的元素保持不变。
// ============================================================
function normalizeDialogueExamples(characters: CharacterCard[]): CharacterCard[] {
  return characters.map(c => {
    if (c.dialogueExamples && Array.isArray(c.dialogueExamples)) {
      c.dialogueExamples = c.dialogueExamples.map((d: any) => {
        if (d && typeof d === 'object') {
          // {user, char} → [{speaker: '用户', text: d.user}, {speaker: c.name, text: d.char}]
          if ('user' in d || 'char' in d) {
            const result: any[] = []
            if (d.user) result.push({ speaker: '用户', text: d.user })
            if (d.char) result.push({ speaker: c.name || '角色', text: d.char })
            return result
          }
        }
        return d
      }).flat()
    }
    return c
  })
}

// ============================================================
// 字段名归一化:triggers → keywords(WorldbookEntry)
// ============================================================
// 问题:Prompt 输出 triggers 字段,但 WorldbookEntry 接口用 keywords。
// LLM 生成的触发词数据被静默丢弃。
// 修复:将每个条目的 triggers 属性重命名为 keywords。
// ============================================================

// WorldbookEntry 字段兜底:确保必填字段有类型安全的默认值(与 normalizeStyleFingerprint 风格一致)
// 字符串字段用 typeof === 'string' 检查,数组字段用 Array.isArray 检查
// 注:keywords 字段在 normalizeWorldbookEntries 中已做 triggers→keywords 归一化,此处做最终类型兜底
function normalizeWorldbook(e: any): WorldbookEntry {
  return {
    ...e,
    title: typeof e?.title === 'string' ? e.title : '',
    content: typeof e?.content === 'string' ? e.content : '',
    keywords: Array.isArray(e?.keywords) ? e.keywords : [],
    atmosphere: typeof e?.atmosphere === 'string' ? e.atmosphere : '',
    function: typeof e?.function === 'string' ? e.function : '',
    metaphor: typeof e?.metaphor === 'string' ? e.metaphor : '',
    civilizationLogic: typeof e?.civilizationLogic === 'string' ? e.civilizationLogic : '',
    priority: typeof e?.priority === 'string' ? e.priority : 'p1',
    injectPos: typeof e?.injectPos === 'string' ? e.injectPos : 'system',
    sceneTag: typeof e?.sceneTag === 'string' ? e.sceneTag : '',
    typicalBehavior: typeof e?.typicalBehavior === 'string' ? e.typicalBehavior : '',
  } as WorldbookEntry
}

function normalizeWorldbookEntries(entries: WorldbookEntry[]): WorldbookEntry[] {
  return entries.map(e => {
    const entry = e as any
    // 保持 triggers→keywords 归一化(已存在)
    if (entry.triggers && !entry.keywords) {
      entry.keywords = entry.triggers
      delete entry.triggers
    }
    // 字段兜底:确保必填字段有类型安全的默认值
    return normalizeWorldbook(entry)
  })
}

// ============================================================
// 顶层字段归一化:narrativeStyle/background → fieldGroups
// ============================================================
// 问题:Prompt 将 narrativeStyle 和 background 作为顶层字段输出,
// 但 CharacterCard 接口通过 fieldGroups 间接存储。蒸馏结果中这两个字段被丢弃。
// 修复:将 LLM 输出的 narrativeStyle 和 background 顶层字段
// 转换为 fieldGroups 中的 CharacterFieldGroup 条目。
// ============================================================
function normalizeTopLevelFieldsToFieldGroups(characters: CharacterCard[]): CharacterCard[] {
  return characters.map(c => {
    const char = c as any
    if (!char.fieldGroups) char.fieldGroups = []
    // narrativeStyle → fieldGroup
    if (char.narrativeStyle && typeof char.narrativeStyle === 'string') {
      char.fieldGroups.push({
        id: `${char.id || char.name}-ns-${Date.now()}`,
        characterId: char.id || '',
        fieldKey: 'narrativeStyle',
        label: '叙事风格',
        preview: char.narrativeStyle.substring(0, 50),
        content: char.narrativeStyle,
        type: 'text',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    }
    // background → fieldGroup
    if (char.background && typeof char.background === 'string') {
      char.fieldGroups.push({
        id: `${char.id || char.name}-bg-${Date.now()}`,
        characterId: char.id || '',
        fieldKey: 'background',
        label: '背景',
        preview: char.background.substring(0, 50),
        content: char.background,
        type: 'text',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    }
    return char as CharacterCard
  })
}

// ============================================================
// Task 4: 字段完整率检查(用于决定是否触发 Prompt 强化重试)
// ============================================================
// 检查 LLM 返回结果中必填字段的完整率,返回 0-1 之间的比例。
// 阈值:角色 85% / 世界书 90% / 风格 80%,低于阈值时触发一次强化重试。
// ============================================================

// 主要角色（protagonist/antagonist）必填字段：全部 14 深度字段（不含 role 本身）
const CHARACTER_MAIN_REQUIRED_FIELDS = [
  'name', 'alias', 'corePersona', 'hiddenPersona', 'realPersona',
  'dialogueExamples', 'narrativeStyle', 'appearanceJson', 'background',
  'secrets', 'sceneSlices', 'ambiguities', 'thoughtFragment', 'reactionPattern',
] as const

// 次要角色（supporting）必填字段：11 个，不含 hiddenPersona/thoughtFragment/ambiguities
const CHARACTER_SECONDARY_REQUIRED_FIELDS = [
  'name', 'alias', 'corePersona', 'realPersona',
  'dialogueExamples', 'narrativeStyle', 'appearanceJson', 'background',
  'secrets', 'sceneSlices', 'reactionPattern',
] as const

// 合法的 role 值集合
const VALID_ROLES = ['protagonist', 'supporting', 'antagonist'] as const

// 世界书必填字段(11 个;triggers 在 normalizeWorldbookEntries 后变为 keywords,两者均检查)
const WORLDBOOK_REQUIRED_FIELDS = [
  'title', 'content', 'triggers', 'atmosphere', 'function',
  'metaphor', 'civilizationLogic', 'priority', 'injectPos',
  'sceneTag', 'typicalBehavior',
] as const

// 风格指纹 styleFingerprint 必填字段(9 个,英文键)
const STYLE_FINGERPRINT_FIELDS = [
  'narrativeTemperature', 'sentenceRhythm', 'endingRule', 'dialogueStyle',
  'blankRule', 'philosophyExposure', 'technicalMode', 'additionalConstraints',
  'emotionalResonance',
] as const

// 风格指纹 structuralStyle 必填字段(8 个,中文键)
const STRUCTURAL_STYLE_FIELDS = [
  '段落模式', '视角切换频率', '信息释放密度', '悬念钩子位置',
  '对话叙述比例', '修辞手法偏好', '时间处理方式', '环境描写功能',
] as const

// 风格指纹 authorFingerprint 必填字段(4 个,中文键)
const AUTHOR_FINGERPRINT_FIELDS = [
  '核心母题', '叙事站立位置', '留白位置与类型', '对真相的态度',
] as const

// 四层风格指纹升级: narrativeConstraint 必填字段(5 个,中文键)
const NARRATIVE_CONSTRAINT_FIELDS = [
  '描写精度边界', '情感呈现禁区', '信息释放节制', '对话沉默规则', '高潮收束克制',
] as const

// 检查单个值是否视为"存在"(非 undefined/null/空字符串/空数组)
function isFieldPresent(val: unknown): boolean {
  if (val === undefined || val === null) return false
  if (typeof val === 'string' && val.trim() === '') return false
  if (Array.isArray(val) && val.length === 0) return false
  return true
}

// 角色卡字段完整率:所有角色的所有必填字段平均值
function checkCharacterFieldCompleteness(characters: CharacterCard[]): number {
  if (characters.length === 0) return 0
  let present = 0
  let total = 0
  for (const c of characters) {
    const obj = c as any
    // 按 role 选择必填字段集；role 缺失或非法时按次要角色处理
    const role = obj.role
    const isMainRole = role === 'protagonist' || role === 'antagonist'
    const requiredFields = isMainRole ? CHARACTER_MAIN_REQUIRED_FIELDS : CHARACTER_SECONDARY_REQUIRED_FIELDS
    for (const f of requiredFields) {
      total++
      if (isFieldPresent(obj[f])) present++
    }
  }
  return total === 0 ? 0 : present / total
}

// 世界书字段完整率:所有条目的所有必填字段平均值
// 注:triggers 在 normalizeWorldbookEntries 后变为 keywords,两者任一存在即视为该字段存在
function checkWorldbookFieldCompleteness(entries: WorldbookEntry[]): number {
  if (entries.length === 0) return 0
  let present = 0
  let total = 0
  for (const e of entries) {
    const obj = e as any
    for (const f of WORLDBOOK_REQUIRED_FIELDS) {
      total++
      if (f === 'triggers') {
        if (isFieldPresent(obj.triggers) || isFieldPresent(obj.keywords)) present++
      } else {
        if (isFieldPresent(obj[f])) present++
      }
    }
  }
  return total === 0 ? 0 : present / total
}

// 风格指纹字段完整率:四层共 26 字段(styleFingerprint 9 + structuralStyle 8 + authorFingerprint 4 + narrativeConstraint 5)
// 支持新格式(StyleDistillResult 四层对象)和旧格式(StyleFingerprint 扁平对象)
function checkStyleFieldCompleteness(style: StyleFingerprint | StyleDistillResult): number {
  const obj = style as any
  const total = STYLE_FINGERPRINT_FIELDS.length + STRUCTURAL_STYLE_FIELDS.length + AUTHOR_FINGERPRINT_FIELDS.length + NARRATIVE_CONSTRAINT_FIELDS.length
  let present = 0

  if (obj.styleFingerprint && typeof obj.styleFingerprint === 'object') {
    // 新格式:四层结构(StyleDistillResult)
    for (const f of STYLE_FINGERPRINT_FIELDS) {
      if (isFieldPresent(obj.styleFingerprint[f])) present++
    }
    const structural = obj.structuralStyle || {}
    for (const f of STRUCTURAL_STYLE_FIELDS) {
      if (isFieldPresent(structural[f])) present++
    }
    const author = obj.authorFingerprint || {}
    for (const f of AUTHOR_FINGERPRINT_FIELDS) {
      if (isFieldPresent(author[f])) present++
    }
    const constraint = obj.narrativeConstraint || {}
    for (const f of NARRATIVE_CONSTRAINT_FIELDS) {
      if (isFieldPresent(constraint[f])) present++
    }
  } else {
    // 旧格式:扁平对象(StyleFingerprint),仅检查第一层 9 字段
    for (const f of STYLE_FINGERPRINT_FIELDS) {
      if (isFieldPresent(obj[f])) present++
    }
  }
  return total === 0 ? 0 : present / total
}

// ============================================================
// 通过 parentPort 请求主进程调用 LLM(Task E3)
// ============================================================
// 请求-响应模式:
//   1. Worker 发送 { type: 'llm-request', payload: { messages, apiConfig } }
//   2. 主进程调用 LLMService.callAPISync() 获取响应
//   3. 主进程发送 { type: 'llm-response', payload: { text?, error? } }
//   4. 全局监听器按 requestId 分派,调用对应 resolve/reject
//
// B-09: 原实现每次调用 requestLlm() 都注册新 parentPort 监听器,
//   并发分段蒸馏时 N 个监听器各自接收所有消息,O(N) 开销。
//   修复:模块级注册单一全局监听器,维护 Map<requestId, entry> 调度表,
//   requestLlm 仅向 Map 插入条目并 postMessage。
//
// Task 5/6: 超时按当前分段实际长度动态计算(非全文长度),本地模型翻倍。
// 动态超时同时写入 apiConfig.timeout,确保主进程 LLMService AbortController
// 与本函数的 Promise 超时使用一致的四层动态值。
// ============================================================

// B-09: LLM 请求调度表条目
interface LlmPendingEntry {
  resolve: (text: string) => void
  reject: (err: Error) => void
  timeout: NodeJS.Timeout
}

// B-09: requestId → 条目 调度表(全局监听器按 requestId 分派响应)
const llmPendingRequests = new Map<string, LlmPendingEntry>()

// B-09: 注册单一全局消息监听器(仅注册一次),处理 type='llm-response' 的响应
if (parentPort) {
  parentPort.on('message', (msg: unknown) => {
    const resp = msg as LlmResponseMessage
    if (resp?.type !== 'llm-response') return
    const requestId = resp.payload?.requestId
    if (!requestId) return
    const entry = llmPendingRequests.get(requestId)
    if (!entry) return // 未知/陈旧的 requestId,忽略
    clearTimeout(entry.timeout)
    pendingTimers.delete(entry.timeout)
    llmPendingRequests.delete(requestId)
    if (resp.payload?.error) {
      entry.reject(new Error(resp.payload.error))
    } else {
      entry.resolve(resp.payload?.text || '')
    }
  })
}

function requestLlm(
  messages: Array<{ role: string; content: string }>,
  apiConfig: any,
  segmentTextLength: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    // 生成唯一 requestId,用于响应关联(防止并发/陈旧响应错配)
    const myRequestId = `llm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

    // Task 5/6: 动态超时 — 按分段实际长度计算,本地模型翻倍
    const isLocal = (apiConfig?.modelProvider as string) === 'local'
    const timeoutMs = computeDynamicTimeout(segmentTextLength, isLocal, apiConfig?.maxTokens)
    // 将动态超时写入 apiConfig,确保四层(Worker requestLlm / 主进程 handleLlmRequest / LLMService AbortController)一致
    const apiConfigWithTimeout = { ...apiConfig, timeout: timeoutMs }

    const timeout = setTimeout(() => {
      pendingTimers.delete(timeout)
      llmPendingRequests.delete(myRequestId)
      reject(new Error(`LLM 请求超时(${Math.round(timeoutMs / 1000)} 秒)`))
    }, timeoutMs)
    pendingTimers.add(timeout)

    // B-09: 插入调度表,由全局监听器按 requestId 分派响应(不再每次注册新监听器)
    llmPendingRequests.set(myRequestId, { resolve, reject, timeout })

    // 发送 LLM 请求
    const request: LlmRequestMessage = {
      type: 'llm-request',
      payload: { requestId: myRequestId, messages, apiConfig: apiConfigWithTimeout },
    }
    parentPort?.postMessage(request)
  })
}

// ============================================================
// P0-02: 通过 parentPort 请求主进程补全对话示例
// ============================================================
// 当角色卡 dialogueExample 字段对话不足 2 组时,请求主进程代理调用 LLM 生成至少 3 组对话。
// Task 5/6: 超时按角色信息文本长度动态计算,本地模型翻倍。
// 失败/超时时返回空数组,仅 console.warn,不抛出异常
// ============================================================
function requestDialogueCompletion(
  character: { name: string; role?: string; corePersona?: string; alias?: string; appearanceJson?: any; sceneSlices?: any[]; fieldGroups?: any[] },
  apiConfig: any
): Promise<Array<{ speaker: string; text: string }>> {
  return new Promise((resolve) => {
    // 生成唯一 requestId,用于响应关联(防止并发/陈旧响应错配)
    const myRequestId = `dc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

    // Task 5/6: 动态超时 — 按角色信息文本长度计算,本地模型翻倍
    // 角色摘要 + prompt 模板固定开销(主进程会构建完整 prompt,长度 >= 此估算值,确保主进程超时 >= Worker 超时)
    const charTextLength = (character.name || '').length
      + (character.corePersona || '').length
      + (character.role || '').length
      + (character.alias || '').length
      + 200 // prompt 模板固定开销
    const isLocal = (apiConfig?.modelProvider as string) === 'local'
    const TIMEOUT_MS = computeDynamicTimeout(charTextLength, isLocal, apiConfig?.maxTokens)
    const timeout = setTimeout(() => {
      pendingTimers.delete(timeout)
      parentPort?.off('message', responseHandler)
      console.warn(`[requestDialogueCompletion] 对话补全超时(${TIMEOUT_MS / 1000}秒),角色=${character.name},保留空值`)
      resolve([])
    }, TIMEOUT_MS)
    pendingTimers.add(timeout)

    // 响应消息处理器:仅处理 type='dialogue-completion-response' 且 requestId 匹配的消息
    const responseHandler = (msg: unknown): void => {
      const resp = msg as DialogueCompletionResponseMessage
      if (resp?.type !== 'dialogue-completion-response') return
      // 忽略陈旧/不匹配的响应
      if (resp.payload?.requestId !== myRequestId) return
      clearTimeout(timeout)
      pendingTimers.delete(timeout)
      parentPort?.off('message', responseHandler)
      if (resp.payload?.error) {
        console.warn(`[requestDialogueCompletion] 对话补全失败: ${resp.payload.error},角色=${character.name},保留空值`)
        resolve([])
      } else {
        resolve(resp.payload?.dialogues || [])
      }
    }

    parentPort?.on('message', responseHandler)

    const request: DialogueCompletionRequestMessage = {
      type: 'dialogue-completion-request',
      payload: { requestId: myRequestId, character, apiConfig },
    }
    parentPort?.postMessage(request)
  })
}

// ============================================================
// 内联简化版信号量(A22:Worker 内专用,避免 import Logger 依赖)
// ============================================================
// 用途:控制分段并发请求 LLM 的最大并发数(默认 4)
// 设计:FIFO 队列保证公平性,acquire 返回 release 回调
// 注意:Worker 中不能 import services/Semaphore(依赖 Logger),
//       因此内联一个无日志的简化版本。
// ============================================================
class SimpleSemaphore {
  private queue: (() => void)[] = []
  private active = 0
  constructor(private max: number) {}
  async acquire(): Promise<() => void> {
    return new Promise(resolve => {
      // 释放函数:递减 active,唤醒队列中下一个等待者
      const release = () => {
        this.active--
        if (this.queue.length > 0) {
          const next = this.queue.shift()!
          this.active++
          next()
        }
      }
      if (this.active < this.max) {
        // 有空闲名额:立即获取
        this.active++
        resolve(release)
      } else {
        // 无空闲名额:进入 FIFO 等待队列
        this.queue.push(() => {
          this.active++
          resolve(release)
        })
      }
    })
  }
}

// ============================================================
// Worker 消息处理入口(Task E3)
// ============================================================
// 接收主进程 postMessage 的 { sourceText, existingCharacters, apiConfig, systemPrompt, mode },
// 流程:
//   1. A21 长文本自动分段:超过 maxLen 字时调用 segmentText 分段(maxLen 由模型类型决定:云端 24000 / 本地 6000),否则单段
//   2. A22 分段并发请求:用 SimpleSemaphore(max=4) 控制并发,对每段调用 requestLlm
//   3. 根据 mode 调用对应的解析函数(parseCharacterJson/parseWorldbookJson/parseStyleJson)
//   4. 汇总所有段的结果,角色/世界书做去重,风格取末段
//   5. 返回 { success, mode, result }
//
// 注意:Worker 不直接调用 LLM,通过 parentPort 请求主进程代理调用。
// ============================================================
if (parentPort) {
  parentPort.on('message', async (msg: unknown) => {
    const req = msg as DistillRequest

    // 隔离 piscina 路径:忽略非 DistillRequest 格式的消息
    // piscina 通过默认导出函数 + commPort 通信,其内部协议消息或 commPort 转发消息
    // 不含 sourceText 字段也不含 type 字段,避免误触发 parentPort 监听器导致 process.exit
    if (!msg || typeof msg !== 'object' || (!(req as any).type && !req.sourceText)) {
      return
    }

    // 忽略 llm-response / dialogue-completion-response 消息(由对应请求的监听器处理)
    if ((req as any)?.type === 'llm-response') return
    if ((req as any)?.type === 'dialogue-completion-response') return

    // mode 默认 'character',兼容未传 mode 的旧调用方
    const mode: DistillMode = req.mode || 'character'

    try {
      if (!req.sourceText || !req.sourceText.trim()) {
        const response: DistillResponse = {
        success: false,
        mode,
        error: '蒸馏文本不能为空',
      }
      parentPort!.postMessage(response)
      clearAllPendingTimers()
      // Task 52: 延迟退出,确保主进程已接收到 postMessage 消息
      setTimeout(() => process.exit(1), 100)
      return
      }

      // Task 10.2: 发送起始阶段进度(所有模式 percent=10 起步,'all' 模式下 4 个并行 Worker 起点一致)
      const startPercent = 10
      const stageName = mode === 'character' ? 'characters' : mode === 'worldbuilding' ? 'worldbuilding' : mode === 'style' ? 'style' : 'preset'
      const startMessage = mode === 'character' ? '正在提取角色...' : mode === 'worldbuilding' ? '正在提取世界书...' : mode === 'style' ? '正在提取风格...' : '正在提取预设...'
      sendProgress(stageName, startPercent, startMessage)

      // 深度分析动态分段增强:根据模型类型动态选择 maxLen
      //   - 云端模型(cloud):maxLen=24000(中文约 32000 tokens,远低于云端 64K+ 上下文限制,减少分段数)
      //   - 本地模型(local):maxLen=6000(本地模型上下文通常较小,缩小分段避免超限)
      // 模型类型优先从 apiConfig.modelProvider 读取,回退到 req.modelProvider,默认 cloud
      const modelProvider = (req.apiConfig?.modelProvider as string) || req.modelProvider || 'cloud'
      const maxLen = modelProvider === 'local' ? 6000 : 24000
      // A21 长文本自动分段:超过 maxLen 字时调用 segmentText 分段,否则单段
      const segments = req.sourceText.length > maxLen
        ? segmentText(req.sourceText, maxLen)
        : [req.sourceText]

      // A22 分段并发控制:并发上限匹配 LLMService(云端 3,本地 6),避免 Worker 信号量成为瓶颈
      const effectiveConcurrency = modelProvider === 'local' ? 6 : 3
      const maxConcurrency = Math.min(
        (req.apiConfig?.maxConcurrency && typeof req.apiConfig.maxConcurrency === 'number' && req.apiConfig.maxConcurrency > 0)
          ? req.apiConfig.maxConcurrency
          : effectiveConcurrency,
        effectiveConcurrency
      )
      const semaphore = new SimpleSemaphore(maxConcurrency)

      // 构建 LLM 请求消息的辅助函数(每段都带 system prompt)
      const buildMessages = (seg: string) => [
        { role: 'system', content: req.systemPrompt },
        { role: 'user', content: seg },
      ]

      // 分段级进度追踪
      let segmentCompleted = 0

      // style 模式优化:风格在全文中一致,首段即可,失败则在解析阶段顺序回退
      const segmentsToProcess = mode === 'style' ? segments.slice(0, 1) : segments
      // segmentTotal 使用全文段数,避免 style 模式回退时 total 从 1 跳变到 N
      const segmentTotal = segments.length
      // 对每个分段并发请求 LLM,通过 semaphore 控制最大并发数
      const llmTexts = await Promise.all(
        segmentsToProcess.map(seg =>
          semaphore.acquire().then(async release => {
            try {
              return await requestLlm(buildMessages(seg), req.apiConfig, seg.length)
            } finally {
              release()
              segmentCompleted++
              // 推送分段级进度
              const segMsg: SegmentProgressMessage = { type: 'segment-progress', current: segmentCompleted, total: segmentTotal }
              parentPort?.postMessage(segMsg)
            }
          }),
        ),
      )

      // Task 10.2: 发送中段进度(LLM 调用完成,进入解析阶段,所有模式统一 percent=50)
      const midPercent = 50
      const midMessage = mode === 'character' ? '角色提取完成,正在解析...' : mode === 'worldbuilding' ? '世界书提取完成,正在解析...' : mode === 'style' ? '风格提取完成,正在解析...' : '预设提取完成,正在解析...'
      sendProgress(stageName, midPercent, midMessage)

      // 根据 mode 调用对应的解析函数并聚合结果
      let result: DistillResult
      if (mode === 'character') {
        // 段间回退：收集所有段落成功解析的结果，仅当全部失败时抛错（类似 style 模式的回退机制）
        const allParsed: CharacterCard[] = []
        for (const [idx, llmText] of llmTexts.entries()) {
          try {
            let parsed = parseCharacterJson(llmText)
            let completeness = checkCharacterFieldCompleteness(parsed)
            // Task 4: 字段完整率 < 85% 时触发 Prompt 强化重试(一次)
            if (completeness < 0.85) {
              console.warn('[DistillWorker] 字段完整率不足，触发 Prompt 强化重试')
              const seg = segmentsToProcess[idx]
              const enhancedMessages = [
                { role: 'system', content: req.systemPrompt },
                { role: 'user', content: seg + '\n\n请确保返回所有必填字段，特别是 dialogueExamples 和 appearance' },
              ]
              try {
                const retryText = await requestLlm(enhancedMessages, req.apiConfig, seg.length)
                const retryParsed = parseCharacterJson(retryText)
                const retryCompleteness = checkCharacterFieldCompleteness(retryParsed)
                // 保留完整率更高的结果;强化重试后仍不达标则保留当前最优但不视为通过
                if (retryCompleteness > completeness) {
                  parsed = retryParsed
                }
              } catch (retryErr) {
                console.warn(`[distill] character 模式段 ${idx} 强化重试失败: ${(retryErr as Error).message},保留原始结果`)
              }
            }
            allParsed.push(...parsed)
          } catch (e) {
            console.warn(`[distill] character 模式段 ${idx} 解析失败: ${(e as Error).message},跳过该段`)
          }
        }
        if (allParsed.length === 0) {
          throw new Error('所有段落角色解析均失败')
        }
        result = deduplicateCharacters(allParsed, req.existingCharacters)

        // role 字段兜底:LLM 未输出 role 或 role 非法时默认为 'supporting'
        for (const char of (result as CharacterCard[])) {
          const c = char as any
          if (!c.role || !(VALID_ROLES as readonly string[]).includes(c.role)) {
            c.role = 'supporting'
          }
        }

        // 归一化:dialogueExamples {user, char} → {speaker, text}[](Prompt 输出与 Dialogue 接口字段名不匹配)
        result = normalizeDialogueExamples(result as CharacterCard[])
        // 归一化:narrativeStyle/background 顶层字段 → fieldGroups(接口通过 fieldGroups 间接存储)
        result = normalizeTopLevelFieldsToFieldGroups(result as CharacterCard[])

        // P0-02: 对话示例补全 — 检查每个角色的 dialogueExample 字段,
        // 若对话不足 2 组则请求主进程代理调用 LLM 生成至少 3 组对话。
        // 超时/失败时保留空值,记 WARN,不阻断蒸馏流程,其他角色卡正常返回。
        //
        // 优化:并发补全 + 细粒度进度更新(50%→90%),避免长时间卡在 50%
        const characters = result as CharacterCard[]
        // 预扫描:为所有角色创建/定位 dialogueExample 字段组,收集需补全的角色
        const needCompletion: { char: CharacterCard; dialogueGroup: any }[] = []
        for (const char of characters) {
          let dialogueGroup = (char.fieldGroups || []).find(fg => fg.fieldKey === 'dialogueExample')
          if (!dialogueGroup) {
            dialogueGroup = {
              id: `fg-${char.id || char.name}-dialogueExample-${Date.now()}`,
              characterId: char.id || '',
              fieldKey: 'dialogueExample',
              label: '对话示例',
              preview: '',
              content: '',
              type: 'dialogue',
              dialogues: [],
              createdAt: Date.now(),
              updatedAt: Date.now(),
            }
            char.fieldGroups = char.fieldGroups || []
            char.fieldGroups.push(dialogueGroup)
          }
          const dialogueCount = (dialogueGroup.dialogues || []).length
          if (dialogueCount < 2) {
            needCompletion.push({ char, dialogueGroup })
          }
        }

        // 并发补全对话示例,使用已有 semaphore 控制并发数避免触发速率限制
        if (needCompletion.length > 0) {
          const dcSemaphore = new SimpleSemaphore(maxConcurrency)
          let dcCompleted = 0
          const dcTotal = needCompletion.length
          sendProgress(stageName, 50, `正在补全对话示例 0/${dcTotal}...`)

          await Promise.all(
            needCompletion.map(({ char, dialogueGroup }) =>
              dcSemaphore.acquire().then(async release => {
                try {
                  console.warn(`[P0-02] 角色 "${char.name}" 对话示例不足,请求补全`)
                  const completed = await requestDialogueCompletion(char, req.apiConfig)
                  if (completed.length > 0) {
                    dialogueGroup.dialogues = completed
                    dialogueGroup.updatedAt = Date.now()
                    console.log(`[P0-02] 角色 "${char.name}" 对话补全成功,获得 ${completed.length} 组对话`)
                  }
                } catch (e) {
                  console.warn(`[P0-02] 角色 "${char.name}" 对话补全异常: ${(e as Error).message},保留空值`)
                } finally {
                  release()
                  // 细粒度进度更新:50% → 90%,按完成比例线性插值
                  dcCompleted++
                  const dcPercent = 50 + Math.round((dcCompleted / dcTotal) * 40)
                  sendProgress(stageName, dcPercent, `正在补全对话示例 ${dcCompleted}/${dcTotal}...`)
                }
              }),
            ),
          )
        }
      } else if (mode === 'worldbuilding') {
        // 段间回退：收集所有段落成功解析的结果，仅当全部失败时抛错（类似 style 模式的回退机制）
        const allParsed: WorldbookEntry[] = []
        for (const [idx, llmText] of llmTexts.entries()) {
          try {
            let parsed = parseWorldbookJson(llmText)
            let completeness = checkWorldbookFieldCompleteness(parsed)
            // Task 4: 字段完整率 < 90% 时触发 Prompt 强化重试(一次)
            if (completeness < 0.90) {
              console.warn('[DistillWorker] 字段完整率不足，触发 Prompt 强化重试')
              const seg = segmentsToProcess[idx]
              const enhancedMessages = [
                { role: 'system', content: req.systemPrompt },
                { role: 'user', content: seg + '\n\n请确保返回所有必填字段，特别是 priority、injectPos、sceneTag、typicalBehavior' },
              ]
              try {
                const retryText = await requestLlm(enhancedMessages, req.apiConfig, seg.length)
                const retryParsed = parseWorldbookJson(retryText)
                const retryCompleteness = checkWorldbookFieldCompleteness(retryParsed)
                // 保留完整率更高的结果;强化重试后仍不达标则保留当前最优但不视为通过
                if (retryCompleteness > completeness) {
                  parsed = retryParsed
                }
              } catch (retryErr) {
                console.warn(`[distill] worldbuilding 模式段 ${idx} 强化重试失败: ${(retryErr as Error).message},保留原始结果`)
              }
            }
            allParsed.push(...parsed)
          } catch (e) {
            console.warn(`[distill] worldbuilding 模式段 ${idx} 解析失败: ${(e as Error).message},跳过该段`)
          }
        }
        if (allParsed.length === 0) {
          throw new Error('所有段落世界书解析均失败')
        }
        result = deduplicateWorldbookEntries(allParsed, req.existingWorldbook || [])
      } else if (mode === 'preset') {
        const allParsed: PresetCard[] = []
        const seenNames = new Set<string>()
        for (const [idx, llmText] of llmTexts.entries()) {
          try {
            const parsed = parsePresetJson(llmText)
            for (const preset of parsed) {
              if (!seenNames.has(preset.name)) {
                seenNames.add(preset.name)
                allParsed.push(preset)
              }
            }
          } catch (e) {
            console.warn(`[distill] preset 模式段 ${idx} 解析失败: ${(e as Error).message},跳过该段`)
          }
          const segMsg: SegmentProgressMessage = { type: 'segment-progress', current: idx + 1, total: llmTexts.length }
          parentPort?.postMessage(segMsg)
        }
        sendProgress(stageName, 80, '预设解析完成...')
        if (allParsed.length === 0) {
          throw new Error('所有段落预设解析均失败')
        }
        result = allParsed
      } else {
        // style:首段结果优先,失败则顺序回退后续段落(风格在全文中一致,通常首段即可)
        let style: StyleFingerprint | StyleDistillResult | null = null
        let styleCompleteness = -1
        for (const llmText of llmTexts) {
          try {
            const fingerprint = parseStyleJson(llmText)
            if (fingerprint) {
              // Task 4: 跟踪完整率最高的结果
              const completeness = checkStyleFieldCompleteness(fingerprint)
              if (completeness > styleCompleteness) {
                styleCompleteness = completeness
                style = fingerprint
              }
            }
          } catch {
            // 单段解析失败,跳过继续
            continue
          }
        }
        // Task 4: 字段完整率 < 80% 时触发 Prompt 强化重试(一次)
        if (style && styleCompleteness < 0.80) {
          console.warn('[DistillWorker] 字段完整率不足，触发 Prompt 强化重试')
          const seg = segmentsToProcess[0]
          const enhancedMessages = [
            { role: 'system', content: req.systemPrompt },
            { role: 'user', content: seg + '\n\n请确保返回三层完整结构：styleFingerprint、structuralStyle、authorFingerprint' },
          ]
          try {
            const retryText = await requestLlm(enhancedMessages, req.apiConfig, seg.length)
            const retryFingerprint = parseStyleJson(retryText)
            if (retryFingerprint) {
              const retryCompleteness = checkStyleFieldCompleteness(retryFingerprint)
              // 保留完整率更高的结果;强化重试后仍不达标则保留当前最优但不视为通过
              if (retryCompleteness > styleCompleteness) {
                styleCompleteness = retryCompleteness
                style = retryFingerprint
              }
            }
          } catch (retryErr) {
            console.warn(`[distill] style 模式强化重试失败: ${(retryErr as Error).message},保留原始结果`)
          }
        }
        // 首段解析失败时,顺序处理剩余段落,成功后提前退出
        // segmentTotal 使用 segments.length(全文段数),避免 i+1 动态变化导致进度条倒退
        if (!style && segments.length > 1) {
          for (let i = 1; i < segments.length; i++) {
            const release = await semaphore.acquire()
            try {
              const llmText = await requestLlm(buildMessages(segments[i]), req.apiConfig, segments[i].length)
              segmentCompleted++
              const segMsg: SegmentProgressMessage = { type: 'segment-progress', current: segmentCompleted, total: segments.length }
              parentPort?.postMessage(segMsg)
              try {
                style = parseStyleJson(llmText)
                if (style) break
              } catch { continue }
            } finally { release() }
          }
        }
        if (!style) {
          throw new Error('所有段落风格解析均失败')
        }
        result = style
      }

      // Task 10.2: 发送最终汇总进度(percent=100)
      sendProgress(stageName, 100, '蒸馏完成')

      const response: DistillResponse = {
        success: true,
        mode,
        result,
      }
      parentPort!.postMessage(response)
      clearAllPendingTimers()
      // Task 52: 延迟退出,确保主进程已接收到 postMessage 消息
      setTimeout(() => process.exit(0), 100)
    } catch (err) {
      const response: DistillResponse = {
        success: false,
        mode,
        error: `解析失败: ${(err as Error).message}`,
      }
      parentPort!.postMessage(response)
      clearAllPendingTimers()
      // Task 52: 延迟退出,确保主进程已接收到 postMessage 消息
      setTimeout(() => process.exit(1), 100)
    }
  })
}

function parsePresetJson(jsonText: string): PresetCard[] {
  const tryParse = (text: string): PresetCard[] | null => {
    try {
      const parsed = JSON.parse(text)
      let items: any[]
      if (Array.isArray(parsed)) {
        items = parsed
      } else if (parsed && typeof parsed === 'object' && parsed.presets) {
        items = Array.isArray(parsed.presets) ? parsed.presets : []
      } else {
        return null
      }
      const result: PresetCard[] = []
      for (const item of items) {
        if (item && typeof item === 'object' && item.name && item.controlItems) {
          result.push({
            id: '',
            projectId: '',
            name: item.name,
            description: typeof item.description === 'string' ? item.description : '',
            controlItems: item.controlItems,
            source: 'distill' as const,
            createdAt: 0,
            updatedAt: 0,
          })
        }
      }
      return result.length > 0 ? result : null
    } catch {
      return null
    }
  }

  const result = parseJsonWithRetry(jsonText, tryParse, true, 'parsePresetJson')
  if (result) return result

  throw new Error('JSON 解析失败,已重试 3 次')
}

// 导出纯函数供单元测试使用(Worker 上下文不会执行此导出)
export { segmentText, parseCharacterJson, parseWorldbookJson, parseStyleJson, parsePresetJson, deduplicateCharacters, deduplicateWorldbookEntries, checkCharacterFieldCompleteness, checkWorldbookFieldCompleteness, checkStyleFieldCompleteness }

// ============================================================
// piscina 兼容入口（Task 5 迁移）
// ============================================================
// 导出默认异步函数供 piscina 池调用。
// taskData 结构：{ task: AgentTask, snapshot: SnapshotData, commPort: MessagePort }
// - task.params 包含 sourceText/apiConfig/systemPrompt/mode/existingCharacters 等
// - commPort 用于 LLM 代理通信（替代 parentPort）
//
// 通信协议（与 pool.ts handleLlmRequest 一致）：
//   Worker → 主进程：{ type: 'llm-request', payload: { requestId, messages, apiConfig, stream? } }
//   主进程 → Worker：{ type: 'llm-response', requestId, text } 或 { type: 'llm-response', requestId, error }
//
// 注意：保留现有 parentPort 监听逻辑不变，此默认导出函数仅用于 piscina 调用路径。
// 现有 DistillWorker.ts 仍通过 new Worker() 调用 parentPort 路径，向后兼容。
// 简化版本：不实现分段并发/强化重试/对话补全，仅基本 LLM 调用 + JSON 解析 + 去重。
// 复杂功能（分段/并发/重试/补全）仍由现有 parentPort 路径处理。
// ============================================================

export default async function (taskData: {
  task: any  // AgentTask，包含 params 字段
  snapshot: any  // SnapshotData
  commPort: MessagePort
}): Promise<any>  // 返回 DistillResponse
{
  const { task, commPort } = taskData
  const {
    sourceText,
    apiConfig,
    systemPrompt,
    mode: rawMode,
    existingCharacters,
    existingWorldbook,
  } = task.params
  const mode: DistillMode = rawMode || 'character'

  // commPort LLM 请求调度表（类似 parentPort 路径的 llmPendingRequests）
  interface CommPortPendingEntry {
    resolve: (text: string) => void
    reject: (err: Error) => void
    timeout: NodeJS.Timeout
  }
  const commPortPendingRequests = new Map<string, CommPortPendingEntry>()

  // commPort 消息监听器：处理 llm-response 消息（与 pool.ts handleLlmRequest 协议一致）
  const commPortHandler = (msg: any): void => {
    if (msg?.type !== 'llm-response') return
    const entry = commPortPendingRequests.get(msg.requestId)
    if (!entry) return
    clearTimeout(entry.timeout)
    commPortPendingRequests.delete(msg.requestId)
    if (msg.error) {
      entry.reject(new Error(msg.error))
    } else {
      entry.resolve(msg.text || '')
    }
  }
  commPort.on('message', commPortHandler)

  // 通过 commPort 请求 LLM（替代 parentPort 路径的 requestLlm）
  // 动态超时按分段实际长度计算，本地模型翻倍，与 parentPort 路径保持一致
  const requestLlmViaCommPort = (
    messages: Array<{ role: string; content: string }>,
    apiCfg: any,
    segmentTextLength: number
  ): Promise<string> => {
    return new Promise((resolve, reject) => {
      const requestId = `llm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const isLocal = (apiCfg?.modelProvider as string) === 'local'
      const timeoutMs = computeDynamicTimeout(segmentTextLength, isLocal, apiCfg?.maxTokens)
      const timeout = setTimeout(() => {
        commPortPendingRequests.delete(requestId)
        reject(new Error(`LLM 请求超时(${Math.round(timeoutMs / 1000)} 秒)`))
      }, timeoutMs)
      commPortPendingRequests.set(requestId, { resolve, reject, timeout })
      commPort.postMessage({
        type: 'llm-request',
        payload: {
          requestId,
          messages,
          apiConfig: { ...apiCfg, timeout: timeoutMs },
        },
      })
    })
  }

  // 通过 commPort 推送进度消息（主进程 pool.ts 可监听并转发到渲染进程）
  const sendProgressViaCommPort = (stage: string, percent: number, message: string): void => {
    commPort.postMessage({ type: 'progress', stage, percent, message })
  }

  try {
    // 验证输入
    if (!sourceText || !sourceText.trim()) {
      return { success: false, mode, error: '蒸馏文本不能为空' } as DistillResponse
    }

    // 推送起始进度（与 parentPort 路径保持一致）
    const stageName = mode === 'character' ? 'characters' : mode === 'worldbuilding' ? 'worldbuilding' : mode === 'style' ? 'style' : 'preset'
    const startPercent = 10
    const startMessage = mode === 'character' ? '正在提取角色...' : mode === 'worldbuilding' ? '正在提取世界书...' : mode === 'style' ? '正在提取风格...' : '正在提取预设...'
    sendProgressViaCommPort(stageName, startPercent, startMessage)

    // 构建 LLM 请求消息（简化版本：单段处理，不分段并发）
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: sourceText },
    ]

    // 调用 LLM
    const llmText = await requestLlmViaCommPort(messages, apiConfig, sourceText.length)

    // 推送中段进度（LLM 调用完成，进入解析阶段，所有模式统一 percent=50）
    const midPercent = 50
    const midMessage = mode === 'character' ? '角色提取完成,正在解析...' : mode === 'worldbuilding' ? '世界书提取完成,正在解析...' : mode === 'style' ? '风格提取完成,正在解析...' : '预设提取完成,正在解析...'
    sendProgressViaCommPort(stageName, midPercent, midMessage)

    // 根据 mode 调用对应的解析函数并处理结果（复用现有纯函数）
    let result: DistillResult
    if (mode === 'character') {
      const parsed = parseCharacterJson(llmText)
      let characters = deduplicateCharacters(parsed, existingCharacters || [])
      // role 字段兜底：LLM 未输出 role 或 role 非法时默认为 'supporting'
      for (const char of characters) {
        const c = char as any
        if (!c.role || !(VALID_ROLES as readonly string[]).includes(c.role)) {
          c.role = 'supporting'
        }
      }
      // 归一化：dialogueExamples {user, char} → {speaker, text}[]
      characters = normalizeDialogueExamples(characters)
      // 归一化：narrativeStyle/background 顶层字段 → fieldGroups
      characters = normalizeTopLevelFieldsToFieldGroups(characters)
      result = characters
    } else if (mode === 'worldbuilding') {
      const parsed = parseWorldbookJson(llmText)
      result = deduplicateWorldbookEntries(parsed, existingWorldbook || [])
    } else if (mode === 'style') {
      result = parseStyleJson(llmText)
    } else if (mode === 'preset') {
      result = parsePresetJson(llmText)
    } else {
      return { success: false, mode, error: `未知蒸馏模式: ${mode}` } as DistillResponse
    }

    // 推送完成进度
    sendProgressViaCommPort(stageName, 100, '蒸馏完成')

    return { success: true, mode, result } as DistillResponse
  } catch (err) {
    return { success: false, mode, error: `解析失败: ${(err as Error).message}` } as DistillResponse
  } finally {
    // 清理 commPort 监听器，避免内存泄漏
    commPort.off('message', commPortHandler)
    // 清理所有 pending 定时器（防御性清理，正常路径下调度表应为空）
    for (const entry of commPortPendingRequests.values()) {
      clearTimeout(entry.timeout)
    }
    commPortPendingRequests.clear()
  }
}
