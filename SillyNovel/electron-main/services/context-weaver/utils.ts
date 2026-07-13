// electron-main/services/context-weaver/utils.ts
// ContextWeaver 工具函数与常量(从 ContextWeaver.ts 拆分,O-16)

import { encode } from 'gpt-tokenizer'
import type {
  CharacterCard, CharacterFieldGroup, WorldbookEntry,
  StructuralStyle, AuthorFingerprint, NarrativeConstraint, StyleRole
} from '../../types'

// 日志模块名
export const MODULE_NAME = 'weaver'
// Token 上限(deepseek-v4-flash 默认)
export const MAX_TOKENS = 32000
// 全局系统指令(固定 system prompt)
export const GLOBAL_DIRECTIVE = '你是一位专业的小说创作助手,请根据用户指令和上下文进行创作。保持叙事连贯性,尊重角色设定,输出高质量的小说内容。'

// L1 去 AI 指令(按强度分级)
// C19: 新增 'off' 档位,空字符串表示不注入 L1 去 AI 指令
export const L1_DIRECTIVES: Record<'off' | 'light' | 'medium' | 'heavy', string> = {
  off: '',
  light: '请以自然的人类写作风格输出,避免过度工整的句式和堆砌的形容词。',
  medium: '请以自然的人类写作风格输出。要求:1) 避免使用\'然而\'、\'总之\'、\'不仅如此\'等连接词开头;2) 句式长短交替;3) 不使用万能开头如\'在这个寂静的夜晚\'。',
  heavy: '请以高度个性化的人类写作风格输出。要求:1) 禁止使用任何模板化连接词;2) 句式必须打散重组;3) 删除所有万能开头和结尾;4) 加入口语化表达和不规则停顿。',
}

/**
 * 查找角色指定字段组
 * @param character 角色卡
 * @param fieldKey 字段键名(如 coreSetting / dialogueExample / narrativeStyle)
 */
export function findField(character: CharacterCard, fieldKey: string): CharacterFieldGroup | undefined {
  // 防御性检查:fieldGroups 可能为 undefined
  if (!character || !Array.isArray(character.fieldGroups)) return undefined
  return character.fieldGroups.find(fg => fg?.fieldKey === fieldKey)
}

/**
 * 排序世界书条目:按优先级 P0→P1→P2,同优先级按 title 字母序升序
 */
export function sortWorldbook(entries: WorldbookEntry[]): WorldbookEntry[] {
  const priorityOrder: Record<string, number> = { p0: 0, p1: 1, p2: 2 }
  return [...entries].sort((a, b) => {
    // 防御 priority 非法/缺失值,避免 NaN 破坏排序稳定性
    const pa = priorityOrder[a?.priority as string] ?? 99
    const pb = priorityOrder[b?.priority as string] ?? 99
    if (pa - pb !== 0) return pa - pb
    // 缓存稳定性修复:同优先级按 title 字母序升序(取代 updatedAt 降序)
    // updatedAt 每次保存都会变化,破坏前缀缓存;title 是稳定标识
    return (a.title || '').localeCompare(b.title || '')
  })
}

/**
 * 排序角色卡:按 character.id 字母序升序
 * 缓存稳定性修复:固定排序顺序,使相同角色集产生相同的 system 消息字节
 */
export function sortCharacters(characters: CharacterCard[]): CharacterCard[] {
  return [...characters].sort((a, b) => (a.id || '').localeCompare(b.id || ''))
}

/**
 * 估算文本 token 数(优先使用 gpt-tokenizer,失败则按字符数粗估)
 */
export function estimateTokens(text: string): number {
  try {
    return encode(text).length
  } catch (err) {
    // 回退:中文约 1 token ≈ 4 字符,英文约 1 token ≈ 4 字符
    return Math.ceil(text.length / 4)
  }
}

/**
 * 转义正则特殊字符,用于构造安全的关键词匹配正则
 */
export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 判断世界书条目是否被触发
 * 规则:
 *   1) P1 sceneTag 自动触发:sceneTag 非空,且 scene.location 或编辑器文本(userInput+history)包含 sceneTag 即触发
 *   2) keywords 任一关键词出现在(userInput + history)文本中即触发
 *      英文关键词(仅含 ASCII 字母数字/空格)走 toLowerCase + \b 词边界匹配,避免 "cat" 误匹配 "category";
 *      中文关键词保持 includes 匹配
 * @param entry 世界书条目
 * @param context 触发上下文 { userInput, history, sceneLocation? }
 */
export function isTriggered(
  entry: WorldbookEntry,
  context: { userInput: string; history: string[]; sceneLocation?: string }
): boolean {
  // P1 场景标签自动触发:sceneTag 非空,且 scene.location 或编辑器文本包含 sceneTag
  if (entry && entry.sceneTag && entry.sceneTag.trim()) {
    const sceneTag = entry.sceneTag.trim()
    const sceneLocation = (context?.sceneLocation || '').trim()
    const fullTextRaw = (context?.userInput || '') + '\n' + (Array.isArray(context?.history) ? context.history.join('\n') : '')
    // sceneLocation 优先匹配:sceneTag 出现在场景地点即触发
    if (sceneLocation && sceneLocation.includes(sceneTag)) return true
    // fullTextRaw 中出现 2 次以上才触发,避免 mere 提及场景词误触发 P1
    const occurrences = fullTextRaw.split(sceneTag).length - 1
    if (occurrences >= 2) return true
  }
  // 防御性检查:entry 或 keywords 为空时返回 false
  if (!entry || !Array.isArray(entry.keywords) || entry.keywords.length === 0) return false
  const userInput = typeof context?.userInput === 'string' ? context.userInput : ''
  const history = Array.isArray(context?.history) ? context.history : []
  const fullText = (userInput + '\n' + history.join('\n')).toLowerCase()
  return entry.keywords.some(kw => {
    if (typeof kw !== 'string') return false
    const lowerKw = kw.toLowerCase()
    // 英文关键词:词边界匹配,避免 "cat" 误匹配 "category"
    if (/^[a-zA-Z0-9\s]+$/.test(kw)) {
      const regex = new RegExp(`\\b${escapeRegExp(lowerKw)}\\b`, 'i')
      return regex.test(fullText)
    }
    // 中文关键词:includes 匹配
    return fullText.includes(lowerKw)
  })
}

/**
 * 根据关键词(ID 或名称)查找角色卡
 * 查找顺序:ID 精确 → 名称精确
 */
export function findCharacterByKey(characters: CharacterCard[], key: string): CharacterCard | undefined {
  // 1. 按 ID 精确匹配
  let char = characters.find(c => c.id === key)
  if (char) return char
  // 2. 按名称精确匹配(不再用 includes 模糊匹配)
  char = characters.find(c => c.name === key)
  if (char) return char
  return undefined
}

/**
 * 获取作者思想指纹(兼容两种形式)
 * 优先解析 JSON 字符串形式(authorFingerprintJson,DB 行),回退对象形式(authorFingerprint,前端构造)
 */
export function getAuthorFingerprint(style: StyleRole | undefined): AuthorFingerprint | null {
  if (!style) return null
  if (style.authorFingerprintJson) {
    try {
      const parsed = JSON.parse(style.authorFingerprintJson)
      if (parsed && typeof parsed === 'object') return parsed as AuthorFingerprint
    } catch { /* fall through */ }
  }
  const obj = style.authorFingerprint
  if (obj && typeof obj === 'object') return obj
  return null
}

/**
 * 获取结构性子风格(兼容两种形式)
 * 优先解析 JSON 字符串形式(structuralStyleJson,DB 行),回退对象形式(structuralStyle,前端构造)
 */
export function getStructuralStyle(style: StyleRole | undefined): StructuralStyle | null {
  if (!style) return null
  if (style.structuralStyleJson) {
    try {
      const parsed = JSON.parse(style.structuralStyleJson)
      if (parsed && typeof parsed === 'object') return parsed as StructuralStyle
    } catch { /* fall through */ }
  }
  const obj = style.structuralStyle
  if (obj && typeof obj === 'object') return obj
  return null
}

/**
 * 获取叙事约束指纹(兼容两种形式)
 * 优先解析 JSON 字符串形式(narrativeConstraintJson,DB 行),回退对象形式(narrativeConstraint,前端构造)
 */
export function getNarrativeConstraint(style: StyleRole | undefined): NarrativeConstraint | null {
  if (!style) return null
  if (style.narrativeConstraintJson) {
    try {
      const parsed = JSON.parse(style.narrativeConstraintJson)
      if (parsed && typeof parsed === 'object') return parsed as NarrativeConstraint
    } catch { /* fall through */ }
  }
  const obj = style.narrativeConstraint
  if (obj && typeof obj === 'object') return obj
  return null
}

/**
 * 通用字段段落构建器(O-13 提取)
 * 将嵌套对象按"段落-子字段"结构格式化为 system 消息段落
 * @param obj 顶层对象(如 authorFingerprint / structuralStyle)
 * @param header 段落标题(如【作者思想指纹】)
 * @param sections 段落配置数组,每项描述一个子段落(key 取子对象,label 为行首标签,fields 为子字段)
 * @returns 格式化文本,若所有段落均为空则返回空字符串
 */
export type FieldFormatter = (value: any) => string | null

export interface FieldDef {
  key: string
  label: string
  format?: FieldFormatter
}

export interface SectionDef {
  key: string
  label: string
  fields: FieldDef[]
}

export function buildFieldSection<T extends Record<string, any>>(
  obj: T | null | undefined,
  header: string,
  sections: SectionDef[],
): string {
  if (typeof obj !== 'object' || obj === null) return ''
  const lines: string[] = []
  for (const section of sections) {
    const sub = obj[section.key]
    if (typeof sub !== 'object' || sub === null) continue
    const subs: string[] = []
    for (const field of section.fields) {
      const value = sub[field.key]
      let formatted: string | null
      if (field.format) {
        formatted = field.format(value)
      } else if (typeof value === 'string' && value.trim()) {
        formatted = `${field.label} ${value.trim()}`
      } else {
        formatted = null
      }
      if (formatted) subs.push(formatted)
    }
    if (subs.length > 0) lines.push(`- ${section.label}：${subs.join('；')}`)
  }
  if (lines.length === 0) return ''
  return `${header}\n${lines.join('\n')}`
}
