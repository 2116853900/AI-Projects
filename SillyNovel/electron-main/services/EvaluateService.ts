// electron-main/services/EvaluateService.ts
//
// 深度分析自动比对评估服务
//
// 功能:
//   1. 角色卡评估:14 字段完整率 + 深度达标率 + 语义相似度
//   2. 世界书评估:11 字段完整率 + P0/P1/P2 三层分布
//   3. 风格评估:四层 26 字段完整率(styleFingerprint 9 + structuralStyle 8 + authorFingerprint 4 + narrativeConstraint 5)
//   4. 整体达标判断
//
// 设计原则:
//   - 纯函数,不依赖 CDP / 子进程 / 网络
//   - 直接在主进程内执行,接受蒸馏结果作为参数
//   - 评估逻辑与 evaluate_distillation.js 保持一致(2-gram Jaccard 相似度)
//

import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'node:url'
import { logger } from './Logger'
import type { CharacterCard, WorldbookEntry, StyleDistillResult, StyleFingerprint, StructuralStyle, AuthorFingerprint, NarrativeConstraint } from '../types'

// ============================================================
// 常量
// ============================================================

// 5 核心角色 + 3 次要角色(与黄金标准一致)
const CORE_CHARACTERS = ['白冰', '首长', '宋诚', '陈继峰', '吕文明']
const MINOR_CHARACTERS = ['罗罗', '许雪萍', '沉兵']

// 角色 14 字段(与 deep-character-extract.ts 一致)
const CHARACTER_FIELDS = [
  'name', 'alias', 'corePersona', 'hiddenPersona', 'realPersona',
  'dialogueExamples', 'narrativeStyle', 'appearanceJson', 'background',
  'secrets', 'sceneSlices', 'ambiguities', 'thoughtFragment', 'reactionPattern',
]

// 核心文本字段(用于语义相似度计算)
const CORE_TEXT_FIELDS = ['realPersona', 'thoughtFragment', 'corePersona', 'hiddenPersona', 'background']

// 数组字段(用于深度达标率计算)
const ARRAY_FIELDS = ['secrets', 'sceneSlices', 'ambiguities']

// 世界书 11 字段(7 基础 + 4 三层架构)
const WORLDBOOK_FIELDS = [
  'title', 'content', 'triggers', 'atmosphere', 'function', 'metaphor', 'civilizationLogic',
  'priority', 'injectPos', 'sceneTag', 'typicalBehavior',
]

// 风格指纹 9 字段(含 emotionalResonance)
const STYLE_FIELDS: readonly (keyof StyleFingerprint)[] = [
  'narrativeTemperature', 'sentenceRhythm', 'endingRule', 'dialogueStyle',
  'blankRule', 'philosophyExposure', 'technicalMode', 'additionalConstraints',
  'emotionalResonance',
]

// 结构层指纹 8 字段(中文键名)
const STRUCTURAL_STYLE_KEYS: readonly (keyof StructuralStyle)[] = [
  '段落模式', '视角切换频率', '信息释放密度', '悬念钩子位置',
  '对话叙述比例', '修辞手法偏好', '时间处理方式', '环境描写功能',
]

// 作者层指纹 4 字段(中文键名)
const AUTHOR_FINGERPRINT_KEYS: readonly (keyof AuthorFingerprint)[] = [
  '核心母题', '叙事站立位置', '留白位置与类型', '对真相的态度',
]

// 叙事约束层指纹 5 字段(中文键名)
const NARRATIVE_CONSTRAINT_KEYS: readonly (keyof NarrativeConstraint)[] = [
  '描写精度边界', '情感呈现禁区', '信息释放节制', '对话沉默规则', '高潮收束克制',
]

// 达标阈值
const THRESHOLD_CORE_COMPLETENESS = 0.85
const THRESHOLD_CORE_DEPTH = 0.80
const THRESHOLD_MINOR_COMPLETENESS = 0.60
const THRESHOLD_WORLDBOOK_COMPLETENESS = 0.70
const THRESHOLD_STYLE_COMPLETENESS = 0.75

// ============================================================
// 字符级 2-gram Jaccard 相似度
// ============================================================

function bigramSet(text: string): Set<string> {
  const set = new Set<string>()
  const s = String(text || '')
  for (let i = 0; i < s.length - 1; i++) {
    set.add(s.substring(i, i + 2))
  }
  return set
}

function jaccardSimilarity(textA: string, textB: string): number {
  const setA = bigramSet(textA)
  const setB = bigramSet(textB)
  if (setA.size === 0 && setB.size === 0) return 0
  const intersection = [...setA].filter((x) => setB.has(x)).length
  const union = new Set([...setA, ...setB]).size
  return union === 0 ? 0 : intersection / union
}

// ============================================================
// 字段工具函数
// ============================================================

function isFieldNonEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return false
  if (typeof value === 'string') return value.trim() !== ''
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0
  return true
}

function fieldToString(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return JSON.stringify(value)
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

// ============================================================
// 角色评估
// ============================================================

export interface CharacterReport {
  name: string
  found: boolean
  fieldCompleteness: number
  depthAchievement: number
  missingFields: string[]
  hollowFields: Array<{ field: string; length: number }>
  lowSimilarityFields: Array<{ field: string; similarity: number }>
}

function evaluateCharacter(distilled: CharacterCard | undefined, golden: CharacterCard | undefined): CharacterReport {
  const missingFields: string[] = []
  const hollowFields: Array<{ field: string; length: number }> = []
  const lowSimilarityFields: Array<{ field: string; similarity: number }> = []
  let nonEmptyCount = 0
  let validArrayCount = 0

  // 动态字段访问:CHARACTER_FIELDS 含 narrativeStyle/background 等非 CharacterCard 字段,需索引签名访问
  const distilledRec = distilled as Record<string, unknown> | undefined
  const goldenRec = golden as Record<string, unknown> | undefined

  for (const field of CHARACTER_FIELDS) {
    const value = distilledRec ? distilledRec[field] : undefined

    if (!isFieldNonEmpty(value)) {
      missingFields.push(field)
      continue
    }

    nonEmptyCount++

    // 空洞字段(字符串长度<10)
    if (typeof value === 'string' && value.length < 10) {
      hollowFields.push({ field, length: value.length })
    }

    // 核心文本字段相似度
    if (CORE_TEXT_FIELDS.includes(field) && goldenRec && typeof goldenRec[field] === 'string') {
      const sim = jaccardSimilarity(fieldToString(value), goldenRec[field] as string)
      if (sim < 0.3) {
        lowSimilarityFields.push({ field, similarity: sim })
      }
    }
  }

  // 数组字段深度达标(非空且每元素内容长度>10)
  for (const field of ARRAY_FIELDS) {
    const value = distilledRec ? distilledRec[field] : undefined
    if (Array.isArray(value) && value.length > 0) {
      let allDeep = true
      for (const item of value) {
        if (fieldToString(item).length <= 10) {
          allDeep = false
          break
        }
      }
      if (allDeep) validArrayCount++
    }
  }

  return {
    name: distilled ? distilled.name || '(unknown)' : '(missing)',
    found: !!distilled,
    fieldCompleteness: nonEmptyCount / CHARACTER_FIELDS.length,
    depthAchievement: validArrayCount / ARRAY_FIELDS.length,
    missingFields,
    hollowFields,
    lowSimilarityFields,
  }
}

// ============================================================
// 世界书评估
// ============================================================

export interface WorldbookReport {
  title: string
  found: boolean
  fieldCompleteness: number
  missingFields: string[]
  priority?: string
}

function evaluateWorldbookEntry(distilled: WorldbookEntry | undefined, _golden: WorldbookEntry | undefined): WorldbookReport {
  const missingFields: string[] = []
  let nonEmptyCount = 0
  // priority 存在性前置检查:priority 缺失时 typicalBehavior/sceneTag 不豁免,仍计入必填
  const hasPriority = !!distilled?.priority

  // 动态字段访问:WORLDBOOK_FIELDS 含 triggers 等非 WorldbookEntry 字段,需索引签名访问
  const distilledRec = distilled as Record<string, unknown> | undefined

  for (const field of WORLDBOOK_FIELDS) {
    const value = distilledRec ? distilledRec[field] : undefined
    // typicalBehavior 仅在 priority 明确为 p0 时必填;priority 缺失时不豁免
    if (field === 'typicalBehavior') {
      if (hasPriority && distilled?.priority !== 'p0') {
        nonEmptyCount++
        continue
      }
    }
    // sceneTag 仅在 priority 明确为 p1 时必填;priority 缺失时不豁免
    if (field === 'sceneTag') {
      if (hasPriority && distilled?.priority !== 'p1') {
        nonEmptyCount++
        continue
      }
    }
    if (!isFieldNonEmpty(value)) {
      missingFields.push(field)
      continue
    }
    nonEmptyCount++
  }

  return {
    title: distilled ? distilled.title || '(unknown)' : '(missing)',
    found: !!distilled,
    fieldCompleteness: nonEmptyCount / WORLDBOOK_FIELDS.length,
    missingFields,
    priority: distilled?.priority,
  }
}

// ============================================================
// 风格评估
// ============================================================

export interface StyleReport {
  fieldCompleteness: number
  missingFields: string[]
  hasStructuralStyle: boolean
  hasAuthorFingerprint: boolean
  hasNarrativeConstraint: boolean
  structuralCompleteness: number
  authorCompleteness: number
  narrativeConstraintCompleteness: number
}

function evaluateStyle(distilled: StyleDistillResult): StyleReport {
  const missingFields: string[] = []
  let styleComplete = 0
  let structComplete = 0
  let authorComplete = 0
  let narrativeComplete = 0

  // 强制要求四层结构,移除旧格式(扁平 styleFingerprint)回退
  const fp = distilled?.styleFingerprint
  if (!fp) {
    return {
      fieldCompleteness: 0,
      missingFields: [...STYLE_FIELDS],
      hasStructuralStyle: false,
      hasAuthorFingerprint: false,
      hasNarrativeConstraint: false,
      structuralCompleteness: 0,
      authorCompleteness: 0,
      narrativeConstraintCompleteness: 0,
    }
  }

  // 第一层:styleFingerprint 9 字段
  for (const field of STYLE_FIELDS) {
    const value = fp[field]
    if (!isFieldNonEmpty(value)) {
      missingFields.push(field)
      continue
    }
    styleComplete++
  }

  // 第二层:structuralStyle 8 字段
  const struct = distilled?.structuralStyle
  const hasStructuralStyle = isFieldNonEmpty(struct)
  if (hasStructuralStyle) {
    for (const key of STRUCTURAL_STYLE_KEYS) {
      if (isFieldNonEmpty(struct?.[key])) {
        structComplete++
      }
    }
  }

  // 第三层:authorFingerprint 4 字段
  const author = distilled?.authorFingerprint
  const hasAuthorFingerprint = isFieldNonEmpty(author)
  if (hasAuthorFingerprint) {
    for (const key of AUTHOR_FINGERPRINT_KEYS) {
      if (isFieldNonEmpty(author?.[key])) {
        authorComplete++
      }
    }
  }

  // 第四层:narrativeConstraint 5 字段
  const narrative = distilled?.narrativeConstraint
  const hasNarrativeConstraint = isFieldNonEmpty(narrative)
  if (hasNarrativeConstraint) {
    for (const key of NARRATIVE_CONSTRAINT_KEYS) {
      if (isFieldNonEmpty(narrative?.[key])) {
        narrativeComplete++
      }
    }
  }

  // 四层综合完整率:(styleComplete + structComplete + authorComplete + narrativeComplete) / (9 + 8 + 4 + 5)
  const totalComplete = styleComplete + structComplete + authorComplete + narrativeComplete
  const totalFields = STYLE_FIELDS.length + STRUCTURAL_STYLE_KEYS.length + AUTHOR_FINGERPRINT_KEYS.length + NARRATIVE_CONSTRAINT_KEYS.length

  return {
    fieldCompleteness: totalComplete / totalFields,
    missingFields,
    hasStructuralStyle,
    hasAuthorFingerprint,
    hasNarrativeConstraint,
    structuralCompleteness: structComplete / STRUCTURAL_STYLE_KEYS.length,
    authorCompleteness: authorComplete / AUTHOR_FINGERPRINT_KEYS.length,
    narrativeConstraintCompleteness: narrativeComplete / NARRATIVE_CONSTRAINT_KEYS.length,
  }
}

// ============================================================
// 整体评估
// ============================================================

export interface EvalResult {
  success: boolean
  passed: boolean
  rounds: number
  characters: {
    charReports: CharacterReport[]
    avgCoreCompleteness: number
    avgMinorCompleteness: number
    avgCoreDepth: number
  }
  worldbook: {
    entryReports: WorldbookReport[]
    avgCompleteness: number
    p0Count: number
    p1Count: number
    p2Count: number
  }
  style: StyleReport | null
  report: string
}

// 加载黄金标准 JSON
function loadGoldenStandard(): { characters: CharacterCard[]; worldbook: WorldbookEntry[]; style: StyleDistillResult } | null {
  // ESM/打包兼容: 生产构建后代码在 dist-electron/main.js，UI 资源不在相对路径内
  // 多候选: 源码树、打包后资源、cwd
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  const candidates = [
    path.join(currentDir, '..', '..', 'UI', 'mirror_golden_standard.json'),
    path.join(currentDir, '..', 'UI', 'mirror_golden_standard.json'),
    path.join(process.cwd(), 'UI', 'mirror_golden_standard.json'),
  ]
  const goldenPath = candidates.find((p) => fs.existsSync(p))
  if (!goldenPath) {
    logger.warn('EvaluateService', `黄金标准文件不存在, 已尝试: ${candidates.join(' | ')}`)
    return null
  }
  try {
    const raw = fs.readFileSync(goldenPath, 'utf-8')
    return JSON.parse(raw) as { characters: CharacterCard[]; worldbook: WorldbookEntry[]; style: StyleDistillResult }
  } catch (e) {
    logger.error('EvaluateService', `黄金标准 JSON 解析失败: ${(e as Error).message}`)
    return null
  }
}

// 生成文本报告
function generateReport(
  charEval: EvalResult['characters'],
  wbEval: EvalResult['worldbook'],
  styleEval: StyleReport | null,
  passed: boolean,
): string {
  const lines: string[] = []
  lines.push('=== 深度分析自动比对评估报告 ===')
  lines.push('')
  lines.push('--- 角色卡评估 ---')
  lines.push(`核心角色平均字段完整率: ${(charEval.avgCoreCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_CORE_COMPLETENESS * 100}%)`)
  lines.push(`核心角色平均深度达标率: ${(charEval.avgCoreDepth * 100).toFixed(2)}% (阈值 ${THRESHOLD_CORE_DEPTH * 100}%)`)
  lines.push(`次要角色平均字段完整率: ${(charEval.avgMinorCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_MINOR_COMPLETENESS * 100}%)`)
  lines.push('')
  for (const r of charEval.charReports) {
    lines.push(`[${r.name}] ${r.found ? '(已识别)' : '(未识别)'}`)
    lines.push(`  字段完整率: ${(r.fieldCompleteness * 100).toFixed(2)}%`)
    lines.push(`  深度达标率: ${(r.depthAchievement * 100).toFixed(2)}%`)
    if (r.missingFields.length > 0) lines.push(`  缺失字段: ${r.missingFields.join(', ')}`)
    if (r.hollowFields.length > 0) lines.push(`  空洞字段: ${r.hollowFields.map((h) => `${h.field}(${h.length}字符)`).join(', ')}`)
    if (r.lowSimilarityFields.length > 0) lines.push(`  低相似度字段: ${r.lowSimilarityFields.map((l) => `${l.field}(${(l.similarity * 100).toFixed(1)}%)`).join(', ')}`)
  }
  lines.push('')
  lines.push('--- 世界书评估 ---')
  lines.push(`平均字段完整率: ${(wbEval.avgCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_WORLDBOOK_COMPLETENESS * 100}%)`)
  lines.push(`P0 宪法层: ${wbEval.p0Count} 条, P1 场景层: ${wbEval.p1Count} 条, P2 关系层: ${wbEval.p2Count} 条`)
  lines.push('')
  for (const r of wbEval.entryReports) {
    lines.push(`[${r.title}] ${r.found ? '(已识别)' : '(未识别)'} ${r.priority ? `[${r.priority}]` : ''}`)
    lines.push(`  字段完整率: ${(r.fieldCompleteness * 100).toFixed(2)}%`)
    if (r.missingFields.length > 0) lines.push(`  缺失字段: ${r.missingFields.join(', ')}`)
  }
  if (styleEval) {
    lines.push('')
    lines.push('--- 风格评估 ---')
    lines.push(`总字段完整率: ${(styleEval.fieldCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_STYLE_COMPLETENESS * 100}%)`)
    const styleLayerComplete = (STYLE_FIELDS.length - styleEval.missingFields.length) / STYLE_FIELDS.length
    lines.push(`风格层完整率(styleFingerprint): ${(styleLayerComplete * 100).toFixed(2)}%`)
    lines.push(`结构层完整率(structuralStyle): ${(styleEval.structuralCompleteness * 100).toFixed(2)}%`)
    lines.push(`作者层完整率(authorFingerprint): ${(styleEval.authorCompleteness * 100).toFixed(2)}%`)
    lines.push(`结构层指纹: ${styleEval.hasStructuralStyle ? '有' : '无'}`)
    lines.push(`作者层指纹: ${styleEval.hasAuthorFingerprint ? '有' : '无'}`)
    if (styleEval.missingFields.length > 0) lines.push(`  缺失字段: ${styleEval.missingFields.join(', ')}`)
  }
  lines.push('')
  lines.push(`=== 结论: ${passed ? '达标' : '未达标'} ===`)
  return lines.join('\n')
}

/**
 * 执行深度分析自动比对评估
 * @param distilledCharacters 蒸馏出的角色卡数组
 * @param distilledWorldbook 蒸馏出的世界书条目数组
 * @param distilledStyle 蒸馏出的风格指纹(三层对象:styleFingerprint + structuralStyle + authorFingerprint)
 */
export function evaluateDistillResult(
  distilledCharacters: CharacterCard[],
  distilledWorldbook: WorldbookEntry[],
  distilledStyle: StyleDistillResult | null,
): EvalResult {
  logger.info('EvaluateService', `开始评估: 角色=${distilledCharacters.length} 世界书=${distilledWorldbook.length} 风格=${distilledStyle ? '有' : '无'}`)

  const golden = loadGoldenStandard()
  if (!golden) {
    return {
      success: false,
      passed: false,
      rounds: 0,
      characters: { charReports: [], avgCoreCompleteness: 0, avgMinorCompleteness: 0, avgCoreDepth: 0 },
      worldbook: { entryReports: [], avgCompleteness: 0, p0Count: 0, p1Count: 0, p2Count: 0 },
      style: null,
      report: '评估失败:找不到黄金标准文件 mirror_golden_standard.json',
    }
  }

  // === 角色评估 ===
  const charReports: CharacterReport[] = []
  const coreReports: CharacterReport[] = []
  const minorReports: CharacterReport[] = []

  for (const goldenChar of golden.characters) {
    const distilled = distilledCharacters.find((c) => c && c.name === goldenChar.name)
    const report = evaluateCharacter(distilled, goldenChar)
    charReports.push(report)
    if (CORE_CHARACTERS.includes(goldenChar.name)) coreReports.push(report)
    if (MINOR_CHARACTERS.includes(goldenChar.name)) minorReports.push(report)
  }

  const avgCoreCompleteness = coreReports.length > 0
    ? coreReports.reduce((s, r) => s + r.fieldCompleteness, 0) / coreReports.length : 0
  const avgMinorCompleteness = minorReports.length > 0
    ? minorReports.reduce((s, r) => s + r.fieldCompleteness, 0) / minorReports.length : 0
  const avgCoreDepth = coreReports.length > 0
    ? coreReports.reduce((s, r) => s + r.depthAchievement, 0) / coreReports.length : 0

  // === 世界书评估 ===
  const wbReports: WorldbookReport[] = []
  let p0Count = 0, p1Count = 0, p2Count = 0

  for (const goldenWb of golden.worldbook) {
    const distilled = distilledWorldbook.find((w) => w && (w.title === goldenWb.title || w.title?.includes(goldenWb.title) || goldenWb.title.includes(w.title || '')))
    const report = evaluateWorldbookEntry(distilled, goldenWb)
    wbReports.push(report)
    if (report.priority === 'p0') p0Count++
    else if (report.priority === 'p1') p1Count++
    else if (report.priority === 'p2') p2Count++
  }

  // 统计蒸馏结果中各层级数量(含黄金标准未覆盖的条目)
  for (const w of distilledWorldbook) {
    if (w?.priority === 'p0' && !wbReports.some(r => r.title === w.title)) p0Count++
    else if (w?.priority === 'p1' && !wbReports.some(r => r.title === w.title)) p1Count++
    else if (w?.priority === 'p2' && !wbReports.some(r => r.title === w.title)) p2Count++
  }

  const avgWbCompleteness = wbReports.length > 0
    ? wbReports.reduce((s, r) => s + r.fieldCompleteness, 0) / wbReports.length : 0

  // === 风格评估 ===
  const styleReport = distilledStyle ? evaluateStyle(distilledStyle) : null

  // === 达标判断 ===
  const corePassed = avgCoreCompleteness >= THRESHOLD_CORE_COMPLETENESS && avgCoreDepth >= THRESHOLD_CORE_DEPTH
  const minorPassed = avgMinorCompleteness >= THRESHOLD_MINOR_COMPLETENESS
  const wbPassed = avgWbCompleteness >= THRESHOLD_WORLDBOOK_COMPLETENESS
  const stylePassed = styleReport ? styleReport.fieldCompleteness >= THRESHOLD_STYLE_COMPLETENESS : false
  const passed = corePassed && minorPassed && wbPassed && stylePassed

  const charEval = { charReports, avgCoreCompleteness, avgMinorCompleteness, avgCoreDepth }
  const wbEval = { entryReports: wbReports, avgCompleteness: avgWbCompleteness, p0Count, p1Count, p2Count }

  const report = generateReport(charEval, wbEval, styleReport, passed)

  logger.info('EvaluateService', `评估完成: passed=${passed} core=${(avgCoreCompleteness * 100).toFixed(1)}% depth=${(avgCoreDepth * 100).toFixed(1)}% minor=${(avgMinorCompleteness * 100).toFixed(1)}% wb=${(avgWbCompleteness * 100).toFixed(1)}% style=${styleReport ? (styleReport.fieldCompleteness * 100).toFixed(1) : 'N/A'}%`)

  return {
    success: true,
    passed,
    rounds: 1,
    characters: charEval,
    worldbook: wbEval,
    style: styleReport,
    report,
  }
}
