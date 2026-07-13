/**
 * 带超时兜底的守卫锁工具。
 *
 * 解决问题: 当 IPC 调用卡死(主进程无响应/网络超时未触发)时,
 * isGenerating/isFormatting/isDistilling 等守卫条件永久持有,UI锁死。
 *
 * 用法:
 * ```ts
 * const guard = createGuardTimeout(
 *   (v) => { isGenerating.value = v },
 *   () => message.error('续写操作超时，已自动释放锁'),
 *   120_000
 * )
 * try {
 *   // ... 异步操作
 * } finally {
 *   guard.release()
 * }
 * ```
 *
 * 超时后: 自动释放锁(setter(false))并调用 onTimeout 回调通知用户。
 * 正常完成: release() 清除定时器并释放锁。
 */
export function createGuardTimeout(
  setter: (value: boolean) => void,
  onTimeout: () => void,
  timeoutMs = 120_000
): { release: () => void } {
  setter(true)
  let released = false
  const timer = setTimeout(() => {
    if (!released) {
      setter(false)
      onTimeout()
      console.error(`[GuardTimeout] 守卫超时释放 (${timeoutMs}ms)`)
    }
  }, timeoutMs)
  return {
    release() {
      if (released) return
      released = true
      clearTimeout(timer)
      setter(false)
    }
  }
}
