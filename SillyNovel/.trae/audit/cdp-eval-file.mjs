// cdp-eval-file.mjs — 从文件读取 JS 代码并通过 CDP 执行
const CDP_URL = 'http://127.0.0.1:9222'
import { readFileSync } from 'fs'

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
        timeout: 120000,
      }
    }))
  })
  ws.close()
  return result
}

const file = process.argv[2]
if (!file) {
  console.error('用法: node cdp-eval-file.mjs <js_file>')
  process.exit(1)
}

const code = readFileSync(file, 'utf-8')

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
