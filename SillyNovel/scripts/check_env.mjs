// 等待 CDP 就绪并检查 API Key 状态
const CDP_HTTP = 'http://localhost:9222'

async function waitForCdp(maxRetries = 20, intervalMs = 2000) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const resp = await fetch(`${CDP_HTTP}/json`)
      const targets = await resp.json()
      const page = targets.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'))
      if (page) {
        console.log(`✓ CDP 就绪 (尝试 ${i + 1} 次)`)
        console.log(`  Targets: ${targets.length}`)
        targets.forEach((t) => console.log(`  ${t.type} ${t.url.substring(0, 80)}`))
        return page.webSocketDebuggerUrl
      }
      console.log(`  尝试 ${i + 1}: 有 ${targets.length} 个 targets 但无 page`)
    } catch (e) {
      console.log(`  尝试 ${i + 1}: ${e.message}`)
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  return null
}

async function checkApiAndStores(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = () => resolve()
    ws.onerror = (e) => reject(new Error('WebSocket error'))
    setTimeout(() => reject(new Error('连接超时')), 10000)
  })

  let msgId = 0
  const pending = new Map()
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message))
      else resolve(msg.result)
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
          reject(new Error(`${method} 超时`))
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
      throw new Error('Evaluate 失败: ' + result.exceptionDetails.text)
    }
    return result.result.value
  }

  // 等待 Vue app 就绪
  let appReady = false
  for (let i = 0; i < 15; i++) {
    appReady = await evaluate(`(() => {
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
    if (appReady) break
    await new Promise((r) => setTimeout(r, 2000))
  }

  if (!appReady) {
    console.log('✗ Vue app 未就绪')
    try { ws.close() } catch {}
    return
  }
  console.log('✓ Vue app 实例就绪')

  // 检查 Pinia stores
  const stores = await evaluate(`(() => {
    const p = window.__app__.config.globalProperties.$pinia
    return {
      writing: p._s.has('writing'),
      character: p._s.has('character'),
      worldbook: p._s.has('worldbook'),
      style: p._s.has('style'),
      settings: p._s.has('settings'),
    }
  })()`, false)
  console.log(`Stores: writing=${stores.writing} character=${stores.character} worldbook=${stores.worldbook} style=${stores.style} settings=${stores.settings}`)

  // 检查 API Key 状态
  const apiStatus = await evaluate(`(() => {
    const s = window.__app__.config.globalProperties.$pinia._s.get('settings')
    if (!s) return { error: 'settings store not found' }
    const cfg = s.apiConfig || s.config || {}
    return {
      hasApiKey: !!(cfg.apiKey && cfg.apiKey.length > 10),
      apiKeyLength: cfg.apiKey ? cfg.apiKey.length : 0,
      apiKeyPrefix: cfg.apiKey ? cfg.apiKey.substring(0, 8) + '...' : '(空)',
      endpoint: cfg.endpoint || cfg.baseURL || '(默认)',
      model: cfg.model || '(默认)',
    }
  })()`, false)
  console.log('API Key 状态:')
  console.log(`  hasApiKey: ${apiStatus.hasApiKey}`)
  console.log(`  apiKeyLength: ${apiStatus.apiKeyLength}`)
  console.log(`  apiKeyPrefix: ${apiStatus.apiKeyPrefix}`)
  console.log(`  endpoint: ${apiStatus.endpoint}`)
  console.log(`  model: ${apiStatus.model}`)

  // 检查控制台错误
  const consoleErrors = await evaluate(`(() => {
    if (!window.__consoleErrors) {
      window.__consoleErrors = []
      const origError = console.error
      console.error = function(...args) {
        window.__consoleErrors.push(args.join(' ').substring(0, 200))
        origError.apply(console, args)
      }
    }
    return window.__consoleErrors.length
  })()`, false)
  console.log(`控制台错误数（本次会话捕获）: ${consoleErrors}`)

  try { ws.close() } catch {}
}

async function main() {
  console.log('=== Task 1: 审查准备与环境启动 ===\n')

  // 检查测试文件
  console.log('--- 测试文件检查 ---')
  const fs = await import('node:fs')
  const path = await import('node:path')

  const mirrorTxt = 'c:\\Users\\heor\\Documents\\AI\\SillyNovel\\UI\\镜子.txt'
  const goldenJson = 'c:\\Users\\heor\\Documents\\AI\\SillyNovel\\UI\\mirror_golden_standard.json'

  try {
    const stat = fs.statSync(mirrorTxt)
    console.log(`✓ 镜子.txt: ${(stat.size / 1024).toFixed(1)} KB`)
  } catch (e) {
    console.log(`✗ 镜子.txt 不存在: ${e.message}`)
  }

  try {
    const stat = fs.statSync(goldenJson)
    console.log(`✓ mirror_golden_standard.json: ${(stat.size / 1024).toFixed(1)} KB`)
  } catch (e) {
    console.log(`✗ mirror_golden_standard.json 不存在: ${e.message}`)
  }

  // 检查 electron.exe
  const exePath = 'c:\\Users\\heor\\Documents\\AI\\SillyNovel\\release\\SillyNovel\\electron.exe'
  try {
    const stat = fs.statSync(exePath)
    console.log(`✓ electron.exe: ${(stat.size / 1024 / 1024).toFixed(1)} MB`)
  } catch (e) {
    console.log(`✗ electron.exe 不存在: ${e.message}`)
  }

  // 检查日志目录
  const logDir = path.join(process.env.APPDATA || '', 'SillyNovel', 'logs')
  try {
    const files = fs.readdirSync(logDir).filter((f) => f.endsWith('.log'))
    console.log(`✓ 日志目录: ${files.length} 个 .log 文件`)
    for (const f of files) {
      const stat = fs.statSync(path.join(logDir, f))
      console.log(`  ${f}: ${(stat.size / 1024).toFixed(1)} KB`)
    }
  } catch (e) {
    console.log(`✗ 日志目录不存在: ${e.message}`)
  }

  // 等待 CDP
  console.log('\n--- CDP 连接 ---')
  const wsUrl = await waitForCdp()
  if (!wsUrl) {
    console.log('✗ CDP 未能连接')
    process.exit(1)
  }

  // 检查 API Key 和 stores
  console.log('\n--- 应用状态检查 ---')
  await checkApiAndStores(wsUrl)

  console.log('\n=== Task 1 完成 ===')
}

main().catch((e) => {
  console.error('脚本异常:', e)
  process.exit(1)
})
