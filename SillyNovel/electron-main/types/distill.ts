// electron-main/types/distill.ts
// 深度蒸馏类型:蒸馏模式、蒸馏结果、预设卡

import type { CharacterCard } from './character'
import type { WorldbookEntry } from './worldbook'
import type { StyleFingerprint, StyleDistillResult } from './style'

// 深度蒸馏模式
export type DistillMode = 'character' | 'worldbuilding' | 'style' | 'preset'

// 创作预设方案(深度分析提取)
export interface PresetCard {
  id: string
  projectId: string
  name: string
  description: string
  controlItems: Record<string, unknown>
  source: 'manual' | 'distill'
  createdAt: number
  updatedAt: number
}

// 深度蒸馏结果(联合类型)
export type DistillResult = CharacterCard[] | WorldbookEntry[] | StyleFingerprint | StyleDistillResult | PresetCard[]
