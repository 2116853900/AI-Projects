// 直接 CDP 客户端 - 连接到 page target
const http = require('http')

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        try { resolve(JSON.parse(data)) } catch (e) { reject(e) }
      })
    }).on('error', reject)
  })
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl)
    this.msgId = 1
    this.pending = new Map()
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
    })
  }

  async connect() {
    await new Promise((resolve) => this.ws.addEventListener('open', resolve, { once: true }))
    return this
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.msgId++
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate(expression, returnByValue = true, awaitPromise = false) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      returnByValue,
      awaitPromise,
    })
    if (result.exceptionDetails) {
      throw new Error('JS Error: ' + JSON.stringify(result.exceptionDetails))
    }
    return result.result.value
  }

  close() {
    this.ws.close()
  }
}

async function main() {
  try {
    const targets = await httpGet('http://127.0.0.1:9222/json')
    const pageTarget = targets.find((t) => t.type === 'page' && t.url.includes('index.html'))
    if (!pageTarget) {
      console.log('未找到 page target')
      console.log('可用 targets:', targets.map((t) => `${t.type}:${t.url}`).join('\n'))
      process.exit(1)
    }

    console.log('连接到 page target:', pageTarget.url)
    const client = await new CDPClient(pageTarget.webSocketDebuggerUrl).connect()

    // 启用 Runtime
    await client.send('Runtime.enable')

    // 检查 window.silly
    const hasSilly = await client.evaluate('!!window.silly')
    console.log('window.silly 存在:', hasSilly)

    if (hasSilly) {
      const apiKeys = await client.evaluate('JSON.stringify(Object.keys(window.silly))')
      console.log('window.silly API keys:', apiKeys)

      // 检查 trash API
      const hasTrash = await client.evaluate('!!window.silly.trash')
      console.log('window.silly.trash 存在:', hasTrash)

      // 检查当前路由
      const hash = await client.evaluate('window.location.hash')
      console.log('当前路由:', hash)

      // 获取页面标题
      const title = await client.evaluate('document.title')
      console.log('页面标题:', title)
    }

    // 截图
    const screenshot = await client.send('Page.captureScreenshot', { format: 'png' })
    require('fs').writeFileSync('test-screenshot-1.png', Buffer.from(screenshot.data, 'base64'))
    console.log('截图已保存: test-screenshot-1.png')

    client.close()
    console.log('测试完成')
  } catch (e) {
    console.error('错误:', e.message)
    console.error(e.stack)
    process.exit(1)
  }
}

main()
