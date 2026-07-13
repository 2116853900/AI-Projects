// electron-main/utils/dynamicTimeout.ts
//
// ============================================================
// 动态超时计算(Task 5)
// ============================================================
// 纯函数模块,无副作用依赖。主进程与 Worker Thread 均可安全导入
// (Worker 受 R-08 红线约束,禁止导入 services/ 下的模块)。
//
// 公式:
//   baseTimeoutMs = 30000 + Math.floor(textLength / 500) * 10000 + Math.floor(maxTokens / 4096) * 30000
//   timeoutMs = isLocal ? baseTimeoutMs * LOCAL_MODEL_TIMEOUT_MULTIPLIER : baseTimeoutMs
//   return Math.min(timeoutMs, 600000)
//
// 示例(maxTokens=4096):
//   - 500 字:  云端 70000ms, 本地 210000ms
//   - 3000 字: 云端 120000ms, 本地 360000ms
//   - 5000 字: 云端 160000ms, 本地 480000ms
//
// 示例(maxTokens=16384):
//   - 5000 字: 云端 250000ms, 本地 600000ms(触顶)
// ============================================================

/**
 * 本地模型超时倍数(Task 50)
 *
 * 本地模型(Ollama 等)推理速度较云端慢,超时时间按此倍数放大。
 * 项目约束:本地模型超时时间为云端模型的 3 倍。
 * 后续可从 ConfigStore 读取以支持运行时配置。
 */
export const LOCAL_MODEL_TIMEOUT_MULTIPLIER = 3

/**
 * 根据输入文本长度与模型提供者(本地/云端)计算 LLM 调用超时时间。
 *
 * 每 500 字增加 10 秒超时,每 4096 tokens 输出增加 30 秒超时,本地模型在此基础上 LOCAL_MODEL_TIMEOUT_MULTIPLIER 倍(推理较慢)。上限 600 秒。
 *
 * @param textLength 输入文本长度(字符数)
 * @param isLocal    是否为本地模型(Ollama 等)
 * @param maxTokens  最大输出 tokens(可选,默认 4096)
 * @returns 超时时间(毫秒)
 */
export function computeDynamicTimeout(textLength: number, isLocal: boolean, maxTokens?: number): number {
  // 防御负值:Math.floor(负数/500) 会产生负增量,导致 baseTimeoutMs 低于最小超时 30000
  const safeTextLength = Math.max(0, textLength)
  const safeMaxTokens = Math.max(0, maxTokens || 4096)
  const baseTimeoutMs = 30000 + Math.floor(safeTextLength / 500) * 10000 + Math.floor(safeMaxTokens / 4096) * 30000
  const result = isLocal ? baseTimeoutMs * LOCAL_MODEL_TIMEOUT_MULTIPLIER : baseTimeoutMs
  return Math.min(result, 600000)
}
