// CDP 自动化辅助脚本 — 直接连接到 SillyNovel 页面，执行 Runtime.evaluate
// 用法: node test-cdp.mjs "<JS code>" [--await]

const WS_URL_BASE = 'http://localhost:9222'

async function getPageWsUrl() {
  const resp = await fetch(`${WS_URL_BASE}/json/list`)
  const targets = await resp.json()
  // 找到 SillyNovel 页面（不是 DevTools）
  const page = targets.find(t => t.type === 'page' && t.url.startsWith('file://'))
  if (!page) throw new Error('No SillyNovel page target found')
  return page.webSocketDebuggerUrl
}

let msgId = 0

function sendCommand(ws, method, params = {}) {
  const id = ++msgId
  return new Promise((resolve, reject) => {
    const handler = (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id === id) {
        ws.removeEventListener('message', handler)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
    }
    ws.addEventListener('message', handler)
    ws.send(JSON.stringify({ id, method, params }))
  })
}

async function main() {
  // 支持从文件读取 JS 代码（避免 PowerShell 转义问题）
  // 用法: node test-cdp.mjs --file <path> [--await]
  // 或:   node test-cdp.mjs "<JS code>" [--await]
  let jsCode
  let useAwait = false
  if (process.argv[2] === '--file') {
    const fs = await import('fs')
    jsCode = fs.readFileSync(process.argv[3], 'utf-8')
    useAwait = process.argv.includes('--await')
  } else {
    jsCode = process.argv[2] || 'document.title'
    useAwait = process.argv.includes('--await')
  }

  const pageWsUrl = await getPageWsUrl()

  const ws = new WebSocket(pageWsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })

  // 执行 JS
  const result = await sendCommand(ws, 'Runtime.evaluate', {
    expression: jsCode,
    returnByValue: true,
    awaitPromise: useAwait,
    userGesture: true,
  })

  if (result.exceptionDetails) {
    console.error('[cdp] JS exception:', JSON.stringify(result.exceptionDetails, null, 2))
    ws.close()
    process.exit(1)
  }

  // 输出结果（纯文本，便于解析）
  const value = result.result?.value
  if (typeof value === 'string') {
    console.log(value)
  } else {
    console.log(JSON.stringify(value, null, 2))
  }

  ws.close()
}

main().catch(e => { console.error('[cdp] error:', e.message); process.exit(1) })
