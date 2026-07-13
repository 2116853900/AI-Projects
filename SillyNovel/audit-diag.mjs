// 诊断脚本：了解 SillyNovel 应用结构
const CDP_BASE = 'http://localhost:9222'

async function getTarget() {
  const res = await fetch(`${CDP_BASE}/json`)
  const targets = await res.json()
  return targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
}

const target = await getTarget()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve)
  ws.addEventListener('error', reject)
})

let id = 0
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

async function evaluate(expression) {
  const myId = ++id
  return new Promise((resolve, reject) => {
    pending.set(myId, { resolve, reject })
    ws.send(JSON.stringify({ id: myId, method: 'Runtime.evaluate', params: {
      expression, awaitPromise: true, returnByValue: true, allowUnsafeEvalBlocking: false
    }}))
  })
}

await new Promise(r => setTimeout(r, 1000))

// 1. 检查 Vue app 和 Pinia
const diag = await evaluate(`
  (function() {
    const result = {}
    const appEl = document.querySelector('#app')
    result.hasAppEl = !!appEl
    result.appElChildren = appEl ? appEl.children.length : 0

    const vueApp = appEl?.__vue_app__
    result.hasVueApp = !!vueApp

    if (vueApp) {
      const pinia = vueApp.config.globalProperties.$pinia
      result.hasPinia = !!pinia
      if (pinia) {
        result.piniaStores = []
        for (const [key, store] of pinia._s.entries()) {
          result.piniaStores.push({
            id: key,
            stateKeys: Object.keys(store.$state || {}),
            actionKeys: Object.keys(store).filter(k => typeof store[k] === 'function' && !k.startsWith('$') && !k.startsWith('_')).slice(0, 20)
          })
        }
      }
    }

    // 检查 window.silly
    result.hasWindowSilly = !!window.silly
    if (window.silly) {
      result.sillyKeys = Object.keys(window.silly)
      for (const key of Object.keys(window.silly)) {
        result['silly_' + key + '_keys'] = Object.keys(window.silly[key] || {}).slice(0, 30)
      }
    }

    // 当前路由
    result.hash = window.location.hash
    result.pathname = window.location.pathname

    // body 文本前 500 字符
    result.bodyTextSnippet = document.body.innerText?.slice(0, 500)

    return result
  })()
`)

console.log(JSON.stringify(diag.result.value, null, 2))

ws.close()
