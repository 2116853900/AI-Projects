import { describe, it, expect, vi } from 'vitest'

// Mock Logger 以避免 electron 依赖在测试环境中加载
vi.mock('../../electron-main/services/Logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}))

import { Semaphore } from '../../electron-main/services/Semaphore'

// ============================================================
// Semaphore: 全局 LLM 并发控制信号量(FIFO + release 风格)
// 覆盖:acquire/release 配对 / 并发上限 / 下界保护 / setMax 动态调整 / abortSignal 中断
// ============================================================

describe('Semaphore', () => {
  it('acquire/release 配对:acquire 后 current 增加,release 后 current 减少', async () => {
    const sem = new Semaphore(3)

    expect(sem.acquired).toBe(0)

    await sem.acquire()
    expect(sem.acquired).toBe(1)

    await sem.acquire()
    expect(sem.acquired).toBe(2)

    sem.release()
    expect(sem.acquired).toBe(1)

    sem.release()
    expect(sem.acquired).toBe(0)
  })

  it('并发上限:maxConcurrency=3 时,第 4 个 acquire 进入等待队列', async () => {
    const sem = new Semaphore(3)

    // 消费全部 3 个名额
    await sem.acquire()
    await sem.acquire()
    await sem.acquire()
    expect(sem.acquired).toBe(3)
    expect(sem.waiting).toBe(0)

    // 第 4 个 acquire 应进入等待队列(不立即 resolve)
    let resolved = false
    const pendingPromise = sem.acquire().then(() => {
      resolved = true
    })

    // 让微任务队列跑一轮,确认尚未 resolve
    await Promise.resolve()
    expect(resolved).toBe(false)
    expect(sem.waiting).toBe(1)

    // release 后第 4 个 acquire 被唤醒
    sem.release()
    await pendingPromise

    expect(resolved).toBe(true)
    expect(sem.waiting).toBe(0)
    expect(sem.acquired).toBe(3)
  })

  it('下界保护:release 当 current=0 时不报错(warn 并 return)', () => {
    const sem = new Semaphore(3)

    expect(sem.acquired).toBe(0)

    // current=0 时 release 不应抛错
    expect(() => sem.release()).not.toThrow()

    // current 仍为 0(未下溢为负数)
    expect(sem.acquired).toBe(0)
  })

  it('setMax 动态调整:提升上限时唤醒等待者', async () => {
    const sem = new Semaphore(2)

    // 消费全部 2 个名额
    await sem.acquire()
    await sem.acquire()
    expect(sem.acquired).toBe(2)

    // 2 个 acquire 进入等待队列
    let p3Resolved = false
    let p4Resolved = false
    const p3 = sem.acquire().then(() => {
      p3Resolved = true
    })
    const p4 = sem.acquire().then(() => {
      p4Resolved = true
    })

    await Promise.resolve()
    expect(sem.waiting).toBe(2)

    // 提升上限到 4,应唤醒两个等待者
    sem.setMax(4)

    await p3
    await p4

    expect(p3Resolved).toBe(true)
    expect(p4Resolved).toBe(true)
    expect(sem.acquired).toBe(4)
    expect(sem.waiting).toBe(0)
  })

  it('abortSignal 中断:等待中的 acquire 被 abort 后抛出 AbortError', async () => {
    const sem = new Semaphore(1)

    // 消费唯一名额
    await sem.acquire()
    expect(sem.acquired).toBe(1)

    const controller = new AbortController()

    // 等待中的 acquire(应进入队列)
    const pendingPromise = sem.acquire(controller.signal)
    await Promise.resolve()
    expect(sem.waiting).toBe(1)

    // 中断信号
    controller.abort()

    // 应抛出 AbortError
    await expect(pendingPromise).rejects.toThrow()

    // 中断后应从队列移除
    expect(sem.waiting).toBe(0)
  })
})
