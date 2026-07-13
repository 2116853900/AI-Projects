// electron-main/services/context-weaver/worldbookSelector.ts
// H0001 修复: 从 ContextWeaver 提取的世界书触发选择逻辑
// 职责: 从全部世界书条目中筛选被触发的条目(P0强制 + 关键词触发 + 强制引用)
// ContextWeaver 仅负责消息编排,不再包含此业务逻辑

import type {
  WorldbookEntry,
  ContextWeaverInput,
} from '../../types'
import { logger } from '../Logger'
import { MODULE_NAME, isTriggered } from './utils'

/**
 * 触发世界书条目收集
 * P0 宪法层每轮强制携带,绕过 isTriggered 检查;其余条目走关键词/场景标签触发判定。
 * 创作模块:强制引用的世界书条目(无论触发词是否命中都强制注入,基于 entry.id 去重)
 */
export function triggerWorldbookEntries(
  input: ContextWeaverInput,
  safeWorldbookEntries: WorldbookEntry[],
  triggerContext: { userInput: string; history: string[]; sceneLocation?: string }
): WorldbookEntry[] {
  const triggeredEntries: WorldbookEntry[] = []
  for (const entry of safeWorldbookEntries) {
    if (entry.priority === 'p0') {
      triggeredEntries.push(entry)
      continue
    }
    if (isTriggered(entry, triggerContext)) {
      triggeredEntries.push(entry)
    }
  }
  logger.debug(MODULE_NAME, `触发世界书条目数:${triggeredEntries.length}/${safeWorldbookEntries.length}`)

  // 创作模块:强制引用的世界书条目(无论触发词是否命中都强制注入,基于 entry.id 去重)
  const forcedIds = input.forcedWorldbookEntryIds
  if (Array.isArray(forcedIds) && forcedIds.length > 0) {
    const existingIds = new Set(triggeredEntries.map(e => e.id).filter(Boolean))
    for (const entry of safeWorldbookEntries) {
      if (entry.id && forcedIds.includes(entry.id) && !existingIds.has(entry.id)) {
        triggeredEntries.push(entry)
        existingIds.add(entry.id)
      }
    }
    logger.debug(MODULE_NAME, `强制引用世界书条目后总数:${triggeredEntries.length}`)
  }

  return triggeredEntries
}
