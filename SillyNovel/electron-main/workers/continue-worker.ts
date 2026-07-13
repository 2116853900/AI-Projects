// electron-main/workers/continue-worker.ts
//
// 续写 Agent Worker —— 流式输出小说续写内容
//
// 职责：
//   - 接收续写任务（上下文文本、指令、模型配置）
//   - 通过 commPort 请求主进程代理 LLM 流式调用
//   - 每收到 LLM 分块时，通过 commPort 发送 { type: 'chunk', data } 给主进程（用于 UI 实时显示）
//   - 返回 ContinueResult
//
// 红线约束 R-08：
//   - 严禁导入 electron / DatabaseService / ConfigStore / Logger / LLMService / services/ 目录
//   - 严禁导入 ../agents/pool.ts（避免循环依赖）
//   - 只允许导入 worker_threads（仅 MessagePort 类型）、类型定义、纯计算工具函数
//   - Worker 中只能使用 console.log / console.warn / console.error

import type { MessagePort } from 'worker_threads'
import type { AgentTask, ContinueResult, SnapshotData } from '../agents/types'

// ============================================================
// 共享辅助函数（内联实现，避免 Worker 间导入依赖）
// ============================================================

// 生成唯一 requestId
let llmRequestCounter = 0
function generateRequestId(prefix: string): string {
  return `${prefix}-${Date.now()}-${++llmRequestCounter}`
}

// 等待 LLM 响应（非流式）
// 注：导出以避免 noUnusedLocals 误报（本 Worker 仅使用 requestLlmStream，
// 但按规范要求两个函数均内联保留，供未来扩展使用）
export async function requestLlm(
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
// Prompt 构建
// ============================================================

// 基于快照中的角色卡和风格指纹构建系统提示词
function buildContinueSystemPrompt(snapshot: SnapshotData): string {
  const parts: string[] = []
  // 角色信息
  if (snapshot.characterCard) {
    const char = snapshot.characterCard
    parts.push(`【角色设定】\n姓名：${char.name}\n核心人设：${char.corePersona || '未设定'}\n叙事风格：${(char as any).narrativeStyle || '未设定'}`)
  }
  // 风格指纹
  if (snapshot.styleFingerprint) {
    const sf = snapshot.styleFingerprint
    parts.push(`【风格要求】\n叙事温度：${sf.narrativeTemperature}\n句式节奏：${sf.sentenceRhythm}\n对话风格：${sf.dialogueStyle}`)
  }
  parts.push('你是一个专业的小说续写助手，请根据上下文和指令自然续写，保持角色人设和风格一致。')
  return parts.join('\n\n')
}

// 拼接上下文文本和用户指令
function buildContinueUserPrompt(context: string, instruction: string | undefined): string {
  const parts: string[] = []
  if (context) {
    parts.push(`【前文】\n${context}`)
  }
  if (instruction) {
    parts.push(`【续写指令】\n${instruction}`)
  } else {
    parts.push('请自然续写故事。')
  }
  return parts.join('\n\n')
}

// ============================================================
// Worker 主入口
// ============================================================

export default async function(taskData: {
  task: AgentTask
  snapshot: SnapshotData
  commPort: MessagePort
}): Promise<ContinueResult> {
  const { task, snapshot, commPort } = taskData
  const { context, instruction, apiConfig } = task.params

  // 构建续写 Prompt
  let messages: Array<{ role: string; content: string }>
  if (task.params.messages && Array.isArray(task.params.messages) && task.params.messages.length > 0) {
    messages = task.params.messages
  } else {
    const systemPrompt = buildContinueSystemPrompt(snapshot)
    const userPrompt = buildContinueUserPrompt(context, instruction)
    messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]
  }

  // 流式调用 LLM，每个 chunk 通过 commPort 推送给主进程
  const fullText = await requestLlmStream(commPort, messages, apiConfig, (chunk) => {
    commPort.postMessage({ type: 'chunk', data: chunk })
  })

  // 粗略估算 token 数（中文约 2 字/token）
  const tokenCount = Math.ceil(fullText.length / 2)

  return {
    type: 'continue',
    taskId: task.taskId,
    timestamp: Date.now(),
    text: fullText,
    tokenCount,
  }
}
