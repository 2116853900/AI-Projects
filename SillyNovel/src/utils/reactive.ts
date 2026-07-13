/**
 * O-11: 响应式对象深拷贝工具 —— 将响应式对象转为纯对象，避免 IPC 序列化失败
 * 用法: const plain = toPlain(reactiveObj)
 *
 * Task 101: 使用 structuredClone 替代 JSON 序列化,保留 Date/Map/Set 等类型
 * (JSON.parse(JSON.stringify()) 会将 Date 转为字符串、丢失 Map/Set)
 * 先用 toRaw 解包 Vue reactive proxy,再 structuredClone 深拷贝
 * 如果 structuredClone 失败(可能因嵌套 proxy),回退到 JSON 方式
 */
import { toRaw, isProxy } from 'vue'

export function toPlain<T>(obj: T): T {
  const raw = isProxy(obj) ? toRaw(obj) : obj
  try {
    return structuredClone(raw)
  } catch {
    return JSON.parse(JSON.stringify(raw))
  }
}
