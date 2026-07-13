// CDP 自动化工具 — 通过 Runtime.evaluate 执行 JavaScript 操作 Electron 应用
// 用法: node cdp-eval.mjs "<js_code>"
// Node.js v24+ 内置 WebSocket

const CDP_URL = 'http://127.0.0.1:9222'

async function getWsUrl() {
  const resp = await fetch(`${CDP_URL}/json`)
  const pages = await resp.json()
  const page = pages.find(p => p.type === 'page')
  if (!page) throw new Error('未找到 page target')
  return page.webSocketDebuggerUrl
}

async function evalJS(code) {
  const wsUrl = await getWsUrl()
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })
  const result = await new Promise((resolve, reject) => {
    const msgId = 1
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id === msgId) {
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
    })
    ws.send(JSON.stringify({
      id: msgId,
      method: 'Runtime.evaluate',
      params: {
        expression: code,
        returnByValue: true,
        awaitPromise: true,
        timeout: 90000,
      }
    }))
  })
  ws.close()
  return result
}

const code = process.argv[2]
if (!code) {
  console.error('用法: node cdp-eval.mjs "<js_code>"')
  process.exit(1)
}

try {
  const result = await evalJS(code)
  if (result.exceptionDetails) {
    console.error('JS 异常:', JSON.stringify(result.exceptionDetails, null, 2))
    process.exit(1)
  }
  console.log(JSON.stringify(result.result.value, null, 2))
} catch (e) {
  console.error('CDP 错误:', e.message)
  process.exit(1)
}
