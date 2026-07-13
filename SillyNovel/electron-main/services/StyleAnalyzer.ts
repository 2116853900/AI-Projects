// electron-main/services/StyleAnalyzer.ts
//
// 风格分析器(deep-style-engine Task 2 / 深度创作资产提取器 Task 10 / 四层风格指纹升级)
//
// 设计目的:
// - 调用 LLM 以文学分析师身份分析文本的写作风格,输出四层完整风格指纹
// - 第一层 authorFingerprint(作者思想指纹,4 字段中文键,可选): 核心母题/叙事立场/留白哲学等思想性特征
// - 第二层 structuralStyle(结构性子风格,8 字段中文键,可选): 段落模式/视角切换/信息密度等结构特征
// - 第三层 styleFingerprint(技术性风格指纹,9 字段英文键):
//   sentenceRhythm(句式节奏)、endingRule(结尾规则)、dialogueStyle(对白风格)、
//   blankRule(留白规则)、philosophyExposure(哲学暴露规则)、
//   narrativeTemperature(叙事温度)、technicalMode(技术模式)、additionalConstraints(附加约束)、
//   emotionalResonance(情感共鸣)
// - 第四层 narrativeConstraint(叙事约束指纹,5 字段中文键,可选): 描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制
// - 使用 deep-style-extract Prompt 模板(含 few-shot 示例),要求 LLM 输出四层 JSON
// - 低温度(0.3)保证分析结果的稳定性与一致性
// - 仅返回结构化 JSON,失败时抛出带中文提示的错误

import { logger } from './Logger'
import { getLLMService } from './LLMService'
import { extractJson } from './jsonUtils'
// 深度创作资产提取器 Task 10: 引入 deep-style-extract Prompt 模板
import { DEEP_STYLE_EXTRACT_PROMPT } from '../prompts/deep-style-extract'
import type { ApiConfig, StyleFingerprint, StructuralStyle, AuthorFingerprint, NarrativeConstraint, ChatMessage } from '../types'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'

// 日志模块名
const MODULE_NAME = 'styleAnalyzer'

// StyleFingerprint 中的 6 个字符串字段(原 deep-style-engine 字段 + emotionalResonance)
// 使用 as const 收窄为字面量联合类型, 确保 fingerprint[field] 类型推断为 string
const STRING_FIELDS = [
  'sentenceRhythm',
  'endingRule',
  'dialogueStyle',
  'blankRule',
  'philosophyExposure',
  'emotionalResonance',
] as const

// 深度扩展字段(深度创作资产提取器 Task 10)的默认值: 缺失时填充
const DEFAULT_NARRATIVE_TEMPERATURE = 5        // 叙事温度默认 5(中性)
const DEFAULT_TECHNICAL_MODE = false           // 技术模式默认 false
const DEFAULT_ADDITIONAL_CONSTRAINTS: string[] = [] // 附加约束默认空数组

// 四层风格指纹分析结果
export interface StyleAnalysisResult {
  // 第三层: 技术性风格指纹(必填,缺失字段填充默认值)
  styleFingerprint: StyleFingerprint
  // 第二层: 结构性子风格(可选,LLM 未返回时为 undefined,不报错)
  structuralStyle?: StructuralStyle
  // 第一层: 作者思想指纹(可选,LLM 未返回时为 undefined,不报错)
  authorFingerprint?: AuthorFingerprint
  // 第四层: 叙事约束指纹(可选,LLM 未返回时为 undefined,不报错)
  narrativeConstraint?: NarrativeConstraint
}

/**
 * 分析文本的写作风格,返回四层完整风格指纹
 *
 * - 第一层 authorFingerprint: 4 字段作者思想指纹(可选,LLM 未返回时为 undefined)
 * - 第二层 structuralStyle: 8 字段结构性子风格(可选,LLM 未返回时为 undefined)
 * - 第三层 styleFingerprint: 9 字段技术性风格指纹(必填)
 * - 第四层 narrativeConstraint: 5 字段叙事约束指纹(可选,LLM 未返回时为 undefined)
 *
 * 向后兼容: 若 LLM 仅返回旧格式(直接对象,无 styleFingerprint 包裹),则仅填充 styleFingerprint,
 * structuralStyle、authorFingerprint 和 narrativeConstraint 保持 undefined,不报错。
 *
 * @param text      待分析的文本
 * @param apiConfig LLM API 配置
 * @returns StyleAnalysisResult(四层风格指纹)
 * @throws Error 当 AI 返回结果无法解析为 JSON 时抛出
 */
export async function analyzeStyle(text: string, apiConfig: ApiConfig): Promise<StyleAnalysisResult> {
  logger.info(MODULE_NAME, `analyzeStyle start, textLength=${text?.length || 0}`)

  const messages: ChatMessage[] = [
    // 深度创作资产提取器 Task 10: 使用 deep-style-extract Prompt 模板(含 few-shot 示例)
    { role: 'system', content: DEEP_STYLE_EXTRACT_PROMPT },
    { role: 'user', content: text },
  ]

  // 低温度(0.3)保证分析结果的稳定性与一致性;分析场景 humanityLevel 传 0(不需要人性化扰动)
  const analysisConfig = { ...apiConfig, temperature: 0.3 }
  // Task 9a: 根据输入文本长度与模型提供者计算动态超时,避免长文本分析超时
  analysisConfig.timeout = computeDynamicTimeout(text.length, analysisConfig.modelProvider === 'local', analysisConfig.maxTokens)
  const rawText = await getLLMService().callLLM(messages, analysisConfig, undefined, undefined, 0)
  logger.info(MODULE_NAME, `analyzeStyle LLM returned ${rawText?.length || 0} chars`)

  // 解析 JSON(使用 extractJson 容错处理 markdown 代码块/前后散文/对象边界)
  const parsed = extractJson(rawText || '')
  if (!parsed || typeof parsed !== 'object') {
    logger.error(MODULE_NAME, 'analyzeStyle parsed result is null or not an object')
    throw new Error('AI 返回的风格分析结果无法解析')
  }

  // 三层风格指纹升级: 兼容两种 LLM 返回格式
  // - 新格式(三层): { styleFingerprint: {...}, structuralStyle: {...}, authorFingerprint: {...} }
  // - 旧格式(单层): { narrativeTemperature: ..., sentenceRhythm: ..., ... }(直接对象)
  // 旧格式兼容: 若 parsed 含 styleFingerprint 字段则视为新格式,否则视为旧格式(直接对象即 styleFingerprint)
  const hasNewFormat = parsed.styleFingerprint && typeof parsed.styleFingerprint === 'object'
  const fpSource = hasNewFormat ? parsed.styleFingerprint : parsed
  logger.info(MODULE_NAME, `analyzeStyle format: ${hasNewFormat ? 'three-layer' : 'legacy-single-layer'}`)

  // 校验 6 个字符串字段,缺失字段填充为空字符串
  const fingerprint: StyleFingerprint = {
    sentenceRhythm: '',
    endingRule: '',
    dialogueStyle: '',
    blankRule: '',
    philosophyExposure: '',
    emotionalResonance: '',
    // 深度扩展字段(深度创作资产提取器 Task 10): 缺失时填充默认值
    narrativeTemperature: DEFAULT_NARRATIVE_TEMPERATURE,
    technicalMode: DEFAULT_TECHNICAL_MODE,
    additionalConstraints: [...DEFAULT_ADDITIONAL_CONSTRAINTS],
  }
  for (const field of STRING_FIELDS) {
    const value = fpSource[field]
    if (typeof value === 'string') {
      fingerprint[field] = value
    }
  }

  // 解析 narrativeTemperature(number): 容错处理字符串数字, 非数字时保留默认值 5
  const tempRaw = fpSource.narrativeTemperature
  if (typeof tempRaw === 'number' && Number.isFinite(tempRaw)) {
    fingerprint.narrativeTemperature = tempRaw
  } else if (typeof tempRaw === 'string' && tempRaw.trim() !== '') {
    // 容错: LLM 偶尔以字符串形式返回数字
    const parsedNum = Number(tempRaw)
    if (Number.isFinite(parsedNum)) {
      fingerprint.narrativeTemperature = parsedNum
    }
  }

  // 解析 technicalMode(boolean): 容错处理字符串 "true"/"false", 非布尔时保留默认值 false
  const techRaw = fpSource.technicalMode
  if (typeof techRaw === 'boolean') {
    fingerprint.technicalMode = techRaw
  } else if (techRaw === 'true' || techRaw === 'false') {
    // 容错: LLM 偶尔以字符串形式返回布尔值
    fingerprint.technicalMode = techRaw === 'true'
  }

  // 解析 additionalConstraints(string[]): 仅接受字符串数组, 空数组或非数组时保留默认值 []
  const constraintsRaw = fpSource.additionalConstraints
  if (Array.isArray(constraintsRaw)) {
    const validStrings = constraintsRaw.filter((item): item is string => typeof item === 'string')
    if (validStrings.length > 0) {
      fingerprint.additionalConstraints = validStrings
    }
  }

  // 三层风格指纹升级: 解析 structuralStyle(第二层,可选)
  // LLM 未返回该层时保持 undefined,不报错
  let structuralStyle: StructuralStyle | undefined
  if (hasNewFormat && parsed.structuralStyle && typeof parsed.structuralStyle === 'object') {
    try {
      // 浅拷贝以脱离 LLM 返回对象引用, 避免后续意外修改
      structuralStyle = JSON.parse(JSON.stringify(parsed.structuralStyle)) as StructuralStyle
      logger.info(MODULE_NAME, 'analyzeStyle extracted structuralStyle')
    } catch (err) {
      // JSON 序列化失败(理论上不会发生,因为 parsed 已经是对象)
      logger.warn(MODULE_NAME, `analyzeStyle structuralStyle 序列化失败: ${(err as Error).message}`)
    }
  }

  // 三层风格指纹升级: 解析 authorFingerprint(第一层,可选)
  // LLM 未返回该层时保持 undefined,不报错
  let authorFingerprint: AuthorFingerprint | undefined
  if (hasNewFormat && parsed.authorFingerprint && typeof parsed.authorFingerprint === 'object') {
    try {
      authorFingerprint = JSON.parse(JSON.stringify(parsed.authorFingerprint)) as AuthorFingerprint
      logger.info(MODULE_NAME, 'analyzeStyle extracted authorFingerprint')
    } catch (err) {
      logger.warn(MODULE_NAME, `analyzeStyle authorFingerprint 序列化失败: ${(err as Error).message}`)
    }
  }

  // 四层风格指纹升级: 解析 narrativeConstraint(第四层,可选)
  // LLM 未返回该层时保持 undefined,不报错
  // 对每个字段: 空字符串/"无"/"没有"/null/undefined 替换为"不适用"
  let narrativeConstraint: NarrativeConstraint | undefined
  if (hasNewFormat && parsed.narrativeConstraint && typeof parsed.narrativeConstraint === 'object') {
    try {
      const raw = JSON.parse(JSON.stringify(parsed.narrativeConstraint)) as Record<string, unknown>
      const sanitized: NarrativeConstraint = {}
      const ncFields = ['描写精度边界', '情感呈现禁区', '信息释放节制', '对话沉默规则', '高潮收束克制'] as const
      for (const field of ncFields) {
        const v = raw[field]
        sanitized[field] = typeof v === 'string' && v.trim() !== '' && v !== '无' && v !== '没有' ? v : '不适用'
      }
      narrativeConstraint = sanitized
      logger.info(MODULE_NAME, 'analyzeStyle extracted narrativeConstraint')
    } catch (err) {
      logger.warn(MODULE_NAME, `analyzeStyle narrativeConstraint 序列化失败: ${(err as Error).message}`)
    }
  }

  logger.info(MODULE_NAME, 'analyzeStyle done')
  return {
    styleFingerprint: fingerprint,
    structuralStyle,
    authorFingerprint,
    narrativeConstraint,
  }
}
