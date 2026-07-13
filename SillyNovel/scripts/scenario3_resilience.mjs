/**
 * 场景三：高负载连续创作与系统韧性 — 自动化测试
 *
 * 通过 CDP 连接到运行中的 SillyNovel Electron 应用，在渲染进程中执行 JavaScript，
 * 直接操作 Pinia store 验证高负载下的数据操作、对话示例持久化、数据完整性、
 * 内存增长、日志健康与事件监听器累积情况。
 *
 * 重要：由于 LLM 调用不可控，跳过所有涉及 LLM 的步骤（蒸馏、续写、剧场询问/推演），
 * 改为验证数据操作和资源监控。
 *
 * 运行前提：
 * 1. Electron 应用已通过 --remote-debugging-port=9222 启动
 * 2. Node.js 24+（使用内置全局 WebSocket）
 *
 * 用法：node scripts/scenario3_resilience.mjs
 * 退出码：0 全部通过，1 存在失败
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const CDP_HTTP = 'http://localhost:9222'
const HEAP_GROWTH_LIMIT_PERCENT = 30 // 内存增长 ≤ 30%
const LOG_SIZE_LIMIT_BYTES = 50 * 1024 * 1024 // 50MB
const LOG_ERROR_LIMIT = 10
const ROUNDS = 15
const LISTENER_GROWTH_LIMIT = 50 // 事件监听器允许的绝对增长

// ===== CDP 工具 =====

async function getTargetWsUrl() {
  const resp = await fetch(`${CDP_HTTP}/json`)
  const targets = await resp.json()
  const page = targets.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'))
  if (!page) throw new Error('未找到 CDP page target（排除 devtools）')
  return page.webSocketDebuggerUrl
}

function createCdpSession(ws) {
  let msgId = 0
  const pending = new Map()

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data)
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id)
        pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message))
        else resolve(msg.result)
      }
    } catch (e) {
      console.error('CDP message parse error:', e.message)
    }
  }

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++msgId
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id)
          reject(new Error(`CDP ${method} 超时(60s)`))
        }
      }, 60000)
    })
  }

  async function evaluate(expression, awaitPromise = true) {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue: true,
    })
    if (result.exceptionDetails) {
      const desc = result.exceptionDetails.exception?.description || result.exceptionDetails.text
      throw new Error('Evaluate 失败: ' + desc)
    }
    return result.result.value
  }

  async function getMetrics() {
    await send('Performance.enable')
    const result = await send('Performance.getMetrics')
    const metrics = {}
    result.metrics.forEach((m) => (metrics[m.name] = m.value))
    return metrics
  }

  return { send, evaluate, getMetrics }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

// 把 JS 对象/数组安全嵌入到 evaluate 表达式中
function js(val) {
  return JSON.stringify(val)
}

// ===== 步骤实现 =====

/**
 * 记录日志文件基线大小（用于后续只统计本次测试会话产生的 ERROR）
 */
function recordLogSizes() {
  const logDir = join(process.env.APPDATA || '', 'SillyNovel', 'logs')
  const sizes = new Map()
  try {
    const files = readdirSync(logDir).filter((f) => f.endsWith('.log'))
    for (const file of files) {
      const filePath = join(logDir, file)
      const stat = statSync(filePath)
      sizes.set(file, stat.size)
    }
  } catch (e) {
    // 日志目录可能不存在，忽略
  }
  return sizes
}

/**
 * 步骤1: 新建项目"持久战"
 */
async function step1_createProject(evaluate) {
  console.log('\n--- 步骤1: 新建项目"持久战" ---')
  const projectId = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const id = await ws.createProject('持久战_' + Date.now())
    return id
  })()`)
  if (!projectId) throw new Error('创建项目失败：返回 null')
  console.log(`  项目 ID: ${projectId}`)

  // 验证项目已加载为当前项目（createProject 内部会自动 loadProject）
  const currentPid = await evaluate(`(() => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    return ws.currentProjectId
  })()`, false)
  console.log(`  当前项目 ID: ${currentPid}`)
  const pass = currentPid === projectId
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 项目已创建并加载为当前项目`)
  return { pass, projectId }
}

/**
 * 步骤2: 执行 15 轮数据操作循环（不调用 LLM）
 * 每轮：创建 1 个角色 + 1 个世界书条目 + 设置编辑器内容
 * 每 5 轮：删除第一个角色并从回收站恢复
 * 同时记录循环前后的 JSHeapUsedSize
 */
async function step2_dataLoop(evaluate, getMetrics) {
  console.log('\n--- 步骤2: 15 轮数据操作循环 ---')

  // 循环前内存基线
  const heapBefore = await getMetrics()
  const beforeUsed = heapBefore.JSHeapUsedSize || 0
  console.log(`  循环前 JSHeapUsedSize: ${(beforeUsed / 1024 / 1024).toFixed(2)} MB`)

  const roundRecords = []
  let restoreFailures = 0

  for (let i = 1; i <= ROUNDS; i++) {
    // 创建 1 个角色
    const charId = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
      const pid = ws.currentProjectId
      const id = await cs.createCharacter({ name: '角色轮' + ${i}, role: 'protagonist', projectId: pid })
      return id
    })()`)

    // 创建 1 个世界书条目
    const wbId = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
      const pid = ws.currentProjectId
      const id = await wb.createEntry({ title: '条目轮' + ${i}, projectId: pid })
      return id
    })()`)

    // 设置编辑器内容（同步操作）
    const content = '第' + i + '轮内容...' + 'x'.repeat(500)
    await evaluate(`(() => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      ws.setEditorContent(${js(content)})
    })()`, false)

    // 记录当前状态
    const state = await evaluate(`(() => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
      const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
      return {
        editorLength: (ws.editorContent || '').length,
        charCount: cs.characters.length,
        wbCount: wb.entries.length,
      }
    })()`, false)
    roundRecords.push({ round: i, charId, wbId, ...state })
    console.log(`  轮${i}: 编辑器长度=${state.editorLength}, 角色=${state.charCount}, 世界书=${state.wbCount}, charId=${charId ? charId.substring(0, 8) : 'null'}, wbId=${wbId ? wbId.substring(0, 8) : 'null'}`)

    // 每 5 轮删除第一个角色并从回收站恢复
    if (i % 5 === 0) {
      // 获取第一个角色 ID（删除前）
      const firstCharId = await evaluate(`(() => {
        const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
        return cs.characters[0]?.id || null
      })()`, false)

      if (firstCharId) {
        // 删除
        await evaluate(`(async () => {
          const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
          await cs.deleteCharacter(${js(firstCharId)})
        })()`)

        // 从回收站恢复
        const restoreResult = await evaluate(`(async () => {
          const r = await window.silly.trash.restore({ type: 'character', id: ${js(firstCharId)} })
          return r
        })()`)

        // 刷新角色列表
        await evaluate(`(async () => {
          const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
          await cs.loadCharacters()
        })()`)

        // 验证恢复成功
        const afterState = await evaluate(`(() => {
          const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
          return {
            count: cs.characters.length,
            restored: cs.characters.some(c => c.id === ${js(firstCharId)}),
          }
        })()`, false)

        const restoreOk = restoreResult?.success && afterState.restored
        if (!restoreOk) restoreFailures++
        console.log(`    轮${i}删除恢复: 删除+恢复${restoreOk ? '成功' : '失败'}, 角色数=${afterState.count}, restore.success=${restoreResult?.success}, 角色已回来=${afterState.restored}`)
      }
    }
  }

  // 循环后内存
  const heapAfter = await getMetrics()
  const afterUsed = heapAfter.JSHeapUsedSize || 0
  console.log(`  循环后 JSHeapUsedSize: ${(afterUsed / 1024 / 1024).toFixed(2)} MB`)

  const allCreated = roundRecords.every((r) => r.charId && r.wbId)
  const pass = allCreated && restoreFailures === 0
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 15 轮数据操作完成 (全部创建=${allCreated}, 恢复失败=${restoreFailures})`)
  return { pass, roundRecords, beforeUsed, afterUsed, restoreFailures }
}

/**
 * 步骤3: 对话示例持久化验证
 * 创建角色 → 保存对话示例 → 重新加载 → 验证 dialogueExamples 非空
 */
async function step3_dialogueExample(evaluate) {
  console.log('\n--- 步骤3: 对话示例持久化验证 ---')

  // 创建一个角色
  const charId = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const pid = ws.currentProjectId
    const id = await cs.createCharacter({ name: '对话测试角色_' + Date.now(), role: 'supporting', projectId: pid })
    return id
  })()`)
  if (!charId) throw new Error('创建角色失败')
  console.log(`  创建角色: ${charId}`)

  // 保存对话示例
  const saveResult = await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const r = await cs.saveDialogueExample({ characterId: ${js(charId)}, speaker: 'character', text: '测试对话' })
    return r
  })()`)
  console.log(`  保存对话示例: success=${saveResult?.success}, error=${saveResult?.error || '无'}`)

  // 通过 loadCharacterById 重新加载角色
  const card = await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const card = await cs.loadCharacterById(${js(charId)})
    if (!card) return null
    // 对话示例存储在 fieldGroups 中 fieldKey='dialogueExample' 的字段组的 dialogues 数组
    const fg = (card.fieldGroups || []).find(g => (g.fieldKey || g.key) === 'dialogueExample')
    return {
      name: card.name,
      fieldGroupCount: (card.fieldGroups || []).length,
      hasDialogueGroup: !!fg,
      dialogueCount: fg?.dialogues?.length || 0,
      dialogues: (fg?.dialogues || []).map(d => ({ speaker: d.speaker, text: d.text })),
      // 兼容性检查：顶层 dialogueExamples（如果存在）
      topLevelDialogueExamples: card.dialogueExamples || null,
    }
  })()`)

  if (!card) {
    console.log('  ✗ 失败: loadCharacterById 返回 null')
    return { pass: false }
  }

  console.log(`  重新加载角色: ${card.name}`)
  console.log(`  fieldGroups: ${card.fieldGroupCount} 个, 含对话组=${card.hasDialogueGroup}`)
  console.log(`  对话数: ${card.dialogueCount}`)
  if (card.dialogues.length > 0) {
    console.log(`  对话内容: ${JSON.stringify(card.dialogues)}`)
  }

  // 验证 dialogueExamples 字段非空（通过 fieldGroups 中的 dialogueExample 组）
  const pass = card.hasDialogueGroup && card.dialogueCount > 0
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 对话示例已持久化 (dialogueExample 组存在且 dialogues 非空)`)
  return { pass, card }
}

/**
 * 步骤4: 数据完整性审计
 * 15 轮后验证：角色=15, 世界书=15, 编辑器内容长度>0
 */
async function step4_dataAudit(evaluate) {
  console.log('\n--- 步骤4: 数据完整性审计 ---')
  const state = await evaluate(`(() => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    return {
      charCount: cs.characters.length,
      wbCount: wb.entries.length,
      editorLength: (ws.editorContent || '').length,
      currentProjectId: ws.currentProjectId,
      charNames: cs.characters.map(c => c.name),
      wbTitles: wb.entries.map(e => e.title),
    }
  })()`, false)

  // 期望：15 轮创建 15 个角色（删除3+恢复3=15），步骤3额外创建 1 个角色用于对话示例测试
  // 因此总角色数 ≥ 15（步骤3成功时为 16）
  const EXPECTED_CHARS = 15
  console.log(`  角色数量: ${state.charCount} (期望 ≥ ${EXPECTED_CHARS}, 含步骤3的对话测试角色)`)
  console.log(`  世界书条目数: ${state.wbCount} (期望 15)`)
  console.log(`  编辑器内容长度: ${state.editorLength} (期望 > 0)`)

  const charOk = state.charCount >= EXPECTED_CHARS
  const wbOk = state.wbCount === 15
  const editorOk = state.editorLength > 0
  const pass = charOk && wbOk && editorOk
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 数据完整性 (角色=${charOk}, 世界书=${wbOk}, 编辑器=${editorOk})`)
  return { pass, state }
}

/**
 * 步骤5: 内存监控
 * 比较循环前后的 JSHeapUsedSize，计算增长百分比（应 ≤ 30%）
 * 尝试强制 GC，记录 GC 后内存
 */
async function step5_memoryMonitoring(getMetrics, send, evaluate, beforeUsed, afterUsed) {
  console.log('\n--- 步骤5: 内存监控 ---')
  const growthPercent = beforeUsed > 0 ? ((afterUsed - beforeUsed) / beforeUsed) * 100 : 0
  console.log(`  循环前 JSHeapUsedSize: ${(beforeUsed / 1024 / 1024).toFixed(2)} MB`)
  console.log(`  循环后 JSHeapUsedSize: ${(afterUsed / 1024 / 1024).toFixed(2)} MB`)
  console.log(`  增长: ${growthPercent.toFixed(2)}% (限制 ≤ ${HEAP_GROWTH_LIMIT_PERCENT}%)`)

  const growthOk = growthPercent <= HEAP_GROWTH_LIMIT_PERCENT

  // 尝试强制 GC
  let gcMethod = null
  let gcAfterUsed = null

  // 方法1: window.gc()（需要 --js-flags="--expose-gc"）
  const gcAvailable = await evaluate(`(typeof window.gc === 'function')`, false)
  if (gcAvailable) {
    await evaluate(`window.gc()`, false)
    gcMethod = 'window.gc()'
  } else {
    // 方法2: HeapProfiler.collectGarbage（CDP 标准方法）
    try {
      await send('HeapProfiler.enable')
      await send('HeapProfiler.collectGarbage')
      gcMethod = 'HeapProfiler.collectGarbage'
    } catch (e) {
      console.log(`  HeapProfiler.collectGarbage 失败: ${e.message}`)
    }
  }

  if (gcMethod) {
    await sleep(500)
    const gcMetrics = await getMetrics()
    gcAfterUsed = gcMetrics.JSHeapUsedSize || 0
    console.log(`  GC 方法: ${gcMethod}`)
    console.log(`  GC 后 JSHeapUsedSize: ${(gcAfterUsed / 1024 / 1024).toFixed(2)} MB`)
    if (afterUsed > 0 && gcAfterUsed !== null) {
      const gcReduction = ((afterUsed - gcAfterUsed) / afterUsed) * 100
      console.log(`  GC 释放: ${gcReduction.toFixed(2)}%`)
    }
  } else {
    console.log(`  ⚠ 无法强制 GC (window.gc 不可用且 HeapProfiler.collectGarbage 失败)`)
  }

  console.log(`  ${growthOk ? '✓ 通过' : '✗ 失败'}: 内存增长 ≤ ${HEAP_GROWTH_LIMIT_PERCENT}%`)
  return { pass: growthOk, beforeUsed, afterUsed, growthPercent, gcMethod, gcAfterUsed }
}

/**
 * 步骤6: 日志检查
 * 读取 %APPDATA%\SillyNovel\logs，统计总大小（< 50MB）和 ERROR 条数（< 10）
 * 使用基线大小过滤，只统计本次测试会话期间产生的 ERROR（排除历史错误）
 */
async function step6_logCheck(baselineSizes) {
  console.log('\n--- 步骤6: 日志检查 ---')
  const logDir = join(process.env.APPDATA || '', 'SillyNovel', 'logs')
  let totalSize = 0
  let totalErrorCount = 0
  let sessionErrorCount = 0
  let filesChecked = 0
  const sessionErrorSamples = []

  try {
    const files = readdirSync(logDir).filter((f) => f.endsWith('.log'))
    for (const file of files) {
      const filePath = join(logDir, file)
      const stat = statSync(filePath)
      totalSize += stat.size
      filesChecked++

      // 读取整个文件（作为 Buffer 以支持字节偏移切片）
      const buffer = readFileSync(filePath)
      const fullContent = buffer.toString('utf8')

      // 统计全部 ERROR（含历史，仅作参考）
      const allLines = fullContent.split('\n')
      for (const line of allLines) {
        if (/\bERROR\b/i.test(line)) {
          totalErrorCount++
        }
      }

      // 只统计本次测试会话期间新增的 ERROR（基于基线字节偏移）
      const baselineSize = baselineSizes?.get(file) || 0
      if (stat.size > baselineSize) {
        const newContent = buffer.subarray(baselineSize).toString('utf8')
        const newLines = newContent.split('\n')
        for (const line of newLines) {
          if (/\bERROR\b/i.test(line)) {
            sessionErrorCount++
            if (sessionErrorSamples.length < 5) {
              sessionErrorSamples.push(line.trim().substring(0, 150))
            }
          }
        }
      }
    }
  } catch (e) {
    console.log(`  ⚠ 无法读取日志目录: ${e.message}`)
    return { pass: false, error: e.message }
  }

  const sizeMB = (totalSize / 1024 / 1024).toFixed(2)
  console.log(`  日志目录: ${logDir}`)
  console.log(`  日志文件: ${filesChecked} 个, 总大小: ${sizeMB} MB`)
  console.log(`  全部 ERROR 条数（含历史）: ${totalErrorCount}`)
  console.log(`  本次测试会话 ERROR 条数: ${sessionErrorCount}`)
  if (sessionErrorSamples.length > 0) {
    console.log(`  本次会话 ERROR 样本（前 ${sessionErrorSamples.length} 条）:`)
    sessionErrorSamples.forEach((s, idx) => console.log(`    [${idx + 1}] ${s}`))
  }

  const sizeOk = totalSize < LOG_SIZE_LIMIT_BYTES
  const errorOk = sessionErrorCount < LOG_ERROR_LIMIT
  const pass = sizeOk && errorOk
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 日志健康 (大小<50MB=${sizeOk}, 本次会话ERROR<10=${errorOk})`)
  return { pass, totalSize, totalErrorCount, sessionErrorCount, filesChecked }
}

/**
 * 步骤7: 事件监听器累积检查
 * 在风格实验室和角色工坊之间切换 10 次，每次切换后触发 GC 再记录 JSEventListeners 数量
 * 验证未累积（最后一次应接近第一次）
 *
 * 说明：Vue 组件卸载后，事件监听器的回收依赖 V8 的 GC 调度。
 * 不触发 GC 时，监听器数量会因"延迟 GC"持续上涨，无法反映真实泄漏。
 * 因此在每次切换后调用 HeapProfiler.collectGarbage 强制回收，再记录数量。
 * 这样得到的差值代表真正的永久泄漏（无法被 GC 回收的监听器）。
 */
async function step7_eventListenerCheck(evaluate, getMetrics, send) {
  console.log('\n--- 步骤7: 事件监听器累积检查（切换间触发 GC） ---')
  const listenerRecords = []

  // 启用 HeapProfiler 以便后续调用 collectGarbage
  try {
    await send('HeapProfiler.enable')
  } catch (e) {
    console.log(`  ⚠ HeapProfiler.enable 失败: ${e.message}（将退化为无 GC 模式）`)
  }

  for (let i = 0; i < 10; i++) {
    // 交替切换：偶数次 → style-lab，奇数次 → characters
    const target = i % 2 === 0 ? '#/style-lab' : '#/characters'
    const label = i % 2 === 0 ? '风格实验室' : '角色工坊'
    await evaluate(`window.location.hash = ${js(target)}`, false)
    await sleep(800) // 等待路由切换和组件挂载/卸载完成

    // 切换后触发 GC，回收已卸载组件的延迟监听器
    let listenersBeforeGc = 0
    const metricsBeforeGc = await getMetrics()
    listenersBeforeGc = metricsBeforeGc.JSEventListeners || 0

    try {
      await send('HeapProfiler.collectGarbage')
      await sleep(300) // 等待 GC 完成
    } catch (e) {
      // GC 失败时仅记录告警，继续使用 beforeGc 数值
      console.log(`  ⚠ 切换${i + 1} GC 失败: ${e.message}`)
    }

    const metrics = await getMetrics()
    const listeners = metrics.JSEventListeners || 0
    const nodes = metrics.Nodes || 0
    listenerRecords.push({
      switch: i + 1,
      target: label,
      listenersBeforeGc,
      listenersAfterGc: listeners,
      nodes,
    })
    console.log(`  切换${i + 1} → ${label}: GC前=${listenersBeforeGc}, GC后=${listeners}, Nodes=${nodes}`)
  }

  // 使用 GC 后的数值进行比较（代表真实永久泄漏）
  // 注意：由于交替切换两个不同页面，首次和末次必然是不同页面，
  // 不同页面的基线监听器数量不同（如 Style Lab=188, Characters=127），
  // 直接比较首末会得到页面间差异而非泄漏。
  // 正确做法：按页面分组，比较同一页面的首次和末次值。
  const styleRecords = listenerRecords.filter((r) => r.target === '风格实验室')
  const charRecords = listenerRecords.filter((r) => r.target === '角色工坊')

  const styleFirst = styleRecords[0]?.listenersAfterGc || 0
  const styleLast = styleRecords[styleRecords.length - 1]?.listenersAfterGc || 0
  const styleDiff = styleLast - styleFirst

  const charFirst = charRecords[0]?.listenersAfterGc || 0
  const charLast = charRecords[charRecords.length - 1]?.listenersAfterGc || 0
  const charDiff = charLast - charFirst

  // 取两个页面中增长较大者作为最终差值
  const absDiff = Math.max(Math.abs(styleDiff), Math.abs(charDiff))

  console.log(`  风格实验室: 首次=${styleFirst}, 末次=${styleLast}, 增长=${styleDiff > 0 ? '+' : ''}${styleDiff}`)
  console.log(`  角色工坊: 首次=${charFirst}, 末次=${charLast}, 增长=${charDiff > 0 ? '+' : ''}${charDiff}`)
  console.log(`  最大绝对增长: ${absDiff} (限制 ≤ ${LISTENER_GROWTH_LIMIT})`)

  const pass = absDiff <= LISTENER_GROWTH_LIMIT
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 事件监听器未累积（同页面 GC 后比较）`)
  return {
    pass,
    styleFirst,
    styleLast,
    styleDiff,
    charFirst,
    charLast,
    charDiff,
    absDiff,
    listenerRecords,
  }
}

// ===== 主流程 =====

async function main() {
  console.log('========================================')
  console.log('  场景三：高负载连续创作与系统韧性')
  console.log('========================================')

  const wsUrl = await getTargetWsUrl()
  console.log(`CDP: ${wsUrl.substring(0, 70)}...`)

  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = () => resolve()
    ws.onerror = (e) => reject(new Error('WebSocket error: ' + (e.message || 'unknown')))
    setTimeout(() => reject(new Error('连接超时')), 10000)
  })
  console.log('✓ WebSocket 已连接')

  const { send, evaluate, getMetrics } = createCdpSession(ws)

  // 暴露 Vue app
  const ok = await evaluate(`(() => {
    if (!window.__app__) {
      const el = document.querySelector('#app')
      if (el && el.__vue_app__) {
        window.__app__ = el.__vue_app__
        return true
      }
      return false
    }
    return true
  })()`, false)
  if (!ok) {
    console.error('✗ 未找到 Vue app 实例（#app.__vue_app__ 不存在）')
    try { ws.close() } catch {}
    process.exit(1)
  }
  console.log('✓ Vue app 实例已就绪')

  // 验证 Pinia stores
  const storesOk = await evaluate(`(() => {
    const p = window.__app__.config.globalProperties.$pinia
    return {
      w: p._s.has('writing'),
      c: p._s.has('character'),
      wb: p._s.has('worldbook'),
    }
  })()`, false)
  console.log(`Stores: writing=${storesOk.w} character=${storesOk.c} worldbook=${storesOk.wb}`)
  if (!storesOk.w || !storesOk.c || !storesOk.wb) {
    console.error('✗ Pinia stores 未就绪')
    try { ws.close() } catch {}
    process.exit(1)
  }

  const results = {}
  let projectId = null
  let heapBefore = 0
  let heapAfter = 0

  // 记录日志文件基线大小（用于步骤6过滤本次会话的 ERROR）
  const logBaseline = recordLogSizes()

  // 步骤1: 新建项目
  try {
    const r = await step1_createProject(evaluate)
    results['步骤1-新建项目'] = r.pass
    projectId = r.projectId
  } catch (e) {
    console.error(`步骤1 异常: ${e.message}`)
    results['步骤1-新建项目'] = false
  }

  // 步骤2: 15 轮数据操作循环
  if (projectId) {
    try {
      const r = await step2_dataLoop(evaluate, getMetrics)
      results['步骤2-15轮数据操作'] = r.pass
      heapBefore = r.beforeUsed
      heapAfter = r.afterUsed
    } catch (e) {
      console.error(`步骤2 异常: ${e.message}`)
      results['步骤2-15轮数据操作'] = false
    }
  } else {
    console.log('\n--- 步骤2: 跳过（步骤1未成功） ---')
    results['步骤2-15轮数据操作'] = false
  }

  // 步骤3: 对话示例持久化验证
  if (projectId) {
    try {
      const r = await step3_dialogueExample(evaluate)
      results['步骤3-对话示例持久化'] = r.pass
    } catch (e) {
      console.error(`步骤3 异常: ${e.message}`)
      results['步骤3-对话示例持久化'] = false
    }
  } else {
    results['步骤3-对话示例持久化'] = false
  }

  // 步骤4: 数据完整性审计
  if (projectId) {
    try {
      const r = await step4_dataAudit(evaluate)
      results['步骤4-数据完整性审计'] = r.pass
    } catch (e) {
      console.error(`步骤4 异常: ${e.message}`)
      results['步骤4-数据完整性审计'] = false
    }
  } else {
    results['步骤4-数据完整性审计'] = false
  }

  // 步骤5: 内存监控
  try {
    const r = await step5_memoryMonitoring(getMetrics, send, evaluate, heapBefore, heapAfter)
    results['步骤5-内存监控'] = r.pass
  } catch (e) {
    console.error(`步骤5 异常: ${e.message}`)
    results['步骤5-内存监控'] = false
  }

  // 步骤6: 日志检查
  try {
    const r = await step6_logCheck(logBaseline)
    results['步骤6-日志检查'] = r.pass
  } catch (e) {
    console.error(`步骤6 异常: ${e.message}`)
    results['步骤6-日志检查'] = false
  }

  // 步骤7: 事件监听器累积检查（切换间触发 GC）
  try {
    const r = await step7_eventListenerCheck(evaluate, getMetrics, send)
    results['步骤7-事件监听器累积'] = r.pass
  } catch (e) {
    console.error(`步骤7 异常: ${e.message}`)
    results['步骤7-事件监听器累积'] = false
  }

  // 汇总
  console.log('\n========================================')
  console.log('  场景三：高负载连续创作与系统韧性 — 结果汇总')
  console.log('========================================')
  let allPass = true
  for (const [name, pass] of Object.entries(results)) {
    console.log(`  ${name}: ${pass ? '✓ 通过' : '✗ 失败'}`)
    if (!pass) allPass = false
  }
  const passCount = Object.values(results).filter(Boolean).length
  const totalCount = Object.keys(results).length
  console.log(`\n  通过 ${passCount}/${totalCount}`)
  console.log(`  总体: ${allPass ? '✓ 全部通过' : '✗ 存在失败'}`)

  try { ws.close() } catch {}
  process.exit(allPass ? 0 : 1)
}

main().catch((e) => {
  console.error('脚本异常:', e)
  process.exit(1)
})
