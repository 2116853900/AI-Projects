// electron-main/ipc-utils.ts
//
// ============================================================
// IPC handler 错误包裹工具(P1-15)
// ============================================================
// 用途:为 ipcMain.handle 注册的 handler 统一包裹 try-catch,
//   避免每个 handler 重复编写错误处理逻辑。
// 行为:
//   - 正常时透传 handler 返回值(不破坏现有返回格式)
//   - 异常时记录日志并返回标准化错误对象:
//     { success: false, error: '具体中文错误提示', code }
// ============================================================

import type { IpcMainInvokeEvent } from 'electron'
import { logger } from './services/Logger'
// A-13: mapErrorToChinese 提取到 utils/errorMapping.ts(纯函数,Worker 也可安全导入)
// Task 2: mapSqliteError 同样为纯函数,一并重新导出供 IPC 文件使用
export { mapErrorToChinese, mapSqliteError } from './utils/errorMapping'
import { mapErrorToChinese } from './utils/errorMapping'

// IPC 边界参数类型 inherently 动态（渲染进程传入），使用 any[] 是合理的
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IpcHandler = (event: IpcMainInvokeEvent, ...args: any[]) => Promise<unknown> | unknown

/**
 * 包裹 IPC handler,统一异常捕获与错误返回格式。
 *
 * @param handler  业务 handler,正常返回业务数据,异常时直接 throw
 * @param code     错误码,默认 INTERNAL_ERROR
 */
export function withErrorHandler(
  handler: IpcHandler,
  code: string = 'INTERNAL_ERROR'
): IpcHandler {
  return async (event, ...args) => {
    try {
      return await handler(event, ...args)
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      logger.error('ipc', `[IPC ${code}] ${errMsg}`, err instanceof Error ? err.stack : undefined)
      // H-01/H-02: 返回中文提示给渲染进程,原始错误消息仅记录日志,不暴露技术栈
      return { success: false, error: mapErrorToChinese(err), code }
    }
  }
}
