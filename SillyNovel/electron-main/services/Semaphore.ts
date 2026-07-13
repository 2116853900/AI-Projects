// electron-main/services/Semaphore.ts
//
// 并发控制信号量(Task 4: 统一 Semaphore 实现)
//
// 设计目的:
// - 为所有异步并发控制场景提供统一的 Semaphore 实现
// - main.ts 的 aiSemaphore 与 LLMService.ts 的 cloudSemaphore/localSemaphore 均使用此实现
// - acquire():Promise<void> —— 获取一个名额,无返回值;名额不足时进入 FIFO 等待队列
// - release():void         —— 显式释放一个名额,并唤醒队首等待者
// - setMax(n):void         —— 运行时调整最大并发数

import { logger } from './Logger'

const MODULE_NAME = 'semaphore-global'

/**
 * 全局并发信号量(P1-09)
 *
 * 用于限制 LLMService 内所有 fetch 路径(流式 / 非流式 / Anthropic)的并发请求数。
 * 采用 FIFO 队列保证公平性;release 时唤醒队首等待者。
 */
export class Semaphore {
  /** 当前已获取的并发数 */
  private current = 0
  /** 等待队列(FIFO),存储 acquire() 的 resolver */
  private queue: Array<() => void> = []
  /** 最大并发数 */
  maxConcurrency: number

  constructor(maxConcurrency: number) {
    this.maxConcurrency = maxConcurrency
    logger.info(MODULE_NAME, `globalSemaphore created with maxConcurrency=${maxConcurrency}`)
  }

  /**
   * 获取一个并发名额
   *
   * - 若 current < maxConcurrency,立即自增 current 并返回
   * - 否则进入 FIFO 等待队列,被 release/setMax 唤醒后返回
   *   (名额由唤醒方代为占用,此处不再自增 current,避免双重计数)
   * - 支持可选 abortSignal:中断时从队列移除并抛出 AbortError(为后续 Task 8 准备)
   */
  async acquire(abortSignal?: AbortSignal): Promise<void> {
    // Task 38 (DYN-0039): 在获取名额前检查 abort 信号
    // 若信号已 abort,直接拒绝,避免占用名额后才发现应取消(浪费名额)
    if (abortSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    if (this.current < this.maxConcurrency) {
      this.current++
      return
    }
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        const idx = this.queue.indexOf(resolve)
        if (idx >= 0) this.queue.splice(idx, 1)
        reject(new DOMException('Aborted', 'AbortError'))
      }
      this.queue.push(resolve)
      abortSignal?.addEventListener('abort', onAbort, { once: true })
    })
    // 被唤醒后不再 current++,名额由 release/setMax 代为占用
  }

  /**
   * 释放一个并发名额
   *
   * - 下界保护:current <= 0 时抛出 Error(DYN-0041),暴露重复 release bug
   * - 自减 current
   * - 若队列中有等待者,唤醒队首并自增 current(名额转移给该等待者)
   */
  release(): void {
    if (this.current <= 0) {
      // Task 39 (DYN-0041): 重复 release 改为 throw,避免 warn 掩盖 bug
      throw new Error(`Semaphore released too many times (max=${this.maxConcurrency}, current=${this.current})`)
    }
    this.current--
    const next = this.queue.shift()
    if (next) {
      this.current++   // 名额转移给等待者
      next()
    }
  }

  /**
   * 运行时调整最大并发数
   *
   * 典型场景:切换到本地模型时调用 setMax(10) 提升并发上限。
   * 已等待的请求不受影响(只会更快被唤醒);当前已持有的请求也不受影响。
   *
   * 提升上限时,循环唤醒队首等待者并为每个等待者自增 current(名额转移),
   * 被唤醒的 acquire 不再自增 current,避免双重计数。
   */
  setMax(n: number): void {
    const old = this.maxConcurrency
    this.maxConcurrency = n
    logger.info(MODULE_NAME, `Semaphore maxConcurrency updated: ${old} -> ${n}`)

    // 提升上限时,尝试唤醒可能因旧上限而排队的等待者
    // (降低上限时不主动抢占已持有名额,仅影响后续 acquire)
    while (this.current < this.maxConcurrency && this.queue.length > 0) {
      const next = this.queue.shift()
      if (next) {
        this.current++   // 新增名额交给等待者
        next()
      }
    }
  }

  /** 当前已获取的并发数(诊断用) */
  get acquired(): number {
    return this.current
  }

  /** 当前队列等待数(诊断用) */
  get waiting(): number {
    return this.queue.length
  }
}
