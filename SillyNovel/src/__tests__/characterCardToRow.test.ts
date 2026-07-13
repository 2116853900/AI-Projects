import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { characterCardToRow } from '../../electron-main/services/transform/characterTransform'
import type { CharacterCard } from '../../electron-main/types'

// ============================================================
// characterCardToRow:角色卡对象(camelCase) → 数据库行(snake_case + JSON 字段)
// 覆盖:正常完整数据 / 7 个深度字段列名映射 / 旧数据缺省 / null 值 / 空字符串 / 边界
// ============================================================

describe('characterCardToRow', () => {
  beforeEach(() => {
    // 固定时间戳,使 created_at/updated_at 默认值可断言
    vi.useFakeTimers({ now: 1700000000000 })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('正常完整数据:映射所有字段(含 7 个深度字段)', () => {
    const card = {
      id: 'char-1',
      projectId: 'proj-1',
      name: '白冰',
      avatarText: '头像',
      role: 'protagonist',
      keywords: ['冷峻', '果决'],
      tags: ['main'],
      sourceText: '原文片段',
      secrets: [{ id: 's1', content: '秘密' }],
      sceneSlices: [{ id: 'sl1', text: '切片' }],
      ambiguities: ['ambiguity1'],
      alias: '冰哥',
      corePersona: '冷峻果决',
      hiddenPersona: '深藏不露',
      realPersona: '真实人设',
      thoughtFragment: '思想碎片',
      reactionPattern: '反应模式',
      appearanceJson: { hair: 'black', height: 180 },
      createdAt: 1690000000000,
    }
    const row = characterCardToRow(card as unknown as CharacterCard)

    // 基本字段
    expect(row.id).toBe('char-1')
    expect(row.project_id).toBe('proj-1')
    expect(row.name).toBe('白冰')
    expect(row.avatar_text).toBe('头像')
    expect(row.role).toBe('protagonist')
    expect(row.keywords).toBe(JSON.stringify(['冷峻', '果决']))
    expect(row.tags).toBe(JSON.stringify(['main']))
    expect(row.source_text).toBe('原文片段')

    // deep-style-engine 数组字段(JSON 序列化)
    expect(row.secrets_json).toBe(JSON.stringify([{ id: 's1', content: '秘密' }]))
    expect(row.scene_slices_json).toBe(JSON.stringify([{ id: 'sl1', text: '切片' }]))
    expect(row.ambiguities_json).toBe(JSON.stringify(['ambiguity1']))

    // 7 个深度字段 → 数据库列名(snake_case)
    expect(row.alias).toBe('冰哥')
    expect(row.core_persona).toBe('冷峻果决')
    expect(row.hidden_persona).toBe('深藏不露')
    expect(row.real_persona).toBe('真实人设')
    expect(row.thought_fragment).toBe('思想碎片')
    expect(row.reaction_pattern).toBe('反应模式')
    expect(row.appearance_json).toBe(JSON.stringify({ hair: 'black', height: 180 }))

    // 时间戳
    expect(row.created_at).toBe(1690000000000)
    expect(row.updated_at).toBe(1700000000000)
  })

  it('验证 7 个深度字段映射到正确的数据库列名', () => {
    const card = {
      id: 'c', projectId: 'p', name: 'n', role: 'r',
      alias: 'a', corePersona: 'cp', hiddenPersona: 'hp', realPersona: 'rp',
      thoughtFragment: 'tf', reactionPattern: 'rpat', appearanceJson: { x: 1 },
    }
    const row = characterCardToRow(card as unknown as CharacterCard)
    expect(row).toHaveProperty('alias', 'a')
    expect(row).toHaveProperty('core_persona', 'cp')
    expect(row).toHaveProperty('hidden_persona', 'hp')
    expect(row).toHaveProperty('real_persona', 'rp')
    expect(row).toHaveProperty('thought_fragment', 'tf')
    expect(row).toHaveProperty('reaction_pattern', 'rpat')
    expect(row).toHaveProperty('appearance_json', JSON.stringify({ x: 1 }))
  })

  it('缺少深度字段的旧数据:深度字段应为默认空值', () => {
    const card = {
      id: 'char-old',
      projectId: 'proj-old',
      name: '旧角色',
      role: 'supporting',
      // 无任何深度字段(模拟旧版角色卡)
    }
    const row = characterCardToRow(card as unknown as CharacterCard)

    expect(row.id).toBe('char-old')
    expect(row.project_id).toBe('proj-old')
    expect(row.name).toBe('旧角色')
    expect(row.role).toBe('supporting')

    // 缺省字段回退
    expect(row.avatar_text).toBe('')
    expect(row.keywords).toBe(JSON.stringify([]))
    expect(row.tags).toBe(JSON.stringify([]))
    expect(row.source_text).toBeNull()
    expect(row.secrets_json).toBeNull()
    expect(row.scene_slices_json).toBeNull()
    expect(row.ambiguities_json).toBeNull()

    // 7 深度字段缺省 → 空串 / null
    expect(row.alias).toBe('')
    expect(row.core_persona).toBe('')
    expect(row.hidden_persona).toBe('')
    expect(row.real_persona).toBe('')
    expect(row.thought_fragment).toBe('')
    expect(row.reaction_pattern).toBe('')
    expect(row.appearance_json).toBeNull()

    // created_at 缺省 → now
    expect(row.created_at).toBe(1700000000000)
    expect(row.updated_at).toBe(1700000000000)
  })

  it('null 值:falsy 字段回退为空串或 null', () => {
    const card = {
      id: 'c-null',
      projectId: null,
      name: null,
      avatarText: null,
      role: null,
      keywords: null,
      tags: null,
      sourceText: null,
      secrets: null,
      sceneSlices: null,
      ambiguities: null,
      alias: null,
      corePersona: null,
      hiddenPersona: null,
      realPersona: null,
      thoughtFragment: null,
      reactionPattern: null,
      appearanceJson: null,
      createdAt: null,
    }
    const row = characterCardToRow(card as any)

    // 直接赋值字段(null 透传)
    expect(row.id).toBe('c-null')
    expect(row.project_id).toBeNull()
    expect(row.name).toBeNull()
    expect(row.role).toBeNull()

    // || 回退字段
    expect(row.avatar_text).toBe('')
    expect(row.keywords).toBe(JSON.stringify([]))
    expect(row.tags).toBe(JSON.stringify([]))
    expect(row.source_text).toBeNull()

    // Array.isArray 守卫字段
    expect(row.secrets_json).toBeNull()
    expect(row.scene_slices_json).toBeNull()
    expect(row.ambiguities_json).toBeNull()

    // 7 深度字段:null → 空串 / null
    expect(row.alias).toBe('')
    expect(row.core_persona).toBe('')
    expect(row.hidden_persona).toBe('')
    expect(row.real_persona).toBe('')
    expect(row.thought_fragment).toBe('')
    expect(row.reaction_pattern).toBe('')
    expect(row.appearance_json).toBeNull()

    expect(row.created_at).toBe(1700000000000)
    expect(row.updated_at).toBe(1700000000000)
  })

  it('空字符串字段:回退为空串或 null', () => {
    const card = {
      id: 'c-empty',
      projectId: 'p',
      name: 'n',
      avatarText: '',
      role: 'r',
      alias: '',
      corePersona: '',
      hiddenPersona: '',
      realPersona: '',
      thoughtFragment: '',
      reactionPattern: '',
      appearanceJson: '',
      sourceText: '',
    }
    const row = characterCardToRow(card as any)

    expect(row.avatar_text).toBe('')
    expect(row.source_text).toBeNull() // '' || null → null
    expect(row.alias).toBe('')
    expect(row.core_persona).toBe('')
    expect(row.hidden_persona).toBe('')
    expect(row.real_persona).toBe('')
    expect(row.thought_fragment).toBe('')
    expect(row.reaction_pattern).toBe('')
    expect(row.appearance_json).toBeNull() // ''(falsy) ? ... : null
  })

  it('appearanceJson 为对象时:深拷贝后序列化为 JSON 字符串', () => {
    const appearance = { hair: 'black', eyes: { color: 'blue' } }
    const card = { id: 'c', projectId: 'p', name: 'n', role: 'r', appearanceJson: appearance }
    const row = characterCardToRow(card as unknown as CharacterCard)

    expect(row.appearance_json).toBe(JSON.stringify(appearance))
    expect(JSON.parse(row.appearance_json as string)).toEqual(appearance)
  })

  it('secrets/sceneSlices/ambiguities 非数组时:对应列为 null', () => {
    const card = {
      id: 'c', projectId: 'p', name: 'n', role: 'r',
      secrets: 'not-array', sceneSlices: {}, ambiguities: 123,
    }
    const row = characterCardToRow(card as any)

    expect(row.secrets_json).toBeNull()
    expect(row.scene_slices_json).toBeNull()
    expect(row.ambiguities_json).toBeNull()
  })
})
