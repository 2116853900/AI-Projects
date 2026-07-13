// electron-main/ipc/helpers.ts
// Task 7: IPC 模块拆分 —— 跨 IPC 文件共享的辅助函数
// ============================================================
// 从 main.ts 提取的纯函数/工具函数,供多个 ipc/*.ts 文件复用。
// main.ts 中的同名函数在其 handler 迁移完毕后可移除。
// ============================================================

import { app } from 'electron'
import type { WebContents } from 'electron'
import * as path from 'path'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'

// 默认项目 ID(用户未配置 lastOpenedProjectId 时使用)
export const DEFAULT_PROJECT_ID = 'default-project'
const DEFAULT_PROJECT_NAME = '默认项目'

/**
 * 安全发送 IPC 消息到渲染进程,避免渲染进程已销毁时抛 "Object has been destroyed" 异常
 */
export function safeSend(sender: WebContents, channel: string, ...args: any[]): void {
  if (!sender.isDestroyed()) {
    try {
      sender.send(channel, ...args)
    } catch (err) {
      logger.warn('ipc', `safeSend '${channel}' 失败: ${(err as Error).message}`)
    }
  }
}

/**
 * P1-10: 检查错误是否为磁盘空间不足(ENOSPC 或 SQLite SQLITE_FULL)。
 * 若是返回中文错误提示,否则返回 null。
 * L-11: 补充 SQLITE_FULL 错误码检测(SQLite 内部磁盘配额或数据库满时返回)。
 */
export function diskFullError(err: unknown): string | null {
  const e = err as NodeJS.ErrnoException
  if (e?.code === 'ENOSPC') {
    return '磁盘空间不足，请清理磁盘后重试'
  }
  // L-11: SQLite SQLITE_FULL 错误码(数据库已满或超出配额)
  const msg = (err as Error)?.message || ''
  if (msg.includes('SQLITE_FULL') || msg.includes('database or disk is full')) {
    return '磁盘空间不足，请清理磁盘后重试'
  }
  return null
}

/**
 * 确保默认项目存在于 projects 表中
 * 若不存在则创建,若已存在则跳过(幂等操作)
 * @param db 数据库服务实例
 * @returns 默认项目 ID
 */
export function ensureDefaultProject(db = getDatabaseService()): string {
  try {
    const existing = db.queryOne<{ id: string }>(
      'SELECT id FROM projects WHERE id = ? AND is_deleted = 0',
      [DEFAULT_PROJECT_ID]
    )
    if (!existing) {
      const now = Date.now()
      db.execute(
        `INSERT INTO projects (id, name, path, created_at, updated_at, word_count, target_word_count, current_chapter_id, current_volume_id, settings, is_deleted)
         VALUES (?, ?, '', ?, ?, 0, 200000, NULL, NULL, NULL, 0)`,
        [DEFAULT_PROJECT_ID, DEFAULT_PROJECT_NAME, now, now]
      )
      logger.info('db', `默认项目已创建: id=${DEFAULT_PROJECT_ID}, name=${DEFAULT_PROJECT_NAME}`)
    }
  } catch (err) {
    logger.error('db', `确保默认项目失败: ${(err as Error).message}`, (err as Error).stack)
  }
  return DEFAULT_PROJECT_ID
}

/**
 * 规范化 projectId:若为空/undefined 则返回默认项目 ID,并确保默认项目存在
 * @param projectId 原始 projectId
 * @returns 有效的 projectId
 */
export function normalizeProjectId(projectId: string | null | undefined): string {
  if (!projectId || typeof projectId !== 'string' || projectId.trim() === '') {
    return ensureDefaultProject()
  }
  return projectId
}

/**
 * 校验文件路径是否安全(防止路径遍历攻击)
 * 规则:
 * 1. 必须是非空字符串
 * 2. 规范化后必须位于 userData 目录下
 * 3. 原始输入不得包含 ".."(防止遍历攻击)
 *
 * 注意:app.getPath('userData') 必须在 app ready 后才能调用,
 * 但 IPC handler 都在 ready 后注册,所以安全。
 * @param filePath 待校验的文件路径
 * @returns 是否安全
 */
export function isPathSafe(filePath: string): boolean {
  if (!filePath || typeof filePath !== 'string') return false
  // 规范化路径
  const resolved = path.resolve(filePath)
  const userDataRoot = app.getPath('userData')
  // 必须在 userData 目录下
  if (!resolved.startsWith(userDataRoot)) return false
  // 拒绝包含 .. 的原始输入(防止遍历攻击)
  if (filePath.includes('..')) return false
  return true
}
