import { describe, it, expect, vi } from 'vitest'
import { parseCharacterJson } from '../../electron-main/workers/distill-worker-entry'

// ============================================================
// parseCharacterJson:LLM 返回 JSON 字符串 → 角色卡对象数组(解析容错)
// 覆盖:正常完整 JSON / 对象包裹 / 截断 / 嵌套 / 非法 / markdown 代码块 / 多对象
// ============================================================

describe('parseCharacterJson (LLM 返回 JSON 字符串解析容错)', () => {
  it('正常完整 JSON:标准 JSON 数组字符串', () => {
    const text = JSON.stringify([
      { name: '张三', role: 'protagonist' },
      { name: '李四', role: 'supporting' },
    ])
    const result = parseCharacterJson(text)

    expect(result).toHaveLength(2)
    expect(result[0].name).toBe('张三')
    expect(result[0].role).toBe('protagonist')
    expect(result[1].name).toBe('李四')
  })

  it('对象包裹结构:{ characters: [...] }', () => {
    const text = JSON.stringify({ characters: [{ name: '王五' }] })
    const result = parseCharacterJson(text)

    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('王五')
  })

  it('截断 JSON:提取已完整对象,丢弃被截断的尾部对象(max_tokens 截断容错)', () => {
    // 模拟 max_tokens 截断:第二个对象不完整(无闭合花括号)
    const text = '[{"name":"张三","role":"protagonist"},{"name":"李四","role":"supp'
    const result = parseCharacterJson(text)

    // 应至少提取到第一个完整对象
    expect(result.length).toBeGreaterThanOrEqual(1)
    expect(result[0].name).toBe('张三')
    expect(result[0].role).toBe('protagonist')
    // 被截断的"李四"不应作为完整对象返回
    expect(result.find(c => c.name === '李四')).toBeUndefined()
  })

  it('嵌套 JSON:正确解析含嵌套对象的 JSON', () => {
    const text = JSON.stringify([
      {
        name: '赵六',
        keywords: ['a', 'b'],
        tags: [{ kind: 'tag1', value: 'v1' }],
      },
    ])
    const result = parseCharacterJson(text)

    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('赵六')
    expect(result[0].keywords).toEqual(['a', 'b'])
    expect(result[0].tags).toEqual([{ kind: 'tag1', value: 'v1' }])
  })

  it('非法 JSON:非 JSON 字符串应抛出错误', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(() => parseCharacterJson('这不是一段 JSON 文本,完全没有结构')).toThrow()
    } finally {
      errSpy.mockRestore()
    }
  })

  it('带 markdown 代码块的 JSON(```json):去除代码块后解析', () => {
    const inner = JSON.stringify([{ name: '孙七' }])
    const text = '```json\n' + inner + '\n```'
    const result = parseCharacterJson(text)

    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('孙七')
  })

  it('带 markdown 代码块(无 json 标记):去除代码块后解析', () => {
    const inner = JSON.stringify([{ name: '周八' }])
    const text = '```\n' + inner + '\n```'
    const result = parseCharacterJson(text)

    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('周八')
  })

  it('多个 JSON 对象:字符串含多个拼接对象时,提取所有完整对象', () => {
    // 整体非合法 JSON(两个对象拼接),逐对象提取可恢复
    const text = '{"name":"甲"}{"name":"乙"}'
    const result = parseCharacterJson(text)

    // 实现提取所有完整对象并重组为数组(至少含第一个完整对象"甲")
    expect(result.length).toBeGreaterThanOrEqual(1)
    expect(result[0].name).toBe('甲')
    expect(result.some(c => c.name === '乙')).toBe(true)
  })

  it('空数组 JSON:返回空数组', () => {
    const result = parseCharacterJson('[]')
    expect(result).toEqual([])
  })
})
