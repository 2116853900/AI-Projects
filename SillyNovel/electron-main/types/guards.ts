// electron-main/types/guards.ts
// O-09: 类型守卫函数统一 —— 收窄 DistillResult 联合类型
// 注意:CharacterCard 必含 name 字段,WorldbookEntry 必含 title 字段,两者字段集不重叠,
// 因此通过检查首个元素的判别字段即可区分。空数组视为合法的 CharacterCard[] / WorldbookEntry[],
// 但无法区分是哪种数组类型,此时 isCharacterResult / isWorldbookResult 均返回 false,
// 调用方应结合 mode 字段做最终判断。

import type { CharacterCard, WorldbookEntry, StyleFingerprint, StyleDistillResult, PresetCard } from './index'

// 类型守卫:收窄为 CharacterCard[]
export function isCharacterResult(r: unknown): r is CharacterCard[] {
  if (!Array.isArray(r)) return false
  if (r.length === 0) return false // 空数组无法判别类型,返回 false
  const first = r[0]
  if (first == null || typeof first !== 'object') return false
  // CharacterCard 必含 name,WorldbookEntry 必含 title(不含 name),PresetCard 含 name+controlItems
  return 'name' in first && !('title' in first) && !('controlItems' in first)
}

// 类型守卫:收窄为 WorldbookEntry[]
export function isWorldbookResult(r: unknown): r is WorldbookEntry[] {
  if (!Array.isArray(r)) return false
  if (r.length === 0) return false // 空数组无法判别类型,返回 false
  const first = r[0]
  if (first == null || typeof first !== 'object') return false
  // WorldbookEntry 必含 title,CharacterCard 不含 title
  return 'title' in first
}

// 风格结果可能是 StyleDistillResult(三层/四层对象,含 styleFingerprint 字段)
// 或 StyleFingerprint(扁平对象,含 sentenceRhythm 等字段),两者均为非数组对象
export function isStyleResult(r: unknown): r is StyleFingerprint | StyleDistillResult {
  if (Array.isArray(r) || typeof r !== 'object' || r === null) return false
  // 检查判别字段:StyleDistillResult 含 styleFingerprint,StyleFingerprint 含 sentenceRhythm
  return 'styleFingerprint' in r || 'sentenceRhythm' in r
}

// 预设结果是 PresetCard 数组,每个元素含 name/controlItems 字段
export function isPresetResult(r: unknown): r is PresetCard[] {
  if (!Array.isArray(r)) return false
  if (r.length === 0) return false
  const first = r[0]
  if (first == null || typeof first !== 'object') return false
  // PresetCard 必含 name 和 controlItems,WorldbookEntry 含 title 不含 controlItems
  return 'name' in first && 'controlItems' in first && !('title' in first)
}
