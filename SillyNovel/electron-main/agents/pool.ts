// electron-main/agents/pool.ts
//
// 多 Agent 并发编排引擎 —— Worker 池管理 + LLM 代理桥接
//
// 基于 piscina v5.2.0 封装 4 类 Agent Worker（distill/continue/reasoning/style）
// 的生命周期管理。Worker 不直接调用 LLM API（R-08 红线约束），通过 transferred
// MessagePort 向主进程发送 llm-request，由本池桥接到 LLMService。
//
// 通信架构：
//   主进程创建 MessageChannel(port1, port2)
//   → pool.run({ task, snapshot, commPort: port2 }, { transferList: [port2] })
//   → Worker 通过 commPort 发送 llm-request / chunk / 最终结果
//   → 主进程通过 port1 监听并处理（LLM 代理 / 流式回调）

import Piscina from 'piscina'
import { MessageChannel, type MessagePort } from 'worker_threads'
import { fileURLToPath } from 'node:url'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { logger } from '../services/Logger'
import { getLLMService } from '../services/LLMService'
import type { ApiConfig } from '../services/ConfigStore'
import type { AgentTask, AgentType, PoolStats, SnapshotData } from './types'

/** 活跃 Channel 追踪条目（shutdown/destroy 时关闭 port1） */
interface ActiveChannel {
  port1: MessagePort
  taskId: string
}

/**
 * AgentWorkerPool —— 多 Agent 并发编排引擎的 Worker 池
 *
 * 职责：
 * - 管理 piscina Worker 池（2~6 线程，30s 空闲超时）
 * - 通过 MessageChannel 桥接 Worker ↔ 主进程通信
 * - 代理 Worker 的 LLM 请求到 LLMService（R-08：Worker 不直接联网）
 * - 支持任务取消（AbortController）与优雅关闭
 */
export class AgentWorkerPool {
  private pool: Piscina
  /** 追踪活跃的 MessageChannel，shutdown/destroy 时关闭 */
  private activeChannels = new Set<ActiveChannel>()
  /** 追踪活跃的 AbortController（用于取消任务） */
  private activeAbortControllers = new Map<string, AbortController>()
  /** progress 回调映射（taskId → callback） */
  private progressCallbacks = new Map<string, (data: any) => void>()

  constructor() {
    this.pool = new Piscina({
      minThreads: 2,
      maxThreads: 6,
      idleTimeout: 30000,
      maxQueue: 'auto',
      concurrentTasksPerWorker: 1,
      // 不设 filename，因为每个任务用不同 worker 文件
      resourceLimits: {
        maxOldGenerationSizeMb: 512,
      },
    })

    this.pool.on('error', (err: Error) => {
      logger.error('orchestration', `Worker 池错误: ${(err as Error).message}`)
    })
    this.pool.on('needsDrain', () => {
      logger.warn('orchestration', 'Worker 池队列已满，需要排空')
    })
  }

  /**
   * 获取 Worker 文件路径
   *
   * 生产构建:vite 把 agents 打进 dist-electron/main.js，workers 在 dist-electron/workers/
   * 开发/未打包:可能在 dist-electron/agents/pool.js 或 electron-main/agents/pool.ts
   * 项目使用 asar: false，多候选路径兼容两种布局
   */
  private getWorkerPath(agentType: AgentType): string {
    // distill 类型的 Worker 文件是 distill-worker-entry.js（非 distill-worker.js）
    const filename = agentType === 'distill' ? 'distill-worker-entry.js' : `${agentType}-worker.js`
    const currentDir = path.dirname(fileURLToPath(import.meta.url))
    const candidates = [
      // main.js 与 workers/ 同级（生产打包）
      path.join(currentDir, 'workers', filename),
      // agents/pool.js 相对 workers/（若按目录输出）
      path.join(currentDir, '..', 'workers', filename),
      // 当前目录即 workers/
      path.join(currentDir, filename),
    ]
    return candidates.find((p) => fs.existsSync(p)) || candidates[0]
  }

  /**
   * 非流式任务执行
   *
   * 创建 MessageChannel，将 port2 transfer 给 Worker，
   * 通过 port1 监听 Worker 的 llm-request 并桥接到 LLMService。
   *
   * @param task     Agent 任务（含 taskId/type/params/model 等）
   * @param snapshot 上下文快照（只读，传给 Worker）
   * @returns Worker 的返回值（通过 piscina 标准机制回传）
   */
  async run<T>(task: AgentTask, snapshot: SnapshotData): Promise<T> {
    const { port1, port2 } = new MessageChannel()
    const channelRef: ActiveChannel = { port1, taskId: task.taskId }
    this.activeChannels.add(channelRef)

    // 创建 AbortController 用于取消
    const abortController = new AbortController()
    this.activeAbortControllers.set(task.taskId, abortController)

    // 监听 port1 处理 LLM 代理请求
    port1.on('message', (msg: any) => {
      if (msg.type === 'llm-request') {
        this.handleLlmRequest(port1, msg)
      } else if (msg.type === 'progress') {
        const cb = this.progressCallbacks.get(task.taskId)
        if (cb) cb(msg.data)
      }
    })
    port1.start()

    const workerPath = this.getWorkerPath(task.type)
    const taskData = { task, snapshot, commPort: port2 }

    try {
      const result = await this.pool.run(taskData, {
        filename: workerPath,
        // piscina v5 的 TransferList 条件类型在 @types/node v26 下解析为
        // StructuredSerializeOptions（因 MessagePort.postMessage 重载），
        // 与实际期望的 Transferable[] 不兼容，用类型断言绕过
        transferList: [port2] as any,
        signal: abortController.signal,
      })
      return result as T
    } finally {
      port1.close()
      this.activeChannels.delete(channelRef)
      this.activeAbortControllers.delete(task.taskId)
      this.progressCallbacks.delete(task.taskId)
    }
  }

  /**
   * 流式任务执行
   *
   * 与 run 类似，但额外监听 Worker 的 { type: 'chunk', data } 消息，
   * 实时回调 onChunk 供调用方展示流式输出。
   *
   * @param task     Agent 任务
   * @param snapshot 上下文快照
   * @param onChunk  流式分块回调
   * @returns Worker 的返回值
   */
  async runStream<T>(
    task: AgentTask,
    snapshot: SnapshotData,
    onChunk: (chunk: string) => void
  ): Promise<T> {
    const { port1, port2 } = new MessageChannel()
    const channelRef: ActiveChannel = { port1, taskId: task.taskId }
    this.activeChannels.add(channelRef)

    // 创建 AbortController 用于取消
    const abortController = new AbortController()
    this.activeAbortControllers.set(task.taskId, abortController)

    // 监听 port1：处理 LLM 代理请求 + 流式分块回调
    port1.on('message', (msg: any) => {
      if (msg.type === 'llm-request') {
        this.handleLlmRequest(port1, msg)
      } else if (msg.type === 'chunk') {
        onChunk(msg.data)
      } else if (msg.type === 'progress') {
        const cb = this.progressCallbacks.get(task.taskId)
        if (cb) cb(msg.data)
      }
    })
    port1.start()

    const workerPath = this.getWorkerPath(task.type)
    const taskData = { task, snapshot, commPort: port2 }

    try {
      const result = await this.pool.run(taskData, {
        filename: workerPath,
        // 同上：TransferList 类型断言绕过
        transferList: [port2] as any,
        signal: abortController.signal,
      })
      return result as T
    } finally {
      port1.close()
      this.activeChannels.delete(channelRef)
      this.activeAbortControllers.delete(task.taskId)
      this.progressCallbacks.delete(task.taskId)
    }
  }

  /**
   * LLM 代理桥接（处理 Worker 的 llm-request）
   *
   * Worker 通过 commPort 发送 { type: 'llm-request', payload: { requestId, messages, apiConfig, stream? } }，
   * 主进程调用 LLMService 并将结果通过 port 回传：
   * - 流式：llm-chunk（每个分块）→ llm-done（完成/错误）
   * - 非流式：llm-response（完成/错误）
   *
   * 异步处理，不阻塞 port 的消息监听。
   */
  private handleLlmRequest(port: MessagePort, msg: any): void {
    const { requestId, messages, apiConfig, stream, humanityLevel } = msg.payload

    // 异步处理，不阻塞消息监听
    ;(async () => {
      try {
        const llmService = getLLMService()

        if (stream) {
          // 流式调用：每个 chunk 实时回传
          let truncated = false
          const fullText = await llmService.callLLM(
            messages,
            apiConfig as ApiConfig,
            (chunk: string) => {
              this.safePostMessage(port, { type: 'llm-chunk', requestId, data: chunk })
            },
            undefined,  // abortSignal（暂不传，由 piscina abort 机制处理）
            humanityLevel,  // L2 扰动强度
            (t: boolean) => { truncated = t }  // 截断回调
          )
          this.safePostMessage(port, { type: 'llm-done', requestId, fullText, truncated })
        } else {
          // 非流式调用
          let truncated = false
          const text = await llmService.callLLM(
            messages,
            apiConfig as ApiConfig,
            undefined,
            undefined,
            humanityLevel,
            (t: boolean) => { truncated = t }
          )
          this.safePostMessage(port, { type: 'llm-response', requestId, text, truncated })
        }
      } catch (err) {
        const errorMsg = (err as Error).message
        logger.error('orchestration', `LLM 代理失败: ${errorMsg}`)
        if (stream) {
          this.safePostMessage(port, { type: 'llm-done', requestId, error: errorMsg })
        } else {
          this.safePostMessage(port, { type: 'llm-response', requestId, error: errorMsg })
        }
      }
    })()
  }

  /** 安全地向 port 发送消息，port 已关闭时静默记录 */
  private safePostMessage(port: MessagePort, msg: any): void {
    try {
      port.postMessage(msg)
    } catch (err) {
      const errMsg = (err as Error).message
      // port 已关闭是正常场景（Worker 已返回但 LLM 流仍在进行），静默记录
      if (errMsg.includes('ERR_CLOSED_MESSAGE_CHANNEL')) {
        logger.debug('orchestration', `port 已关闭，丢弃消息: ${msg.type}`)
      } else {
        logger.warn('orchestration', `postMessage 失败: ${errMsg}, type=${msg.type}`)
      }
    }
  }

  /** 注册 progress 回调（供 IPC handler 调用） */
  onProgress(taskId: string, callback: (data: any) => void): void {
    this.progressCallbacks.set(taskId, callback)
  }

  /**
   * 取消任务
   *
   * 通过 AbortController.abort() 触发 piscina 取消任务，
   * pool.run() 的 Promise 将以 AbortError reject。
   */
  cancel(taskId: string): void {
    const controller = this.activeAbortControllers.get(taskId)
    if (controller) {
      controller.abort()
      this.activeAbortControllers.delete(taskId)
      // 通过 port1 通知 Worker 主动终止（Worker 需监听 commPort 的 cancel 消息）
      for (const ch of this.activeChannels) {
        if (ch.taskId === taskId) {
          this.safePostMessage(ch.port1, { type: 'cancel', taskId })
        }
      }
      logger.info('orchestration', `任务已取消: taskId=${taskId}`)
    }
  }

  /**
   * 优雅关闭（等待活跃任务完成）
   *
   * 取消所有活跃任务 → 关闭所有活跃 channel → 销毁池
   */
  async shutdown(): Promise<void> {
    // 取消所有活跃任务
    for (const controller of this.activeAbortControllers.values()) {
      controller.abort()
    }
    this.activeAbortControllers.clear()

    // 关闭所有活跃 channel
    for (const ch of this.activeChannels) {
      try {
        ch.port1.close()
      } catch {
        // 忽略已关闭的 port
      }
    }
    this.activeChannels.clear()

    // 优雅关闭池
    await this.pool.destroy()
    logger.info('orchestration', 'AgentWorkerPool 已关闭')
  }

  /**
   * 立即销毁（紧急退出）
   *
   * 不等待活跃任务，直接关闭所有 channel 并销毁池。
   */
  destroy(): void {
    for (const ch of this.activeChannels) {
      try {
        ch.port1.close()
      } catch {
        // 忽略已关闭的 port
      }
    }
    this.activeChannels.clear()
    this.activeAbortControllers.clear()
    this.pool.destroy()
    logger.info('orchestration', 'AgentWorkerPool 已强制销毁')
  }

  /**
   * 获取池统计
   */
  getStats(): PoolStats {
    return {
      threads: this.pool.threads.length,
      idleThreads: this.pool.idleThreads,
      queueSize: this.pool.queueSize,
      utilization: this.pool.utilization,
      needsDrain: this.pool.needsDrain,
    }
  }
}
