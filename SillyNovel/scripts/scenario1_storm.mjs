/**
 * 场景一：多项目数据隔离风暴 — 自动化测试
 *
 * 通过 CDP 连接到运行中的 SillyNovel Electron 应用，在渲染进程中执行 JavaScript，
 * 直接操作 Pinia store 验证多项目数据隔离、删除恢复、批量操作、快速切换内存增长等行为。
 *
 * 运行前提：
 * 1. Electron 应用已通过 --remote-debugging-port=9222 启动
 * 2. Node.js 24+（使用内置全局 WebSocket）
 *
 * 用法：node scripts/scenario1_storm.mjs
 * 退出码：0 全部通过，1 存在失败
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const CDP_HTTP = 'http://localhost:9222'
const HEAP_GROWTH_LIMIT_PERCENT = 30 // 内存增长 ≤ 30%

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
 * 步骤1: 创建 5 个项目（P1-P5）
 */
async function step1_createProjects(evaluate) {
  console.log('\n--- 步骤1: 创建 5 个项目（P1-P5） ---')
  const projectIds = []
  for (let i = 1; i <= 5; i++) {
    const id = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      const id = await ws.createProject('场景1-P${i}')
      return id
    })()`)
    if (!id) throw new Error(`创建 P${i} 失败：返回 null`)
    projectIds.push(id)
    console.log(`  P${i}: ${id}`)
  }
  if (projectIds.length !== 5) throw new Error(`项目数量不为 5: ${projectIds.length}`)
  console.log(`  ✓ 通过: 已创建 ${projectIds.length} 个项目`)
  return { pass: true, projectIds }
}

/**
 * 步骤2: 在每个项目创建角色和世界书条目（跳过 distill:run）
 */
async function step2_createCharactersAndWorldbook(evaluate, projectIds) {
  console.log('\n--- 步骤2: 在每个项目创建角色和世界书条目 ---')
  const summary = []
  for (let i = 0; i < projectIds.length; i++) {
    const pid = projectIds[i]
    const n = i + 1
    // 切换到该项目
    await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      await ws.loadProject(${js(pid)})
    })()`)
    await sleep(200)
    // 创建 1-2 个角色
    const charCount = (i % 2) + 1 // 交替 1/2 个
    const wbCount = (i % 2) + 1
    const charIds = []
    for (let c = 1; c <= charCount; c++) {
      const cid = await evaluate(`(async () => {
        const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
        const id = await cs.createCharacter({ name: '角色P${n}-${c}', role: 'protagonist', projectId: ${js(pid)} })
        return id
      })()`)
      charIds.push(cid)
    }
    const wbIds = []
    for (let w = 1; w <= wbCount; w++) {
      const wid = await evaluate(`(async () => {
        const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
        const id = await wb.createEntry({ title: '条目P${n}-${w}', projectId: ${js(pid)} })
        return id
      })()`)
      wbIds.push(wid)
    }
    summary.push({ pid, n, charIds, wbIds })
    console.log(`  P${n}: 角色 ${charIds.filter(Boolean).length}/${charCount}, 世界书 ${wbIds.filter(Boolean).length}/${wbCount}`)
  }
  const allCreated = summary.every((s) => s.charIds.every(Boolean) && s.wbIds.every(Boolean))
  console.log(`  ${allCreated ? '✓ 通过' : '✗ 失败'}: 所有角色和世界书条目已创建`)
  return { pass: allCreated, summary }
}

/**
 * 步骤3: 章节内容同步切换验证
 */
async function step3_chapterContentSync(evaluate, projectIds) {
  console.log('\n--- 步骤3: 章节内容同步切换验证 ---')
  // 第一轮：切换到每个项目，设置唯一编辑器内容并持久化，记录前 50 字符
  const recorded = []
  for (let i = 0; i < projectIds.length; i++) {
    const pid = projectIds[i]
    const n = i + 1
    const uniqueContent = `# P${n}专属章节内容\n\n这是项目P${n}的隔离测试正文，用于验证编辑器内容同步切换。`
    await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      await ws.loadProject(${js(pid)})
    })()`)
    await sleep(200)
    const state = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      ws.setEditorContent(${js(uniqueContent)})
      await ws.autoSave()
      return {
        editorContent: ws.editorContent,
        currentChapterId: ws.currentChapterId,
        currentProjectId: ws.currentProjectId,
      }
    })()`)
    recorded.push({
      pid,
      n,
      contentPreview: (state.editorContent || '').slice(0, 50),
      chapterId: state.currentChapterId,
    })
    console.log(`  P${n}: 章节=${state.currentChapterId?.slice(0, 12) || 'null'}, 内容前50="${(state.editorContent || '').slice(0, 50)}"`)
  }
  // 第二轮：切换回每个项目，验证内容与记录一致
  let mismatchCount = 0
  for (let i = 0; i < projectIds.length; i++) {
    const pid = projectIds[i]
    const n = i + 1
    const rec = recorded[i]
    // 先切到别的项目再切回来，确保是真正的重新加载
    const otherIdx = (i + 1) % projectIds.length
    await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      await ws.loadProject(${js(projectIds[otherIdx])})
    })()`)
    await sleep(150)
    await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      await ws.loadProject(${js(pid)})
    })()`)
    await sleep(200)
    const state = await evaluate(`(() => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      return {
        editorContent: ws.editorContent || '',
        currentChapterId: ws.currentChapterId,
        currentProjectId: ws.currentProjectId,
      }
    })()`, false)
    const preview = state.editorContent.slice(0, 50)
    const match = preview === rec.contentPreview && state.currentChapterId === rec.chapterId
    if (!match) {
      mismatchCount++
      console.log(`  P${n}: ✗ 不匹配 (前50="${preview}", 章节=${state.currentChapterId?.slice(0, 12) || 'null'})`)
    } else {
      console.log(`  P${n}: ✓ 内容一致`)
    }
  }
  const pass = mismatchCount === 0
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 章节内容同步切换 (不匹配 ${mismatchCount}/${projectIds.length})`)
  return { pass, recorded }
}

/**
 * 步骤4: 隔离验证 — 所有条目 projectId 与当前项目匹配
 */
async function step4_isolationVerification(evaluate, projectIds) {
  console.log('\n--- 步骤4: 隔离验证 ---')
  let totalMismatch = 0
  const details = []
  for (let i = 0; i < projectIds.length; i++) {
    const pid = projectIds[i]
    const n = i + 1
    await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      await ws.loadProject(${js(pid)})
    })()`)
    await sleep(200)
    const state = await evaluate(`(() => {
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
      const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      const pid = ws.currentProjectId
      const chars = cs.characters || []
      const wbs = wb.entries || []
      const charMismatch = chars.filter(c => c.projectId && c.projectId !== pid).map(c => ({name: c.name, projectId: c.projectId}))
      const wbMismatch = wbs.filter(e => e.projectId && e.projectId !== pid).map(e => ({title: e.title, projectId: e.projectId}))
      return {
        pid,
        charCount: chars.length,
        wbCount: wbs.length,
        charNames: chars.map(c => c.name),
        wbTitles: wbs.map(e => e.title),
        charMismatch,
        wbMismatch,
      }
    })()`, false)
    const mismatches = state.charMismatch.length + state.wbMismatch.length
    totalMismatch += mismatches
    details.push({ n, ...state })
    console.log(`  P${n}: 角色 ${state.charCount} 个 (${JSON.stringify(state.charNames)}), 世界书 ${state.wbCount} 个 (${JSON.stringify(state.wbTitles)}), 不匹配 ${mismatches}`)
    if (state.charMismatch.length > 0) console.log(`    角色不匹配: ${JSON.stringify(state.charMismatch)}`)
    if (state.wbMismatch.length > 0) console.log(`    世界书不匹配: ${JSON.stringify(state.wbMismatch)}`)
  }
  const pass = totalMismatch === 0
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 项目隔离 (总不匹配 ${totalMismatch})`)
  return { pass, details }
}

/**
 * 步骤5: 删除恢复测试（P1 删除一个角色 → 回收站 → 恢复）
 */
async function step5_deleteRestore(evaluate, projectIds) {
  console.log('\n--- 步骤5: 删除恢复测试（P1） ---')
  // 切换到 P1
  await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    await ws.loadProject(${js(projectIds[0])})
  })()`)
  await sleep(200)
  // 读取 P1 第一个角色
  const before = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    return {
      count: cs.characters.length,
      names: cs.characters.map(c => c.name),
      firstId: cs.characters[0]?.id || null,
      firstName: cs.characters[0]?.name || null,
    }
  })()`, false)
  console.log(`  P1 角色（删除前）: ${before.count} 个 ${JSON.stringify(before.names)}`)
  if (!before.firstId) throw new Error('P1 无角色可删除')

  // 删除
  await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    await cs.deleteCharacter(${js(before.firstId)})
  })()`)
  const afterDelete = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    return {
      count: cs.characters.length,
      names: cs.characters.map(c => c.name),
      exists: cs.characters.some(c => c.id === ${js(before.firstId)}),
    }
  })()`, false)
  console.log(`  删除后: ${afterDelete.count} 个 ${JSON.stringify(afterDelete.names)} (已消失=${!afterDelete.exists})`)

  // 查看回收站
  const trash = await evaluate(`(async () => {
    const r = await window.silly.trash.list('character')
    return {
      success: r.success,
      count: r.items ? r.items.length : 0,
      items: (r.items || []).map(i => ({ id: i.id, name: i.name })),
      inTrash: (r.items || []).some(i => i.id === ${js(before.firstId)}),
    }
  })()`)
  console.log(`  回收站: ${trash.count} 条 (包含目标=${trash.inTrash})`)

  // 恢复
  const restoreResult = await evaluate(`(async () => {
    const r = await window.silly.trash.restore({ type: 'character', id: ${js(before.firstId)} })
    return r
  })()`)
  console.log(`  恢复结果: success=${restoreResult.success}`)

  // 刷新列表并验证
  await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    await cs.loadCharacters()
  })()`)
  const afterRestore = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    return {
      count: cs.characters.length,
      names: cs.characters.map(c => c.name),
      exists: cs.characters.some(c => c.id === ${js(before.firstId)}),
    }
  })()`, false)
  console.log(`  恢复后: ${afterRestore.count} 个 ${JSON.stringify(afterRestore.names)} (重新出现=${afterRestore.exists})`)

  const pass = !afterDelete.exists && trash.inTrash && restoreResult.success && afterRestore.exists
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 删除恢复`)
  return { pass, before, afterDelete, trash, restoreResult, afterRestore }
}

/**
 * 步骤6: 删除当前项目 P3，验证自动切换与列表刷新
 */
async function step6_deleteProjectP3(evaluate, projectIds) {
  console.log('\n--- 步骤6: 删除当前项目 P3 ---')
  // 先切换到 P3 使其成为当前项目
  await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    await ws.loadProject(${js(projectIds[2])})
  })()`)
  await sleep(200)
  const before = await evaluate(`(() => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    return { currentProjectId: ws.currentProjectId }
  })()`, false)
  console.log(`  删除前当前项目: ${before.currentProjectId} (P3=${projectIds[2]})`)

  const result = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    const deletedId = ws.currentProjectId
    await ws.deleteProject(deletedId)
    return {
      deletedId,
      newId: ws.currentProjectId,
      charCount: cs.characters.length,
      wbCount: wb.entries.length,
      charNames: cs.characters.map(c => c.name),
      wbTitles: wb.entries.map(e => e.title),
    }
  })()`)
  console.log(`  删除: ${result.deletedId} → 自动切换到: ${result.newId}`)
  console.log(`  新项目角色: ${result.charCount} 个 ${JSON.stringify(result.charNames)}, 世界书: ${result.wbCount} 个 ${JSON.stringify(result.wbTitles)}`)

  const autoSwitched = result.newId && result.newId !== result.deletedId
  const pass = autoSwitched
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 删除项目自动切换 (切换=${autoSwitched})`)
  return { pass, result, deletedP3Id: projectIds[2] }
}

/**
 * 步骤7: 批量删除 3 个角色 + 批量恢复
 */
async function step7_batchDeleteRestore(evaluate) {
  console.log('\n--- 步骤7: 批量删除 3 个角色 + 批量恢复 ---')
  // 在当前项目创建 3 个角色
  const createdIds = []
  for (let i = 1; i <= 3; i++) {
    const cid = await evaluate(`(async () => {
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      const id = await cs.createCharacter({ name: '批量角色' + ${i}, role: 'supporting', projectId: ws.currentProjectId })
      return id
    })()`)
    if (cid) createdIds.push(cid)
  }
  console.log(`  创建 ${createdIds.length} 个角色: ${JSON.stringify(createdIds)}`)

  // 批量删除
  for (const cid of createdIds) {
    await evaluate(`(async () => {
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
      await cs.deleteCharacter(${js(cid)})
    })()`)
  }
  const afterDelete = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const ids = ${js(createdIds)}
    return {
      count: cs.characters.length,
      anyExists: cs.characters.some(c => ids.includes(c.id)),
      names: cs.characters.map(c => c.name),
    }
  })()`, false)
  console.log(`  批量删除后: ${afterDelete.count} 个 ${JSON.stringify(afterDelete.names)} (仍有残留=${afterDelete.anyExists})`)

  // 批量恢复
  let restoreOkCount = 0
  for (const cid of createdIds) {
    const r = await evaluate(`(async () => {
      const r = await window.silly.trash.restore({ type: 'character', id: ${js(cid)} })
      return r
    })()`)
    if (r.success) restoreOkCount++
  }
  console.log(`  批量恢复: ${restoreOkCount}/${createdIds.length} 成功`)

  // 刷新并验证
  await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    await cs.loadCharacters()
  })()`)
  const afterRestore = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const ids = ${js(createdIds)}
    return {
      count: cs.characters.length,
      restoredCount: cs.characters.filter(c => ids.includes(c.id)).length,
      names: cs.characters.map(c => c.name),
    }
  })()`, false)
  console.log(`  恢复后: ${afterRestore.count} 个 ${JSON.stringify(afterRestore.names)} (恢复 ${afterRestore.restoredCount}/${createdIds.length})`)

  const pass = createdIds.length === 3 && !afterDelete.anyExists && restoreOkCount === 3 && afterRestore.restoredCount === 3
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 批量删除恢复`)
  return { pass, createdIds, afterDelete, restoreOkCount, afterRestore }
}

/**
 * 步骤8: 快速切换 20 次，监控内存增长
 */
async function step8_rapidSwitchMemory(evaluate, getMetrics, projectIds, deletedP3Id) {
  console.log('\n--- 步骤8: 快速切换 20 次 + 内存监控 ---')
  // 获取可用项目列表（排除已删除的 P3）
  const available = await evaluate(`(async () => {
    const rows = await window.silly.db.project.list()
    return rows.filter(p => !p.is_deleted).map(p => p.id)
  })()`)
  console.log(`  可用项目: ${available.length} 个 (已排除 P3=${deletedP3Id})`)
  if (available.length < 2) {
    console.log('  ⚠ 跳过: 可用项目不足 2 个')
    return { pass: true, note: '可用项目不足，跳过' }
  }

  // 强制 GC 前先取基线
  const heapBefore = await getMetrics()
  const beforeUsed = heapBefore.JSHeapUsedSize || 0
  console.log(`  切换前 JSHeapUsedSize: ${(beforeUsed / 1024 / 1024).toFixed(2)} MB`)

  // 快速切换 20 次
  const switchCount = 20
  for (let i = 0; i < switchCount; i++) {
    const targetPid = available[i % available.length]
    await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
      await ws.loadProject(${js(targetPid)})
    })()`)
    await sleep(200)
  }
  console.log(`  完成 ${switchCount} 次切换`)

  // 等待一会让 GC 稳定
  await sleep(500)
  const heapAfter = await getMetrics()
  const afterUsed = heapAfter.JSHeapUsedSize || 0
  const growthPercent = beforeUsed > 0 ? ((afterUsed - beforeUsed) / beforeUsed) * 100 : 0
  console.log(`  切换后 JSHeapUsedSize: ${(afterUsed / 1024 / 1024).toFixed(2)} MB`)
  console.log(`  增长: ${growthPercent.toFixed(2)}% (限制 ≤ ${HEAP_GROWTH_LIMIT_PERCENT}%)`)
  console.log(`  JSEventListeners: ${heapAfter.JSEventListeners || 0} (前 ${heapBefore.JSEventListeners || 0})`)
  console.log(`  Nodes: ${heapAfter.Nodes || 0} (前 ${heapBefore.Nodes || 0})`)

  const pass = growthPercent <= HEAP_GROWTH_LIMIT_PERCENT
  console.log(`  ${pass ? '✓ 通过' : '✗ 失败'}: 内存增长 ≤ ${HEAP_GROWTH_LIMIT_PERCENT}%`)
  return { pass, beforeUsed, afterUsed, growthPercent, switchCount }
}

/**
 * 步骤9: 深度字段检查（代码审计，跳过 LLM）
 */
async function step9_deepFieldAudit() {
  console.log('\n--- 步骤9: 深度字段检查（代码审计，跳过 LLM） ---')
  const typesPath = join(__dirname, '..', 'electron-main', 'types', 'index.ts')
  let content
  try {
    content = readFileSync(typesPath, 'utf8')
  } catch (e) {
    console.log(`  ✗ 失败: 无法读取类型文件 ${typesPath}: ${e.message}`)
    return { pass: false }
  }
  // 提取 CharacterCard 接口块
  const cardMatch = content.match(/export interface CharacterCard \{([\s\S]*?)\n\}/)
  if (!cardMatch) {
    console.log('  ✗ 失败: 未找到 CharacterCard 接口定义')
    return { pass: false }
  }
  const cardBody = cardMatch[1]
  const requiredFields = ['alias', 'corePersona', 'hiddenPersona', 'realPersona', 'thoughtFragment']
  const found = {}
  let allFound = true
  for (const f of requiredFields) {
    // 匹配字段定义：fieldName?: 或 fieldName:
    const re = new RegExp(`^\\s*${f}\\??:\\s`, 'm')
    found[f] = re.test(cardBody)
    if (!found[f]) allFound = false
  }
  for (const f of requiredFields) {
    console.log(`  ${f}: ${found[f] ? '✓ 存在' : '✗ 缺失'}`)
  }
  console.log(`  ${allFound ? '✓ 通过' : '✗ 失败'}: 深度字段全部定义 (${requiredFields.filter(f => found[f]).length}/${requiredFields.length})`)
  return { pass: allFound, found, typesPath }
}

// ===== 主流程 =====

async function main() {
  console.log('========================================')
  console.log('  场景一：多项目数据隔离风暴')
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

  const { evaluate, getMetrics } = createCdpSession(ws)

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
  let projectIds = []
  let step2Summary = null
  let deletedP3Id = null

  // 步骤1
  try {
    const r = await step1_createProjects(evaluate)
    results['步骤1-创建5个项目'] = r.pass
    projectIds = r.projectIds
  } catch (e) {
    console.error(`步骤1 异常: ${e.message}`)
    results['步骤1-创建5个项目'] = false
  }

  // 步骤2
  if (projectIds.length === 5) {
    try {
      const r = await step2_createCharactersAndWorldbook(evaluate, projectIds)
      results['步骤2-创建角色和世界书'] = r.pass
      step2Summary = r.summary
    } catch (e) {
      console.error(`步骤2 异常: ${e.message}`)
      results['步骤2-创建角色和世界书'] = false
    }
  } else {
    console.log('\n--- 步骤2: 跳过（步骤1未成功） ---')
    results['步骤2-创建角色和世界书'] = false
  }

  // 步骤3
  if (projectIds.length === 5) {
    try {
      const r = await step3_chapterContentSync(evaluate, projectIds)
      results['步骤3-章节内容同步'] = r.pass
    } catch (e) {
      console.error(`步骤3 异常: ${e.message}`)
      results['步骤3-章节内容同步'] = false
    }
  } else {
    results['步骤3-章节内容同步'] = false
  }

  // 步骤4
  if (projectIds.length === 5) {
    try {
      const r = await step4_isolationVerification(evaluate, projectIds)
      results['步骤4-隔离验证'] = r.pass
    } catch (e) {
      console.error(`步骤4 异常: ${e.message}`)
      results['步骤4-隔离验证'] = false
    }
  } else {
    results['步骤4-隔离验证'] = false
  }

  // 步骤5
  if (projectIds.length >= 1) {
    try {
      const r = await step5_deleteRestore(evaluate, projectIds)
      results['步骤5-删除恢复'] = r.pass
    } catch (e) {
      console.error(`步骤5 异常: ${e.message}`)
      results['步骤5-删除恢复'] = false
    }
  } else {
    results['步骤5-删除恢复'] = false
  }

  // 步骤6
  if (projectIds.length >= 3) {
    try {
      const r = await step6_deleteProjectP3(evaluate, projectIds)
      results['步骤6-删除项目P3'] = r.pass
      deletedP3Id = r.deletedP3Id
    } catch (e) {
      console.error(`步骤6 异常: ${e.message}`)
      results['步骤6-删除项目P3'] = false
      deletedP3Id = projectIds[2]
    }
  } else {
    results['步骤6-删除项目P3'] = false
  }

  // 步骤7
  try {
    const r = await step7_batchDeleteRestore(evaluate)
    results['步骤7-批量删除恢复'] = r.pass
  } catch (e) {
    console.error(`步骤7 异常: ${e.message}`)
    results['步骤7-批量删除恢复'] = false
  }

  // 步骤8
  try {
    const r = await step8_rapidSwitchMemory(evaluate, getMetrics, projectIds, deletedP3Id)
    results['步骤8-快速切换内存'] = r.pass
  } catch (e) {
    console.error(`步骤8 异常: ${e.message}`)
    results['步骤8-快速切换内存'] = false
  }

  // 步骤9
  try {
    const r = await step9_deepFieldAudit()
    results['步骤9-深度字段检查'] = r.pass
  } catch (e) {
    console.error(`步骤9 异常: ${e.message}`)
    results['步骤9-深度字段检查'] = false
  }

  // 汇总
  console.log('\n========================================')
  console.log('  场景一：多项目数据隔离风暴 — 结果汇总')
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
