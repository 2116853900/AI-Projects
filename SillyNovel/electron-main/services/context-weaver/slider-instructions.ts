// electron-main/services/context-weaver/slider-instructions.ts
// 滑块档位化与提示词注入:6 个滑块 × 5 档位的 LLM 提示词映射
// 提示词内容来自研发文档《滑块档位化与提示词注入研发文档》第 3 节

import type { TempCreationInstructions } from '../../types'
import { SLIDER_TIERS, type SliderTierKey } from '../../../src/data/sliderTiers'
import { getTierIndex } from '../../../src/utils/sliderTiers'

/**
 * 通用档位提示词提取:根据滑块键和数值,从 SLIDER_TIERS 中取出对应档位的 llmHint
 * @param key 滑块键(如 'narrativePace')
 * @param value 滑块数值(0-10)
 * @returns 对应档位的 LLM 提示词,越界时返回空字符串
 */
function getHint(key: SliderTierKey, value: number): string {
  const idx = getTierIndex(value) - 1
  return SLIDER_TIERS[key][idx]?.llmHint || ''
}

// 3.1 叙事节奏(narrativePace):控制情节推进速度和描写篇幅
function getPacingHint(value: number): string {
  return getHint('narrativePace', value)
}

// 3.2 情绪强度(emotionalIntensity):控制情感渲染的浓烈程度(注意:非 emotionalTone 字符串选择器)
function getEmotionHint(value: number): string {
  return getHint('emotionalIntensity', value)
}

// 3.3 信息释放密度(infoDensity):控制每段文字承载的信息量
function getInfoDensityHint(value: number): string {
  return getHint('infoDensity', value)
}

// 3.4 对话与叙述比例(dialogueRatio):控制对白与描写的配比
function getDialogueRatioHint(value: number): string {
  return getHint('dialogueRatio', value)
}

// 3.5 衔接紧密度(cohesionDensity):控制续写/仿写时与上文的关联程度(仅续写和仿写模式显示)
function getCohesionHint(value: number): string {
  return getHint('cohesionDensity', value)
}

// 3.6 情节转折强度(plotTwistIntensity):控制情节发展的可预测性与意外程度
function getPlotTwistHint(value: number): string {
  return getHint('plotTwistIntensity', value)
}

/**
 * 构建创作风格指令块
 * 遍历 6 个滑块字段,拼接非空提示词
 * @param inst 临时创作控制项(可选)
 * @returns 格式化后的指令块,或空字符串
 */
export function buildSliderInstruction(inst: TempCreationInstructions | undefined): string {
  if (!inst) return ''
  const parts: string[] = []
  if (typeof inst.narrativePace === 'number') parts.push(getPacingHint(inst.narrativePace))
  if (typeof inst.emotionalIntensity === 'number') parts.push(getEmotionHint(inst.emotionalIntensity))
  if (typeof inst.infoDensity === 'number') parts.push(getInfoDensityHint(inst.infoDensity))
  if (typeof inst.dialogueRatio === 'number') parts.push(getDialogueRatioHint(inst.dialogueRatio))
  if (typeof inst.cohesionDensity === 'number') parts.push(getCohesionHint(inst.cohesionDensity))
  if (typeof inst.plotTwistIntensity === 'number') parts.push(getPlotTwistHint(inst.plotTwistIntensity))
  if (parts.length === 0) return ''
  return `【创作风格指令】\n${parts.join('\n')}`
}
