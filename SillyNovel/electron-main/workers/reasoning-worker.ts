// electron-main/workers/reasoning-worker.ts
//
// 推演 Agent Worker —— 非流式分析章节文本，提取角色状态变化
//
// 职责：
//   - 接收推演任务（包含当前章节文本、角色信息）
//   - 通过 commPort 请求主进程代理 LLM 非流式调用
//   - 解析 LLM 返回的 JSON，提取角色状态更新
//   - 返回 ReasoningResult
//
// 红线约束 R-08：
//   - 严禁导入 electron / DatabaseService / ConfigStore / Logger / LLMService / services/ 目录
//   - 严禁导入 ../agents/pool.ts（避免循环依赖）
//   - 只允许导入 worker_threads（仅 MessagePort 类型）、类型定义、纯计算工具函数
//   - Worker 中只能使用 console.log / console.warn / console.error

import type { MessagePort } from 'worker_threads'
import type { AgentTask, CharacterUpdate, ReasoningResult, SnapshotData } from '../agents/types'

// ============================================================
// 共享辅助函数（内联实现，避免 Worker 间导入依赖）
// ============================================================

// 生成唯一 requestId
let llmRequestCounter = 0
function generateRequestId(prefix: string): string {
  return `${prefix}-${Date.now()}-${++llmRequestCounter}`
}

// 等待 LLM 响应（非流式）
async function requestLlm(
  commPort: MessagePort,
  messages: Array<{ role: string; content: string }>,
  apiConfig: any
): Promise<string> {
  const requestId = generateRequestId('llm')
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      commPort.off('message', handler)
      reject(new Error('LLM 请求超时(120 秒)'))
    }, 120000)

    const handler = (msg: any) => {
      if (msg.type === 'llm-response' && msg.requestId === requestId) {
        clearTimeout(timeout)
        commPort.off('message', handler)
        if (msg.error) {
          reject(new Error(msg.error))
        } else {
          resolve(msg.text || '')
        }
      }
    }
    commPort.on('message', handler)
    commPort.postMessage({
      type: 'llm-request',
      payload: { requestId, messages, apiConfig, stream: false },
    })
  })
}

// 等待 LLM 流式响应（流式）
// 注：导出以避免 noUnusedLocals 误报（本 Worker 仅使用 requestLlm，
// 但按规范要求两个函数均内联保留，供未来扩展使用）
export async function requestLlmStream(
  commPort: MessagePort,
  messages: Array<{ role: string; content: string }>,
  apiConfig: any,
  onChunk: (chunk: string) => void
): Promise<string> {
  const requestId = generateRequestId('llm-stream')
  return new Promise((resolve, reject) => {
    let fullText = ''
    const timeout = setTimeout(() => {
      commPort.off('message', handler)
      reject(new Error('LLM 流式请求超时(120 秒)'))
    }, 120000)

    const handler = (msg: any) => {
      if (msg.requestId !== requestId) return
      if (msg.type === 'llm-chunk') {
        fullText += msg.data
        onChunk(msg.data)
      } else if (msg.type === 'llm-done') {
        clearTimeout(timeout)
        commPort.off('message', handler)
        if (msg.error) {
          reject(new Error(msg.error))
        } else {
          resolve(msg.fullText || fullText)
        }
      }
    }
    commPort.on('message', handler)
    commPort.postMessage({
      type: 'llm-request',
      payload: { requestId, messages, apiConfig, stream: true },
    })
  })
}

// ============================================================
// JSON 解析容错（解析 LLM 返回的角色更新数组）
// ============================================================

// 类型守卫：判断对象是否为有效的 CharacterUpdate
function isValidCharacterUpdate(obj: any): obj is CharacterUpdate {
  return obj && typeof obj === 'object' &&
    typeof obj.characterName === 'string' &&
    typeof obj.field === 'string' &&
    typeof obj.newValue === 'string'
}

// 解析角色更新数组（容错处理：直接解析 / markdown 代码块 / 正则提取）
function parseCharacterUpdates(text: string): CharacterUpdate[] {
  try {
    // 尝试直接解析
    const parsed = JSON.parse(text)
    if (Array.isArray(parsed)) {
      return parsed.filter(isValidCharacterUpdate)
    }
    // 尝试从 markdown 代码块提取
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (match) {
      const extracted = JSON.parse(match[1])
      return Array.isArray(extracted) ? extracted.filter(isValidCharacterUpdate) : []
    }
    // 尝试正则提取 JSON 数组
    const arrayMatch = text.match(/\[[\s\S]*\]/)
    if (arrayMatch) {
      const extracted = JSON.parse(arrayMatch[0])
      return Array.isArray(extracted) ? extracted.filter(isValidCharacterUpdate) : []
    }
  } catch (err) {
    console.warn('[reasoning-worker] 解析角色更新失败:', (err as Error).message)
  }
  return []
}

// ============================================================
// Prompt 构建
// ============================================================

// 构建推演用户提示词（拼接角色信息和章节内容）
function buildReasoningPrompt(context: string, snapshot: SnapshotData): string {
  const parts: string[] = []
  if (snapshot.characterCard) {
    parts.push(`【角色信息】\n姓名：${snapshot.characterCard.name}\n人设：${snapshot.characterCard.corePersona || '未设定'}`)
  }
  if (context) {
    parts.push(`【章节内容】\n${context}`)
  }
  parts.push('请分析以上内容，提取角色状态变化。')
  return parts.join('\n\n')
}

// ============================================================
// Worker 主入口
// ============================================================

export default async function(taskData: {
  task: AgentTask
  snapshot: SnapshotData
  commPort: MessagePort
}): Promise<ReasoningResult> {
  const { task, snapshot, commPort } = taskData
  const { context, apiConfig } = task.params

  const systemPrompt = `你是一个小说角色状态推演助手。分析当前章节文本，提取角色状态变化。
请以 JSON 数组格式返回角色更新，每个元素包含：
- characterId: 角色ID（从上下文推断）
- characterName: 角色名
- field: 变化的字段（如 corePersona/emotionalState/relationship）
- oldValue: 旧值（可选）
- newValue: 新值
- reason: 变化原因

只返回 JSON 数组，不要其他文字。`

  const userPrompt = buildReasoningPrompt(context, snapshot)
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]

  const responseText = await requestLlm(commPort, messages, apiConfig)
  const characterUpdates = parseCharacterUpdates(responseText)

  return {
    type: 'reasoning',
    taskId: task.taskId,
    timestamp: Date.now(),
    characterUpdates,
  }
}
