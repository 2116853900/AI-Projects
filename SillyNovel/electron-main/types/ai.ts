// electron-main/types/ai.ts
// AI 引擎类型:聊天消息、对话、AI 任务

// LLM 调用消息(OpenAI 兼容格式,用于 LLMService)
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
  speaker?: string
}

// 对话(角色字段组 dialogueExample 用)
export interface Dialogue {
  speaker: string
  text: string
}

// 对话示例(CharacterCard.dialogueExamples 虚拟字段,从 fieldGroups 提取)
export interface DialogueExample {
  speaker?: string
  content: string
}

// AI 任务类型(与 ai_tasks.type CHECK 约束一致)
export type AiTaskType = 'continue-write' | 'rewrite' | 'ask-character' | 'chat' | 'generate' | 'distill' | 'create'

// AI 任务状态(与 ai_tasks.status CHECK 约束一致)
export type AiTaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'

// AI 任务(与 ai_tasks 表对应)
export interface AiTask {
  id: string
  type: AiTaskType
  status: AiTaskStatus
  progress: number
  progressText: string
  result?: string
  error?: string
  startedAt: number
  completedAt?: number
}
