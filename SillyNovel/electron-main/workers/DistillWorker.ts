// electron-main/workers/DistillWorker.ts
//
// ============================================================
// DistillWorker:主进程 Worker Threads 包装类
// ============================================================
// 职责:
//   1. 在主进程中创建并管理 Worker Thread
//   2. 向 Worker 发送 { sourceText, existingCharacters, apiConfig, systemPrompt, mode } 请求
//   3. 监听 Worker 的 llm-request 消息,调用 LLMService 后回传 llm-response(Task E3)
//   4. 接收 Worker 返回的 { success, mode, result } 响应
//   5. 通过 Promise 暴露异步接口,支持终止与清理
//
// 注意:
//   - 本类运行在主进程,可访问 logger / LLMService / Electron API
//   - Worker(distill-worker-entry.ts)为纯计算,不可访问上述资源
//   - LLM 调用由本类代理:Worker 通过 parentPort 请求,本类调用 LLMService
//   - 详见研发纲要 R-08 红线约束
// ============================================================

import { Worker } from 'worker_threads'
import * as path from 'path'
import { fileURLToPath } from 'node:url'
import * as fs from 'fs'
import { logger } from '../services/Logger'
import { getLLMService } from '../services/LLMService'
import type { ApiConfig, CharacterCard, ChatMessage, DistillMode, DistillResult, WorldbookEntry } from '../types'
import { DEEP_CHARACTER_EXTRACT_PROMPT } from '../prompts/deep-character-extract'
import { DEEP_WORLDBUILDING_EXTRACT_PROMPT } from '../prompts/deep-worldbuilding-extract'
import { DEEP_STYLE_EXTRACT_PROMPT } from '../prompts/deep-style-extract'
import { DEEP_PRESET_EXTRACT_PROMPT } from '../prompts/deep-preset-extract'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'
// A-13: 统一使用 mapErrorToChinese 进行错误中文化映射(纯函数,Worker 安全)
import { mapErrorToChinese } from '../utils/errorMapping'

// 根据 mode 选择对应的深度提取 Prompt 模板
function selectPromptByMode(mode: DistillMode): string {
  switch (mode) {
    case 'character':
      return DEEP_CHARACTER_EXTRACT_PROMPT
    case 'worldbuilding':
      return DEEP_WORLDBUILDING_EXTRACT_PROMPT
    case 'style':
      return DEEP_STYLE_EXTRACT_PROMPT
    case 'preset':
      return DEEP_PRESET_EXTRACT_PROMPT
  }
}

// Worker 请求消息(Task E3:原始小说文本 + 现有角色 + API 配置 + 系统提示词 + 蒸馏模式)
interface DistillRequest {
  sourceText: string
  existingCharacters: CharacterCard[]
  apiConfig: ApiConfig
  systemPrompt: string
  mode: DistillMode
  humanityLevel?: number
  existingWorldbook?: WorldbookEntry[]
}

// Worker → 主进程:LLM 调用请求
interface LlmRequestMessage {
  type: 'llm-request'
  payload: {
    requestId: string
    messages: Array<{ role: string; content: string }>
    apiConfig: ApiConfig
  }
}

// 主进程 → Worker:LLM 调用响应
interface LlmResponseMessage {
  type: 'llm-response'
  payload: {
    requestId: string
    text?: string
    error?: string
  }
}

// P0-02: Worker → 主进程:对话示例补全请求
interface DialogueCompletionRequestMessage {
  type: 'dialogue-completion-request'
  payload: {
    requestId: string
    character: { name: string; role?: string; corePersona?: string; alias?: string; appearanceJson?: any; sceneSlices?: any[]; fieldGroups?: any[] }
    apiConfig: ApiConfig
  }
}

// P0-02: 主进程 → Worker:对话示例补全响应
interface DialogueCompletionResponseMessage {
  type: 'dialogue-completion-response'
  payload: {
    requestId: string
    dialogues?: Array<{ speaker: string; text: string }>
    error?: string
  }
}

// Worker 响应消息
interface DistillResponse {
  success: boolean
  mode: DistillMode
  result?: DistillResult
  error?: string
}

// Task 10: Worker → 主进程:蒸馏阶段进度推送
interface DistillProgressMessage {
  type: 'progress'
  stage: string
  percent: number
  message: string
}

// Task 10: 进度回调类型,主进程通过此回调将进度转发到渲染进程
type ProgressCallback = (data: { stage: string; percent: number; message: string }) => void

// 分段级进度回调类型,主进程通过此回调将 current/total 转发到渲染进程
type SegmentProgressCallback = (data: { current: number; total: number }) => void

class DistillWorker {
  private worker: Worker | null = null
  private workerPath: string
  private currentRequest: DistillRequest | null = null
  private rejectPending: ((err: Error) => void) | null = null

  constructor(workerPath?: string) {
    // 默认:基于当前文件路径推导 Worker 入口
    // ESM 兼容:使用 import.meta.url
    if (workerPath) {
      this.workerPath = workerPath
    } else {
      // 生产环境:dist-electron/workers/distill-worker-entry.js
      // 开发环境:electron-main/workers/distill-worker-entry.ts(编译后)
      const currentDir = path.dirname(fileURLToPath(import.meta.url))
      // 尝试多个候选路径,适配不同的打包/运行场景
      const candidates = [
        path.join(currentDir, 'distill-worker-entry.js'),
        path.join(currentDir, 'workers', 'distill-worker-entry.js'),
        path.join(currentDir, '..', 'workers', 'distill-worker-entry.js'),
      ]
      this.workerPath = candidates.find(p => fs.existsSync(p)) || candidates[0]
    }
  }

  // ============================================================
  // 启动 Worker 并等待结果(Task E3)
  // ============================================================
  // 流程:
  //   1. 创建 Worker 实例
  //   2. 注册 message / error / exit 事件回调
  //   3. postMessage 发送 { sourceText, existingCharacters, apiConfig, systemPrompt, mode }
  //   4. 收到 llm-request 时调用 LLMService,回传 llm-response
  //   5. 收到最终 { success, mode, result } 后 resolve / reject 并清理资源
  // ============================================================
  async run(
    sourceText: string,
    existingCharacters: CharacterCard[],
    apiConfig: ApiConfig,
    mode: DistillMode,
    humanityLevel?: number,
    existingWorldbook?: WorldbookEntry[],
    onProgress?: ProgressCallback,
    onSegmentProgress?: SegmentProgressCallback
  ): Promise<DistillResult> {
    const systemPrompt = selectPromptByMode(mode)
    logger.info('distill', `Starting distill worker, mode: ${mode}, sourceText length: ${sourceText.length}`)

    return new Promise((resolve, reject) => {
      this.rejectPending = reject
      try {
        this.worker = new Worker(this.workerPath)

        const request: DistillRequest = {
          sourceText,
          existingCharacters,
          apiConfig,
          systemPrompt,
          mode,
          humanityLevel,
          existingWorldbook,
        }
        this.currentRequest = request

        // Worker 消息处理:区分 segment-progress、progress、llm-request、dialogue-completion-request 和最终响应
        this.worker.on('message', (msg: LlmRequestMessage | DialogueCompletionRequestMessage | DistillResponse | DistillProgressMessage) => {
          // 分段级进度消息:转发到主进程回调
          if ((msg as any).type === 'segment-progress') {
            const segMsg = msg as unknown as { type: 'segment-progress'; current: number; total: number }
            if (onSegmentProgress) {
              onSegmentProgress({ current: segMsg.current, total: segMsg.total })
            }
            return
          }
          // Task 10: 处理蒸馏阶段进度消息,转发到主进程回调
          if ((msg as DistillProgressMessage).type === 'progress') {
            const progressMsg = msg as DistillProgressMessage
            if (onProgress) {
              onProgress({
                stage: progressMsg.stage,
                percent: progressMsg.percent,
                message: progressMsg.message,
              })
            }
            return
          }
          // Task E3:处理 LLM 调用请求
          if ((msg as LlmRequestMessage).type === 'llm-request') {
            this.handleLlmRequest(msg as LlmRequestMessage)
            return
          }
          // P0-02:处理对话示例补全请求
          if ((msg as DialogueCompletionRequestMessage).type === 'dialogue-completion-request') {
            this.handleDialogueCompletionRequest(msg as DialogueCompletionRequestMessage)
            return
          }
          // 最终蒸馏响应
          const response = msg as DistillResponse
          if (response.success) {
            logger.info('distill', `Distill completed, mode: ${response.mode}`)
            resolve(response.result as DistillResult)
          } else {
            logger.error('distill', `Distill failed: ${response.error}`)
            reject(new Error(response.error || '蒸馏失败'))
          }
          this.cleanup()
        })

        this.worker.on('error', (err: Error) => {
          logger.error('distill', `Worker error: ${err.message}`, err.stack)
          reject(err)
          this.cleanup()
        })

        this.worker.on('exit', (code) => {
          if (code !== 0) {
            logger.error('distill', `Worker exited with code ${code}`)
          }
          // 无论 code 值都清理资源;若 Promise 未结算(未收到响应)则 reject
          if (this.rejectPending) {
            const errMsg = code === 0
              ? '蒸馏 Worker 异常退出(未返回结果)'
              : `蒸馏 Worker 异常退出(退出码 ${code})`
            this.rejectPending(new Error(errMsg))
            this.rejectPending = null
          }
          this.cleanup()
        })

        this.worker.postMessage(request)
      } catch (err) {
        logger.error('distill', `Failed to start worker: ${(err as Error).message}`, (err as Error).stack)
        const wrappedErr = new Error(`启动蒸馏 Worker 失败: ${(err as Error).message}`)
        reject(wrappedErr)
      }
    })
  }

  // ============================================================
  // 处理 Worker 的 LLM 调用请求(Task E3)
  // ============================================================
  // 接收 Worker 发来的 { type: 'llm-request', payload: { messages, apiConfig } },
  // 调用 LLMService.callAPISync() 获取响应,回传 { type: 'llm-response', payload: { text?, error? } }
  // ============================================================
  private async handleLlmRequest(msg: LlmRequestMessage): Promise<void> {
    const { requestId, messages, apiConfig } = msg.payload
    const response: LlmResponseMessage = { type: 'llm-response', payload: { requestId } }
    const workerRef = this.worker

    try {
      logger.info('distill', `Worker requested LLM call, messages count: ${messages.length}`)

      // 将消息转换为 ChatMessage 格式
      const chatMessages: ChatMessage[] = messages.map(m => ({
        role: m.role as 'system' | 'user' | 'assistant',
        content: m.content,
      }))

      // 调用 LLMService(非流式) — humanityLevel 从 DistillRequest 读取(默认 0,蒸馏/分析场景不应用 L2 扰动)
      const humanityLevel = this.currentRequest?.humanityLevel ?? 0
      const text = await getLLMService().callLLM(chatMessages, apiConfig, undefined, undefined, humanityLevel)
      response.payload.text = text
      logger.info('distill', `LLM call done for worker, response length: ${text.length}`)
    } catch (err) {
      // A-13: 统一使用 mapErrorToChinese 进行错误中文化映射
      const userMsg = mapErrorToChinese(err)
      const errorMsg = `LLM 调用失败: ${userMsg}`
      response.payload.error = errorMsg
      logger.error('distill', `LLM call failed for worker: ${errorMsg}`, (err as Error).stack)
    }

    // 回传 LLM 响应给 Worker;若 worker 已被终止或替换则丢弃结果
    if (this.worker !== workerRef || !this.worker) {
      return
    }
    this.worker.postMessage(response)
  }

  // ============================================================
  // P0-02: 处理 Worker 的对话示例补全请求
  // ============================================================
  // 当角色卡 dialogueExample 对话不足 2 组时,Worker 请求主进程代理调用 LLM 生成至少 3 组对话。
  // 流程:
  //   1. 组装分析 Prompt,要求 LLM 返回 JSON 数组 [{ speaker, text }, ...]
  //   2. 调用 LLMService.callLLM,动态超时(Promise.race + setTimeout,Task 5/6)
  //   3. 解析 JSON,回传 { type: 'dialogue-completion-response', payload: { dialogues?, error? } }
  // 超时/失败时回传 error,Worker 端保留空值不阻断蒸馏流程
  // ============================================================
  private async handleDialogueCompletionRequest(msg: DialogueCompletionRequestMessage): Promise<void> {
    const { requestId, character, apiConfig } = msg.payload
    const response: DialogueCompletionResponseMessage = { type: 'dialogue-completion-response', payload: { requestId } }
    const workerRef = this.worker

    try {
      logger.info('distill', `P0-02 对话补全请求: 角色="${character.name}"`)

      // 组装角色摘要信息(避免传入完整角色卡导致 token 过多)
      const charSummary: string[] = [`姓名: ${character.name}`]
      if (character.alias) charSummary.push(`别称: ${character.alias}`)
      if (character.role) charSummary.push(`定位: ${character.role}`)
      if (character.corePersona) charSummary.push(`核心人设: ${character.corePersona}`)
      if (Array.isArray(character.sceneSlices) && character.sceneSlices.length > 0) {
        const slices = character.sceneSlices.slice(0, 3).map((s: any) => s.trigger || '').filter(Boolean)
        if (slices.length > 0) charSummary.push(`反应触发: ${slices.join('; ')}`)
      }

      const systemPrompt = `你是一个小说角色对话创作助手。请根据角色信息,为该角色生成至少 3 组符合其性格的对话示例。
以 JSON 数组形式返回,每个元素包含:
- speaker: 说话者名称(角色名或对话对象,如"角色A"、"旁白"等)
- text: 台词内容(符合角色性格和语气)

只返回 JSON 数组,不要包含其他文本或代码块标记。示例:
[{"speaker":"${character.name}","text":"这件事没那么简单。"},{"speaker":"路人","text":"您怎么看？"},{"speaker":"${character.name}","text":"走着瞧。"}]`

      const userPrompt = `角色信息:\n${charSummary.join('\n')}\n\n请为该角色生成至少 3 组对话示例。`

      const chatMessages: ChatMessage[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ]

      // Task 5/6: 动态超时 — 按实际 prompt 长度计算,本地模型翻倍
      // 主进程使用完整 prompt(长度 >= Worker 估算值),确保主进程超时 >= Worker 超时,避免主进程先于 Worker 超时
      const dcIsLocal = (apiConfig?.modelProvider as string) === 'local'
      const dcTextLength = systemPrompt.length + userPrompt.length
      const dcTimeoutMs = computeDynamicTimeout(dcTextLength, dcIsLocal, apiConfig?.maxTokens)
      const llmPromise = getLLMService().callLLM(chatMessages, apiConfig, undefined, undefined, 0.6)
      let timer: NodeJS.Timeout | undefined
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`对话补全超时(${dcTimeoutMs / 1000}秒)`)), dcTimeoutMs)
      })
      let rawText: string
      try {
        rawText = await Promise.race([llmPromise, timeoutPromise])
      } finally {
        if (timer) clearTimeout(timer)
      }

      // 解析 JSON(容错处理:去除可能的代码块标记)
      let jsonText = rawText.trim()
      const codeBlockMatch = jsonText.match(/```(?:json)?\s*([\s\S]*?)\s*```/)
      if (codeBlockMatch) {
        jsonText = codeBlockMatch[1].trim()
      }

      let dialogues: Array<{ speaker: string; text: string }> = []
      try {
        const parsed = JSON.parse(jsonText)
        if (Array.isArray(parsed)) {
          dialogues = parsed
            .filter((d: any) => d && typeof d.speaker === 'string' && typeof d.text === 'string')
            .map((d: any) => ({ speaker: d.speaker, text: d.text }))
        }
      } catch (parseErr) {
        logger.warn('distill', `P0-02 对话补全 JSON 解析失败: ${(parseErr as Error).message},角色="${character.name}"`)
        response.payload.error = '对话补全 JSON 解析失败'
      }

      if (dialogues.length > 0) {
        response.payload.dialogues = dialogues
        logger.info('distill', `P0-02 对话补全成功: 角色="${character.name}", 生成 ${dialogues.length} 组对话`)
      } else if (!response.payload.error) {
        response.payload.error = '对话补全未生成有效对话'
      }
    } catch (err) {
      const errorMsg = (err as Error).message || '对话补全失败'
      response.payload.error = errorMsg
      logger.warn('distill', `P0-02 对话补全失败: ${errorMsg}, 角色="${character.name}"(不阻断蒸馏流程)`)
    }

    // 回传对话补全响应给 Worker;若 worker 已被终止或替换则丢弃结果
    if (this.worker !== workerRef || !this.worker) {
      return
    }
    this.worker.postMessage(response)
  }

  // 终止 Worker(用于取消任务或应用退出时清理)
  terminate(): void {
    if (this.rejectPending) {
      this.rejectPending(new Error('蒸馏任务已终止'))
      this.rejectPending = null
    }
    if (this.worker) {
      this.worker.terminate()
      logger.info('distill', 'worker terminated')
      this.cleanup()
    }
  }

  // 清理 Worker 引用,允许 GC 回收
  private cleanup(): void {
    if (this.worker) {
      try { this.worker.terminate() } catch {}
      this.worker = null
    }
    this.currentRequest = null
    this.rejectPending = null
  }
}

export { DistillWorker }
