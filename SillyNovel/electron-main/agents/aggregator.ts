// electron-main/agents/aggregator.ts
// 结果聚合器：收集并行 Agent 的异步结果，按"主 Agent 优先"策略合并。
//
// 数据流：
// 1. 续写 Agent 的输出 → 直接返回给用户（主输出，由 orchestrator 处理）
// 2. 推演 Agent 的结果 → 存入 pending 队列 → 下一轮注入为上下文
// 3. 风格 Agent 的结果 → 存入 pending 队列 → 下一轮注入为风格修正建议

import { logger } from '../services/Logger'
import type {
  ReasoningResult,
  StyleResult,
  AgentResult,
  PendingResults,
  HistoryContext,
} from './types'

/**
 * 结果聚合器：收集并行 Agent 的异步结果，按"主 Agent 优先"策略合并。
 *
 * 核心策略：
 * - 最快结果优先：续写 Agent 完成即返回用户可见结果
 * - 延迟结果合并：推演和风格结果异步收集，存入 pending 队列
 * - 主 Agent 优先：续写输出为主，辅助结果作为"注释"附加
 * - 历史注入：下一轮创作请求时自动注入为上下文（保留最近 3 轮）
 */
export class ResultAggregator {
  /** pending 结果队列：requestId → { reasoning, style } */
  private pendingResults = new Map<string, PendingResults>()

  /** 历史辅助结果（用于下一轮注入） */
  private historyResults: PendingResults[] = []

  /** 保留最近 N 轮的辅助结果 */
  private readonly maxHistory = 3

  /**
   * 异步合并辅助 Agent 的结果。
   * 在辅助 Agent 完成后调用，不阻塞主输出。
   *
   * @param requestId 编排请求 ID
   * @param result 辅助 Agent 的结果（reasoning 或 style）
   */
  mergeAsync(requestId: string, result: AgentResult): void {
    let pending = this.pendingResults.get(requestId)
    if (!pending) {
      pending = {
        requestId,
        reasoning: null,
        style: null,
        completedAt: null,
        createdAt: Date.now(),
      }
      this.pendingResults.set(requestId, pending)
    }

    if (result.type === 'reasoning') {
      pending.reasoning = result as ReasoningResult
    } else if (result.type === 'style') {
      pending.style = result as StyleResult
    }

    logger.debug('orchestration', `Aggregator.mergeAsync: requestId=${requestId}, type=${result.type}`)

    // 如果两个辅助结果都到了，标记完成并移入历史
    if (pending.reasoning && pending.style) {
      pending.completedAt = Date.now()
      this.historyResults.push(pending)
      // 限制历史长度
      if (this.historyResults.length > this.maxHistory) {
        this.historyResults.shift()
      }
      this.pendingResults.delete(requestId)
      logger.info('orchestration', `Aggregator: 所有辅助结果已合并, requestId=${requestId}`)
    }
  }

  /**
   * 获取 pending 结果（辅助 Agent 已完成但未被消费的结果）。
   *
   * @param requestId 编排请求 ID
   * @returns 完整的 pending 条目（含 reasoning/style/completedAt 等），无 pending 时返回 null
   */
  getPendingResults(requestId: string): PendingResults | null {
    return this.pendingResults.get(requestId) ?? null
  }

  /**
   * 获取历史辅助结果（用于下一轮创作注入为上下文）。
   *
   * 返回最近一轮的推演和风格结果，作为：
   * - 推演结果 → 注入为角色状态更新提示
   * - 风格结果 → 注入为风格修正建议
   *
   * @returns 角色状态更新和风格建议（可能为 null）
   */
  getHistoryContext(): HistoryContext {
    if (this.historyResults.length === 0) {
      return { characterUpdates: null, styleSuggestions: null }
    }
    const latest = this.historyResults[this.historyResults.length - 1]
    return {
      characterUpdates: latest.reasoning?.characterUpdates ?? null,
      styleSuggestions: latest.style?.suggestions ?? null,
    }
  }

  /**
   * 清理过期的 pending 结果（超时未完成的辅助 Agent）。
   * 在每次编排开始时调用。
   *
   * @param maxAgeMs 最大存活时间（毫秒），默认 5 分钟
   */
  cleanup(maxAgeMs: number = 300000): void {
    const now = Date.now()
    let cleaned = 0
    for (const [requestId, pending] of this.pendingResults) {
      if (now - pending.createdAt > maxAgeMs) {
        logger.warn('orchestration', `Aggregator.cleanup: 清理过期结果, requestId=${requestId}, age=${now - pending.createdAt}ms`)
        this.pendingResults.delete(requestId)
        cleaned++
      }
    }
    if (cleaned > 0) {
      logger.info('orchestration', `Aggregator.cleanup: 清理了 ${cleaned} 个过期 pending 结果`)
    }
  }
}
