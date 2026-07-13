// ============================================================
// transform 子目录通用工具函数
// ============================================================
// 存放 transform/ 内多个转换模块共享的纯函数,避免子目录向父级产生反向依赖。
// ============================================================

// 安全解析 JSON 数组字段,解析失败返回空数组
export function safeParseArray(text: string | null | undefined): any[] {
  if (!text) return []
  try {
    const parsed = JSON.parse(text)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
