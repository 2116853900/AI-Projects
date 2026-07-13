// 工作流三前置检查：列出项目、角色、世界书
const http = require('http')

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch (e) { reject(e) } })
    }).on('error', reject)
  })
}

class CDP {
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
  async connect() { await new Promise((r) => this.ws.addEventListener('open', r, { once: true })); return this }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.msgId++
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error('JS: ' + (r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text))
    return r.result.value
  }
  close() { this.ws.close() }
}

async function main() {
  const targets = await httpGet('http://127.0.0.1:9222/json')
  const pageTarget = targets.find((t) => t.type === 'page' && t.url.includes('index.html'))
  if (!pageTarget) { console.log('未找到 page target'); process.exit(1) }
  const c = await new CDP(pageTarget.webSocketDebuggerUrl).connect()
  await c.send('Runtime.enable')

  // 列出项目
  const projects = JSON.parse(await c.eval(`return JSON.stringify(await window.silly.db.project.list())`))
  console.log('=== 项目列表 ===')
  projects.forEach(p => console.log(`  ${p.id} | ${p.name} | deleted=${p.is_deleted || 0}`))

  // 列出角色
  const chars = JSON.parse(await c.eval(`return JSON.stringify(await window.silly.db.character.list())`))
  console.log('\n=== 角色列表 ===')
  chars.forEach(ch => console.log(`  ${ch.id} | ${ch.name} | project=${ch.project_id} | deleted=${ch.is_deleted || 0}`))

  // 列出世界书
  const wbs = JSON.parse(await c.eval(`return JSON.stringify(await window.silly.db.worldbook.list())`))
  console.log('\n=== 世界书列表 ===')
  wbs.forEach(wb => console.log(`  ${wb.id} | ${wb.title} | project=${wb.project_id} | deleted=${wb.is_deleted || 0}`))

  // 检查 trash API
  const trashChars = JSON.parse(await c.eval(`return JSON.stringify(await window.silly.trash.list('character'))`))
  console.log('\n=== 回收站角色 ===')
  console.log(JSON.stringify(trashChars, null, 2))

  // 检查 export API
  console.log('\n=== 检查 export.errorReport ===')
  const exportR = await c.eval(`
    try {
      const r = await window.silly.export.errorReport({ filePath: 'C:\\\\Users\\\\heor\\\\Documents\\\\AI\\\\SillyNovel\\\\test-error-report.zip' })
      return JSON.stringify(r)
    } catch (e) { return JSON.stringify({ error: e.message }) }
  `)
  console.log('导出结果:', exportR)

  c.close()
}

main().catch((e) => { console.error('Fatal:', e.message); process.exit(1) })
