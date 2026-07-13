// electron-main/agents/orchestrator.ts
//
// 多 Agent 并发编排引擎 —— 编排服务
//
// 职责：
// - 将创作请求分解为 3 个子任务（continue / reasoning / style）
// - 并行调度 Worker 执行，主 Agent 流式输出，辅助 Agent 异步合并
// - 2 秒快速合并窗口：主 Agent 完成后等待辅助结果最多 2 秒
// - 超时/错误降级：辅助 Agent 失败返回 null，不阻塞主输出
//
// 通信架构：
//   IPC 层 → orchestrator.orchestrate(request, onStreamChunk)
//   → ContextSnapshot.create() 创建只读快照
//   → decomposeTasks() 分解为 3 个 AgentTask
//   → pool.run/runStream 并行调度到 Worker 线程
//   → 主 Agent 流式输出 → 辅助结果异步合并到 aggregator

import { logger } from '../services/Logger'
import { getConfigStore, type ApiConfig } from '../services/ConfigStore'
import { weaveContext } from '../services/ContextWeaver'
import { AgentWorkerPool } from './pool'
import { ContextSnapshot } from './snapshot'
import { ResultAggregator } from './aggregator'
import { AgentTimeoutError as AgentTimeoutErrorClass } from './types'
import type {
  AgentTask,
  ContinueResult,
  ReasoningResult,
  StyleResult,
  OrchestrationRequest,
  OrchestrationResult,
  SnapshotData,
} from './types'
import type { ChatMessage } from '../types'

/**
 * AgentOrchestrator —— 多 Agent 并发编排服务
 *
 * 核心编排策略：
 * 1. 主 Agent 优先：续写 Agent（continue）的输出为主，流式返回给用户
 * 2. 辅助 Agent 并行：推演（reasoning）和风格（style）Agent 并行执行
 * 3. 错误降级：辅助 Agent 失败/超时返回 null，不阻塞主输出
 * 4. 快速合并窗口：主 Agent 完成后，等待辅助结果最多 2 秒
 *    - 2 秒内全部完成 → status='all_done'，返回完整结果
 *    - 2 秒超时 → status='primary_done'，辅助结果异步合并到 pending 队列
 */
export class AgentOrchestrator {
  private pool: AgentWorkerPool
  private aggregator: ResultAggregator
  /** 活跃任务追踪（用于 shutdown 时取消） */
  private activeTasks = new Map<string, AbortController>()

  constructor(pool: AgentWorkerPool, aggregator: ResultAggregator) {
    this.pool = pool
    this.aggregator = aggregator
  }

  /**
   * 核心编排方法
   *
   * @param request       编排请求（含 requestId/params/model 等）
   * @param onStreamChunk 流式分块回调（主 Agent 的输出分块）
   * @returns 编排结果（含主输出 + 辅助结果 + 状态 + 耗时）
   */
  async orchestrate(
    request: OrchestrationRequest,
    onStreamChunk?: (chunk: string) => void
  ): Promise<OrchestrationResult> {
    const startTime = Date.now()
    const requestId = request.requestId

    // 创建 abortController（用于超时/取消时联动终止 piscina 任务）
    const abortController = new AbortController()
    this.activeTasks.set(requestId, abortController)

    try {
      // 1. 创建上下文快照（角色卡 + 世界书 + 风格指纹的只读深拷贝）
      const snapshot = await ContextSnapshot.create({
        novelId: request.params.novelId,
        chapterId: request.params.chapterId,
      })
      const snapshotData = snapshot.readonly()

      // 2. 清理过期 pending 结果（默认 5 分钟超时）
      this.aggregator.cleanup()

      // 3. 获取 API 配置（用 request.model 覆盖配置中的 model）
      const apiConfig = this.getApiConfig(request)

      // 4. 分解子任务
      const { continueTask, reasoningTask, styleTask } = this.decomposeTasks(
        request,
        snapshotData,
        apiConfig
      )

      // 5. 并行启动辅助 Agent（错误降级返回 null，不阻塞主输出）
      const reasoningPromise = this.runWithTimeout(
        this.pool.run<ReasoningResult>(reasoningTask, snapshotData),
        reasoningTask.timeout,
        'reasoning',
        abortController
      )
        .catch((err) => {
          logger.warn('orchestration', `推演 Agent 失败(降级为 null): ${(err as Error).message}`)
          return null
        })
        .then((result) => {
          if (result) this.aggregator.mergeAsync(requestId, result)
          return result
        })

      const stylePromise = this.runWithTimeout(
        this.pool.run<StyleResult>(styleTask, snapshotData),
        styleTask.timeout,
        'style',
        abortController
      )
        .catch((err) => {
          logger.warn('orchestration', `风格 Agent 失败(降级为 null): ${(err as Error).message}`)
          return null
        })
        .then((result) => {
          if (result) this.aggregator.mergeAsync(requestId, result)
          return result
        })

      // 6. 启动主 Agent（流式输出，错误不降级——传播给调用方）
      const continuePromise = this.runWithTimeout(
        this.pool.runStream<ContinueResult>(continueTask, snapshotData, (chunk) => {
          onStreamChunk?.(chunk)
        }),
        continueTask.timeout,
        'continue',
        abortController
      )

      // 7. 等待主结果
      let primary: ContinueResult
      try {
        primary = await continuePromise
      } catch (err) {
        // 主 Agent 失败，取消辅助 Agent 避免资源继续占用
        this.cancel(requestId)
        throw err
      }

      // 8. 2 秒快速合并窗口：等待辅助结果最多 2 秒
      let mergeTimer: NodeJS.Timeout | undefined
      try {
        const mergeResult = await Promise.race([
          Promise.allSettled([reasoningPromise, stylePromise]).then(() => 'all_done' as const),
          new Promise<'timeout'>((resolve) => {
            mergeTimer = setTimeout(() => resolve('timeout'), 2000)
          }),
        ])

        let reasoning: ReasoningResult | null = null
        let style: StyleResult | null = null
        let status: 'primary_done' | 'all_done'

        if (mergeResult === 'all_done') {
          // 2 秒内辅助 Agent 全部完成，获取结果
          reasoning = await reasoningPromise.catch(() => null)
          style = await stylePromise.catch(() => null)
          status = 'all_done'
        } else {
          // 2 秒超时，辅助结果异步合并到 pending 队列（不 await，后台继续）
          status = 'primary_done'
          reasoningPromise.then((r) => {
            if (r) this.aggregator.mergeAsync(requestId, r)
          })
          stylePromise.then((s) => {
            if (s) this.aggregator.mergeAsync(requestId, s)
          })
        }

        const duration = Date.now() - startTime
        logger.info(
          'orchestration',
          `编排完成: requestId=${requestId}, status=${status}, duration=${duration}ms`
        )

        return {
          requestId,
          primary,
          reasoning,
          style,
          status,
          duration,
        }
      } finally {
        if (mergeTimer) clearTimeout(mergeTimer)
      }
    } finally {
      this.activeTasks.delete(requestId)
    }
  }

  /**
   * 分解子任务：创建 3 个 AgentTask
   *
   * - continue：主续写任务，使用原始 model/temperature/maxTokens
   * - reasoning：推演任务，温度 +0.1 增加创意，maxTokens 上限 4096
   * - style：风格评估任务，温度 -0.2 增加确定性，maxTokens 上限 2048
   *
   * @param request  编排请求
   * @param _snapshot 上下文快照（只读，预留扩展用）
   * @param apiConfig API 配置（含 endpoint/apiKey/model 等）
   */
  private decomposeTasks(
    request: OrchestrationRequest,
    _snapshot: SnapshotData,
    apiConfig: ApiConfig
  ): {
    continueTask: AgentTask
    reasoningTask: AgentTask
    styleTask: AgentTask
  } {
    const { requestId, params, model, temperature, maxTokens } = request
    const timeout = 100000 // 小于 Worker 内部 120s 超时，避免竞态

    let weavedMessages: ChatMessage[] | undefined
    if (params.weaverInput) {
      const configStore = getConfigStore()
      params.weaverInput.customPrefixEnabled = configStore.get<boolean>('customPrefixEnabled', false)
      params.weaverInput.customSystemPrefix = configStore.get<string>('customSystemPrefix', '')
      const weaverOutput = weaveContext(params.weaverInput)
      weavedMessages = weaverOutput.messages
    }

    let enhancedInstruction = params.instruction
    const historyContext = this.aggregator.getHistoryContext()
    if (historyContext?.styleSuggestions && historyContext.styleSuggestions.length > 0) {
      enhancedInstruction = (enhancedInstruction || '') + '\n\n【上轮风格建议】\n' + historyContext.styleSuggestions.join('\n')
    }

    const baseParams = {
      context: params.context,
      instruction: enhancedInstruction,
      apiConfig,
      ...(weavedMessages ? { messages: weavedMessages } : {}),
    }

    const continueTask: AgentTask = {
      taskId: `${requestId}-continue`,
      type: 'continue',
      params: baseParams,
      model,
      temperature,
      maxTokens,
      timeout,
    }

    const reasoningTask: AgentTask = {
      taskId: `${requestId}-reasoning`,
      type: 'reasoning',
      params: { context: params.context, apiConfig },
      model,
      temperature: Math.min(temperature + 0.1, 1.0), // 推演用稍高温度增加创意
      maxTokens: Math.min(maxTokens, 4096),
      timeout,
    }

    const styleTask: AgentTask = {
      taskId: `${requestId}-style`,
      type: 'style',
      params: { context: params.context, apiConfig },
      model,
      temperature: Math.max(temperature - 0.2, 0), // 风格评估用低温度增加确定性
      maxTokens: Math.min(maxTokens, 2048),
      timeout,
    }

    return { continueTask, reasoningTask, styleTask }
  }

  /**
   * 获取 API 配置，用 request 的 model 覆盖配置中的 model
   */
  private getApiConfig(request: OrchestrationRequest): ApiConfig {
    const configStore = getConfigStore()
    const apiConfig = configStore.get<ApiConfig>('apiConfig', {} as ApiConfig)
    return {
      ...apiConfig,
      model: request.model || apiConfig.model,
    }
  }

  /**
   * 超时封装：Promise.race 竞争任务与超时
   *
   * @param promise    被封装的 Promise
   * @param timeoutMs  超时时间（毫秒）
   * @param agentType  Agent 类型（用于错误信息）
   * @returns 任务结果
   * @throws AgentTimeoutError 超时后抛出
   */
  private async runWithTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    agentType: string,
    abortController: AbortController
  ): Promise<T> {
    let timeoutId: NodeJS.Timeout | undefined
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        abortController.abort() // 超时联动 abort，终止 piscina 任务
        reject(new AgentTimeoutErrorClass(agentType, timeoutMs))
      }, timeoutMs)
    })

    try {
      return await Promise.race([promise, timeoutPromise])
    } finally {
      if (timeoutId) clearTimeout(timeoutId)
    }
  }

  /**
   * 取消编排请求的所有子任务
   *
   * 通过 pool.cancel 取消 3 个子任务（continue/reasoning/style）。
   * 已完成或已取消的任务会被 pool 忽略。
   */
  cancel(requestId: string): void {
    this.pool.cancel(`${requestId}-continue`)
    this.pool.cancel(`${requestId}-reasoning`)
    this.pool.cancel(`${requestId}-style`)
    logger.info('orchestration', `编排已取消: requestId=${requestId}`)
  }

  /**
   * 获取异步辅助结果（pending 队列中已合并的结果）
   *
   * @param requestId 编排请求 ID
   * @returns 推演和风格结果（可能为 null）
   */
  getAsyncResults(requestId: string) {
    return this.aggregator.getPendingResults(requestId)
  }

  /**
   * 关闭编排器
   *
   * 取消所有活跃任务。注意：pool 的 shutdown 由调用方（IPC 层）负责，
   * orchestrator 不直接关闭 pool。
   */
  async shutdown(): Promise<void> {
    for (const [requestId] of this.activeTasks) {
      this.cancel(requestId)
    }
    this.activeTasks.clear()
    logger.info('orchestration', 'AgentOrchestrator 已关闭')
  }
}
