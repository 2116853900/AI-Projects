// ============================================================
// 角色卡对象 <-> 数据库行 转换纯函数
// ============================================================
// 本模块从 main.ts 提取,仅包含无副作用的纯函数,便于单元测试。
// 不依赖 electron / better-sqlite3 / 任何服务,可在 Node 测试环境直接 import。
// 实现逻辑与原 main.ts 完全一致,未做任何行为变更。
// ============================================================

import type { CharacterCard, CharacterRow } from '../../types'
import { safeParseArray } from './utils'

// 将角色卡对象(camelCase)转换为数据库行格式(snake_case + JSON 字段)
export function characterCardToRow(card: CharacterCard): CharacterRow {
  const now = Date.now()
  return {
    id: card.id,
    project_id: card.projectId,
    name: card.name,
    avatar_text: card.avatarText || '',
    role: card.role,
    keywords: JSON.stringify(card.keywords || []),
    tags: JSON.stringify(card.tags || []),
    source_text: card.sourceText || null,
    // deep-style-engine: 深度角色塑造字段(序列化为 JSON 字符串)
    secrets_json: Array.isArray(card.secrets) ? JSON.stringify(card.secrets) : null,
    scene_slices_json: Array.isArray(card.sceneSlices) ? JSON.stringify(card.sceneSlices) : null,
    ambiguities_json: Array.isArray(card.ambiguities) ? JSON.stringify(card.ambiguities) : null,
    // 深度创作资产提取器: 角色深度字段(纯文本 + 结构化外貌 JSON,Vue reactive proxy 需深拷贝后再序列化)
    alias: card.alias || '',
    core_persona: card.corePersona || '',
    hidden_persona: card.hiddenPersona || '',
    real_persona: card.realPersona || '',
    thought_fragment: card.thoughtFragment || '',
    reaction_pattern: card.reactionPattern || '',
    appearance_json: (() => {
      if (!card.appearanceJson) return null
      try {
        return JSON.stringify(JSON.parse(JSON.stringify(card.appearanceJson)))
      } catch (err) {
        try { return JSON.stringify(card.appearanceJson) } catch { return null }
      }
    })(),
    created_at: card.createdAt || now,
    updated_at: now,
  }
}

// 将数据库行转换为角色卡对象(含 fieldGroups 和 relations)
// 注:任务 P1-16 中所述 normalizeChar(数据库行 → 角色卡对象,反序列化)即指此函数。
export function characterRowToCard(row: CharacterRow): CharacterCard {
  const card: CharacterCard = {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    avatarText: row.avatar_text || '',
    role: row.role,
    keywords: safeParseArray(row.keywords),
    tags: safeParseArray(row.tags),
    fieldGroups: [],
    relations: [],
    sourceText: row.source_text || undefined,
    // deep-style-engine: 深度角色塑造字段(从 JSON 列解析,失败返回空数组)
    secrets: safeParseArray(row.secrets_json),
    sceneSlices: safeParseArray(row.scene_slices_json),
    ambiguities: safeParseArray(row.ambiguities_json),
    // 深度创作资产提取器: 角色深度字段(纯文本 + 结构化外貌 JSON,appearance_json 为 NULL 时返回 undefined)
    alias: row.alias || '',
    corePersona: row.core_persona || '',
    hiddenPersona: row.hidden_persona || '',
    realPersona: row.real_persona || '',
    thoughtFragment: row.thought_fragment || '',
    reactionPattern: row.reaction_pattern || '',
    appearanceJson: (() => {
      if (!row.appearance_json) return undefined
      try {
        return JSON.parse(row.appearance_json)
      } catch (err) {
        console.warn('charTransform: appearance_json parse failed', err)
        return undefined
      }
    })(),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
  return card
}
