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

// Mock ConfigStore:提供固定的 API Key,跳过 safeStorage 解密逻辑
vi.mock('../../electron-main/services/ConfigStore', () => ({
  getConfigStore: () => ({
    getApiKey: () => 'test-api-key',
    get: (key: string, defaultValue?: unknown) => {
      // 自定义系统前缀:默认关闭、空字符串,不影响现有测试
      if (key === 'customPrefixEnabled') return false
      if (key === 'customSystemPrefix') return ''
      return defaultValue
    },
  }),
}))

// Polyfill: AbortSignal.any 在 Node < 20.3 中不可用,测试环境可能使用较旧 Node
if (typeof (AbortSignal as any).any !== 'function') {
  ;(AbortSignal as any).any = function (signals: AbortSignal[]): AbortSignal {
    const controller = new AbortController()
    for (const signal of signals) {
      if (signal.aborted) {
        controller.abort()
        break
      }
      signal.addEventListener('abort', () => controller.abort(), { once: true })
    }
    return controller.signal
  }
}

import { LLMService } from '../../electron-main/services/LLMService'
import type { ApiConfig } from '../../electron-main/types'

// ============================================================
// LLMService.callLLM: LLM API 代理服务(mock fetch)
// 覆盖:成功调用 / 失败重试(429) / 超时(AbortError) / SSE 解析
// 注:LLMService 仅对 HTTP 429(限流)和 TypeError(网络错误)重试,不对 500 重试
//    AbortError 在非流式分支中返回空字符串(非抛错),流式分支返回已收到的部分文本
// ============================================================

describe('LLMService - callLLM', () => {
  let service: LLMService
  let fetchMock: ReturnType<typeof vi.fn>
  const originalFetch = globalThis.fetch

  const defaultConfig: ApiConfig = {
    endpoint: 'https://api.test.com/v1',
    model: 'test-model',
    apiKey: 'test-key',
    maxConcurrency: 6,
    timeout: 30000,
  }

  beforeEach(() => {
    fetchMock = vi.fn()
    globalThis.fetch = fetchMock as any
    service = new LLMService()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('成功调用:fetch 返回 200 + choices[0].message.content,callLLM 返回文本', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => ({
        choices: [{ message: { content: 'Hello, world!' }, finish_reason: 'stop' }],
      }),
    })

    const result = await service.callLLM(
      [{ role: 'user', content: 'Hi' }],
      defaultConfig,
    )

    expect(result).toBe('Hello, world!')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('失败重试:fetch 前 2 次返回 429,第 3 次返回 200,最终成功', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Map([['Retry-After', '0']]),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Map([['Retry-After', '0']]),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map(),
        json: async () => ({
          choices: [{ message: { content: 'Success after retry' }, finish_reason: 'stop' }],
        }),
      })

    const result = await service.callLLM(
      [{ role: 'user', content: 'Hi' }],
      defaultConfig,
    )

    expect(result).toBe('Success after retry')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('超时/中断:fetch 抛出 AbortError,callLLM 返回空字符串(非流式分支)', async () => {
    // 非流式 callAPISync 中 AbortError 被捕获并返回空字符串(用户取消语义)
    const abortError = new DOMException('The operation was aborted', 'AbortError')
    fetchMock.mockRejectedValueOnce(abortError)

    const result = await service.callLLM(
      [{ role: 'user', content: 'Hi' }],
      defaultConfig,
    )

    expect(result).toBe('')
  })

  it('SSE 解析:流式响应正确解析 data: 行', async () => {
    const sseChunks = [
      'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":", "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"world!"}}]}\n\n',
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
      'data: [DONE]\n\n',
    ]

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      start(controller) {
        for (const chunk of sseChunks) {
          controller.enqueue(encoder.encode(chunk))
        }
        controller.close()
      },
    })

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Map(),
      body: stream,
    })

    const chunks: string[] = []
    const result = await service.callLLM(
      [{ role: 'user', content: 'Hi' }],
      defaultConfig,
      (chunk) => chunks.push(chunk),
    )

    expect(result).toBe('Hello, world!')
    expect(chunks).toEqual(['Hello', ', ', 'world!'])
  })
})
