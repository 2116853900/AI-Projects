// electron-main/ipc/distill-deep.ts
// Task 7: distill:* / deep:* 频道 —— 深度蒸馏执行/取消 + 评估
// ============================================================
// 包含 executeDistill 辅助函数和 activeDistillWorkers 注册表,
// 从 main.ts 的 registerIpcHandlers() 内部迁移而来,逻辑保持不变。
// ============================================================

import { ipcMain } from 'electron'
import { logger } from '../services/Logger'
import { getDatabaseService } from '../services/DatabaseService'
import { getConfigStore, type ApiConfig } from '../services/ConfigStore'
import { DEFAULT_API_CONFIG, DISTILL_TOTAL_TIMEOUT_MS, DISTILL_SEGMENT_CHAR_LIMIT, DISTILL_MAX_TOKENS_MAP } from '../config/constants'
import { DistillWorker } from '../workers/DistillWorker'
import { isCharacterResult, isWorldbookResult, isStyleResult, isPresetResult } from '../workers/distill-worker-entry'
import { evaluateDistillResult } from '../services/EvaluateService'
import { withErrorHandler, mapErrorToChinese } from '../ipc-utils'
import { characterRowToCard } from '../services/transform/characterTransform'
import { worldbookRowToEntry } from '../services/transform/worldbookTransform'
import { computeDynamicTimeout } from '../utils/dynamicTimeout'
import { safeSend } from './helpers'
import type { CharacterCard, CharacterRow, DistillMode, DistillResult, PresetCard, StyleDistillResult, WorldbookEntry, WorldbookRow } from '../types'
import type { IpcContext } from './types'

// Task 8.3: 全局蒸馏 Worker 注册表,支持 distill:cancel IPC 主动终止在途蒸馏
// 支持并行 'all' 模式:前端可同时发起 character/worldbuilding/style 三个 distill:run
const activeDistillWorkers = new Set<DistillWorker>()

// 共享蒸馏执行逻辑(distill:run 与 character:distill 复用)
// Task 8:Worker.run 第4参数改为 mode,内部按 mode 选择 prompt;返回 DistillResult 联合类型
// Task 10:新增 sender 参数,Worker 推送的进度消息通过 sender.send('distill:progress', ...) 转发到渲染进程
// Task 5:导出供 character:distill 兼容转发复用
export async function executeDistill(
  text: string,
  options: { mode?: DistillMode; selectedModel?: string; humanityLevel?: number; projectId?: string } = {},
  sender?: Electron.WebContents
): Promise<{ success: boolean; mode: DistillMode; result?: DistillResult; error?: string }> {
  const mode: DistillMode = options.mode || 'character'
  const selectedModel = options.selectedModel
  // Task 2: 使用前端传入的 projectId,避免蒸馏中切换项目导致结果写入错误项目
  const currentProjectId = options.projectId || getConfigStore().get<string | null>('lastOpenedProjectId', null)
  // 'all' 模式并行执行 character/worldbuilding/style/preset 四个 Worker，上限提升到 4
  // LLM 实际并发仍受 Semaphore（cloud=3, local=6）控制，不会超限
  const MAX_CONCURRENT_DISTILL = 4
  if (activeDistillWorkers.size >= MAX_CONCURRENT_DISTILL) {
    return { success: false, mode, error: `蒸馏任务并发数已达上限(${MAX_CONCURRENT_DISTILL})，请等待当前任务完成后再试` }
  }
  const worker = new DistillWorker()
  activeDistillWorkers.add(worker)
  // Fix 26: Worker 整体超时兜底(120 秒),避免死锁/消息循环停滞导致前端永久 isDistilling
  let workerTimeoutId: NodeJS.Timeout | undefined
  // H0005 修复: sender(WebContents) 销毁时(窗口关闭/页面切换)主动 terminate Worker,
  // 避免后台 Worker 继续运行浪费 CPU/网络资源,直到整体超时才被回收
  let onSenderDestroyed: (() => void) | undefined
  if (sender) {
    onSenderDestroyed = () => {
      try {
        worker.terminate()
        logger.info('ipc', `distill sender 销毁,已主动 terminate Worker mode=${mode}`)
      } catch (e) {
        logger.warn('ipc', `distill sender 销毁后 terminate Worker 失败: ${(e as Error).message}`)
      }
    }
    sender.once('destroyed', onSenderDestroyed)
  }
  try {
    if (!text || !text.trim()) {
      return { success: false, mode, error: '蒸馏文本不能为空' }
    }
    // 获取当前项目的现有角色作为上下文(按 project_id 过滤,避免跨项目去重)
    const existingRows = currentProjectId
      ? getDatabaseService().query<CharacterRow>('SELECT * FROM characters WHERE project_id = ? AND is_deleted = 0', [currentProjectId])
      : []
    const existingCharacters = existingRows.map(characterRowToCard)
    logger.debug('ipc', `distill 现有角色数=${existingCharacters.length} mode=${mode} projectId=${currentProjectId || '(none)'}`)

    // worldbuilding 模式:获取当前项目的现有世界书条目作为上下文(按 project_id 过滤,避免跨项目/重复蒸馏产生重复条目)
    const existingWorldbookRows = (mode === 'worldbuilding' && currentProjectId)
      ? getDatabaseService().query<WorldbookRow>('SELECT * FROM worldbook_entries WHERE project_id = ? AND is_deleted = 0', [currentProjectId])
      : []
    const existingWorldbook = existingWorldbookRows.map(worldbookRowToEntry)

    // 获取 API 配置(传给 Worker,Worker 再通过 parentPort 请求主进程调用 LLM)
    const apiConfig = getConfigStore().get<ApiConfig>('apiConfig', DEFAULT_API_CONFIG)

    // 蒸馏场景需要更大的输出空间(8角色×14字段完整 JSON 可能超过 4096 tokens 默认值)
    // 按 mode 动态设置 maxTokens：character/worldbuilding 输出体量大（8角色×15字段≈30K+字符），需要更高上限
    // preset 输出较小（2-5个预设方案的 JSON），8192 足够
    apiConfig.maxTokens = DISTILL_MAX_TOKENS_MAP[mode]
    // Task 5/6: 动态超时 — 根据全文长度与模型提供者计算,本地模型翻倍
    // 此值为基线;分段蒸馏时 Worker 内 requestLlm 按各段实际长度重新计算覆盖
    const isLocal = apiConfig.modelProvider === 'local'
    apiConfig.timeout = computeDynamicTimeout(text.length, isLocal, apiConfig.maxTokens)

    // Task 14 / A3:若前端传入 selectedModel,则覆盖 apiConfig.model 透传给 Worker
    if (selectedModel && typeof selectedModel === 'string' && selectedModel.trim()) {
      apiConfig.model = selectedModel.trim()
    }

    // Task 10:进度回调,转发到渲染进程;若 sender 已销毁(窗口关闭/项目切换)则静默丢弃
    const onProgress = sender && !sender.isDestroyed()
      ? (data: { stage: string; percent: number; message: string }) => {
          try {
            if (!sender.isDestroyed()) {
              // 附加 mode 字段，供前端 'all' 模式区分 4 个并行 Worker 的进度
              sender.send('distill:progress', { ...data, mode })
            }
          } catch (e) {
            logger.warn('ipc', `转发 distill:progress 失败(忽略): ${(e as Error).message}`)
          }
        }
      : undefined

    // 分段级进度回调,转发到渲染进程 deep:distill-progress 事件(前端 onDistillProgress 监听)
    const onSegmentProgress = sender && !sender.isDestroyed()
      ? (data: { current: number; total: number }) => {
          try {
            if (!sender.isDestroyed()) {
              // 附加 mode 字段，供前端 'all' 模式区分 4 个并行 Worker 的分段进度
              sender.send('deep:distill-progress', { ...data, mode })
            }
          } catch (e) {
            logger.warn('ipc', `转发 deep:distill-progress 失败(忽略): ${(e as Error).message}`)
          }
        }
      : undefined

    // 调用 Worker 执行蒸馏(Task 8:第4参数为 mode,Worker 内部按 mode 选择对应 prompt)
    // Task 10:传入 onProgress 回调,Worker 在各阶段推送进度
    // Fix 26: 整体超时兜底 — 与 worker.run 竞速,超时则 reject 触发 finally 中的 terminate
    // 动态超时:基于分段数 × 单段超时计算,确保整体超时 > 单段超时 × 分段数
    const workerIsLocal = apiConfig.modelProvider === 'local'
    // 分段数:segmentText 按 ≤DISTILL_SEGMENT_CHAR_LIMIT 字切分,取 ceil(text.length / DISTILL_SEGMENT_CHAR_LIMIT)
    const segmentCount = Math.max(1, Math.ceil(text.length / DISTILL_SEGMENT_CHAR_LIMIT))
    // 单分段超时:取 DISTILL_SEGMENT_CHAR_LIMIT 字(分段上限)计算,确保覆盖最长分段
    const singleSegmentTimeout = computeDynamicTimeout(DISTILL_SEGMENT_CHAR_LIMIT, workerIsLocal, apiConfig.maxTokens)
    // 整体超时 = 单分段超时 × 分段数 × 1.5(缓冲系数,覆盖 LLM 重试、JSON 解析等开销)
    // 上限 DISTILL_TOTAL_TIMEOUT_MS(60 分钟),与 project_memory 规定一致,覆盖超长文本
    const WORKER_TIMEOUT_MS = Math.min(singleSegmentTimeout * segmentCount * 1.5, DISTILL_TOTAL_TIMEOUT_MS)
    const timeoutPromise = new Promise<never>((_, reject) => {
      workerTimeoutId = setTimeout(() => reject(new Error(`蒸馏任务整体超时(${Math.round(WORKER_TIMEOUT_MS / 1000)}秒)`)), WORKER_TIMEOUT_MS)
    })
    const result = await Promise.race([
      worker.run(text, existingCharacters, apiConfig, mode, options.humanityLevel, existingWorldbook, onProgress, onSegmentProgress),
      timeoutPromise,
    ])

    // Task 12: 使用类型守卫做类型安全区分,验证 DistillResult 与 mode 一致
    // 类型守卫失败时返回错误;空数组是合法情况(段间回退可能返回部分结果),继续走对应流程
    if (mode === 'character') {
      if (!isCharacterResult(result)) {
        // 空数组是合法情况(段间回退可能返回部分结果),其余类型不匹配直接失败
        if (!Array.isArray(result) || result.length > 0) {
          return { success: false, mode, error: '蒸馏结果类型不匹配，请重试' }
        }
        logger.warn('ipc', `distill 类型守卫警告: mode=character 但 result 是空数组,继续作为 CharacterCard[] 处理`)
      }
      const characters = result as CharacterCard[]
      // character 模式:LLM 返回的角色 JSON 不含 id 字段,需手动生成
      // 否则 saveCharacter 会因 "角色数据不完整,缺少 id 或 name" 拒绝保存
      for (const char of characters) {
        if (!char.id) {
          char.id = `char-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        }
        // Task 2: 填充 projectId,避免前端 saveDistillResults 需要补全
        if (currentProjectId) {
          char.projectId = currentProjectId
        }
        // role 兜底:LLM 未输出 role 或 role 非法时默认为 'supporting'
        const validRoles = ['protagonist', 'supporting', 'antagonist', 'group']
        if (!char.role || !validRoles.includes(char.role as string)) {
          char.role = 'supporting'
        }
      }
      logger.info('ipc', `distill 成功 mode=${mode} 提取 ${characters.length} 个角色`)
    } else if (mode === 'worldbuilding') {
      if (!isWorldbookResult(result)) {
        if (!Array.isArray(result) || result.length > 0) {
          return { success: false, mode, error: '蒸馏结果类型不匹配，请重试' }
        }
        logger.warn('ipc', `distill 类型守卫警告: mode=worldbuilding 但 result 是空数组,继续作为 WorldbookEntry[] 处理`)
      }
      // Task 2: 为世界书条目填充 projectId
      const entries = result as WorldbookEntry[]
      if (currentProjectId) {
        for (const entry of entries) {
          entry.projectId = currentProjectId
        }
      }
      logger.info('ipc', `distill 成功 mode=${mode}`)
    } else if (mode === 'preset') {
      if (!isPresetResult(result)) {
        if (!Array.isArray(result) || result.length > 0) {
          return { success: false, mode, error: '蒸馏结果类型不匹配，请重试' }
        }
        logger.warn('ipc', `distill 类型守卫警告: mode=preset 但 result 是空数组,继续作为 PresetCard[] 处理`)
      }
      const presets = result as PresetCard[]
      // 为预设填充 id/projectId/source
      for (let i = 0; i < presets.length; i++) {
        const p = presets[i]
        if (!p.id) p.id = `preset-${Date.now()}-${i}`
        if (currentProjectId) p.projectId = currentProjectId
        p.source = 'distill'
        p.createdAt = p.createdAt || Date.now()
        p.updatedAt = p.updatedAt || Date.now()
      }
      logger.info('ipc', `distill 成功 mode=preset 提取 ${presets.length} 个预设`)
    } else {
      if (!isStyleResult(result)) {
        return { success: false, mode, error: '蒸馏结果类型不匹配，请重试' }
      }
      logger.info('ipc', `distill 成功 mode=${mode} projectId=${currentProjectId || '(none)'} 风格指纹已提取`)
    }

    // Vue reactive proxy 对象需深拷贝后再 IPC 序列化,避免克隆失败
    // H0007 修复: 深拷贝可能因循环引用/超大对象/特殊类型失败,catch 时降级为浅拷贝确保结果可序列化
    let serializedResult: DistillResult
    try {
      serializedResult = JSON.parse(JSON.stringify(result))
    } catch (e) {
      logger.warn('ipc', `distill 深拷贝失败,降级为浅拷贝: ${(e as Error).message}`)
      // 浅拷贝降级:数组用 spread,对象用 Object.assign,确保至少断开顶层引用
      serializedResult = (Array.isArray(result)
        ? [...result]
        : { ...result }) as DistillResult
    }
    return { success: true, mode, result: serializedResult }
  } catch (err) {
    const rawMsg = (err as Error).message || '未知错误'
    // H-01/H-02: logger 记录原始错误,返回给渲染进程的为中文提示
    const errorMsg = mapErrorToChinese(err)
    logger.error('ipc', `distill 失败 mode=${mode}: ${rawMsg}`, (err as Error).stack)
    return { success: false, mode, error: errorMsg }
  } finally {
    // Fix 26: 清理超时定时器(正常完成或超时 reject 后均会执行)
    if (workerTimeoutId) clearTimeout(workerTimeoutId)
    // H0005: 移除 sender destroyed 监听,避免 Worker 已终止后仍触发回调
    // (once 已保证只触发一次,此处仅清理未触发的监听器)
    if (sender && onSenderDestroyed) {
      sender.removeListener('destroyed', onSenderDestroyed)
    }
    // Task 30 (DYN-0036): 先 terminate 再 delete,且 terminate 包裹 try-catch
    // 避免 terminate 抛错时 delete 不执行,导致 Set 残留 + Worker 资源泄漏
    if (worker) {
      try {
        worker.terminate()
      } catch (e) {
        logger.error('ipc', `distill worker.terminate 失败: ${(e as Error).message}`, (e as Error).stack)
      }
    }
    activeDistillWorkers.delete(worker)
  }
}

/**
 * 注册 distill:* 和 deep:* 频道的 IPC handler。
 */
export function registerDistillDeepIpcHandlers(_ctx: IpcContext): void {
  // distill:run — 调用 DistillWorker 从文本提取深度创作资产(角色卡/世界书/风格指纹)
  // Task 8:第二参数改为 options { mode?, selectedModel? },返回 { success, mode, result?, error? }
  //   - mode='character'    → result 是 CharacterCard[]
  //   - mode='worldbuilding' → result 是 WorldbookEntry[]
  //   - mode='style'        → result 是 StyleFingerprint
  //   - mode='preset'       → result 是 PresetCard[]
  ipcMain.handle('distill:run', withErrorHandler(async (event, text: string, options?: { mode?: DistillMode; selectedModel?: string; humanityLevel?: number; projectId?: string }) => {
    const mode = options?.mode || 'character'
    const selectedModel = options?.selectedModel
    logger.info('ipc', `distill:run textLength=${text?.length || 0} mode=${mode} selectedModel=${selectedModel || '(default)'} projectId=${options?.projectId || '(none)'}`)
    try {
      return await executeDistill(text, options, event.sender)
    } catch (err) {
      const msg = (err as Error).message || '未知错误'
      // A-12: 统一使用 mapErrorToChinese,避免向渲染进程暴露技术栈错误消息
      const errorMsg = mapErrorToChinese(err)
      logger.error('ipc', `distill:run 失败: ${msg}`, (err as Error).stack)
      return { success: false, mode, error: errorMsg }
    }
  }, '深度蒸馏执行失败'))

  // distill:cancel — 主动终止在途蒸馏任务(Task 8.3: 项目切换时主动取消,防止旧结果污染新项目)
  // fire-and-forget 模式:前端不 await,只发送取消请求
  // 返回 { success: true, cancelled: boolean } — cancelled=false 表示无在途任务,无需取消
  ipcMain.handle('distill:cancel', withErrorHandler(async () => {
    if (activeDistillWorkers.size > 0) {
      logger.info('ipc', `distill:cancel 收到取消请求,终止 ${activeDistillWorkers.size} 个在途 Worker`)
      for (const w of activeDistillWorkers) {
        w.terminate()
      }
      activeDistillWorkers.clear()
      // terminate 内部已设置 rejectPending,Worker.run 的 Promise 会 reject
      return { success: true, cancelled: true }
    }
    logger.debug('ipc', 'distill:cancel 无在途任务,跳过')
    return { success: true, cancelled: false }
  }, '取消蒸馏失败'))

  // ============================================================
  // Task 12: 深度蒸馏自动比对评估
  // ============================================================

  // deep:evaluate — 直接在主进程内评估当前蒸馏结果,不依赖 CDP / 子进程
  // 接受蒸馏出的角色卡、世界书条目、风格指纹,与黄金标准 JSON 比对
  // 返回 { success, report, rounds, passed, characters, worldbook, style }
  ipcMain.handle('deep:evaluate', withErrorHandler(async (
    event,
    params: { characters?: CharacterCard[]; worldbook?: WorldbookEntry[]; style?: StyleDistillResult } = {}
  ) => {
    const characters = params.characters || []
    const worldbook = params.worldbook || []
    const style = params.style || null

    logger.info('ipc', `deep:evaluate 角色=${characters.length} 世界书=${worldbook.length} 风格=${style ? '有' : '无'}`)

    // 无蒸馏结果时提示用户先运行深度分析
    if (characters.length === 0 && worldbook.length === 0 && !style) {
      return {
        success: false,
        report: '请先运行深度分析,获取角色卡/世界书/风格指纹后再进行评估',
        rounds: 0,
        passed: false,
        error: '当前无蒸馏结果,请先运行深度分析',
      }
    }

    const result = evaluateDistillResult(characters, worldbook, style)

    // 推送单次评估进度(兼容前端的 evaluate-progress 监听)
    safeSend(event.sender, 'deep:evaluate-progress', {
      round: 1,
      maxRounds: 1,
      metrics: {
        avgCoreCompleteness: result.characters.avgCoreCompleteness,
        avgCoreDepth: result.characters.avgCoreDepth,
        avgMinorCompleteness: result.characters.avgMinorCompleteness,
      },
    })

    logger.info('ipc', `deep:evaluate 完成 passed=${result.passed}`)
    return result
  }, '深度评估执行失败'))
}
