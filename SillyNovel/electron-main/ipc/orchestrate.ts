// electron-main/ipc/orchestrate.ts
//
// 多 Agent 并发编排引擎 —— IPC 频道族
//
// 频道列表(4 个):
// - ai:orchestrate:start          — 启动编排(异步执行,立即返回 requestId)
// - ai:orchestrate:cancel         — 取消编排
// - ai:orchestrate:getAsyncResults — 获取异步辅助结果
// - ai:orchestrate:stats          — 获取 Worker 池统计
//
// 事件频道(由主进程主动推送到渲染进程):
// - ai:orchestrate:stream-chunk   — 主 Agent 流式分块
// - ai:orchestrate:primary-done   — 主 Agent 完成
// - ai:orchestrate:all-done       — 全部完成(含辅助 Agent 合并)
// - ai:orchestrate:error          — 编排错误

import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { logger } from '../services/Logger'
import { withErrorHandler, mapErrorToChinese } from '../ipc-utils'
import { AgentOrchestrator } from '../agents/orchestrator'
import { AgentWorkerPool } from '../agents/pool'
import { ResultAggregator } from '../agents/aggregator'
import type { OrchestrationRequest, PoolStats } from '../agents/types'
import type { IpcContext } from './types'

// ============================================================
// 模块级单例
// ============================================================

/** 编排服务单例(由 initOrchestration 创建,shutdownOrchestration 销毁) */
let orchestrator: AgentOrchestrator | null = null
/** Worker 池单例(由 initOrchestration 创建,shutdownOrchestration 销毁) */
let pool: AgentWorkerPool | null = null

// ============================================================
// 辅助函数
// ============================================================

/**
 * 安全发送 IPC 消息到渲染进程,避免渲染进程已销毁时抛 "Object has been destroyed" 异常
 */
function safeSend(sender: Electron.WebContents, channel: string, ...args: unknown[]): void {
  if (!sender.isDestroyed()) {
    try {
      sender.send(channel, ...args)
    } catch (err) {
      logger.warn('orchestration', `safeSend '${channel}' 失败: ${(err as Error).message}`)
    }
  }
}

// ============================================================
// IPC handler 注册
// ============================================================

/**
 * 注册 ai:orchestrate:* 频道的 IPC handler
 *
 * 频道列表(4 个):
 * - ai:orchestrate:start          — 启动编排
 * - ai:orchestrate:cancel         — 取消编排
 * - ai:orchestrate:getAsyncResults — 获取异步辅助结果
 * - ai:orchestrate:stats          — 获取 Worker 池统计
 *
 * @param ctx IPC 共享上下文
 */
function registerOrchestrationIpcHandlers(_ctx: IpcContext): void {
  // ========== ai:orchestrate:start ==========
  // 启动编排,立即返回 requestId 供渲染进程跟踪,异步执行并通过事件推送进度
  //
  // 参数:payload: OrchestrationRequest
  // 返回:{ success: true, requestId }
  // 事件:
  //   - ai:orchestrate:stream-chunk  — { requestId, chunk }
  //   - ai:orchestrate:primary-done  — { requestId, text }
  //   - ai:orchestrate:all-done      — { requestId, result }
  //   - ai:orchestrate:error         — { requestId, error }
  ipcMain.handle('ai:orchestrate:start', withErrorHandler(async (event, payload: OrchestrationRequest) => {
    if (!orchestrator) {
      return { success: false, error: '编排引擎未初始化' }
    }
    if (!payload || typeof payload !== 'object') {
      return { success: false, error: '编排请求参数无效' }
    }

    // 立即生成 requestId(若 payload 已带 requestId 则使用,否则生成)
    const requestId = payload.requestId || randomUUID()
    payload.requestId = requestId
    logger.info('orchestration', `ai:orchestrate:start requestId=${requestId}`)

    // 异步执行编排(不阻塞 invoke 返回),通过事件推送进度
    const sender = event.sender
    ;(async () => {
      try {
        const result = await orchestrator!.orchestrate(payload, (chunk) => {
          safeSend(sender, 'ai:orchestrate:stream-chunk', { requestId, chunk })
        })
        // 主 Agent 完成
        safeSend(sender, 'ai:orchestrate:primary-done', { requestId, text: result.primary.text })
        // 全部完成(含辅助 Agent 合并)
        safeSend(sender, 'ai:orchestrate:all-done', { requestId, result })
      } catch (err) {
        const rawMsg = (err as Error).message || '未知错误'
        const errorMsg = mapErrorToChinese(err)
        logger.error('orchestration', `编排失败 requestId=${requestId}: ${rawMsg}`, (err as Error).stack)
        safeSend(sender, 'ai:orchestrate:error', { requestId, error: errorMsg })
      }
    })()

    // 立即返回 requestId 供渲染进程跟踪
    return { success: true, requestId }
  }, '编排启动失败'))

  // ========== ai:orchestrate:cancel ==========
  // 取消编排请求的所有子任务(continue/reasoning/style)
  //
  // 参数:requestId: string
  // 返回:{ success: true } 或 { success: false, error: '任务不存在' }
  ipcMain.handle('ai:orchestrate:cancel', withErrorHandler((_event, requestId: string) => {
    if (!orchestrator) {
      return { success: false, error: '编排引擎未初始化' }
    }
    if (!requestId) {
      return { success: false, error: 'requestId 不能为空' }
    }
    logger.info('orchestration', `ai:orchestrate:cancel requestId=${requestId}`)
    try {
      orchestrator.cancel(requestId)
      return { success: true }
    } catch (err) {
      logger.warn('orchestration', `取消编排失败 requestId=${requestId}: ${(err as Error).message}`)
      return { success: false, error: '任务不存在' }
    }
  }, '取消编排失败'))

  // ========== ai:orchestrate:getAsyncResults ==========
  // 获取异步辅助结果(pending 队列中已合并的推演和风格结果)
  //
  // 参数:requestId: string
  // 返回:{ success: true, results: { reasoning, style } } 或 { success: false, error }
  ipcMain.handle('ai:orchestrate:getAsyncResults', withErrorHandler((_event, requestId: string) => {
    if (!orchestrator) {
      return { success: false, error: '编排引擎未初始化' }
    }
    if (!requestId) {
      return { success: false, error: 'requestId 不能为空' }
    }
    try {
      const results = orchestrator.getAsyncResults(requestId)
      return { success: true, results }
    } catch (err) {
      const errorMsg = mapErrorToChinese(err)
      logger.warn('orchestration', `获取异步结果失败 requestId=${requestId}: ${(err as Error).message}`)
      return { success: false, error: errorMsg }
    }
  }, '获取异步结果失败'))

  // ========== ai:orchestrate:stats ==========
  // 获取 Worker 池运行时统计
  //
  // 参数:无
  // 返回:{ success: true, stats: PoolStats }
  // 若 orchestrator 未初始化则返回空统计
  ipcMain.handle('ai:orchestrate:stats', withErrorHandler(() => {
    if (!orchestrator || !pool) {
      // orchestrator 未初始化,返回空统计
      const emptyStats: PoolStats = {
        threads: 0,
        idleThreads: 0,
        queueSize: 0,
        utilization: 0,
        needsDrain: false,
      }
      return { success: true, stats: emptyStats }
    }
    const stats = pool.getStats()
    return { success: true, stats }
  }, '获取编排统计失败'))
}

// ============================================================
// 初始化与关闭
// ============================================================

/**
 * 初始化编排引擎
 *
 * 若 orchestrator 已存在则先关闭再重建(避免重复初始化)。
 * 创建新的 AgentWorkerPool / ResultAggregator / AgentOrchestrator 实例,
 * 并注册 ai:orchestrate:* IPC handler。
 *
 * @param ctx IPC 共享上下文(预留扩展,当前未使用)
 */
export function initOrchestration(ctx: IpcContext): void {
  // 若已存在则先关闭(异步关闭不阻塞,正常启动流程不会触发此分支)
  if (orchestrator) {
    void orchestrator.shutdown().catch((err) => {
      logger.warn('orchestration', `关闭旧编排器失败: ${(err as Error).message}`)
    })
  }
  if (pool) {
    void pool.shutdown().catch((err) => {
      logger.warn('orchestration', `关闭旧 Worker 池失败: ${(err as Error).message}`)
    })
  }

  // 创建新实例
  pool = new AgentWorkerPool()
  const aggregator = new ResultAggregator()
  orchestrator = new AgentOrchestrator(pool, aggregator)

  // 注册 IPC handler
  registerOrchestrationIpcHandlers(ctx)
  logger.info('orchestration', '编排引擎已初始化')
}

/**
 * 关闭编排引擎
 *
 * 取消所有活跃任务并销毁 Worker 池。
 */
export async function shutdownOrchestration(): Promise<void> {
  try {
    if (orchestrator) {
      await orchestrator.shutdown()
      orchestrator = null
    }
    if (pool) {
      await pool.shutdown()
      pool = null
    }
    logger.info('orchestration', '编排引擎已关闭')
  } catch (err) {
    logger.error('orchestration', `关闭编排引擎失败: ${(err as Error).message}`, (err as Error).stack)
  }
}
