// electron-main/services/context-weaver/user-message.ts
// ContextWeaver user 消息构建函数(从 ContextWeaver.ts 拆分,O-16)

import type {
  WorldbookEntry, WorldbookRelation, ContextWeaverInput
} from '../../types'
import { logger } from '../Logger'
import {
  MODULE_NAME, findCharacterByKey
} from './utils'
import {
  buildSceneState, getCharacterPlaceholderText
} from './system-builders'
import {
  generateArbitrationHints
} from './arbitration'

/**
 * 替换占位符
 * 顺序:{{char:xxx}} → {{char}} → {{scene}} → {{style}} → 自定义占位符
 * @param text 原始文本
 * @param input 上下文输入
 */
export function replacePlaceholders(text: string, input: ContextWeaverInput): string {
  // 防御性检查:text 为 undefined/null 时使用空字符串,避免 .replace() 崩溃
  if (text == null) {
    logger.warn(MODULE_NAME, 'replacePlaceholders 接收到空文本,使用空字符串兜底')
    text = ''
  }
  // 防御性检查:input 为 undefined 时使用空对象兜底
  const safeInput: ContextWeaverInput = input || {
    projectId: '', chapterId: '', scene: { chapterId: '', chapterTitle: '', location: '', presentCharacters: [], mode: 'ask' },
    activeCharacters: [], worldbookEntries: [], history: [], userInput: '', aiLevel: 'light',
  }
  // 确保 activeCharacters 为数组
  const safeCharacters = Array.isArray(safeInput.activeCharacters) ? safeInput.activeCharacters : []

  const sceneState = buildSceneState(safeInput.scene)

  let result = text

  // 1. {{char:xxx}} - 指定角色(ID 或名称)
  result = result.replace(/\{\{char:(.+?)\}\}/g, (match, key: string) => {
    const trimmedKey = String(key).trim()
    const char = findCharacterByKey(safeCharacters, trimmedKey)
    if (!char) {
      logger.warn(MODULE_NAME, `占位符 {{char:${trimmedKey}}} 未找到匹配角色,保留原占位符`)
      return match
    }
    return getCharacterPlaceholderText(char)
  })

  // 2. {{char}} - 第一个激活角色
  result = result.replace(/\{\{char\}\}/g, () => {
    if (safeCharacters.length === 0) {
      logger.warn(MODULE_NAME, '占位符 {{char}} 无可用角色,保留原占位符')
      return '{{char}}'
    }
    return getCharacterPlaceholderText(safeCharacters[0])
  })

  // 3. {{scene}} - 场景状态
  result = result.replace(/\{\{scene\}\}/g, sceneState)

  // 4. {{style}} - 风格角色描述
  result = result.replace(/\{\{style\}\}/g, safeInput.styleRole?.description || '')

  // 5. 自定义占位符(来自 input.placeholders)
  if (safeInput.placeholders) {
    for (const [key, value] of Object.entries(safeInput.placeholders)) {
      // 转义 key 中的正则特殊字符
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const pattern = new RegExp(`\\{\\{${escapedKey}\\}\\}`, 'g')
      result = result.replace(pattern, value)
    }
  }

  return result
}

/**
 * 构建 user 消息中非 history 部分的字符串数组（场景 + author_note 世界书 + P2 关系 + 裁决链 + 用户输入）
 * 提取公共逻辑,供 userNonHistoryParts(token 估算)与 userParts(实际消息拼接)复用,避免 DRY 违反
 * @param sceneState 场景状态文本(buildSceneState 返回值,始终非空)
 * @param authorNoteEntries injectPos=author_note 的世界书条目(已排序)
 * @param matchedRelations 当前场景匹配的 P2 关系网络
 * @param p0Entries priority=p0 的世界书条目(含 system 与 author_note 位置,供裁决链判定)
 * @param userInputProcessed 经占位符替换与 rewrite 改写后的用户输入
 * @returns 按顺序拼接的字符串数组,调用方用 '\n\n' join 后用于 token 估算或实际消息
 */
export function buildUserNonHistoryParts(
  sceneState: string,
  authorNoteEntries: WorldbookEntry[],
  matchedRelations: WorldbookRelation[],
  p0Entries: WorldbookEntry[],
  userInputProcessed: string,
): string[] {
  const parts: string[] = []
  if (sceneState) {
    parts.push(sceneState)
  }
  for (const entry of authorNoteEntries) {
    if (entry.priority === 'p0') {
      // P0 宪法层:专属前缀,并注入典型行为
      parts.push(`【P0 宪法·${entry.title}】${entry.content}${entry.typicalBehavior ? '\n典型行为：' + entry.typicalBehavior : ''}`)
    } else if (entry.priority === 'p1' && entry.sceneTag) {
      // P1 场景层:注入场景标签 + 自动触发行为列表
      const p1Parts: string[] = [`【P1 场景·${entry.sceneTag}】`]
      if (entry.content) p1Parts.push(entry.content)
      if (Array.isArray(entry.triggerBehaviors) && entry.triggerBehaviors.length > 0) {
        p1Parts.push(`触发行为：${entry.triggerBehaviors.filter(b => b?.trim()).join('；')}`)
      }
      parts.push(p1Parts.join('\n'))
    } else if (entry.priority === 'p1') {
      // P1 通用层:无 sceneTag,使用 P1 通用前缀
      parts.push(`【P1 通用·${entry.title}】${entry.content}`)
    } else {
      parts.push(`【作者提醒：${entry.title}】${entry.content}`)
    }
  }
  // P2 关系网络注入:遍历 matchedRelations,注入关系互动模式
  for (const rel of matchedRelations) {
    const relParts: string[] = [`【P2 关系·${rel.charAName}↔${rel.charBName}】`]
    if (rel.publicPattern?.trim()) relParts.push(`公众场合：${rel.publicPattern.trim()}`)
    if (rel.privatePattern?.trim()) relParts.push(`私下场合：${rel.privatePattern.trim()}`)
    if (rel.inertiaAction?.trim()) relParts.push(`历史惯性：${rel.inertiaAction.trim()}`)
    parts.push(relParts.join('\n'))
  }
  // 三层裁决链:P0 覆盖 P1, P2 覆盖 P1, P0 覆盖 P2
  for (const hint of generateArbitrationHints(p0Entries, matchedRelations, authorNoteEntries)) {
    parts.push(hint)
  }
  parts.push(userInputProcessed)
  return parts
}
