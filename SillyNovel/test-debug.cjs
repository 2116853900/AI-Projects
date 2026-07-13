// 调试 Pinia store 访问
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

async function main() {
  const targets = await httpGet('http://127.0.0.1:9222/json')
  const pageTarget = targets.find((t) => t.type === 'page' && t.url.includes('index.html'))
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl)
  let msgId = 1
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(JSON.stringify(msg.error)))
      else resolve(msg.result)
    }
  })
  await new Promise((r) => ws.addEventListener('open', r, { once: true }))
  await new Promise((r) => ws.send(JSON.stringify({ id: msgId++, method: 'Runtime.enable' })))

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = msgId++
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.exceptionDetails) {
      throw new Error('JS: ' + (result.exceptionDetails.exception ? result.exceptionDetails.exception.description : result.exceptionDetails.text))
    }
    return result.result.value
  }

  // 检查 Vue app 和 Pinia store
  try {
    const vueAppCheck = await evaluate(`
      const el = document.querySelector('#app')
      const hasVueApp = !!el.__vue_app__
      let storeKeys = []
      let hasWritingStore = false
      let editorContentLen = -1
      if (hasVueApp) {
        const app = el.__vue_app__
        const pinia = app.config.globalProperties.$pinia
        if (pinia) {
          storeKeys = Array.from(pinia._s.keys())
          const writingStore = pinia._s.get('writing')
          if (writingStore) {
            hasWritingStore = true
            editorContentLen = writingStore.editorContent ? writingStore.editorContent.length : 0
          }
        }
      }
      return JSON.stringify({ hasVueApp, storeKeys, hasWritingStore, editorContentLen })
    `)
    console.log('Vue/Pinia 状态:', vueAppCheck)
  } catch (e) {
    console.log('检查失败:', e.message)
  }

  ws.close()
}

main().catch(console.error)
