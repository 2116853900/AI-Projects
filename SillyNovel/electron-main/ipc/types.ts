// electron-main/ipc/types.ts
// Task 7: IPC 模块拆分 —— 共享上下文类型定义
// ============================================================
// IpcContext: 各 IPC handler 注册函数接收的共享上下文,
// 封装 main.ts 中的全局状态(mainWindow / abortControllers / importMetaCache / aiSemaphore),
// 避免各 ipc/*.ts 文件直接访问 main.ts 的模块级变量。
// ============================================================

import type { BrowserWindow } from 'electron'
import type { Semaphore } from '../services/Semaphore'
import type { ProjectImportMeta } from '../types'

/**
 * IPC handler 共享上下文。
 * 由 main.ts 的 registerIpcHandlers() 构造并传递给各 registerXxxIpcHandlers(ctx) 函数。
 */
export interface IpcContext {
  /** 主窗口实例(可能为 null,dialog 调用时需非空断言) */
  mainWindow: BrowserWindow | null
  /** 全局 AI 任务 AbortController 映射(用于取消流式调用) */
  abortControllers: Map<string, AbortController>
  /** 导入 meta 缓存(避免 project:import-confirm 重复读取 ZIP 解析 meta) */
  importMetaCache: Map<string, { meta: ProjectImportMeta; timer: NodeJS.Timeout }>
  /** 全局 AI 并发信号量(普通场景 max=3) */
  aiSemaphore: Semaphore
  /** Task 24 (DYN-0040): 剧场模式独立并发信号量(max=2),与 aiSemaphore 隔离避免互相阻塞 */
  theaterSemaphore: Semaphore
}
