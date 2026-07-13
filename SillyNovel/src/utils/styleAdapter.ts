import type { StyleCard, StyleRole } from '../../electron-main/types'

/**
 * 将 StyleCard 转换为 StyleRole，供 ContextWeaver 使用。
 * - card 为 null/undefined 时返回 undefined（保持与现有调用方一致的 falsy 语义）
 * - projectId 为调用方当前项目 ID；polishText 等场景可传入 card.projectId || currentProjectId 作为回退
 * - config 默认值从 parameters 读取，缺省回退 injectWorldbook=true/injectCharacterCard=true/coherence=0.5
 *   parameters 字段使用可选链 + 默认值，兼容深拷贝后可能缺失 parameters 的情况（与 polishText 一致）
 */
export function toStyleRole(
  card: StyleCard | null | undefined,
  projectId: string,
): StyleRole | undefined {
  if (!card) return undefined
  return {
    id: card.id,
    projectId,
    name: card.name,
    description: card.description,
    styleFingerprint: card.styleFingerprint,
    structuralStyle: card.structuralStyle,
    authorFingerprint: card.authorFingerprint,
    narrativeConstraint: card.narrativeConstraint,
    sampleText: card.sampleText,
    config: {
      length: card.parameters?.length ?? 0,
      creativity: card.parameters?.creativity ?? 0,
      temperature: card.parameters?.temperature ?? 0.5,
      injectWorldbook: card.parameters?.injectWorldbook ?? true,
      injectCharacterCard: card.parameters?.injectCharacterCard ?? true,
      coherence: card.parameters?.coherence ?? 0.5,
    },
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
  }
}
