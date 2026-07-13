// electron-main/services/transform/styleTransform.ts
//
// Task 4: 风格卡 / 预设方案的 DB 行 <-> 业务对象 转换函数
// 从 main.ts 提取,保持实现完全不变。

import type { StyleCard, PresetCard } from '../../types'
import { logger } from '../Logger'

// 预设方案数据库行类型
export interface PresetRow {
  id: string
  project_id: string
  name: string
  description: string
  control_items_json: string
  source: string
  created_at: number
  updated_at: number
  is_deleted: number
  deleted_at: string | null
}

// 将风格卡对象转换为数据库行格式
// config 字段以 JSON 存储 sampleText 和 parameters
function styleCardToRow(card: any): any {
  const now = Date.now()
  return {
    id: card.id,
    project_id: card.projectId || '',
    name: card.name,
    description: card.description || '',
    config: JSON.stringify({
      sampleText: card.sampleText || '',
      parameters: card.parameters || {},
    }),
    // deep-style-engine: 风格指纹(序列化为 JSON 字符串,空值存 NULL)
    style_fingerprint_json: card.styleFingerprint ? JSON.stringify(card.styleFingerprint) : null,
    // 三层风格指纹升级: 结构性子风格(序列化为 JSON 字符串,空值存 NULL;参考 appearanceJson 处理模式)
    structural_style_json: (() => {
      if (!card.structuralStyle) return null
      try {
        return JSON.stringify(JSON.parse(JSON.stringify(card.structuralStyle)))
      } catch {
        try { return JSON.stringify(card.structuralStyle) } catch { return null }
      }
    })(),
    // 三层风格指纹升级: 作者思想指纹(序列化为 JSON 字符串,空值存 NULL;参考 appearanceJson 处理模式)
    author_fingerprint_json: (() => {
      if (!card.authorFingerprint) return null
      try {
        return JSON.stringify(JSON.parse(JSON.stringify(card.authorFingerprint)))
      } catch {
        try { return JSON.stringify(card.authorFingerprint) } catch { return null }
      }
    })(),
    // 四层风格指纹升级: 叙事约束指纹(序列化为 JSON 字符串,空值存 NULL;参考 author_fingerprint_json 处理模式)
    narrative_constraint_json: (() => {
      if (!card.narrativeConstraint) return null
      try {
        return JSON.stringify(JSON.parse(JSON.stringify(card.narrativeConstraint)))
      } catch {
        try { return JSON.stringify(card.narrativeConstraint) } catch { return null }
      }
    })(),
    created_at: card.createdAt || now,
    updated_at: now,
  }
}

// 将数据库行转换为风格卡对象
function styleRowToCard(row: any): StyleCard {
  let config: any = { sampleText: '', parameters: {} }
  if (row.config) {
    try {
      config = JSON.parse(row.config)
    } catch {
      // 配置解析失败时使用默认空值
    }
  }
  // deep-style-engine: 风格指纹(从 JSON 列解析,失败返回 undefined)
  let styleFingerprint: any = undefined
  if (row.style_fingerprint_json) {
    try {
      const fp = JSON.parse(row.style_fingerprint_json)
      // 深度创作资产提取器: 风格扩展字段(缺失时填充默认值)
      styleFingerprint = {
        ...fp,
        sentenceRhythm: fp.sentenceRhythm ?? '',
        endingRule: fp.endingRule ?? '',
        dialogueStyle: fp.dialogueStyle ?? '',
        blankRule: fp.blankRule ?? '',
        philosophyExposure: fp.philosophyExposure ?? '',
        narrativeTemperature: fp.narrativeTemperature ?? 5,
        technicalMode: fp.technicalMode ?? false,
        additionalConstraints: fp.additionalConstraints ?? [],
        emotionalResonance: fp.emotionalResonance ?? '',
      }
    } catch {
      // 指纹解析失败时返回 undefined
    }
  }
  // 三层风格指纹升级: 结构性子风格(从 JSON 列解析,空值/失败返回 undefined;参考 appearanceJson 处理模式)
  let structuralStyle: any = undefined
  if (row.structural_style_json) {
    try {
      structuralStyle = JSON.parse(row.structural_style_json)
    } catch (err) {
      logger.warn('ipc', `styleRowToCard: structural_style_json 解析失败: ${(err as Error).message}`)
    }
  }
  // 三层风格指纹升级: 作者思想指纹(从 JSON 列解析,空值/失败返回 undefined;参考 appearanceJson 处理模式)
  let authorFingerprint: any = undefined
  if (row.author_fingerprint_json) {
    try {
      authorFingerprint = JSON.parse(row.author_fingerprint_json)
    } catch (err) {
      logger.warn('ipc', `styleRowToCard: author_fingerprint_json 解析失败: ${(err as Error).message}`)
    }
  }
  // 四层风格指纹升级: 叙事约束指纹(从 JSON 列解析,空值/失败返回 undefined;参考 authorFingerprint 处理模式)
  let narrativeConstraint: any = undefined
  if (row.narrative_constraint_json) {
    try {
      narrativeConstraint = JSON.parse(row.narrative_constraint_json)
    } catch (err) {
      logger.warn('ipc', `styleRowToCard: narrative_constraint_json 解析失败: ${(err as Error).message}`)
    }
  }
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    description: row.description || '',
    sampleText: config.sampleText || '',
    parameters: config.parameters || {},
    styleFingerprint,
    structuralStyle,
    authorFingerprint,
    narrativeConstraint,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// 将预设数据库行转换为 PresetCard 对象
function presetRowToCard(row: PresetRow): PresetCard {
  let controlItems: Record<string, unknown> = {}
  if (row.control_items_json) {
    try {
      controlItems = JSON.parse(row.control_items_json)
    } catch {
      // 解析失败时使用空对象
    }
  }
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    description: row.description || '',
    controlItems,
    source: (row.source as 'manual' | 'distill') || 'distill',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export { styleCardToRow, styleRowToCard, presetRowToCard }
