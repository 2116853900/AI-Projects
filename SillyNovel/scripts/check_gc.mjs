import http from 'node:http'

async function main() {
  // 获取 target
  const resp = await fetch('http://localhost:9222/json')
  const targets = await resp.json()
  const page = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
  if (!page) { console.error('No page target'); process.exit(1) }

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let msgId = 0
  const pending = new Map()
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || m); pending.delete(m.id) }
  }
  function send(method, params = {}) {
    return new Promise(r => { const i = ++msgId; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  }

  ws.onopen = async () => {
    await send('Performance.enable')
    await send('HeapProfiler.enable')

    let r = await send('Performance.getMetrics')
    if (!r || !r.metrics) { console.log('getMetrics result:', JSON.stringify(r)); ws.close(); process.exit(1) }
    let m = {}; r.metrics.forEach(x => m[x.name] = x.value)
    console.log('GC前 - Listeners:', m.JSEventListeners, 'Heap:', (m.JSHeapUsedSize / 1048576).toFixed(2) + 'MB')

    await send('HeapProfiler.collectGarbage')
    await new Promise(r => setTimeout(r, 1000))

    r = await send('Performance.getMetrics')
    m = {}; r.metrics.forEach(x => m[x.name] = x.value)
    console.log('GC后 - Listeners:', m.JSEventListeners, 'Heap:', (m.JSHeapUsedSize / 1048576).toFixed(2) + 'MB')

    // 再做5次路由切换+GC
    for (let i = 0; i < 5; i++) {
      await send('Runtime.evaluate', { expression: `window.__app__.config.globalProperties.$router.push('/characters')`, awaitPromise: true })
      await new Promise(r => setTimeout(r, 500))
      await send('Runtime.evaluate', { expression: `window.__app__.config.globalProperties.$router.push('/style-lab')`, awaitPromise: true })
      await new Promise(r => setTimeout(r, 500))
    }

    r = await send('Performance.getMetrics')
    m = {}; r.metrics.forEach(x => m[x.name] = x.value)
    console.log('5次切换后 - Listeners:', m.JSEventListeners, 'Heap:', (m.JSHeapUsedSize / 1048576).toFixed(2) + 'MB')

    await send('HeapProfiler.collectGarbage')
    await new Promise(r => setTimeout(r, 2000))

    r = await send('Performance.getMetrics')
    m = {}; r.metrics.forEach(x => m[x.name] = x.value)
    console.log('5次切换+GC后 - Listeners:', m.JSEventListeners, 'Heap:', (m.JSHeapUsedSize / 1048576).toFixed(2) + 'MB')

    ws.close(); process.exit(0)
  }
}
main().catch(e => { console.error(e); process.exit(1) })
