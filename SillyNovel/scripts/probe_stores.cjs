// Probe Pinia store APIs via CDP — Step 1 of recheck
const fs = require('fs')

const CDP_HTTP = 'http://localhost:9222'

function createCdpSession(ws) {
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
          reject(new Error(`${method} 超时(60s)`))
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

async function getTargetWsUrl() {
  const resp = await fetch(`${CDP_HTTP}/json`)
  const targets = await resp.json()
  const page = targets.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'))
  if (!page) throw new Error('未找到 CDP page target')
  return page.webSocketDebuggerUrl
}

async function main() {
  const wsUrl = await getTargetWsUrl()
  console.log('CDP:', wsUrl.substring(0, 80))

  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = () => resolve()
    ws.onerror = () => reject(new Error('WebSocket error'))
    setTimeout(() => reject(new Error('连接超时')), 10000)
  })

  const { evaluate, getMetrics, send } = createCdpSession(ws)

  // Ensure Vue app reference is captured
  await evaluate(`(() => {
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

  // Step 1: Probe each store's full key list (state + methods)
  console.log('\n=== Step 1: Probe Pinia store APIs ===')
  const probe = await evaluate(`(() => {
    const pinia = window.__app__.config.globalProperties.\$pinia
    const stores = {}
    const storeIds = Array.from(pinia._s.keys())
    stores.__storeIds = storeIds
    for (const id of storeIds) {
      const s = pinia._s.get(id)
      const keys = Object.keys(s)
      stores[id] = {
        stateKeys: keys.filter(k => typeof s[k] !== 'function'),
        methodKeys: keys.filter(k => typeof s[k] === 'function'),
        stateSnapshot: keys.filter(k => typeof s[k] !== 'function').reduce((acc, k) => {
          const v = s[k]
          if (v === null || v === undefined) { acc[k] = String(v); return acc }
          if (Array.isArray(v)) { acc[k] = 'Array(' + v.length + ')'; return acc }
          if (typeof v === 'object') {
            try { acc[k] = 'Object(' + Object.keys(v).slice(0,5).join(',') + ')'; return acc } catch { acc[k] = 'Object'; return acc }
          }
          if (typeof v === 'string') { acc[k] = v.length > 80 ? v.substring(0, 80) + '...' : v; return acc }
          acc[k] = String(v)
          return acc
        }, {})
      }
    }
    // Also probe window.silly namespaces
    const silly = {}
    silly.__namespaces = Object.keys(window.silly || {})
    for (const ns of silly.__namespaces) {
      const obj = window.silly[ns]
      if (obj && typeof obj === 'object') {
        silly[ns] = Object.keys(obj).filter(k => typeof obj[k] === 'function')
      } else {
        silly[ns] = typeof obj
      }
    }
    return { stores, silly, currentHash: window.location.hash }
  })()`, false)

  console.log('Store IDs:', probe.stores.__storeIds)
  for (const id of probe.stores.__storeIds) {
    if (id === '__storeIds') continue
    const s = probe.stores[id]
    console.log(`\n--- Store: ${id} ---`)
    console.log('  State keys:', s.stateKeys.join(', '))
    console.log('  Method keys:', s.methodKeys.join(', '))
    console.log('  State snapshot:', JSON.stringify(s.stateSnapshot, null, 2))
  }
  console.log('\n--- window.silly namespaces ---')
  console.log('Namespaces:', probe.silly.__namespaces)
  for (const ns of probe.silly.__namespaces) {
    if (ns === '__namespaces') continue
    console.log(`  ${ns}:`, JSON.stringify(probe.silly[ns]))
  }
  console.log('Current hash:', probe.currentHash)

  // Save probe result to a temp file for the next step
  fs.writeFileSync('scripts/store_probe_result.json', JSON.stringify(probe, null, 2))
  console.log('\nProbe result saved to scripts/store_probe_result.json')

  try { ws.close() } catch {}
}

main().catch((e) => {
  console.error('Probe 异常:', e)
  process.exit(1)
})
