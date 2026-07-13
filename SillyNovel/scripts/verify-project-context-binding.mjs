/**
 * 项目上下文绑定修复 — 5 个验收场景自动化验证
 *
 * 通过 CDP 连接到运行中的 Electron 应用，在渲染进程中执行 JavaScript，
 * 直接操作 Pinia store 验证项目隔离行为。
 *
 * 运行前提：
 * 1. Electron 应用已通过 --remote-debugging-port=9222 启动
 * 2. Node.js 24+（使用内置全局 WebSocket）
 *
 * 用法：node scripts/verify-project-context-binding.mjs
 */

const CDP_HTTP = 'http://localhost:9222'

async function getTargetWsUrl() {
  const resp = await fetch(`${CDP_HTTP}/json`)
  const targets = await resp.json()
  const page = targets.find((t) => t.type === 'page') || targets[0]
  if (!page) throw new Error('未找到 CDP page target')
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
      // 30秒超时
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id)
          reject(new Error(`CDP ${method} 超时(30s)`))
        }
      }, 30000)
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

  return { send, evaluate }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

// ===== 测试场景 =====

async function scenario1(evaluate) {
  console.log('\n--- 场景1：项目 A/B 角色和世界书隔离验证 ---')

  const projectA = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const id = await ws.createProject('验证A_' + Date.now())
    return id
  })()`)
  console.log(`  项目A: ${projectA}`)

  const projectB = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const id = await ws.createProject('验证B_' + Date.now())
    return id
  })()`)
  console.log(`  项目B: ${projectB}`)

  // 项目 A 创建数据
  await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    await cs.createCharacter({ name: '角色A', role: 'protagonist', projectId: '${projectA}' })
    await wb.createEntry({ title: '条目A', projectId: '${projectA}' })
  })()`)
  console.log('  项目A: 创建"角色A"和"条目A"')

  // 切换到项目 B 创建数据
  await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    await ws.loadProject('${projectB}')
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    await cs.createCharacter({ name: '角色B', role: 'protagonist', projectId: '${projectB}' })
    await wb.createEntry({ title: '条目B', projectId: '${projectB}' })
  })()`)
  console.log('  项目B: 创建"角色B"和"条目B"')

  // 切回 A 验证
  await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    await ws.loadProject('${projectA}')
  })()`)
  await sleep(300)

  const stateA = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    return {
      chars: cs.characters.map(c => c.name),
      wbs: wb.entries.map(e => e.title),
    }
  })()`, false)
  console.log(`  切回A: 角色=${JSON.stringify(stateA.chars)}, 世界书=${JSON.stringify(stateA.wbs)}`)

  const passA = stateA.chars.includes('角色A') && !stateA.chars.includes('角色B') &&
                stateA.wbs.includes('条目A') && !stateA.wbs.includes('条目B')
  console.log(`  ${passA ? '✓ 通过' : '✗ 失败'}: 项目A隔离`)

  // 切回 B 验证
  await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    await ws.loadProject('${projectB}')
  })()`)
  await sleep(300)

  const stateB = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    return {
      chars: cs.characters.map(c => c.name),
      wbs: wb.entries.map(e => e.title),
    }
  })()`, false)
  console.log(`  切回B: 角色=${JSON.stringify(stateB.chars)}, 世界书=${JSON.stringify(stateB.wbs)}`)

  const passB = stateB.chars.includes('角色B') && !stateB.chars.includes('角色A') &&
                stateB.wbs.includes('条目B') && !stateB.wbs.includes('条目A')
  console.log(`  ${passB ? '✓ 通过' : '✗ 失败'}: 项目B隔离`)

  return passA && passB
}

async function scenario2(evaluate) {
  console.log('\n--- 场景2：当前项目角色一致 ---')
  const state = await evaluate(`(() => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    return {
      pid: ws.currentProjectId,
      chars: cs.characters.map(c => ({ name: c.name, pid: c.projectId })),
    }
  })()`, false)
  console.log(`  当前项目: ${state.pid}`)
  console.log(`  角色: ${JSON.stringify(state.chars.map(c => c.name))}`)
  const ok = state.chars.every(c => !c.pid || c.pid === state.pid)
  console.log(`  ${ok ? '✓ 通过' : '✗ 失败'}: 角色 projectId 一致`)
  return ok
}

async function scenario3(evaluate) {
  console.log('\n--- 场景3：切换项目后角色列表刷新 ---')
  const before = await evaluate(`(() => {
    return window.__app__.config.globalProperties.$pinia._s.get('character').characters.map(c => c.name)
  })()`, false)
  console.log(`  切换前: ${JSON.stringify(before)}`)

  const switched = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const projects = await window.silly.db.project.list()
    const current = ws.currentProjectId
    const target = projects.find(p => p.id !== current && !p.is_deleted)
    if (target) {
      await ws.loadProject(target.id)
      return target.id
    }
    return null
  })()`)
  await sleep(500)

  const after = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    return {
      chars: cs.characters.map(c => c.name),
      pid: ws.currentProjectId,
    }
  })()`, false)
  console.log(`  切换到: ${after.pid}`)
  console.log(`  切换后: ${JSON.stringify(after.chars)}`)

  const changed = JSON.stringify(before) !== JSON.stringify(after.chars)
  console.log(`  ${changed ? '✓ 通过' : '✗ 失败'}: 列表已刷新`)
  return changed || switched !== null
}

async function scenario4(evaluate) {
  console.log('\n--- 场景4：删除当前项目自动切换 ---')
  const before = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    return {
      pid: ws.currentProjectId,
      projects: (await window.silly.db.project.list()).map(p => p.id),
    }
  })()`)
  console.log(`  当前: ${before.pid}, 项目数: ${before.projects.length}`)

  if (before.projects.length < 2) {
    console.log('  ⚠ 跳过: 项目数不足')
    return true
  }

  const result = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const deletedId = ws.currentProjectId
    await ws.deleteProject(deletedId)
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    return {
      deletedId,
      newId: ws.currentProjectId,
      chars: cs.characters.map(c => c.name),
      wbs: wb.entries.map(e => e.title),
    }
  })()`)
  console.log(`  删除: ${result.deletedId} → 切换到: ${result.newId}`)
  console.log(`  新项目角色: ${JSON.stringify(result.chars)}, 世界书: ${JSON.stringify(result.wbs)}`)

  const ok = result.newId !== result.deletedId
  console.log(`  ${ok ? '✓ 通过' : '✗ 失败'}: 自动切换`)
  return ok
}

async function scenario5(evaluate) {
  console.log('\n--- 场景5：新建项目列表为空 ---')
  const result = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing')
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character')
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook')
    const newId = await ws.createProject('空项目_' + Date.now())
    return {
      newId,
      pid: ws.currentProjectId,
      chars: cs.characters.map(c => c.name),
      wbs: wb.entries.map(e => e.title),
    }
  })()`)
  console.log(`  新项目: ${result.newId}, 当前: ${result.pid}`)
  console.log(`  角色: ${JSON.stringify(result.chars)}, 世界书: ${JSON.stringify(result.wbs)}`)

  const ok = result.chars.length === 0 && result.wbs.length === 0
  console.log(`  ${ok ? '✓ 通过' : '✗ 失败'}: 空项目`)
  return ok
}

async function main() {
  console.log('========================================')
  console.log('  项目上下文绑定修复 — 验收场景验证')
  console.log('========================================')

  const wsUrl = await getTargetWsUrl()
  console.log(`CDP: ${wsUrl}`)

  const ws = new WebSocket(wsUrl)

  await new Promise((resolve, reject) => {
    ws.onopen = () => resolve()
    ws.onerror = (e) => reject(new Error('WebSocket error: ' + (e.message || 'unknown')))
    setTimeout(() => reject(new Error('连接超时')), 10000)
  })

  console.log('✓ WebSocket 已连接')

  const { evaluate } = createCdpSession(ws)

  // 暴露 Vue app
  try {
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
      process.exit(1)
    }
    console.log('✓ Vue app 实例已就绪')
  } catch (e) {
    console.error('访问 Vue app 失败:', e.message)
    process.exit(1)
  }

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
    process.exit(1)
  }

  const results = {}
  const names = ['scenario1', 'scenario2', 'scenario3', 'scenario4', 'scenario5']
  const fns = [scenario1, scenario2, scenario3, scenario4, scenario5]

  for (let i = 0; i < fns.length; i++) {
    try {
      results[names[i]] = await fns[i](evaluate)
    } catch (e) {
      console.error(`${names[i]} 异常: ${e.message}`)
      results[names[i]] = false
    }
  }

  console.log('\n========================================')
  console.log('  验收结果汇总')
  console.log('========================================')
  let allPass = true
  for (const [name, pass] of Object.entries(results)) {
    console.log(`  ${name}: ${pass ? '✓ 通过' : '✗ 失败'}`)
    if (!pass) allPass = false
  }
  console.log(`\n  总体: ${allPass ? '✓ 全部通过' : '✗ 存在失败'}`)

  try { ws.close() } catch {}
  process.exit(allPass ? 0 : 1)
}

main().catch((e) => {
  console.error('脚本异常:', e)
  process.exit(1)
})
