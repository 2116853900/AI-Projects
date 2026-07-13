import type { ApiConfig } from '../types'

export const DEFAULT_API_CONFIG: ApiConfig = {
  endpoint: 'https://api.deepseek.com/v1',
  model: 'deepseek-v4-flash',
  apiKey: '',
  maxConcurrency: 3,
  timeout: 30000,
  provider: 'openai' as const
}

export const DISTILL_TOTAL_TIMEOUT_MS = 3_600_000  // 60分钟，project_memory规定
export const DISTILL_SEGMENT_CHAR_LIMIT = 12_000   // 单段最大字符数
export const DISTILL_MAX_TOKENS_MAP = { character: 16384, worldbuilding: 16384, preset: 8192, style: 8192 } as const
export const WEAVER_MAX_TOKENS = 32_000             // deepseek-v4-flash默认上下文窗口
export const CHARACTER_COMPLETENESS_THRESHOLD = 0.85 // 角色字段完整率达标阈值
