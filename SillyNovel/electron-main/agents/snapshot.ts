// electron-main/agents/snapshot.ts
// 上下文快照：创建角色卡 + 世界书 + 风格指纹的只读深拷贝副本
// 四层隔离保障：structuredClone（数据层）+ Object.freeze（接口层）+ Readonly<T>（类型层）+ piscina workerData 克隆（传输层）

import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import type { CharacterCard, WorldbookEntry, StyleFingerprint, StyleRole } from '../types'
import type { SnapshotData } from './types'

/**
 * 上下文快照：创建角色卡 + 世界书 + 风格指纹的只读深拷贝副本。
 *
 * 设计要点：
 * - 深拷贝（structuredClone）确保 Worker 间无共享引用
 * - 只读——Worker 不能修改快照内容，只能读取
 * - 快照在编排开始时创建一次，分发给所有并行 Agent
 * - 快照数据随 piscina 的 workerData 自动克隆传递给 Worker 线程
 */
export class ContextSnapshot {
  public readonly characterCard: Readonly<CharacterCard | null>
  public readonly worldBook: Readonly<WorldbookEntry[]>
  public readonly styleFingerprint: Readonly<StyleFingerprint | null>
  public readonly createdAt: number

  private constructor(
    characterCard: CharacterCard | null,
    worldBook: WorldbookEntry[],
    styleFingerprint: StyleFingerprint | null
  ) {
    // structuredClone 创建深拷贝，确保隔离
    // Object.freeze 冻结对象，防止运行时修改
    this.characterCard = characterCard ? Object.freeze(structuredClone(characterCard)) : null
    this.worldBook = Object.freeze(structuredClone(worldBook) as WorldbookEntry[])
    this.styleFingerprint = styleFingerprint ? Object.freeze(structuredClone(styleFingerprint)) : null
    this.createdAt = Date.now()
  }

  /**
   * 从数据库创建快照。
   * 在编排开始时调用一次，创建后分发给所有 Worker。
   *
   * @param params.novelId 项目 ID（对应数据库 project_id）
   * @param params.chapterId 章节 ID（当前预留，可用于未来章节级快照）
   */
  static async create(params: {
    novelId: string
    chapterId: string
  }): Promise<ContextSnapshot> {
    const db = getDatabaseService()
    const { novelId } = params

    logger.debug('orchestration', `ContextSnapshot.create novelId=${novelId}, chapterId=${params.chapterId}`)

    // 从 SQLite 数据库读取当前创作上下文
    // 查询主角角色卡（取第一个主角，或第一个角色作为代表）
    const characters = db.query<CharacterCard>(
      'SELECT * FROM characters WHERE project_id = ? AND is_deleted = 0 ORDER BY created_at ASC',
      [novelId]
    )
    const characterCard = characters.length > 0 ? characters[0] : null

    // 查询世界书条目
    const worldBook = db.query<WorldbookEntry>(
      'SELECT * FROM worldbook_entries WHERE project_id = ? AND is_deleted = 0 ORDER BY priority ASC, created_at ASC',
      [novelId]
    )

    // 查询风格角色（取第一个风格作为代表）
    const styleRoles = db.query<StyleRole>(
      'SELECT * FROM style_roles WHERE project_id = ? AND is_deleted = 0 ORDER BY created_at ASC',
      [novelId]
    )
    // 从 style_roles 提取 styleFingerprint（StyleRole.styleFingerprint 为已解析对象）
    let styleFingerprint: StyleFingerprint | null = null
    if (styleRoles.length > 0) {
      const styleRole = styleRoles[0]
      try {
        // StyleRole 接口使用 camelCase 字段 styleFingerprint（数据库列 style_fingerprint_json 已在 IPC 层解析）
        if (styleRole.styleFingerprint) {
          styleFingerprint = structuredClone(styleRole.styleFingerprint) as StyleFingerprint
        }
      } catch (err) {
        logger.warn('orchestration', `ContextSnapshot: 复制 styleFingerprint 失败: ${(err as Error).message}`)
      }
    }

    logger.info('orchestration', `ContextSnapshot.create 成功: characters=${characters.length}, worldbook=${worldBook.length}, styleFingerprint=${styleFingerprint ? 'yes' : 'no'}`)

    return new ContextSnapshot(characterCard, worldBook, styleFingerprint)
  }

  /**
   * 获取只读视图（Worker 端使用）。
   * 返回一个不允许修改的代理对象。
   */
  readonly(): SnapshotData {
    return {
      characterCard: this.characterCard,
      worldBook: this.worldBook,
      styleFingerprint: this.styleFingerprint,
    }
  }
}
