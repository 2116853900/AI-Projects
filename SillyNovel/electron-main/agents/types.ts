// electron-main/agents/types.ts
// 多 Agent 并发编排引擎类型定义

import type { CharacterCard, WorldbookEntry, StyleFingerprint } from '../types'
import type { ContextWeaverInput } from '../services/ContextWeaver'

/** Agent 类型枚举 */
export type AgentType = 'distill' | 'continue' | 'reasoning' | 'style'

/** Agent 任务描述 */
export interface AgentTask {
  /** 唯一任务 ID（用于 IPC 事件过滤） */
  taskId: string
  /** Agent 类型 */
  type: AgentType
  /** 任务参数（由各 Agent 自定义） */
  params: Record<string, any>
  /** LLM 模型配置 */
  model: string
  temperature: number
  maxTokens: number
  /** 超时时间（毫秒） */
  timeout: number
  /** L2 扰动强度(0-1)，默认 0.5，由编排请求指定 */
  humanityLevel?: number
}

/** Agent 结果基类 */
export interface AgentResult {
  type: AgentType
  timestamp: number
  taskId: string
}

/** 续写结果 */
export interface ContinueResult extends AgentResult {
  type: 'continue'
  text: string
  tokenCount: number
}

/** 角色状态更新（推演结果的一部分） */
export interface CharacterUpdate {
  characterId: string
  characterName: string
  field: string
  oldValue?: string
  newValue: string
  reason: string
}

/** 推演结果 */
export interface ReasoningResult extends AgentResult {
  type: 'reasoning'
  characterUpdates: CharacterUpdate[]
}

/** 风格评估结果 */
export interface StyleResult extends AgentResult {
  type: 'style'
  score: number
  suggestions: string[]
  polishedText?: string
}

/** 编排请求 */
export interface OrchestrationRequest {
  /** 请求 ID（与 taskId 一致） */
  requestId: string
  /** 请求类型 */
  action: 'continue' | 'distill' | 'evaluate'
  /** 创作参数 */
  params: {
    novelId: string
    chapterId: string
    context: string       // 上下文文本
    instruction?: string   // 用户指令（如"续写500字"）
    weaverInput?: ContextWeaverInput
  }
  /** 模型配置 */
  model: string
  temperature: number
  maxTokens: number
}

/** 编排结果 */
export interface OrchestrationResult {
  requestId: string
  /** 主输出（续写 Agent 的结果） */
  primary: ContinueResult
  /** 辅助结果（推演和风格的异步结果，可能为 null） */
  reasoning: ReasoningResult | null
  style: StyleResult | null
  /** 完成状态 */
  status: 'primary_done' | 'all_done'
  /** 总耗时（毫秒） */
  duration: number
}

/** Worker 池运行时统计 */
export interface PoolStats {
  threads: number
  idleThreads: number
  queueSize: number
  utilization: number
  needsDrain: boolean
}

/** 流式消息（Worker → 主进程通过 MessagePort） */
export interface StreamMessage {
  type: 'chunk' | 'progress' | 'done' | 'error'
  data?: string
  error?: string
}

/** 上下文快照数据（只读） */
export interface SnapshotData {
  characterCard: Readonly<CharacterCard | null>
  worldBook: Readonly<WorldbookEntry[]>
  styleFingerprint: Readonly<StyleFingerprint | null>
}

/** Agent 超时错误 */
export class AgentTimeoutError extends Error {
  constructor(
    public readonly agentType: string,
    public readonly timeoutMs: number,
    public readonly cause?: unknown
  ) {
    super(`Agent '${agentType}' timed out after ${timeoutMs}ms`)
    this.name = 'AgentTimeoutError'
  }
}

/** Pending 结果（辅助 Agent 异步收集） */
export interface PendingResults {
  requestId: string
  reasoning: ReasoningResult | null
  style: StyleResult | null
  completedAt: number | null
  createdAt: number
}

/** 历史上下文（注入下一轮创作） */
export interface HistoryContext {
  characterUpdates: CharacterUpdate[] | null
  styleSuggestions: string[] | null
}
