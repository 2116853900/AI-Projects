/**
 * O-10: 竞态保护工具 —— 用于丢弃异步操作中的过期结果
 * 用法:
 *   const guard = createRaceGuard()
 *   const myToken = guard.acquire()
 *   await someAsync()
 *   if (!guard.isValid(myToken)) return // 过期,丢弃结果
 */
export function createRaceGuard() {
  let token = 0
  return {
    acquire(): number { return ++token },
    isValid(t: number): boolean { return t === token }
  }
}
