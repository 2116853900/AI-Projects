// electron-main/utils/humanityLevel.ts
//
// ============================================================
// aiLevel ↔ humanityLevel 转换(A-10)
// ============================================================
// 用途:将 aiLevel 字符串枚举映射为 humanityLevel 数值
//
// 关系:
//   - aiLevel 控制 L1 去AI指令选择与 L3 后处理触发
//   - humanityLevel 控制 L2 扰动幅度(temperature 抖动、frequency/presence_penalty 基准映射)
//
// 注意:
//   - 本文件为纯函数,不依赖 Logger(Worker 红线:禁止导入 services)
//   - 主进程与渲染进程均通过此函数统一转换,避免前端重复传递 humanityLevel 数值
// ============================================================

/**
 * 将 aiLevel 字符串枚举映射为 humanityLevel 数值
 * aiLevel 控制 L1 去AI指令选择与 L3 后处理触发
 * humanityLevel 控制 L2 扰动幅度（temperature 抖动、frequency/presence_penalty 基准映射）
 */
export function humanityLevelToNumber(level: 'off' | 'light' | 'medium' | 'heavy'): number {
  switch (level) {
    case 'heavy':
      return 1.0
    case 'medium':
      return 0.6
    case 'off':
      return 0
    case 'light':
    default:
      return 0.3
  }
}
