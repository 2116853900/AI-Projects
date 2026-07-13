// CDP 自动化辅助脚本 - 通过 Chrome DevTools Protocol 操作 SillyNovel
// Node 24+ 内置 WebSocket 和 fetch
import { writeFileSync, readFile } from 'node:fs/promises'

const CDP_BASE = 'http://localhost:9222'

// 获取 SillyNovel 页面 target
async function getTarget() {
  const res = await fetch(`${CDP_BASE}/json`)
  const targets = await res.json()
  // 选 SillyNovel 页面（非 devtools）
  const target = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
  if (!target) throw new Error('未找到 SillyNovel 页面 target')
  return target
}

// CDP 命令封装
class CDPClient {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map() }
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
      expression,
      awaitPromise: true,
      returnByValue: true,
      allowUnsafeEvalBlocking: false
    })
    if (result.exceptionDetails) {
      throw new Error(`JS 错误: ${result.exceptionDetails.text}\n${result.exceptionDetails.exception?.description || ''}`)
    }
    return result.result.value
  }
  async screenshot(filename) {
    const result = await this.send('Page.captureScreenshot', { format: 'png' })
    await writeFileSync(filename, Buffer.from(result.data, 'base64'))
    return filename
  }
  async navigate(url) {
    await this.send('Page.navigate', { url })
  }
  async close() { this.ws.close() }
}

const client = await CDPClient.create()

// 启用 Console 和 Runtime 消息捕获
await client.send('Runtime.enable')
await client.send('Page.enable')

// 收集控制台消息
const consoleMessages = []
const consoleErrors = []
client.ws.addEventListener('message', (event) => {
  try {
    const msg = JSON.parse(event.data)
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map(a => a.value || a.description || '').join(' ')
      consoleMessages.push({ type: msg.params.type, text, time: new Date().toISOString() })
      if (msg.params.type === 'error') consoleErrors.push(text)
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const text = msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text
      consoleErrors.push(`未捕获异常: ${text}`)
    }
  } catch {}
})

// 辅助函数：获取当前路由
async function getRoute() {
  return await client.evaluate(`window.location.hash`)
}

// 辅助函数：导航到指定路由
async function navigateTo(route) {
  await client.evaluate(`window.location.hash = '${route}'`)
  await new Promise(r => setTimeout(r, 800))
}

// 辅助函数：等待元素出现
async function waitForSelector(selector, timeout = 5000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const found = await client.evaluate(`!!document.querySelector('${selector.replace(/'/g, "\\'")}')`)
    if (found) return true
    await new Promise(r => setTimeout(r, 200))
  }
  return false
}

// 辅助函数：点击元素
async function clickSelector(selector) {
  return await client.evaluate(`
    const el = document.querySelector('${selector.replace(/'/g, "\\'")}')
    if (el) { el.click(); true } else { false }
  `)
}

// 辅助函数：获取元素文本
async function getText(selector) {
  return await client.evaluate(`document.querySelector('${selector.replace(/'/g, "\\'")}')?.textContent || null`)
}

// 辅助函数：获取元素信息
async function getElementInfo(selector) {
  return await client.evaluate(`
    const el = document.querySelector('${selector.replace(/'/g, "\\'")}')
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return {
      tag: el.tagName, text: el.textContent?.slice(0, 200),
      visible: rect.width > 0 && rect.height > 0,
      disabled: el.disabled || false,
      x: rect.x, y: rect.y, w: rect.width, h: rect.height
    }
  `)
}

// 辅助函数：在输入框输入文本
async function typeInSelector(selector, text) {
  return await client.evaluate(`
    const el = document.querySelector('${selector.replace(/'/g, "\\'")}')
    if (!el) return false
    el.focus()
    el.value = ${JSON.stringify(text)}
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    true
  `)
}

// 辅助函数：获取 Pinia store 状态
async function getPiniaState() {
  return await client.evaluate(`
    const app = document.querySelector('#app')?.__vue_app__
    if (!app) return { error: '无 Vue app' }
    const pinia = app.config.globalProperties.$pinia
    if (!pinia) return { error: '无 Pinia' }
    const state = {}
    for (const [key, store] of pinia._s.entries()) {
      state[key] = JSON.parse(JSON.stringify(store.$state))
    }
    return state
  `)
}

// 辅助函数：获取所有按钮/交互元素
async function getInteractiveElements() {
  return await client.evaluate(`
    const els = document.querySelectorAll('button, a, [role="button"], input, textarea, [contenteditable], .clickable, [onclick]')
    return Array.from(els).slice(0, 50).map(el => ({
      tag: el.tagName,
      text: el.textContent?.trim()?.slice(0, 80),
      class: el.className?.toString()?.slice(0, 100),
      type: el.type,
      placeholder: el.placeholder,
      disabled: el.disabled || false,
      rect: (() => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()
    }))
  `)
}

// 辅助函数：获取页面标题
async function getTitle() {
  return await client.evaluate(`document.title`)
}

// 导出所有函数供外部使用
globalThis.__cdp = {
  client, getRoute, navigateTo, waitForSelector, clickSelector,
  getText, getElementInfo, typeInSelector, getPiniaState,
  getInteractiveElements, getTitle, screenshot: client.screenshot.bind(client),
  consoleMessages, consoleErrors
}

console.log('CDP 辅助脚本已加载')
console.log('当前路由:', await getRoute())
console.log('页面标题:', await getTitle())
