import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock Logger 以避免 electron 依赖在测试环境中加载
vi.mock('../../electron-main/services/Logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}))

import { AiPolisher } from '../../electron-main/services/AiPolisher'

// ============================================================
// AiPolisher.polish: L3 后处理(去 AI 化)
// 覆盖:try/catch 兜底 / changed 判断 / originalText 保留
// ============================================================

describe('AiPolisher.polish', () => {
  let polisher: AiPolisher

  beforeEach(() => {
    polisher = new AiPolisher()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('try/catch 兜底:polish 内部抛错时返回原文 + changed: false', () => {
    const text = '测试文本内容'
    // 模拟私有方法 diluteConnectives 抛错,触发 catch 分支
    vi.spyOn(polisher as any, 'diluteConnectives').mockImplementation(() => {
      throw new Error('mock internal error')
    })

    const result = polisher.polish(text, 'medium')

    expect(result.text).toBe(text)
    expect(result.originalText).toBe(text)
    expect(result.changed).toBe(false)
  })

  it('changed 判断:polished !== originalText 时 changed: true', () => {
    const text = '然而，他走了。'
    // Math.random < 0.5 → 删除连接词"然而",使 polished !== originalText
    vi.spyOn(Math, 'random').mockReturnValue(0)

    const result = polisher.polish(text, 'medium')

    expect(result.changed).toBe(true)
    expect(result.text).not.toBe(text)
  })

  it('changed 判断:polished === originalText 时 changed: false', () => {
    // light 模式不进行 L3 处理,直接返回原文
    const text = '然而，他走了。'

    const result = polisher.polish(text, 'light')

    expect(result.changed).toBe(false)
    expect(result.text).toBe(text)
  })

  it('originalText 保留:返回结果始终包含 originalText 字段(各强度档位)', () => {
    const text = '这是一段测试文本。'

    // off 档位
    const resultOff = polisher.polish(text, 'off')
    expect(resultOff.originalText).toBe(text)

    // light 档位
    const resultLight = polisher.polish(text, 'light')
    expect(resultLight.originalText).toBe(text)

    // medium 档位(Math.random 固定为 0 以确保确定性)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const resultMedium = polisher.polish(text, 'medium')
    expect(resultMedium.originalText).toBe(text)

    // heavy 档位
    const resultHeavy = polisher.polish(text, 'heavy')
    expect(resultHeavy.originalText).toBe(text)
  })
})
