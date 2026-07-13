/**
 * 风格检测工具 - 动态规则生成器（叙事约束指纹 Task 5）
 *
 * 从 NarrativeConstraint 自然语言描述动态生成检测规则，扫描文本并返回问题列表。
 * 纯前端服务，不涉及 IPC 与数据库；仅用正则匹配和字符串操作，不依赖 NLP。
 */
import type { NarrativeConstraint } from '@/stores/style'

// 检测问题颜色（与编辑器高亮色对应）
export type IssueColor = 'blue' | 'red' | 'yellow' | 'orange'

// 检测问题
export interface StyleIssue {
  id: string                 // 唯一标识（type+position 生成）
  type: string               // 问题类型（如"装饰性技术描写"）
  color: IssueColor          // 高亮颜色
  start: number              // 文本起始位置（字符偏移）
  end: number                // 文本结束位置（字符偏移）
  segment: string            // 违规文本片段
  paragraph: number          // 段落号（从 1 开始）
  rule: string               // 违反的具体规则（如"描写精度边界：日常动作禁止精确修饰"）
  suggestion: string         // 修改建议
  ignored?: boolean          // 用户是否忽略
}

// 扫描函数返回的单条命中
interface ScanHit {
  start: number
  end: number
  segment: string
  suggestion: string
}

// 检测规则（内部使用）
export interface DetectionRule {
  id: string                 // 规则 ID
  type: string               // 问题类型
  color: IssueColor          // 高亮颜色
  fieldName: string          // 对应的 narrativeConstraint 字段名
  ruleDescription: string    // 规则描述（用于 rule 字段）
  scan: (text: string) => ScanHit[]
}

// ============================================================
// 辅助函数
// ============================================================

/**
 * 判断字段值是否有效（非空、非"不适用"）
 */
function isValidField(value: string | undefined): boolean {
  if (!value) return false
  const v = value.trim()
  return v !== '' && v !== '不适用'
}

/**
 * 返回文本中首个命中的关键词，无命中返回 null
 */
function firstMatch(text: string, keywords: string[]): string | null {
  for (const kw of keywords) {
    if (kw && text.includes(kw)) return kw
  }
  return null
}

/**
 * 从文本中提取数字，失败返回 defaultValue
 * 支持形如"不超过50字"、"30字以内"、"长度不超过40"、"50字"、"50"等
 */
export function extractNumber(text: string, defaultValue: number): number {
  if (!text) return defaultValue
  const patterns = [
    /不超过\s*(\d+)\s*字/,
    /(\d+)\s*字以内/,
    /长度不超过\s*(\d+)/,
    /(\d+)\s*字/,
    /(\d+)/,
  ]
  for (const p of patterns) {
    const m = text.match(p)
    if (m) {
      const n = parseInt(m[1], 10)
      if (!Number.isNaN(n)) return n
    }
  }
  return defaultValue
}

/**
 * 通用正则/关键词匹配
 * @param text 待扫描文本
 * @param pattern 正则表达式或关键词数组
 * @returns 所有命中的 {start, end, match}
 */
export function findMatches(
  text: string,
  pattern: RegExp | string[]
): Array<{ start: number; end: number; match: string }> {
  const results: Array<{ start: number; end: number; match: string }> = []
  if (Array.isArray(pattern)) {
    for (const kw of pattern) {
      if (!kw) continue
      let idx = text.indexOf(kw)
      while (idx >= 0) {
        results.push({ start: idx, end: idx + kw.length, match: kw })
        idx = text.indexOf(kw, idx + kw.length)
      }
    }
  } else {
    // 确保带 g 标志，避免死循环
    const re = pattern.global ? pattern : new RegExp(pattern.source, pattern.flags + 'g')
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      results.push({ start: m.index, end: m.index + m[0].length, match: m[0] })
      if (m.index === re.lastIndex) re.lastIndex++ // 防止零宽匹配死循环
    }
  }
  return results
}

/**
 * 根据位置计算段落号（统计 start 之前的换行符数量 +1）
 */
export function getParagraphNumber(text: string, position: number): number {
  let count = 0
  const end = Math.min(position, text.length)
  for (let i = 0; i < end; i++) {
    if (text[i] === '\n') count++
  }
  return count + 1
}

/**
 * 提取对白片段（被中文引号 「」、""、''、"" 包裹的文本）
 * @returns 不重叠的对白片段列表，按位置排序
 */
export function splitDialogue(
  text: string
): Array<{ start: number; end: number; content: string }> {
  const pairs: Array<[string, string]> = [
    ['「', '」'],
    ['“', '”'],
    ['"', '"'],
    ['‘', '’'],
    ["'", "'"],
  ]
  const raw: Array<{ start: number; end: number; content: string }> = []
  for (const [open, close] of pairs) {
    let searchFrom = 0
    while (searchFrom < text.length) {
      const oIdx = text.indexOf(open, searchFrom)
      if (oIdx < 0) break
      const cIdx = text.indexOf(close, oIdx + open.length)
      if (cIdx < 0) break
      const content = text.slice(oIdx + open.length, cIdx)
      raw.push({ start: oIdx, end: cIdx + close.length, content })
      searchFrom = cIdx + close.length
    }
  }
  raw.sort((a, b) => a.start - b.start)
  // 去除跨引号重叠
  const final: Array<{ start: number; end: number; content: string }> = []
  let lastEnd = -1
  for (const r of raw) {
    if (r.start >= lastEnd) {
      final.push(r)
      lastEnd = r.end
    }
  }
  return final
}

/**
 * 取文本结尾段落（按双换行分段）的起止偏移，返回最后 count 段
 */
function getEndingParagraphSpans(
  text: string,
  count: number
): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = []
  const re = /\n[ \t]*\n/g
  let prev = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    spans.push({ start: prev, end: m.index })
    prev = m.index + m[0].length
  }
  spans.push({ start: prev, end: text.length })
  return spans.slice(-count)
}

// ============================================================
// 8 类扫描函数
// ============================================================

// (1) 情感词侵入检测（blue）：扫描内省动词
const INTROSPECTIVE_VERBS = ['感到', '意识到', '觉得', '心中', '涌起', '内心', '似乎', '仿佛']

function scanIntrospectiveVerbs(text: string, constraintPhrase: string): ScanHit[] {
  const results: ScanHit[] = []
  for (const verb of INTROSPECTIVE_VERBS) {
    const matches = findMatches(text, [verb])
    for (const m of matches) {
      results.push({
        start: m.start,
        end: m.end,
        segment: m.match,
        suggestion: `此处使用了内省动词'${verb}'，违反"${constraintPhrase}"规则，建议改为通过外部行为或对白间接呈现。`,
      })
    }
  }
  return results
}

// (2) 装饰性技术描写检测（blue）：日常动词周围 ±10 字符窗口出现物理量词短语
const DAILY_VERBS = ['走', '拿', '放', '坐', '站', '喝', '敲']
// 量词短语：可选约数前缀（约/将近/大概）+ 数字/中文数字 + 物理量单位（要求带数字，避免"态度""门口"等误报）
// 注意：前缀必须用非捕获分组 (?:约|将近|大概)? 匹配多字前缀，字符类 [约将近大概]? 只能匹配单字
const QUANTITY_PHRASE_RE = /(?:约|将近|大概)?[零一二三四五六七八九十百千万两几\d]+(?:分贝|频率|角度|秒数|赫兹|千克|度|米)/g

function scanDecorativeTechnical(text: string, _constraintPhrase: string): ScanHit[] {
  const results: ScanHit[] = []
  const seen = new Set<string>()
  // 预计算所有日常动词位置
  const verbPositions: Array<{ start: number; end: number }> = []
  for (const verb of DAILY_VERBS) {
    for (const m of findMatches(text, [verb])) {
      verbPositions.push({ start: m.start, end: m.end })
    }
  }
  // 在全文中查找量词短语，检查是否落在任一日常动词的 ±10 字符窗口内
  const phraseRe = new RegExp(QUANTITY_PHRASE_RE.source, 'g')
  let m: RegExpExecArray | null
  while ((m = phraseRe.exec(text)) !== null) {
    const pStart = m.index
    const pEnd = pStart + m[0].length
    // 量词短语与动词 ±10 窗口相交即视为邻近
    const nearVerb = verbPositions.some(vp => pStart <= vp.end + 10 && pEnd >= vp.start - 10)
    if (nearVerb) {
      const key = `${pStart}-${pEnd}`
      if (seen.has(key)) {
        if (m.index === phraseRe.lastIndex) phraseRe.lastIndex++
        continue
      }
      seen.add(key)
      results.push({
        start: pStart,
        end: pEnd,
        segment: m[0],
        suggestion: `此处'${m[0]}'是对日常动作的装饰性技术描写，建议替换为朴素的表达或删除数字。`,
      })
    }
    if (m.index === phraseRe.lastIndex) phraseRe.lastIndex++
  }
  return results
}

// (3) 情感直抒检测（red）：扫描直接情感词
const EMOTION_WORDS = ['愤怒', '悲伤', '恐惧', '喜悦', '绝望', '痛苦', '震惊', '害怕']

function scanEmotionDirect(text: string, constraintPhrase: string): ScanHit[] {
  const results: ScanHit[] = []
  for (const word of EMOTION_WORDS) {
    const matches = findMatches(text, [word])
    for (const m of matches) {
      results.push({
        start: m.start,
        end: m.end,
        segment: m.match,
        suggestion: `此处直接使用了情感词'${word}'，违反"${constraintPhrase}"规则，建议改为通过生理反应或简短对白间接呈现。`,
      })
    }
  }
  return results
}

// (4) 情感呈现方式检测（red）：情感词前后 20 字符窗口内无生理反应词则标记
const PHYSIO_WORDS = ['额头', '呼吸', '手指', '手心', '心跳', '脸色', '瞳孔', '出汗', '颤抖', '发抖']

function scanEmotionPresentation(text: string, constraintPhrase: string): ScanHit[] {
  const results: ScanHit[] = []
  for (const word of EMOTION_WORDS) {
    const matches = findMatches(text, [word])
    for (const m of matches) {
      const winStart = Math.max(0, m.start - 20)
      const winEnd = Math.min(text.length, m.end + 20)
      const window = text.slice(winStart, winEnd)
      const hasPhysio = PHYSIO_WORDS.some(p => window.includes(p))
      if (!hasPhysio) {
        results.push({
          start: m.start,
          end: m.end,
          segment: m.match,
          suggestion: `此处情感描述未通过生理反应或外部行为间接呈现，违反"${constraintPhrase}"规则。`,
        })
      }
    }
  }
  return results
}

// (5) 对白长度检测（yellow）：单句对白长度超过阈值
function scanDialogueLength(text: string, threshold: number, _constraintPhrase: string): ScanHit[] {
  const dialogues = splitDialogue(text)
  const results: ScanHit[] = []
  for (const d of dialogues) {
    if (d.content.length > threshold) {
      results.push({
        start: d.start,
        end: d.end,
        segment: d.content,
        suggestion: `此对白长度为${d.content.length}字，超过阈值${threshold}字，建议拆分或精简。`,
      })
    }
  }
  return results
}

// (6) 对话无沉默检测（yellow）：连续超过 5 轮对话无沉默或动作插入
const SILENCE_MARKERS = ['……', '——', '沉默', '没说话', '没有回答']
const DIALOGUE_QUOTE_PAIRS: Array<[string, string]> = [
  ['「', '」'],
  ['“', '”'],
  ['"', '"'],
  ['‘', '’'],
  ["'", "'"],
]

function isDialogueLine(line: string): boolean {
  for (const [open, close] of DIALOGUE_QUOTE_PAIRS) {
    const oi = line.indexOf(open)
    if (oi >= 0) {
      const ci = line.indexOf(close, oi + open.length)
      if (ci > oi) return true
    }
  }
  return false
}

function scanDialogueNoSilence(text: string, constraintPhrase: string): ScanHit[] {
  const lines = text.split('\n')
  // 计算每行起始偏移（含换行符占位）
  const lineStarts: number[] = []
  let pos = 0
  for (const line of lines) {
    lineStarts.push(pos)
    pos += line.length + 1 // +1 为换行符
  }
  const results: ScanHit[] = []
  let runStartIdx = -1
  let runCount = 0

  const flushRun = (endIdx: number) => {
    if (runCount > 5 && runStartIdx >= 0 && endIdx >= runStartIdx) {
      const start = lineStarts[runStartIdx]
      const end = lineStarts[endIdx] + lines[endIdx].length
      const segment = lines.slice(runStartIdx, endIdx + 1).join('\n')
      results.push({
        start,
        end,
        segment,
        suggestion: `连续${runCount}轮对话无沉默或动作插入，违反"${constraintPhrase}"规则，建议插入沉默或动作描写。`,
      })
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (SILENCE_MARKERS.some(m => line.includes(m))) {
      // 沉默标记：中断连续对话
      flushRun(i - 1)
      runStartIdx = -1
      runCount = 0
    } else if (isDialogueLine(line)) {
      // 对白行：累加
      if (runStartIdx < 0) runStartIdx = i
      runCount++
    } else {
      // 非对白、非沉默行（叙述/动作/空行）：视为动作插入中断
      flushRun(i - 1)
      runStartIdx = -1
      runCount = 0
    }
  }
  flushRun(lines.length - 1)
  return results
}

// (7) 结尾总结句检测（orange）：结尾段落出现总结性词汇
const SUMMARY_WORDS = ['从此', '最终', '这意味着', '终于', '永远', '再也', '一切', '总而言之', '归根结底']

function scanEndingSummary(text: string, constraintPhrase: string): ScanHit[] {
  const spans = getEndingParagraphSpans(text, 3)
  const results: ScanHit[] = []
  for (const span of spans) {
    const para = text.slice(span.start, span.end)
    for (const w of SUMMARY_WORDS) {
      let idx = para.indexOf(w)
      while (idx >= 0) {
        results.push({
          start: span.start + idx,
          end: span.start + idx + w.length,
          segment: w,
          suggestion: `结尾段落出现总结性词汇'${w}'，违反"${constraintPhrase}"规则，建议删除或改为具体动作/事实。`,
        })
        idx = para.indexOf(w, idx + w.length)
      }
    }
  }
  return results
}

// (8) 结尾宁静意象检测（orange）：结尾段落出现宁静意象词汇
const TRANQUIL_WORDS = ['夕阳', '星空', '钟声', '晚风', '夜色', '晨曦', '月光', '微风', '余晖']

function scanEndingTranquil(text: string, constraintPhrase: string): ScanHit[] {
  const spans = getEndingParagraphSpans(text, 3)
  const results: ScanHit[] = []
  for (const span of spans) {
    const para = text.slice(span.start, span.end)
    for (const w of TRANQUIL_WORDS) {
      let idx = para.indexOf(w)
      while (idx >= 0) {
        results.push({
          start: span.start + idx,
          end: span.start + idx + w.length,
          segment: w,
          suggestion: `结尾段落出现宁静意象'${w}'，违反"${constraintPhrase}"规则，建议替换为物理事实或具体动作。`,
        })
        idx = para.indexOf(w, idx + w.length)
      }
    }
  }
  return results
}

// ============================================================
// 动态规则生成
// ============================================================

/**
 * 根据叙事约束指纹动态生成检测规则
 * - nc 为 undefined 返回空数组
 * - 字段值为"不适用"、空字符串、undefined 时跳过该字段所有检测项
 * - 对白长度阈值优先从描述中提取数字，无法提取时默认 50 字
 */
export function generateRules(nc: NarrativeConstraint | undefined): DetectionRule[] {
  if (!nc) return []
  const rules: DetectionRule[] = []

  // 描写精度边界
  const 描写精度 = nc['描写精度边界']
  if (isValidField(描写精度)) {
    const phrase = firstMatch(描写精度!, ['心理描写被完全避免', '心理描写被刻意避免', '禁止心理描写'])
    if (phrase) {
      rules.push({
        id: 'introspective-verb',
        type: '情感词侵入',
        color: 'blue',
        fieldName: '描写精度边界',
        ruleDescription: `描写精度边界：${phrase}`,
        scan: (text) => scanIntrospectiveVerbs(text, phrase),
      })
    }
    const phrase2 = firstMatch(描写精度!, ['日常动作使用朴素语言', '日常动作禁止精确修饰', '日常动作使用概括性语言'])
    if (phrase2) {
      rules.push({
        id: 'decorative-technical',
        type: '装饰性技术描写',
        color: 'blue',
        fieldName: '描写精度边界',
        ruleDescription: `描写精度边界：${phrase2}`,
        scan: (text) => scanDecorativeTechnical(text, phrase2),
      })
    }
  }

  // 情感呈现禁区
  const 情感禁区 = nc['情感呈现禁区']
  if (isValidField(情感禁区)) {
    const phrase = firstMatch(情感禁区!, ['情感渲染被完全禁止', '情感渲染被禁止', '禁止直接描写情感', '从不直接描写情感'])
    if (phrase) {
      rules.push({
        id: 'emotion-direct',
        type: '情感直抒',
        color: 'red',
        fieldName: '情感呈现禁区',
        ruleDescription: `情感呈现禁区：${phrase}`,
        scan: (text) => scanEmotionDirect(text, phrase),
      })
    }
    const phrase2 = firstMatch(情感禁区!, ['只能通过生理反应', '只能通过外部行为', '只能通过简短对白'])
    if (phrase2) {
      rules.push({
        id: 'emotion-presentation',
        type: '情感呈现方式',
        color: 'red',
        fieldName: '情感呈现禁区',
        ruleDescription: `情感呈现禁区：${phrase2}`,
        scan: (text) => scanEmotionPresentation(text, phrase2),
      })
    }
  }

  // 对话沉默规则
  const 对话沉默 = nc['对话沉默规则']
  if (isValidField(对话沉默)) {
    if (firstMatch(对话沉默!, ['单句对白通常简短', '对白长度不超过', '对白简短'])) {
      const threshold = extractNumber(对话沉默!, 50)
      rules.push({
        id: 'dialogue-length',
        type: '对白长度',
        color: 'yellow',
        fieldName: '对话沉默规则',
        ruleDescription: `对话沉默规则：对白长度不超过${threshold}字`,
        scan: (text) => scanDialogueLength(text, threshold, `对白长度不超过${threshold}字`),
      })
    }
    const phrase2 = firstMatch(对话沉默!, ['至少有一次用沉默回应', '常有沉默', '频繁沉默'])
    if (phrase2) {
      rules.push({
        id: 'dialogue-no-silence',
        type: '对话无沉默',
        color: 'yellow',
        fieldName: '对话沉默规则',
        ruleDescription: `对话沉默规则：${phrase2}`,
        scan: (text) => scanDialogueNoSilence(text, phrase2),
      })
    }
  }

  // 高潮收束克制
  const 高潮收束 = nc['高潮收束克制']
  if (isValidField(高潮收束)) {
    const phrase = firstMatch(高潮收束!, ['避免情感总结', '避免道德升华', '禁止总结句'])
    if (phrase) {
      rules.push({
        id: 'ending-summary',
        type: '结尾总结句',
        color: 'orange',
        fieldName: '高潮收束克制',
        ruleDescription: `高潮收束克制：${phrase}`,
        scan: (text) => scanEndingSummary(text, phrase),
      })
    }
    const phrase2 = firstMatch(高潮收束!, ['避免宁静意象', '禁止宁静意象', '禁止夕阳', '禁止星空', '禁止钟声'])
    if (phrase2) {
      rules.push({
        id: 'ending-tranquil',
        type: '结尾宁静意象',
        color: 'orange',
        fieldName: '高潮收束克制',
        ruleDescription: `高潮收束克制：${phrase2}`,
        scan: (text) => scanEndingTranquil(text, phrase2),
      })
    }
  }

  return rules
}

// ============================================================
// 文本扫描
// ============================================================

/**
 * 遍历所有规则扫描文本，收集问题列表
 * - 去重：相同 (start, end, type) 只保留一个
 * - 按 start 排序
 * - 为每个问题生成 id（`${type}-${start}-${end}`）
 * - 计算段落号
 */
export function scanText(text: string, rules: DetectionRule[]): StyleIssue[] {
  const all: StyleIssue[] = []
  for (const rule of rules) {
    const hits = rule.scan(text)
    for (const h of hits) {
      all.push({
        id: '',
        type: rule.type,
        color: rule.color,
        start: h.start,
        end: h.end,
        segment: h.segment,
        paragraph: getParagraphNumber(text, h.start),
        rule: rule.ruleDescription,
        suggestion: h.suggestion,
      })
    }
  }
  // 去重（start, end, type）
  const seen = new Set<string>()
  const deduped: StyleIssue[] = []
  for (const issue of all) {
    const key = `${issue.start}-${issue.end}-${issue.type}`
    if (seen.has(key)) continue
    seen.add(key)
    issue.id = `${issue.type}-${issue.start}-${issue.end}`
    deduped.push(issue)
  }
  // 按位置排序
  deduped.sort((a, b) => a.start - b.start)
  return deduped
}
