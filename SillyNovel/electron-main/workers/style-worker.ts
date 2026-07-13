// electron-main/workers/style-worker.ts
//
// 风格 Agent Worker —— 非流式评估文本风格一致性，生成修改建议
//
// 职责：
//   - 接收风格评估任务（包含文本、风格指纹）
//   - 通过 commPort 请求主进程代理 LLM 非流式调用
//   - 评估文本风格一致性，生成修改建议
//   - 返回 StyleResult
//
// 红线约束 R-08：
//   - 严禁导入 electron / DatabaseService / ConfigStore / Logger / LLMService / services/ 目录
//   - 严禁导入 ../agents/pool.ts（避免循环依赖）
//   - 只允许导入 worker_threads（仅 MessagePort 类型）、类型定义、纯计算工具函数
//   - Worker 中只能使用 console.log / console.warn / console.error

import type { MessagePort } from 'worker_threads'
import type { AgentTask, StyleResult, SnapshotData } from '../agents/types'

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
// JSON 解析容错（解析 LLM 返回的风格评估结果）
// ============================================================

// 解析风格评估结果（容错处理：直接解析 / markdown 代码块 / 正则提取）
function parseStyleResult(text: string): { score: number; suggestions: string[] } {
  try {
    const parsed = JSON.parse(text)
    return {
      score: typeof parsed.score === 'number' ? parsed.score : 80,
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
    }
  } catch {
    // 尝试从 markdown 代码块提取
    try {
      const match = text.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (match) {
        const parsed = JSON.parse(match[1])
        return {
          score: typeof parsed.score === 'number' ? parsed.score : 80,
          suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
        }
      }
    } catch {}
    // 尝试正则提取 JSON 对象
    try {
      const objMatch = text.match(/\{[\s\S]*\}/)
      if (objMatch) {
        const parsed = JSON.parse(objMatch[0])
        return {
          score: typeof parsed.score === 'number' ? parsed.score : 80,
          suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
        }
      }
    } catch {}
  }
  console.warn('[style-worker] 解析风格评估结果失败，使用默认值')
  return { score: 80, suggestions: [] }
}

// ============================================================
// Prompt 构建
// ============================================================

// 构建风格评估用户提示词（拼接目标风格指纹和待评估文本）
function buildStylePrompt(context: string, snapshot: SnapshotData): string {
  const parts: string[] = []
  if (snapshot.styleFingerprint) {
    const sf = snapshot.styleFingerprint
    parts.push(`【目标风格指纹】\n叙事温度：${sf.narrativeTemperature}\n句式节奏：${sf.sentenceRhythm}\n结尾规则：${sf.endingRule}\n对话风格：${sf.dialogueStyle}\n情感共鸣：${sf.emotionalResonance}`)
  }
  if (context) {
    parts.push(`【待评估文本】\n${context}`)
  }
  parts.push('请评估文本与目标风格的一致性，给出评分和修改建议。')
  return parts.join('\n\n')
}

// ============================================================
// Worker 主入口
// ============================================================

export default async function(taskData: {
  task: AgentTask
  snapshot: SnapshotData
  commPort: MessagePort
}): Promise<StyleResult> {
  const { task, snapshot, commPort } = taskData
  const { context, apiConfig } = task.params

  const systemPrompt = `你是一个小说风格评估助手。分析文本与目标风格指纹的一致性，给出评分和修改建议。
请以 JSON 对象格式返回：
{
  "score": 0-100 的整数,
  "suggestions": ["建议1", "建议2", ...]
}
只返回 JSON，不要其他文字。`

  const userPrompt = buildStylePrompt(context, snapshot)
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]

  const responseText = await requestLlm(commPort, messages, apiConfig)
  const { score, suggestions } = parseStyleResult(responseText)

  return {
    type: 'style',
    taskId: task.taskId,
    timestamp: Date.now(),
    score,
    suggestions,
  }
}
