import { SLIDER_TIERS, type TierData, type SliderTierKey } from '../data/sliderTiers'

// 5 个档位的吸附值
// 注:使用 readonly number[] 类型注解而非 as const,避免 indexOf(number) 类型不匹配
export const TIER_VALUES: readonly number[] = [0, 2.5, 5, 7.5, 10]

/**
 * 将任意数值吸附到最近的档位值
 * @param value 0-10 之间的任意数值
 * @returns 最近的档位吸附值（0 / 2.5 / 5 / 7.5 / 10）
 */
export function snapToTier(value: number): number {
  return TIER_VALUES.reduce((prev, curr) =>
    Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
  )
}

/**
 * 获取档位索引（1-5）
 * @param value 滑块当前值
 * @returns 档位索引 1-5
 */
export function getTierIndex(value: number): number {
  return TIER_VALUES.indexOf(snapToTier(value)) + 1
}

/**
 * 获取指定滑块当前档位的完整三层数据
 * @param key 滑块键（如 'narrativePace'）
 * @param value 滑块当前值
 * @returns 对应档位的 TierData（label/userDescription/llmHint）
 */
export function getTierData(key: SliderTierKey, value: number): TierData {
  const tiers = SLIDER_TIERS[key]
  if (!tiers || tiers.length === 0) {
    return { label: '', userDescription: '', llmHint: '' }
  }
  const idx = getTierIndex(value) - 1
  return tiers[idx] || tiers[0]
}
