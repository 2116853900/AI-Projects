import { describe, it, expect } from 'vitest'
import { characterRowToCard } from '../../electron-main/services/transform/characterTransform'
import type { CharacterRow } from '../../electron-main/types'

// ============================================================
// characterRowToCard(即任务 P1-16 所述 normalizeChar):
//   数据库行(snake_case + JSON 字段) → 角色卡对象(camelCase,反序列化)
// 覆盖:正常完整数据 / 旧数据兼容(缺列) / null 值 / appearance_json 反序列化 / JSON 容错
// ============================================================

describe('characterRowToCard (normalizeChar: 数据库行 → 角色卡对象反序列化)', () => {
  it('正常完整数据:反序列化所有列', () => {
    const row = {
      id: 'char-1',
      project_id: 'proj-1',
      name: '白冰',
      avatar_text: '头像',
      role: 'protagonist',
      keywords: JSON.stringify(['冷峻', '果决']),
      tags: JSON.stringify(['main']),
      source_text: '原文',
      secrets_json: JSON.stringify([{ id: 's1' }]),
      scene_slices_json: JSON.stringify([{ id: 'sl1' }]),
      ambiguities_json: JSON.stringify(['amb']),
      alias: '冰哥',
      core_persona: '冷峻',
      hidden_persona: '隐藏',
      real_persona: '真实',
      thought_fragment: '碎片',
      reaction_pattern: '反应',
      appearance_json: JSON.stringify({ hair: 'black' }),
      created_at: 1690000000000,
      updated_at: 1700000000000,
    }
    const card = characterRowToCard(row as CharacterRow)

    // 基础字段
    expect(card.id).toBe('char-1')
    expect(card.projectId).toBe('proj-1')
    expect(card.name).toBe('白冰')
    expect(card.avatarText).toBe('头像')
    expect(card.role).toBe('protagonist')

    // JSON 数组字段反序列化
    expect(card.keywords).toEqual(['冷峻', '果决'])
    expect(card.tags).toEqual(['main'])
    expect(card.sourceText).toBe('原文')
    expect(card.secrets).toEqual([{ id: 's1' }])
    expect(card.sceneSlices).toEqual([{ id: 'sl1' }])
    expect(card.ambiguities).toEqual(['amb'])

    // 7 个深度字段
    expect(card.alias).toBe('冰哥')
    expect(card.corePersona).toBe('冷峻')
    expect(card.hiddenPersona).toBe('隐藏')
    expect(card.realPersona).toBe('真实')
    expect(card.thoughtFragment).toBe('碎片')
    expect(card.reactionPattern).toBe('反应')
    expect(card.appearanceJson).toEqual({ hair: 'black' })

    // 衍生字段
    expect(card.fieldGroups).toEqual([])
    expect(card.relations).toEqual([])

    // 时间戳透传
    expect(card.createdAt).toBe(1690000000000)
    expect(card.updatedAt).toBe(1700000000000)
  })

  it('旧数据兼容:缺少深度字段列时返回默认值(模拟旧版数据库)', () => {
    // 旧版数据库行:只有基础列,无任何深度字段列
    const row = {
      id: 'char-old',
      project_id: 'proj-old',
      name: '旧角色',
      avatar_text: '',
      role: 'supporting',
      keywords: JSON.stringify([]),
      tags: JSON.stringify([]),
      created_at: 1690000000000,
      updated_at: 1690000000000,
    }
    const card = characterRowToCard(row as CharacterRow)

    expect(card.id).toBe('char-old')
    expect(card.projectId).toBe('proj-old')
    expect(card.name).toBe('旧角色')
    expect(card.role).toBe('supporting')

    // 缺失列 → 默认值
    expect(card.sourceText).toBeUndefined()
    expect(card.secrets).toEqual([])
    expect(card.sceneSlices).toEqual([])
    expect(card.ambiguities).toEqual([])
    expect(card.alias).toBe('')
    expect(card.corePersona).toBe('')
    expect(card.hiddenPersona).toBe('')
    expect(card.realPersona).toBe('')
    expect(card.thoughtFragment).toBe('')
    expect(card.reactionPattern).toBe('')
    expect(card.appearanceJson).toBeUndefined()
  })

  it('null 值:列为 null 时返回默认值', () => {
    const row = {
      id: 'c-null',
      project_id: 'p',
      name: 'n',
      avatar_text: null,
      role: 'r',
      keywords: null,
      tags: null,
      source_text: null,
      secrets_json: null,
      scene_slices_json: null,
      ambiguities_json: null,
      alias: null,
      core_persona: null,
      hidden_persona: null,
      real_persona: null,
      thought_fragment: null,
      reaction_pattern: null,
      appearance_json: null,
      created_at: 1,
      updated_at: 2,
    }
    const card = characterRowToCard(row as CharacterRow)

    expect(card.avatarText).toBe('') // null || '' → ''
    expect(card.keywords).toEqual([]) // safeParseArray(null) → []
    expect(card.tags).toEqual([])
    expect(card.sourceText).toBeUndefined() // null || undefined → undefined
    expect(card.secrets).toEqual([])
    expect(card.sceneSlices).toEqual([])
    expect(card.ambiguities).toEqual([])
    expect(card.alias).toBe('')
    expect(card.corePersona).toBe('')
    expect(card.hiddenPersona).toBe('')
    expect(card.realPersona).toBe('')
    expect(card.thoughtFragment).toBe('')
    expect(card.reactionPattern).toBe('')
    expect(card.appearanceJson).toBeUndefined() // null ? ... : undefined
  })

  it('appearance_json 反序列化:JSON 字符串 → 对象', () => {
    const appearance = { hair: '黑色短发', face: '瓜子脸', age: '25岁' }
    const row = {
      id: 'c', project_id: 'p', name: 'n', role: 'r',
      appearance_json: JSON.stringify(appearance),
      created_at: 1, updated_at: 2,
    }
    const card = characterRowToCard(row as CharacterRow)

    expect(card.appearanceJson).toEqual(appearance)
    expect(typeof card.appearanceJson).toBe('object')
    expect(card.appearanceJson!.hair).toBe('黑色短发')
  })

  it('JSON 数组字段容错:非法 JSON 或非数组时返回空数组', () => {
    const row = {
      id: 'c', project_id: 'p', name: 'n', role: 'r',
      keywords: 'not-json',           // 非法 JSON → []
      tags: '{"a":1}',                // 合法 JSON 但非数组 → []
      secrets_json: '[1,2,3]',        // 合法数组 → [1,2,3]
      created_at: 1, updated_at: 2,
    }
    const card = characterRowToCard(row as CharacterRow)

    expect(card.keywords).toEqual([])
    expect(card.tags).toEqual([])
    expect(card.secrets).toEqual([1, 2, 3])
  })
})
