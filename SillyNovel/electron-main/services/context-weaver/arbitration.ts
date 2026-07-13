// electron-main/services/context-weaver/arbitration.ts
// ContextWeaver 裁决框架(从 ContextWeaver.ts 拆分,O-16)

import type {
  WorldbookEntry, WorldbookRelation, ContextWeaverInput, NarrativeConstraint
} from '../../types'
import {
  getNarrativeConstraint
} from './utils'
import {
  buildStructuralStyleSection, buildAuthorFingerprintSection
} from './system-builders'

// 指令优先级裁决框架声明文本（固定模板，分段以便在各层级指令块之间注入）
export const ARBITRATION_FRAMEWORK_PREAMBLE = `【指令优先级·你必须严格遵守的裁决规则】

本次创作任务中，你将收到来自多个来源的指令。这些指令可能在某些情况下相互矛盾。当矛盾发生时，你必须按照以下优先级顺序进行裁决。编号较小的规则无条件优先于编号较大的规则。

裁决触发条件：
只有当两条或多条指令同时适用于同一个描写对象，且它们的要求确实相反时，才需要按照优先级进行裁决。如果两条指令的要求可以同时满足，或它们适用的描写对象不同，则不需要裁决，尽量同时满足它们。

被覆盖规则的处理：
当高优先级规则覆盖低优先级规则时，低优先级规则并没有失效。它仍然适用于所有未被高优先级规则覆盖的描写对象。不能因为某个规则在某处被覆盖，就在全文范围内忽略它。

第1级·安全与边界规则（最高优先级）：
包含：叙事约束指纹、用户自定义系统前缀
这一层定义的是"绝对不能做什么"。无论其他指令如何要求，你都不能违反这一层的任何规则。如果你发现风格指令或角色指令与这一层冲突，以这一层为准。`

export const ARBITRATION_FRAMEWORK_L2_HEADER = `第2级·角色与世界规则：
包含：角色卡、世界书条目
这一层定义的是"谁在说话"和"世界是怎样的"。角色卡中的叙事风格备注可能会对特定角色的对白提出特殊要求，这些要求仅适用于该角色的对白，不适用于全文叙述。角色卡中的情境切片定义了特定角色在特定场景下的行为切换，该角色在不同场景下可以呈现不同的语言风格。`

export const ARBITRATION_FRAMEWORK_L3_HEADER = `第3级·风格与技法规则：
包含：技术性风格指纹、结构性子风格、作者思想指纹
这一层定义的是"怎么写更好"。当这一层的要求与第1层冲突时，第1层优先。当这一层的要求与第2层冲突时，第2层优先。当这一层内部的多条规则冲突时，禁止性规则优先于鼓励性规则。`

export const ARBITRATION_FRAMEWORK_L4_EPILOGUE = `第4级·默认生成规则（最低优先级）：
当以上三层都没有明确指令时，你可以按照默认写作习惯生成内容。

最高原则：当你不确定某个描写是否应该存在时，选择不写。但不能因为裁决框架的存在而在每次描写前都自我审查——只有在真正遇到冲突时才启用裁决机制。`

/**
 * 判断是否应注入裁决框架
 * 触发条件（任一满足）：叙事约束存在/风格指纹存在/角色卡存在/世界书命中/customSystemPrefix 存在
 * @param input 上下文输入
 * @param triggeredCount 触发的世界书条目数
 * @param customPrefixEnabled 自定义前缀是否启用
 * @param customPrefixText 自定义前缀文本
 * @returns 是否注入裁决框架
 */
export function shouldInjectArbitrationFramework(
  input: ContextWeaverInput,
  triggeredCount: number,
  customPrefixEnabled: boolean,
  customPrefixText: string
): boolean {
  // 1. 叙事约束指纹存在（至少一字段非"不适用"/空）
  const nc = getNarrativeConstraint(input.styleRole)
  if (nc) {
    const ncKeys: Array<keyof NarrativeConstraint> = ['描写精度边界', '情感呈现禁区', '信息释放节制', '对话沉默规则', '高潮收束克制']
    for (const k of ncKeys) {
      const val = nc[k]
      const trimmed = typeof val === 'string' ? val.trim() : ''
      if (trimmed && trimmed !== '不适用') return true
    }
  }

  // 2. 技术性/结构性/作者思想指纹存在（至少一字段非空）
  if (input.styleRole?.styleFingerprint) {
    const fp = input.styleRole.styleFingerprint
    if (fp.sentenceRhythm?.trim() || fp.endingRule?.trim() || fp.dialogueStyle?.trim() ||
        fp.blankRule?.trim() || fp.philosophyExposure?.trim() || fp.emotionalResonance?.trim() ||
        (typeof fp.narrativeTemperature === 'number') ||
        fp.technicalMode === true ||
        (Array.isArray(fp.additionalConstraints) && fp.additionalConstraints.length > 0)) {
      return true
    }
  }
  // 结构性子风格/作者思想指纹：检查实际构建输出是否非空（避免空对象 {} 误判）
  if (buildStructuralStyleSection(input.styleRole)) return true
  if (buildAuthorFingerprintSection(input.styleRole)) return true

  // 3. 存在激活角色卡
  if (Array.isArray(input.activeCharacters) && input.activeCharacters.length > 0) return true

  // 4. 命中世界书条目
  if (triggeredCount > 0) return true

  // 5. customSystemPrefix 存在且启用
  if (customPrefixEnabled && customPrefixText && customPrefixText.trim()) return true

  return false
}

/**
 * 判断两组冲突标签是否存在交集(即存在显式标记的冲突)
 * 裁决链冲突判定基于显式 conflictTags 标记,而非简单存在性判断:
 * 仅当不同层级条目(P0/P1/P2)存在共同 conflictTag 时,才认为存在冲突并注入裁决提示。
 * 未标注 conflictTags 时默认无冲突,不注入裁决提示(满足无冲突场景的负面验证)。
 * @param tagsA 第一组冲突标签
 * @param tagsB 第二组冲突标签
 * @returns 若两组标签有共同元素则返回 true
 */
export function hasConflict(tagsA?: string[], tagsB?: string[]): boolean {
  if (!Array.isArray(tagsA) || tagsA.length === 0) return false
  if (!Array.isArray(tagsB) || tagsB.length === 0) return false
  const setA = new Set(tagsA.map(t => (typeof t === 'string' ? t.trim() : '')).filter(Boolean))
  if (setA.size === 0) return false
  for (const t of tagsB) {
    if (typeof t === 'string' && t.trim() && setA.has(t.trim())) return true
  }
  return false
}

/**
 * 生成三层裁决链提示(P0 覆盖 P1, P2 覆盖 P1, P0 覆盖 P2)
 * 提取公共逻辑,供 userNonHistoryParts(token 估算)与 userParts(实际消息)复用,避免 DRY 违反
 * 冲突判定基于 conflictTags 标签交集:仅当两层条目存在共同冲突主题时才注入对应裁决提示,
 * 无冲突时不注入任何裁决提示(满足 Task 10b 负面验证)。
 * @param p0Entries P0 宪法层条目(含 system 与 author_note 位置)
 * @param matchedRelations 匹配的 P2 关系网络
 * @param authorNoteEntries author_note 注入位置的条目
 * @returns 裁决提示文本数组(按顺序追加到 user 消息)
 */
export function generateArbitrationHints(
  p0Entries: WorldbookEntry[],
  matchedRelations: WorldbookRelation[],
  authorNoteEntries: WorldbookEntry[]
): string[] {
  const hints: string[] = []
  const p1Entries = authorNoteEntries.filter(e => e && e.priority === 'p1')
  const p1SceneEntries = p1Entries.filter(e => e.sceneTag)

  // P2 覆盖 P1:仅当某条 P2 关系与某条 P1 场景条目存在共同 conflictTag 时,附加【P2 裁决】提示
  if (matchedRelations.length > 0 && p1SceneEntries.length > 0) {
    const conflictingScenes: string[] = []
    for (const rel of matchedRelations) {
      for (const p1 of p1SceneEntries) {
        if (hasConflict(rel.conflictTags, p1.conflictTags)) {
          const tag = p1.sceneTag as string
          if (!conflictingScenes.includes(tag)) conflictingScenes.push(tag)
        }
      }
    }
    if (conflictingScenes.length > 0) {
      hints.push(`【P2 裁决】当前角色存在特定关系,若与上述 P1 场景规则（${conflictingScenes.join('、')}）冲突,以 P2 关系互动模式为准`)
    }
  }

  // P0 覆盖 P1:仅当某条 P0 宪法与某条 P1 条目存在共同 conflictTag 时,附加【P0 裁决】提示
  if (p0Entries.length > 0 && p1Entries.length > 0) {
    const conflictingScenes: string[] = []
    let hasP0P1Conflict = false
    for (const p0 of p0Entries) {
      for (const p1 of p1Entries) {
        if (hasConflict(p0.conflictTags, p1.conflictTags)) {
          hasP0P1Conflict = true
          if (p1.sceneTag && !conflictingScenes.includes(p1.sceneTag)) {
            conflictingScenes.push(p1.sceneTag)
          }
        }
      }
    }
    if (hasP0P1Conflict) {
      const sceneDesc = conflictingScenes.length > 0 ? `（涉及场景：${conflictingScenes.join('、')}）` : ''
      hints.push(`【P0 裁决】本世界存在宪法层法则,若 P1 场景规则与 P0 宪法冲突${sceneDesc},必须以 P0 宪法为准改写场景行为`)
    }
  }

  // P0 覆盖 P2:仅当某条 P0 宪法与某条 P2 关系存在共同 conflictTag 时,附加【P0 裁决】提示
  if (p0Entries.length > 0 && matchedRelations.length > 0) {
    let hasP0P2Conflict = false
    for (let i = 0; i < p0Entries.length && !hasP0P2Conflict; i++) {
      for (let j = 0; j < matchedRelations.length; j++) {
        if (hasConflict(p0Entries[i].conflictTags, matchedRelations[j].conflictTags)) {
          hasP0P2Conflict = true
          break
        }
      }
    }
    if (hasP0P2Conflict) {
      hints.push(`【P0 裁决】若 P2 关系互动模式与 P0 宪法法则冲突,必须以 P0 宪法为准。`)
    }
  }
  return hints
}
