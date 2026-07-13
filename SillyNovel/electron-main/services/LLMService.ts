// electron-main/services/LLMService.ts
//
// LLM API 代理服务(运行在主进程)
//
// 设计目的:
// - 渲染进程无法直接访问 LLM 接口(网络隔离要求),所有请求必须经主进程代理
// - 统一处理:API 调用、SSE 流式解析、L2 动态扰动、错误映射、429 重试
// - 兼容 OpenAI / DeepSeek 风格的 /chat/completions 接口
//
// 依赖:Node.js 18+ / Electron 31 内置的 fetch、AbortSignal.timeout、AbortSignal.any

import { logger } from './Logger'
import { getConfigStore } from './ConfigStore'
import { Semaphore } from './Semaphore'
import type { ChatMessage, ApiConfig, L2PerturbedConfig } from '../types'

// 模块名(用于日志标识)
const MODULE_NAME = 'ai'

// 默认超时时间(ms) - 提升至 180s 以支持大文本深度分析
const DEFAULT_TIMEOUT = 180000
// 429 / 网络错误重试上限
const MAX_RETRIES = 3

// L2 扰动基准值(研发纲要 §9.2)
// temperature 基准 = 用户设置值(从 ApiConfig.temperature 传入,默认 0.5)
const L2_DEFAULT_TEMPERATURE = 0.5
// frequency_penalty / presence_penalty 基准随 humanityLevel 映射(light=0.1,medium=0.3,heavy=0.5),±0.05 扰动
// top_p 基准 = 1.0,随机范围 0.9~1.0

/**
 * 解析 Retry-After 响应头,返回应等待的毫秒数
 * 支持两种格式:数字(秒数)或 HTTP-date
 * 无法解析时返回 0(不等待)
 */
function parseRetryAfter(value: string): number {
  // 先尝试数字(秒数)
  const seconds = Number(value)
  if (!isNaN(seconds) && seconds >= 0) {
    return seconds * 1000
  }
  // 尝试 HTTP-date 格式
  const retryDate = Date.parse(value)
  if (!isNaN(retryDate)) {
    const delay = retryDate - Date.now()
    return Math.max(0, delay)
  }
  return 0
}

/**
 * LLM 服务(主进程侧代理)
 *
 * - callLLM 为对外入口,根据是否传入 streamCallback 决定走同步或流式分支
 * - 流式分支解析 SSE 事件,逐块回调,并在结束/取消时返回完整文本
 * - 所有请求参数会先经 L2 动态扰动,避免输出过于趋同
 */
class LLMService {
  // S-03/H7: cloud 与 local 分别维护独立 Semaphore,移除模块级可变状态竞态
  // Task 45: 默认值与 ConfigStore 默认 maxConcurrency=3 保持一致(cloud=3, local=3*2=6)
  private cloudSemaphore = new Semaphore(3)
  private localSemaphore = new Semaphore(6)
  // SubTask 10.4: 首次调用时根据 config.maxConcurrency 初始化 Semaphore 上限
  private semaphoreInitialized = false

  /**
   * LLM 调用主入口
   *
   * @param messages       聊天消息列表(OpenAI 兼容)
   * @param config         API 配置(endpoint/model/timeout 等)
   * @param streamCallback 若提供则走流式分支,每收到一个 chunk 回调一次
   * @param abortSignal    用户取消信号;取消时返回已收到的部分文本,不抛错
   * @param humanityLevel  L2 扰动数值强度(0-1),默认 0.5
   * @param onTruncated    截断通知回调(P1-08);当 finish_reason==='length'
   *                       (OpenAI) 或 stop_reason==='max_tokens'(Anthropic) 时触发,
   *                       参数为 true 表示生成内容被截断。调用方可据此向用户显示黄色警告。
   *                       该参数为可选,不传时仅记录日志,不影响现有调用方。
   * @returns 完整响应文本
   */
  async callLLM(
    messages: ChatMessage[],
    config: ApiConfig,
    streamCallback?: (chunk: string) => void,
    abortSignal?: AbortSignal,
    humanityLevel: number = 0.5,
    onTruncated?: (truncated: boolean) => void
  ): Promise<string> {
    const stream = !!streamCallback
    const provider = config.provider || 'openai'
    // S-03:读取模型提供者(兼容旧配置,默认 'cloud')
    const modelProvider = config.modelProvider === 'local' ? 'local' : 'cloud'
    // SubTask 10.4: 首次调用时根据 config.maxConcurrency 初始化 Semaphore 上限
    // (cloud 用 maxConcurrency,local 翻倍,因本地推理无外部限流)
    if (!this.semaphoreInitialized && config.maxConcurrency) {
      this.cloudSemaphore.setMax(config.maxConcurrency)
      this.localSemaphore.setMax(config.maxConcurrency * 2)
      this.semaphoreInitialized = true
    }
    logger.info(
      MODULE_NAME,
      `callLLM start, model=${config.model}, stream=${stream}, humanityLevel=${humanityLevel}, provider=${provider}, modelProvider=${modelProvider}`
    )

    // S-03:本地模型(Ollama)分支 —— 兼容 OpenAI 格式但无需鉴权
    if (modelProvider === 'local') {
      return this.callLocalAPI(messages, config, streamCallback, abortSignal, humanityLevel, onTruncated)
    }

    // Task E1:根据 provider 分发到 OpenAI 或 Anthropic 实现
    if (provider === 'anthropic') {
      return this.callAnthropicAPI(messages, config, streamCallback, abortSignal, humanityLevel, onTruncated)
    }
    // OpenAI 兼容路径(默认)
    if (stream) {
      return this.callAPIStream(messages, config, streamCallback!, abortSignal, humanityLevel, onTruncated)
    }
    return this.callAPISync(messages, config, abortSignal, humanityLevel, onTruncated)
  }

  /**
   * S-03: 本地模型(Ollama)调用
   *
   * Ollama 兼容 OpenAI /chat/completions 格式,但无需鉴权(不发 Authorization 头)。
   * - URL: `${localEndpoint}/v1/chat/completions`(默认 http://localhost:11434/v1/chat/completions)
   * - model: 使用 config.localModelName(为空时回退到 config.model)
   * - 连接失败时抛出中文提示"无法连接到本地模型,请检查Ollama是否启动"
   * - 仍走 L2 动态扰动与 Semaphore 并发控制
   * - 同时支持流式与非流式(根据 streamCallback 是否传入决定)
   *
   * @param messages       聊天消息列表(OpenAI 兼容)
   * @param config         API 配置(读取 localEndpoint / localModelName)
   * @param streamCallback 若提供则走流式分支
   * @param abortSignal    用户取消信号
   * @param humanityLevel  L2 扰动强度(0-1)
   * @param onTruncated    截断通知回调
   * @returns 完整响应文本
   */
  private async callLocalAPI(
    messages: ChatMessage[],
    config: ApiConfig,
    streamCallback?: (chunk: string) => void,
    abortSignal?: AbortSignal,
    humanityLevel: number = 0.5,
    onTruncated?: (truncated: boolean) => void
  ): Promise<string> {
    const stream = !!streamCallback
    // 端点:去除尾部斜杠后拼接 /v1/chat/completions
    const endpoint = (config.localEndpoint || 'http://localhost:11434').replace(/\/$/, '')
    const url = `${endpoint}/v1/chat/completions`
    // 模型名:优先 localModelName,为空时回退到 config.model
    const model = config.localModelName || config.model || ''
    if (!model) {
      throw new Error('本地模型名称未配置,请在设置中填写')
    }

    // L2 动态扰动(与云端一致,保证输出多样性)
    const l2Config = this.applyL2Perturbation(config, humanityLevel)
    const body = {
      model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream,
      temperature: l2Config.temperature,
      frequency_penalty: l2Config.frequency_penalty,
      presence_penalty: l2Config.presence_penalty,
      top_p: l2Config.top_p,
      max_tokens: config.maxTokens || 4096,
    }

    logger.info(
      MODULE_NAME,
      `callLocalAPI start, url=${url}, model=${model}, stream=${stream}`
    )

    let retries = 0
    while (true) {
      // SubTask 8.1: 追踪已推送的 chunk,已推送则不重试(避免重复输出)
      let fullText = ''
      const wrappedStreamCallback = streamCallback
        ? (chunk: string) => { fullText += chunk; streamCallback!(chunk) }
        : undefined
      const timeoutSignal = AbortSignal.timeout(config.timeout || DEFAULT_TIMEOUT)
      const signals = abortSignal ? [abortSignal, timeoutSignal] : [timeoutSignal]
      const combinedSignal = AbortSignal.any(signals)

      await this.localSemaphore.acquire(combinedSignal)
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            // S-03:本地 Ollama 无需鉴权,不发 Authorization 头
          },
          body: JSON.stringify(body),
          signal: combinedSignal,
        })

        // Task 7: 429 限流和 5xx 服务器错误均重试,5xx 使用更长退避(5s vs 429 的 Retry-After)
        if ((response.status === 429 || response.status >= 500) && retries < MAX_RETRIES) {
          const is5xx = response.status >= 500
          const retryAfterMs = is5xx ? 5000 : parseRetryAfter(response.headers.get('Retry-After') || '2')
          logger.warn(
            MODULE_NAME,
            `Local HTTP ${response.status}, retrying after ${retryAfterMs}ms (attempt ${retries + 1}/${MAX_RETRIES})`
          )
          await this.sleep(retryAfterMs)
          retries++
          continue
        }

        if (!response.ok) {
          const errorInfo = this.mapError({ status: response.status, headers: response.headers })
          throw new Error(errorInfo.message)
        }

        if (stream) {
          // 流式:解析 SSE,与 callAPIStream 逻辑一致(OpenAI 兼容格式)
          return await this.parseLocalSSEStream(response, wrappedStreamCallback!, onTruncated)
        }

        // 非流式:解析 data.choices[0].message.content
        const data: any = await response.json()
        const text = data.choices?.[0]?.message?.content || ''
        const finishReason = data.choices?.[0]?.finish_reason
        if (finishReason === 'length') {
          logger.warn(
            MODULE_NAME,
            `Local response truncated (finish_reason=length), length=${text.length}`
          )
          if (onTruncated) {
            onTruncated(true)
          }
        }
        logger.info(
          MODULE_NAME,
          `callLocalAPI done, length=${text.length}, finish_reason=${finishReason}`
        )
        return text
      } catch (err) {
        // 网络错误(TypeError):重试(已推送 chunk 则不重试,避免重复输出)
        if (retries < MAX_RETRIES && err instanceof TypeError && fullText.length === 0) {
          logger.warn(
            MODULE_NAME,
            `Local network error, retrying (attempt ${retries + 1}/${MAX_RETRIES}): ${(err as Error).message}`
          )
          await this.sleep(2000)
          retries++
          continue
        }
        // 用户取消:返回空字符串(非流式)/部分文本(流式已在 parseLocalSSEStream 内处理)
        if (err instanceof Error && err.name === 'AbortError') {
          logger.info(MODULE_NAME, 'Local sync request aborted by user, returning empty text')
          return ''
        }
        // S-03:连接失败时映射为中文提示(检查 Ollama 是否启动)
        if (err instanceof TypeError) {
          throw new Error('无法连接到本地模型,请检查Ollama是否启动')
        }
        throw err
      } finally {
        this.localSemaphore.release()
      }
    }
  }

  /**
   * S-03: 解析本地模型(Ollama)SSE 流
   *
   * Ollama 的 SSE 格式与 OpenAI 兼容:data: { choices: [{ delta: { content } }] }
   * 结束标记为 data: [DONE]。
   * 与 parseAnthropicSSEStream 不同,这里复用 OpenAI 风格的解析逻辑。
   *
   * @param response      fetch 响应
   * @param streamCallback chunk 回调
   * @param onTruncated   截断通知回调
   * @returns 完整响应文本
   */
  private async parseLocalSSEStream(
    response: Response,
    streamCallback: (chunk: string) => void,
    onTruncated?: (truncated: boolean) => void
  ): Promise<string> {
    if (!response.body) throw new Error('API 响应无 body，请检查网络连接或 API 端点')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''
    let lastFinishReason: string | undefined

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
        const events = buffer.split('\n\n')
        buffer = events.pop() || ''

        for (const event of events) {
          const lines = event.split('\n')
          for (const line of lines) {
            if (line.startsWith('data:')) {
              const data = line.slice(5).trimStart()
              if (data === '[DONE]') {
                if (lastFinishReason === 'length') {
                  logger.warn(
                    MODULE_NAME,
                    `Local stream truncated (finish_reason=length), length=${fullText.length}`
                  )
                  if (onTruncated) {
                    onTruncated(true)
                  }
                }
                logger.info(
                  MODULE_NAME,
                  `callLocalAPI stream done, length=${fullText.length}, finish_reason=${lastFinishReason}`
                )
                return fullText
              }
              try {
                const parsed = JSON.parse(data)
                const delta = parsed.choices?.[0]?.delta?.content || ''
                if (delta) {
                  fullText += delta
                  streamCallback(delta)
                }
                const fr = parsed.choices?.[0]?.finish_reason
                if (fr) {
                  lastFinishReason = fr
                }
              } catch {
                // 跳过格式异常的 JSON 行(不中断流)
              }
            }
          }
        }
      }
    } catch (err) {
      // 用户取消:返回已收到的部分文本,不视为错误
      if (err instanceof Error && err.name === 'AbortError') {
        logger.info(
          MODULE_NAME,
          `Local stream aborted by user, returning partial text (length=${fullText.length})`
        )
        return fullText
      }
      throw err
    } finally {
      try {
        await reader.cancel()
      } catch {
        // 忽略 cancel 错误
      }
      try {
        reader.releaseLock()
      } catch {
        // 忽略 releaseLock 错误
      }
    }

    // 流正常结束(未收到 [DONE] 但流关闭)时也检查截断
    if (lastFinishReason === 'length') {
      logger.warn(
        MODULE_NAME,
        `Local stream truncated (finish_reason=length), length=${fullText.length}`
      )
      if (onTruncated) {
        onTruncated(true)
      }
    }
    logger.info(
      MODULE_NAME,
      `Local stream done, length=${fullText.length}, finish_reason=${lastFinishReason}`
    )
    return fullText
  }

  /**
   * 非流式调用
   *
   * 一次性发送请求并等待完整响应。
   * 包含 429 / 网络错误重试逻辑。
   */
  private async callAPISync(
    messages: ChatMessage[],
    config: ApiConfig,
    abortSignal?: AbortSignal,
    humanityLevel: number = 0.5,
    onTruncated?: (truncated: boolean) => void
  ): Promise<string> {
    // Task E1:Anthropic provider 分发到原生实现
    if ((config.provider || 'openai') === 'anthropic') {
      return this.callAnthropicAPI(messages, config, undefined, abortSignal, humanityLevel, onTruncated)
    }
    const apiKey = this.decryptApiKey()
    if (!apiKey) {
      throw new Error('API 密钥未配置,请在设置中添加')
    }

    // L2 动态扰动
    const l2Config = this.applyL2Perturbation(config, humanityLevel)
    const url = `${config.endpoint}/chat/completions`
    const body = {
      model: config.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: false,
      temperature: l2Config.temperature,
      frequency_penalty: l2Config.frequency_penalty,
      presence_penalty: l2Config.presence_penalty,
      top_p: l2Config.top_p,
      max_tokens: config.maxTokens || 4096,
    }

    let retries = 0
    while (true) {
      // 合并超时信号与用户取消信号
      const timeoutSignal = AbortSignal.timeout(config.timeout || DEFAULT_TIMEOUT)
      const signals = abortSignal ? [abortSignal, timeoutSignal] : [timeoutSignal]
      const combinedSignal = AbortSignal.any(signals)

      // P1-09:获取全局并发名额(每次 fetch 前获取,finally 中释放,
      // 使重试 sleep 期间名额可被其他请求复用)
      await this.cloudSemaphore.acquire(combinedSignal)
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal: combinedSignal,
        })

        // Task 7: 429 限流和 5xx 服务器错误均重试,5xx 使用更长退避(5s vs 429 的 Retry-After)
        if ((response.status === 429 || response.status >= 500) && retries < MAX_RETRIES) {
          const is5xx = response.status >= 500
          const retryAfterMs = is5xx ? 5000 : parseRetryAfter(response.headers.get('Retry-After') || '2')
          logger.warn(
            MODULE_NAME,
            `HTTP ${response.status}, retrying after ${retryAfterMs}ms (attempt ${retries + 1}/${MAX_RETRIES})`
          )
          await this.sleep(retryAfterMs)
          retries++
          continue
        }

        if (!response.ok) {
          const errorInfo = this.mapError({ status: response.status, headers: response.headers })
          throw new Error(errorInfo.message)
        }

        const data: any = await response.json()
        const text = data.choices?.[0]?.message?.content || ''
        // P1-08:截断检测 —— OpenAI 非流式响应的 finish_reason === 'length'
        // 表示因达到 max_tokens 上限被截断,通知调用方显示黄色警告
        const finishReason = data.choices?.[0]?.finish_reason
        if (finishReason === 'length') {
          logger.warn(
            MODULE_NAME,
            `Response truncated (finish_reason=length), length=${text.length}; 建议缩短上下文或增加 max_tokens 后重试`
          )
          if (onTruncated) {
            onTruncated(true)
          }
        }
        logger.info(MODULE_NAME, `callAPISync done, length=${text.length}, finish_reason=${finishReason}`)
        // 缓存命中率优化:记录 DeepSeek 前缀缓存命中情况
        this.logCacheHitRate(data.usage)
        return text
      } catch (err) {
        // 网络错误(TypeError):重试
        if (retries < MAX_RETRIES && err instanceof TypeError) {
          logger.warn(
            MODULE_NAME,
            `Network error, retrying (attempt ${retries + 1}/${MAX_RETRIES}): ${(err as Error).message}`
          )
          await this.sleep(2000)
          retries++
          continue
        }
        // 用户取消:返回空字符串(非流式没有部分文本)
        // 此时 data 尚未解析(无法访问 data.usage),故无法记录缓存命中率
        if (err instanceof Error && err.name === 'AbortError') {
          logger.info(MODULE_NAME, 'Sync request aborted by user, returning empty text')
          return ''
        }
        // P1-07:网络错误细化 —— fetch 抛出 TypeError 时映射为中文提示
        if (err instanceof TypeError) {
          throw new Error('网络连接失败,请检查网络或 API 地址')
        }
        throw err
      } finally {
        // P1-09:无论成功 / 重试 / 抛错,都释放全局并发名额
        this.cloudSemaphore.release()
      }
    }
  }

  /**
   * 流式调用(SSE 解析)
   *
   * 逐块解析 SSE 事件,通过 streamCallback 回调每个 delta,
   * 同时累积完整文本,在结束/取消时返回。
   */
  private async callAPIStream(
    messages: ChatMessage[],
    config: ApiConfig,
    streamCallback: (chunk: string) => void,
    abortSignal?: AbortSignal,
    humanityLevel: number = 0.5,
    onTruncated?: (truncated: boolean) => void
  ): Promise<string> {
    // Task E1:Anthropic provider 分发到原生实现
    if ((config.provider || 'openai') === 'anthropic') {
      return this.callAnthropicAPI(messages, config, streamCallback, abortSignal, humanityLevel, onTruncated)
    }
    const apiKey = this.decryptApiKey()
    if (!apiKey) {
      throw new Error('API 密钥未配置,请在设置中添加')
    }

    // L2 动态扰动
    const l2Config = this.applyL2Perturbation(config, humanityLevel)
    const url = `${config.endpoint}/chat/completions`
    const body = {
      model: config.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: true,
      temperature: l2Config.temperature,
      frequency_penalty: l2Config.frequency_penalty,
      presence_penalty: l2Config.presence_penalty,
      top_p: l2Config.top_p,
      max_tokens: config.maxTokens || 4096,
    }

    let retries = 0
    while (true) {
      // SubTask 8.1: fullText 在 while 作用域声明,使外层 catch 可访问(已推送 chunk 则不重试)
      let fullText = ''
      // 合并超时信号与用户取消信号
      const timeoutSignal = AbortSignal.timeout(config.timeout || DEFAULT_TIMEOUT)
      const signals = abortSignal ? [abortSignal, timeoutSignal] : [timeoutSignal]
      const combinedSignal = AbortSignal.any(signals)

      // P1-09:获取全局并发名额(每次 fetch 前获取,finally 中释放,
      // 使重试 sleep 期间名额可被其他请求复用)
      await this.cloudSemaphore.acquire(combinedSignal)
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal: combinedSignal,
        })

        // Task 7: 429 限流和 5xx 服务器错误均重试,5xx 使用更长退避(5s vs 429 的 Retry-After)
        if ((response.status === 429 || response.status >= 500) && retries < MAX_RETRIES) {
          const is5xx = response.status >= 500
          const retryAfterMs = is5xx ? 5000 : parseRetryAfter(response.headers.get('Retry-After') || '2')
          logger.warn(
            MODULE_NAME,
            `HTTP ${response.status}, retrying after ${retryAfterMs}ms (attempt ${retries + 1}/${MAX_RETRIES})`
          )
          await this.sleep(retryAfterMs)
          retries++
          continue
        }

        if (!response.ok) {
          const errorInfo = this.mapError({ status: response.status, headers: response.headers })
          throw new Error(errorInfo.message)
        }

        // SSE 流式读取
        if (!response.body) throw new Error('API 响应无 body，请检查网络连接或 API 端点')
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        // 缓存命中率优化:捕获 SSE 流中最后一个含 usage 的事件(Done 前发送)
        let lastUsage: any = null
        // P1-08:追踪 SSE 流中最后一个 chunk 的 finish_reason
        // OpenAI 流式响应在最后一个 chunk(空 delta)中携带 finish_reason
        let lastFinishReason: string | undefined

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')

            // SSE 事件以空行(\n\n)分隔
            const events = buffer.split('\n\n')
            // 保留最后一段尚未结束的事件
            buffer = events.pop() || ''

            for (const event of events) {
              const lines = event.split('\n')
              for (const line of lines) {
                if (line.startsWith('data:')) {
                  const data = line.slice(5).trimStart()
                  if (data === '[DONE]') {
                    // P1-08:流式截断检测 —— 检查最后一个 chunk 的 finish_reason === 'length'
                    if (lastFinishReason === 'length') {
                      logger.warn(
                        MODULE_NAME,
                        `Stream response truncated (finish_reason=length), length=${fullText.length}; 生成内容被截断,请缩短上下文或增加 max_tokens 后重试`
                      )
                      if (onTruncated) {
                        onTruncated(true)
                      }
                    }
                    logger.info(
                      MODULE_NAME,
                      `callAPIStream done, length=${fullText.length}, finish_reason=${lastFinishReason}`
                    )
                    // 缓存命中率优化:记录 DeepSeek 前缀缓存命中情况
                    this.logCacheHitRate(lastUsage)
                    return fullText
                  }
                  try {
                    const parsed = JSON.parse(data)
                    const delta = parsed.choices?.[0]?.delta?.content || ''
                    if (delta) {
                      fullText += delta
                      streamCallback(delta)
                    }
                    // P1-08:更新最后一个 chunk 的 finish_reason(若有)
                    const fr = parsed.choices?.[0]?.finish_reason
                    if (fr) {
                      lastFinishReason = fr
                    }
                    // 缓存命中率优化:捕获最后一个含 usage 的 SSE 事件
                    if (parsed.usage) {
                      lastUsage = parsed.usage
                    }
                  } catch {
                    // 跳过格式异常的 JSON 行(不中断流)
                  }
                }
              }
            }
          }
        } catch (err) {
          // 用户取消:返回已收到的部分文本,不视为错误
          if (err instanceof Error && err.name === 'AbortError') {
            logger.info(
              MODULE_NAME,
              `Request aborted by user, returning partial text (length=${fullText.length})`
            )
            // 缓存命中率优化:用户取消时也记录已收到的 usage 数据(若 SSE 流中已包含)
            this.logCacheHitRate(lastUsage)
            return fullText
          }
          throw err
        } finally {
          try {
            await reader.cancel()
          } catch {
            // 忽略 cancel 错误
          }
          try {
            reader.releaseLock()
          } catch {
            // 忽略 releaseLock 错误(可能已自动释放)
          }
        }

        // P1-08:流正常结束(未收到 [DONE] 但流关闭)时也检查截断
        if (lastFinishReason === 'length') {
          logger.warn(
            MODULE_NAME,
            `Stream response truncated (finish_reason=length), length=${fullText.length}; 生成内容被截断,请缩短上下文或增加 max_tokens 后重试`
          )
          if (onTruncated) {
            onTruncated(true)
          }
        }
        logger.info(MODULE_NAME, `callAPIStream done, length=${fullText.length}, finish_reason=${lastFinishReason}`)
        // 缓存命中率优化:记录 DeepSeek 前缀缓存命中情况
        this.logCacheHitRate(lastUsage)
        return fullText
      } catch (err) {
        // 网络错误(TypeError):重试(已推送 chunk 则不重试,避免重复输出)
        if (retries < MAX_RETRIES && err instanceof TypeError && fullText.length === 0) {
          logger.warn(
            MODULE_NAME,
            `Network error, retrying (attempt ${retries + 1}/${MAX_RETRIES}): ${(err as Error).message}`
          )
          await this.sleep(2000)
          retries++
          continue
        }
        // 用户取消(在到达读取循环前被 fetch 抛出):返回空字符串,不视为错误
        // 此时 lastUsage 尚未声明(在内部 try 块中),无法记录缓存命中率
        if (err instanceof Error && err.name === 'AbortError') {
          logger.info(MODULE_NAME, 'Stream request aborted before body, returning empty text')
          return ''
        }
        // P1-07:网络错误细化 —— fetch 抛出 TypeError 时映射为中文提示
        if (err instanceof TypeError) {
          throw new Error('网络连接失败,请检查网络或 API 地址')
        }
        throw err
      } finally {
        // P1-09:无论成功 / 重试 / 抛错,都释放全局并发名额
        this.cloudSemaphore.release()
      }
    }
  }

  /**
   * Anthropic 原生 Messages API 调用(Task E1)
   *
   * 使用 Anthropic Messages API(POST /v1/messages):
   * - 默认端点 https://api.anthropic.com
   * - 请求头:x-api-key、anthropic-version: 2023-06-01、content-type: application/json
   * - 请求体:{ model, max_tokens, system, messages, stream, temperature, top_p }
   * - system 字段单独传入(从 messages 中 role='system' 的消息提取拼接)
   * - Anthropic messages 仅支持 user/assistant 角色
   * - L2 扰动仅应用 temperature 和 top_p(Anthropic 不支持 frequency/presence_penalty)
   *
   * 支持 stream(SSE)和非 stream 两种模式:
   * - 非流式:解析 data.content[0].text
   * - 流式:解析 SSE 事件 content_block_delta.delta.text、message_stop
   *
   * 错误处理:HTTP 非 200 时通过 mapError 转换为中文提示
   *
   * @param messages       聊天消息列表(OpenAI 兼容,含 role=system)
   * @param config         API 配置(endpoint/model/timeout 等)
   * @param streamCallback 若提供则走流式分支
   * @param abortSignal    用户取消信号
   * @param humanityLevel  L2 扰动数值强度(0-1)
   * @returns 完整响应文本
   */
  private async callAnthropicAPI(
    messages: ChatMessage[],
    config: ApiConfig,
    streamCallback?: (chunk: string) => void,
    abortSignal?: AbortSignal,
    humanityLevel: number = 0.5,
    onTruncated?: (truncated: boolean) => void
  ): Promise<string> {
    const apiKey = this.decryptApiKey()
    if (!apiKey) {
      throw new Error('API 密钥未配置,请在设置中添加')
    }

    const stream = !!streamCallback
    // L2 动态扰动(Anthropic 仅支持 temperature 和 top_p)
    const l2Config = this.applyL2Perturbation(config, humanityLevel)

    // 默认端点:https://api.anthropic.com(去除尾部斜杠后拼接 /v1/messages)
    const endpoint = (config.endpoint || 'https://api.anthropic.com').replace(/\/$/, '')
    const url = `${endpoint}/v1/messages`

    // 提取 system 消息(Anthropic 要求 system 单独字段)
    const systemParts = messages.filter(m => m.role === 'system').map(m => m.content)
    const system = systemParts.join('\n\n')
    // Anthropic messages 仅支持 user/assistant 角色
    const apiMessages = messages
      .filter(m => m.role !== 'system')
      .map(m => ({ role: m.role, content: m.content }))

    const body: Record<string, unknown> = {
      model: config.model,
      max_tokens: config.maxTokens || 4096,
      messages: apiMessages,
      stream,
      temperature: l2Config.temperature,
      top_p: l2Config.top_p,
    }
    if (system) {
      body.system = system
    }

    let retries = 0
    while (true) {
      // SubTask 8.1: 追踪已推送的 chunk,已推送则不重试(避免重复输出)
      let fullText = ''
      const wrappedStreamCallback = streamCallback
        ? (chunk: string) => { fullText += chunk; streamCallback!(chunk) }
        : undefined
      const timeoutSignal = AbortSignal.timeout(config.timeout || DEFAULT_TIMEOUT)
      const signals = abortSignal ? [abortSignal, timeoutSignal] : [timeoutSignal]
      const combinedSignal = AbortSignal.any(signals)

      // P1-09:获取全局并发名额(每次 fetch 前获取,finally 中释放,
      // 使重试 sleep 期间名额可被其他请求复用)
      await this.cloudSemaphore.acquire(combinedSignal)
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify(body),
          signal: combinedSignal,
        })

        // Task 7: 429 限流和 5xx 服务器错误均重试,5xx 使用更长退避(5s vs 429 的 Retry-After)
        if ((response.status === 429 || response.status >= 500) && retries < MAX_RETRIES) {
          const is5xx = response.status >= 500
          const retryAfterMs = is5xx ? 5000 : parseRetryAfter(response.headers.get('Retry-After') || '2')
          logger.warn(
            MODULE_NAME,
            `HTTP ${response.status}, retrying after ${retryAfterMs}ms (attempt ${retries + 1}/${MAX_RETRIES})`
          )
          await this.sleep(retryAfterMs)
          retries++
          continue
        }

        if (!response.ok) {
          const errorInfo = this.mapError({ status: response.status, headers: response.headers })
          throw new Error(errorInfo.message)
        }

        if (stream) {
          // SSE 流式解析(P1-08:传入 onTruncated 以支持截断检测)
          return await this.parseAnthropicSSEStream(response, wrappedStreamCallback!, abortSignal, onTruncated)
        }

        // 非流式:解析 data.content[0].text
        const data: any = await response.json()
        const text = data.content?.[0]?.text || ''
        // P1-08:截断检测 —— Anthropic 非流式响应的 stop_reason === 'max_tokens'
        // 表示因达到 max_tokens 上限被截断(等价于 OpenAI 的 finish_reason === 'length')
        const stopReason = data.stop_reason
        if (stopReason === 'max_tokens') {
          logger.warn(
            MODULE_NAME,
            `Anthropic response truncated (stop_reason=max_tokens), length=${text.length}; 生成内容被截断,请缩短上下文或增加 max_tokens 后重试`
          )
          if (onTruncated) {
            onTruncated(true)
          }
        }
        logger.info(MODULE_NAME, `callAnthropicAPI done, length=${text.length}, stop_reason=${stopReason}`)
        // 缓存命中率优化:Anthropic 不支持前缀缓存,但仍尝试记录(若 usage 含缓存字段)
        this.logCacheHitRate(data.usage)
        return text
      } catch (err) {
        // 网络错误(TypeError):重试(已推送 chunk 则不重试,避免重复输出)
        if (retries < MAX_RETRIES && err instanceof TypeError && fullText.length === 0) {
          logger.warn(
            MODULE_NAME,
            `Network error, retrying (attempt ${retries + 1}/${MAX_RETRIES}): ${(err as Error).message}`
          )
          await this.sleep(2000)
          retries++
          continue
        }
        // 用户取消:返回空字符串(非流式没有部分文本)
        if (err instanceof Error && err.name === 'AbortError') {
          logger.info(MODULE_NAME, 'Anthropic sync request aborted by user, returning empty text')
          return ''
        }
        // P1-07:网络错误细化 —— fetch 抛出 TypeError 时映射为中文提示
        if (err instanceof TypeError) {
          throw new Error('网络连接失败,请检查网络或 API 地址')
        }
        throw err
      } finally {
        // P1-09:无论成功 / 重试 / 抛错,都释放全局并发名额
        this.cloudSemaphore.release()
      }
    }
  }

  /**
   * 解析 Anthropic SSE 流(Task E1)
   *
   * Anthropic 流式响应事件类型:
   * - message_start:消息开始
   * - content_block_start:内容块开始
   * - content_block_delta:内容增量(携带 delta.text)
   * - content_block_stop:内容块结束
   * - message_delta:消息增量(携带 delta.stop_reason,用于截断检测)
   * - message_stop:消息结束
   *
   * 仅 content_block_delta 携带需要回调的文本增量。
   *
   * P1-08:截断检测 —— Anthropic 在 message_delta 事件中携带 delta.stop_reason,
   * 当其值为 'max_tokens' 时表示因达到 max_tokens 上限被截断
   * (等价于 OpenAI 的 finish_reason === 'length')。
   *
   * @param response      fetch 响应
   * @param streamCallback chunk 回调
   * @param abortSignal   用户取消信号
   * @param onTruncated   截断通知回调(P1-08)
   * @returns 完整响应文本
   */
  private async parseAnthropicSSEStream(
    response: Response,
    streamCallback: (chunk: string) => void,
    _abortSignal?: AbortSignal,
    onTruncated?: (truncated: boolean) => void
  ): Promise<string> {
    if (!response.body) throw new Error('API 响应无 body，请检查网络连接或 API 端点')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''
    // P1-08:追踪 Anthropic 流式响应中的 stop_reason
    let lastStopReason: string | undefined

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')

        // SSE 事件以空行(\n\n)分隔
        const events = buffer.split('\n\n')
        // 保留最后一段尚未结束的事件
        buffer = events.pop() || ''

        for (const event of events) {
          const lines = event.split('\n')
          for (const line of lines) {
            if (line.startsWith('data:')) {
              const data = line.slice(5).trimStart()
              if (!data) continue
              try {
                const parsed = JSON.parse(data)
                // content_block_delta 事件携带 delta.text
                if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                  fullText += parsed.delta.text
                  streamCallback(parsed.delta.text)
                }
                // P1-08:message_delta 事件携带 delta.stop_reason(更新追踪)
                if (parsed.type === 'message_delta' && parsed.delta?.stop_reason) {
                  lastStopReason = parsed.delta.stop_reason
                }
                // message_stop 事件表示流结束
                if (parsed.type === 'message_stop') {
                  // P1-08:流结束时的截断检测
                  if (lastStopReason === 'max_tokens') {
                    logger.warn(
                      MODULE_NAME,
                      `Anthropic stream truncated (stop_reason=max_tokens), length=${fullText.length}; 生成内容被截断,请缩短上下文或增加 max_tokens 后重试`
                    )
                    if (onTruncated) {
                      onTruncated(true)
                    }
                  }
                  logger.info(
                    MODULE_NAME,
                    `Anthropic stream done (message_stop), length=${fullText.length}, stop_reason=${lastStopReason}`
                  )
                  return fullText
                }
              } catch {
                // 跳过格式异常的 JSON 行(不中断流)
              }
            }
          }
        }
      }
    } catch (err) {
      // 用户取消:返回已收到的部分文本,不视为错误
      if (err instanceof Error && err.name === 'AbortError') {
        logger.info(
          MODULE_NAME,
          `Anthropic stream aborted by user, returning partial text (length=${fullText.length})`
        )
        return fullText
      }
      throw err
    } finally {
      try {
        await reader.cancel()
      } catch {
        // 忽略 cancel 错误
      }
      try {
        reader.releaseLock()
      } catch {
        // 忽略 releaseLock 错误(可能已自动释放)
      }
    }

    // P1-08:流正常结束(未收到 message_stop)时也检查截断
    if (lastStopReason === 'max_tokens') {
      logger.warn(
        MODULE_NAME,
        `Anthropic stream truncated (stop_reason=max_tokens), length=${fullText.length}; 生成内容被截断,请缩短上下文或增加 max_tokens 后重试`
      )
      if (onTruncated) {
        onTruncated(true)
      }
    }
    logger.info(MODULE_NAME, `Anthropic stream done, length=${fullText.length}, stop_reason=${lastStopReason}`)
    return fullText
  }

  /**
   * L2 动态扰动(研发纲要 §9.2 严格实现)
   *
   * 对每次请求的采样参数做随机扰动,使 AI 输出在保持稳定的同时具备多样性。
   *
   * 参数表(§9.2):
   * | 参数              | 基准值          | 随机范围   | 随机公式                            | Clamp 范围 |
   * |-------------------|-----------------|------------|-------------------------------------|------------|
   * | temperature       | 用户设置值(0-1) | 基准 ± 0.05| base + (Math.random() - 0.5) * 0.1  | [0, 1]     |
   * | frequency_penalty | humanityLevel映射 | 基准 ± 0.05 | base + (Math.random() - 0.5) * 0.1 | [0, 2]     |
   * | presence_penalty  | humanityLevel映射 | 基准 ± 0.05 | base + (Math.random() - 0.5) * 0.1 | [0, 2]     |
   * | top_p             | 1.0             | 0.9 ~ 1.0  | 0.9 + Math.random() * 0.1           | [0, 1]     |
   *
   * @param config        API 配置(读取 config.temperature 作为 temperature 基准)
   * @param humanityLevel L2 扰动数值强度(0-1),影响 temperature 抖动幅度与 penalty 基准值
   *                     (humanityLevel=0 → 不扰动;humanityLevel=1 → 完整 ±0.05)
   *                     penalty 基准映射:light(<0.4)=0.1, medium(0.4~0.7)=0.3, heavy(>=0.7)=0.5
   */
  private applyL2Perturbation(config: ApiConfig, humanityLevel: number = 0.5): L2PerturbedConfig {
    // 非 finite 时回退默认值
    if (!Number.isFinite(humanityLevel)) {
      humanityLevel = 0.5
    }
    // 限制 humanityLevel 范围在 [0, 1]
    const level = Math.max(0, Math.min(1, humanityLevel))

    // Task 10 (DYN-0027): 读取 coherence 映射的 presence_penalty 偏移
    // 由 ai.ts 根据 StyleConfig.coherence 计算后注入,叠加到最终 presence_penalty
    const presencePenaltyOffset = typeof config.presencePenaltyOffset === 'number'
      && !Number.isNaN(config.presencePenaltyOffset) ? config.presencePenaltyOffset : 0

    // C19: 当 humanityLevel === 0(关闭档位)时,跳过 L2 扰动,直接返回基准值
    // 此时 frequency_penalty / presence_penalty / top_p 也使用基准值而非随机值
    // Task 10: presence_penalty 仍应用 coherence 偏移(off 模式下 coherence 仍生效)
    if (level === 0) {
      const baseTemperature = typeof config.temperature === 'number'
        ? Math.max(0, Math.min(1, config.temperature))
        : L2_DEFAULT_TEMPERATURE
      const baseConfig: L2PerturbedConfig = {
        temperature: baseTemperature,
        frequency_penalty: 0,
        presence_penalty: Math.max(0, Math.min(2, presencePenaltyOffset)),
        top_p: 1.0,
      }
      logger.debug(MODULE_NAME, `L2 perturbation skipped (humanityLevel=0, off mode)`)
      return baseConfig
    }

    // 通用 clamp 函数
    const clamp = (val: number, min: number, max: number): number =>
      Math.max(min, Math.min(max, val))

    // 保留两位小数
    const round2 = (val: number): number => Math.round(val * 100) / 100

    // temperature: 基准 = 用户设置值(config.temperature,默认 0.5),公式 base + (random-0.5)*0.1*level
    // humanityLevel 控制 temperature 抖动幅度:level=0 时无抖动,level=1 时完整 ±0.05
    const baseTemperature = typeof config.temperature === 'number'
      ? clamp(config.temperature, 0, 1)
      : L2_DEFAULT_TEMPERATURE
    const jitteredTemperature = round2(clamp(
      baseTemperature + (Math.random() - 0.5) * 0.1 * level,
      0, 1
    ))

    // frequency_penalty / presence_penalty: 基准值随 humanityLevel 映射
    // light(0<level<0.4)=0.1, medium(0.4<=level<0.7)=0.3, heavy(level>=0.7)=0.5
    // 扰动公式: base + (Math.random() - 0.5) * 0.1, clamp [0, 2]
    const penaltyBase = level < 0.4 ? 0.1 : level < 0.7 ? 0.3 : 0.5
    const jitteredFrequency = round2(clamp(
      penaltyBase + (Math.random() - 0.5) * 0.1,
      0, 2
    ))

    const jitteredPresence = round2(clamp(
      penaltyBase + (Math.random() - 0.5) * 0.1 + presencePenaltyOffset,
      0, 2
    ))

    // top_p: 基准 = 1.0,随机范围 0.9~1.0,公式 0.9 + Math.random()*0.1
    const jitteredTopP = round2(clamp(
      0.9 + Math.random() * 0.1,
      0, 1
    ))

    const perturbed: L2PerturbedConfig = {
      temperature: jitteredTemperature,
      frequency_penalty: jitteredFrequency,
      presence_penalty: jitteredPresence,
      top_p: jitteredTopP,
    }
    // 日志格式严格遵循 §9.2 示例
    logger.debug(
      MODULE_NAME,
      `L2 perturbation: temperature=${jitteredTemperature}, freq_penalty=${jitteredFrequency}, pres_penalty=${jitteredPresence}, top_p=${jitteredTopP}`
    )
    return perturbed
  }

  /**
   * 记录 DeepSeek 前缀缓存命中率(缓存命中率优化)
   *
   * 解析 API 响应中的 usage 字段,计算并记录缓存命中率。
   * DeepSeek API 返回的 usage 包含:
   * - prompt_cache_hit_tokens: 命中缓存的 token 数
   * - prompt_cache_miss_tokens: 未命中缓存的 token 数
   *
   * @param usage API 响应的 usage 字段(可能为 undefined)
   */
  private logCacheHitRate(usage: any): void {
    if (!usage || usage.prompt_cache_hit_tokens === undefined) {
      // usage 不存在或不包含缓存字段时静默跳过(不报错)
      return
    }
    const hit = Number(usage.prompt_cache_hit_tokens) || 0
    const miss = Number(usage.prompt_cache_miss_tokens) || 0
    const total = hit + miss
    if (total <= 0) {
      // 总 token 为 0 时不记录(避免除零和无意义日志)
      return
    }
    const rate = ((hit / total) * 100).toFixed(1)
    logger.info(
      MODULE_NAME,
      `缓存命中率: ${rate}% (命中${hit}/${total} tokens)`
    )
  }

  /**
   * 错误映射(P1-07 API 错误类型细化)
   *
   * 将 fetch 抛出的异常 / HTTP 状态码转换为面向用户的中文提示。
   * 调用方负责根据返回的 message 抛出 Error。
   *
   * | 来源                | 中文提示                                          |
   * |---------------------|---------------------------------------------------|
   * | TypeError(网络)    | 网络连接失败,请检查网络或 API 地址               |
   * | AbortError(超时)   | 请求超时,请检查网络连接                          |
   * | HTTP 401            | API Key 无效,请检查设置                          |
   * | HTTP 403            | API 访问被拒绝,请检查权限                        |
   * | HTTP 404            | 模型名称或 API 端点错误,请检查设置               |
   * | HTTP 429            | 请求过于频繁,请稍后重试                          |
   * | HTTP 5xx            | 服务器异常,请稍后重试或联系服务商                |
   * | 其他                | 请求失败 (HTTP <status>)                          |
   */
  private mapError(error: any): { status: number; message: string } {
    // 网络错误(fetch 抛出 TypeError,如 ERR_INTERNET_DISCONNECTED / DNS 失败 / 连接拒绝)
    if (error instanceof TypeError) {
      return { status: 0, message: '网络连接失败,请检查网络或 API 地址' }
    }
    // 中止错误(超时或用户取消)
    if (error instanceof Error && error.name === 'AbortError') {
      return { status: 0, message: '请求超时,请检查网络连接' }
    }
    // HTTP 状态码错误
    const status = error.status || 0
    const messages: Record<number, string> = {
      401: 'API Key 无效,请检查设置',
      403: 'API 访问被拒绝,请检查权限',
      404: '模型名称或 API 端点错误,请检查设置',
      429: '请求过于频繁,请稍后重试',
      500: '服务器异常,请稍后重试或联系服务商',
      501: '服务器异常,请稍后重试或联系服务商',
      502: '服务器异常,请稍后重试或联系服务商',
      503: '服务器异常,请稍后重试或联系服务商',
      504: '服务器异常,请稍后重试或联系服务商',
    }
    // 5xx 统一兜底(覆盖除上表显式列出外的其他 5xx 状态码)
    if (status >= 500 && status < 600 && !messages[status]) {
      return { status, message: '服务器异常,请稍后重试或联系服务商' }
    }
    return {
      status,
      message: messages[status] || `请求失败 (HTTP ${status})`,
    }
  }

  /**
   * 解密 API 密钥
   *
   * 委托给 ConfigStore.getApiKey()(内部已处理 safeStorage 解密与降级)。
   * 任何异常都吞掉并返回空串,避免主进程因密钥问题崩溃。
   */
  private decryptApiKey(): string {
    try {
      const key = getConfigStore().getApiKey()
      return key || ''
    } catch (err) {
      logger.error(
        MODULE_NAME,
        `Failed to decrypt API key: ${(err as Error).message}`
      )
      return ''
    }
  }

  /**
   * 简单的 sleep 工具,用于重试退避
   */
  private async sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
}

// 单例(懒加载)
let _llmService: LLMService | null = null

/**
 * 获取 LLMService 单例
 */
export function getLLMService(): LLMService {
  if (!_llmService) {
    _llmService = new LLMService()
  }
  return _llmService
}

export { LLMService }
