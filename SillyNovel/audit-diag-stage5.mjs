// 诊断：捕获 #/style-lab 导航时的控制台错误
const CDP_BASE = 'http://localhost:9222'

async function getTarget() {
  const res = await fetch(`${CDP_BASE}/json`)
  const targets = await res.json()
  return targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
}

class CDPClient {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = [] }
  static async create() {
    const target = await getTarget()
    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve)
      ws.addEventListener('error', reject)
    })
    const client = new CDPClient(ws)
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id && client.pending.has(msg.id)) {
        const { resolve, reject } = client.pending.get(msg.id)
        client.pending.delete(msg.id)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
      if (msg.method) {
        client.events.push(msg)
      }
    })
    return client
  }
  async send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true, allowUnsafeEvalBlocking: false,
    })
    if (result.exceptionDetails) {
      throw new Error(`JS 错误: ${result.exceptionDetails.exception?.description || result.exceptionDetails.text}`)
    }
    return result.result.value
  }
  async close() { this.ws.close() }
}

const client = await CDPClient.create()
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

console.log('=== 诊断：捕获 #/style-lab 导航时的错误 ===\n')

await client.send('Runtime.enable')
await client.send('Log.enable')

// 先导航到 #/writer 清空状态
await client.evaluate(`window.location.hash = '#/writer'`)
await sleep(1000)

// 清空事件
client.events.length = 0

// 导航到 #/style-lab
console.log('导航到 #/style-lab...')
await client.evaluate(`window.location.hash = '#/style-lab'`)
await sleep(2000)

// 收集所有 console 和 exception 事件
const consoleErrors = client.events.filter(e => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
const consoleWarnings = client.events.filter(e => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'warning')
const exceptions = client.events.filter(e => e.method === 'Runtime.exceptionThrown')

console.log(`\n捕获 ${consoleErrors.length} 个 console.error, ${consoleWarnings.length} 个 console.warning, ${exceptions.length} 个未捕获异常\n`)

console.log('--- Console Errors ---')
for (const e of consoleErrors) {
  const text = e.params.args.map(a => a.value || a.description || '').join(' ')
  console.log(`  [error] ${text.slice(0, 400)}`)
}

console.log('\n--- Console Warnings ---')
for (const e of consoleWarnings) {
  const text = e.params.args.map(a => a.value || a.description || '').join(' ')
  console.log(`  [warn] ${text.slice(0, 400)}`)
}

console.log('\n--- Uncaught Exceptions ---')
for (const e of exceptions) {
  const desc = e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text
  console.log(`  [exception] ${desc?.slice(0, 600)}`)
}

// 也检查 useMessage 是否能正常调用
const msgCheck = await client.evaluate(`
  (function() {
    try {
      // 检查是否有 n-message-provider
      const provider = document.querySelector('n-message-provider, .n-message-provider')
      return {
        providerExists: !!provider,
        naiveUiVersion: window.__NV_ICONS__ || 'unknown',
      }
    } catch(e) { return { error: e.message } }
  })()
`)
console.log('\n消息 Provider 检查:', JSON.stringify(msgCheck, null, 2))

await client.close()
