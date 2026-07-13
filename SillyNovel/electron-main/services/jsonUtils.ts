/**
 * JSON 解析容错工具(S-04)。
 *
 * LLM 经常把 JSON 包裹在 markdown 代码块(```json ... ```)中,或在前后
 * 夹杂说明性文字。本工具提供 extractJson,按从严格到宽松的顺序尝试解析。
 */

import { logger } from './Logger'

/**
 * 括号配对计数(贪心匹配首个 `{` 到匹配的 `}`),正确处理字符串/转义。
 * 返回匹配的子串;未找到匹配的 `}` 返回 null。
 */
function extractJsonObject(text: string): string | null {
  const start = text.indexOf('{')
  if (start === -1) return null
  let depth = 0
  let inString = false
  let escape = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (escape) { escape = false; continue }
    if (ch === '\\') { escape = true; continue }
    if (ch === '"') { inString = !inString; continue }
    if (inString) continue
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return null // 未找到匹配的 }
}

/**
 * 从可能被 markdown 代码块包裹或前后夹杂散文的文本中提取并解析 JSON。
 * 解析顺序:
 *   1. 直接 JSON.parse
 *   2. 剥离 ```json ... ``` / ``` ... ``` 代码块标记后重试
 *   3. 括号配对计数提取首个完整 JSON 对象重试
 *   4. 取首个 `[` 到末个 `]` 的子串重试(数组)
 *
 * 全部失败返回 null。
 */
export function extractJson(text: string): any | null {
  if (!text || typeof text !== 'string') return null

  const trimmed = text.trim()

  // 尝试 1:直接解析
  try {
    return JSON.parse(trimmed)
  } catch {
    logger.debug('jsonUtils', 'extractJson step 1 failed')
  }

  // 尝试 2:剥离 markdown 代码块标记(```json ... ``` 或 ``` ... ```)
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/)
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim())
    } catch {
      logger.debug('jsonUtils', 'extractJson step 2 failed')
    }
  }

  // 兜底:剥离所有 ``` 标记后重试
  const stripped = trimmed.replace(/```(?:json)?\s*/g, '').replace(/```\s*/g, '').trim()
  if (stripped !== trimmed) {
    try {
      return JSON.parse(stripped)
    } catch {
      logger.debug('jsonUtils', 'extractJson step 3 failed')
    }
  }

  // 尝试 3:对象边界(括号配对计数,贪心匹配首个 `{` 到匹配的 `}`)
  const jsonObj = extractJsonObject(stripped)
  if (jsonObj !== null) {
    try {
      return JSON.parse(jsonObj)
    } catch {
      logger.debug('jsonUtils', 'extractJson step 4 failed')
    }
  }

  // 尝试 4:数组边界(首个 `[` 到末个 `]`)
  const arrStart = stripped.indexOf('[')
  const arrEnd = stripped.lastIndexOf(']')
  if (arrStart !== -1 && arrEnd !== -1 && arrEnd > arrStart) {
    try {
      return JSON.parse(stripped.slice(arrStart, arrEnd + 1))
    } catch {
      logger.debug('jsonUtils', 'extractJson step 5 failed')
    }
  }

  logger.warn('jsonUtils', `extractJson all steps failed, raw head: ${trimmed.slice(0, 200)}`)
  return null
}
