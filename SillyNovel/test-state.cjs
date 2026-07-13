// 完整的 CDP 测试框架 - 检查应用状态
const http = require('http')
const fs = require('fs')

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

  async evaluate(expression, awaitPromise = false) {
    // 用 async IIFE 包装以支持 await
    const wrapped = `(async () => { ${expression} })()`
    const result = await this.send('Runtime.evaluate', {
      expression: wrapped,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.exceptionDetails) {
      const err = result.exceptionDetails
      const text = err.exception ? err.exception.description : err.text
      throw new Error('JS Error: ' + text)
    }
    return result.result.value
  }

  // 直接执行（不包装 async）
  async evalRaw(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: false,
    })
    if (result.exceptionDetails) {
      const err = result.exceptionDetails
      const text = err.exception ? err.exception.description : err.text
      throw new Error('JS Error: ' + text)
    }
    return result.result.value
  }

  async screenshot(name) {
    const shot = await this.send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(name, Buffer.from(shot.data, 'base64'))
    console.log(`  截图: ${name}`)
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
      process.exit(1)
    }

    const client = await new CDPClient(pageTarget.webSocketDebuggerUrl).connect()
    await client.send('Runtime.enable')

    console.log('=== 应用状态检查 ===\n')

    // 1. 检查 API 配置
    console.log('--- API 配置 ---')
    const apiConfig = await client.evaluate(`return JSON.stringify(await window.silly.settings.get('apiConfig'))`)
    console.log('apiConfig:', apiConfig)

    // 2. 检查当前项目
    console.log('\n--- 当前项目 ---')
    const currentProject = await client.evaluate(`return JSON.stringify(await window.silly.db.project.current())`)
    console.log('currentProject:', currentProject)

    // 3. 检查项目列表
    console.log('\n--- 项目列表 ---')
    const projects = await client.evaluate(`return JSON.stringify(await window.silly.db.project.list())`)
    console.log('projects:', projects)

    // 4. 检查角色列表
    console.log('\n--- 角色列表 ---')
    const characters = await client.evaluate(`return JSON.stringify(await window.silly.db.character.list())`)
    console.log('characters:', characters)

    // 5. 检查世界书条目
    console.log('\n--- 世界书条目 ---')
    const worldbook = await client.evaluate(`return JSON.stringify(await window.silly.db.worldbook.list())`)
    console.log('worldbook:', worldbook)

    // 6. 检查风格卡列表
    console.log('\n--- 风格卡列表 ---')
    const styles = await client.evaluate(`return JSON.stringify(await window.silly.style.list())`)
    console.log('styles:', styles)

    // 7. 检查回收站（角色）
    console.log('\n--- 回收站（角色）---')
    const trashChars = await client.evaluate(`return JSON.stringify(await window.silly.trash.list('character'))`)
    console.log('trash characters:', trashChars)

    // 8. 检查当前路由
    console.log('\n--- 当前路由 ---')
    const hash = await client.evalRaw('window.location.hash')
    console.log('route:', hash)

    // 9. 截图
    await client.screenshot('app-state-check.png')

    client.close()
    console.log('\n=== 检查完成 ===')
  } catch (e) {
    console.error('错误:', e.message)
    process.exit(1)
  }
}

main()
