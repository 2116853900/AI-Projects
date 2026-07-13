// Diagnostic script to understand W-05/W-09/W-12 behavior
const CDP_BASE = 'http://localhost:9222'

async function getTarget() {
  const res = await fetch(`${CDP_BASE}/json`)
  const targets = await res.json()
  return targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
}

class CDPClient {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.consoleErrors = []; this.consoleMessages = [] }
  static async create() {
    const target = await getTarget()
    if (!target) throw new Error('未找到页面 target')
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
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map(a => a.value || a.description || '').join(' ')
        client.consoleMessages.push({ type: msg.params.type, text, time: new Date().toISOString() })
        if (msg.params.type === 'error') client.consoleErrors.push(text)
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
      expression, awaitPromise: true, returnByValue: true, allowUnsafeEvalBlocking: false
    })
    if (result.exceptionDetails) {
      throw new Error(`JS 错误: ${result.exceptionDetails.exception?.description || result.exceptionDetails.text}`)
    }
    return result.result.value
  }
  async close() { this.ws.close() }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const client = await CDPClient.create()
await client.send('Runtime.enable')

console.log('=== Diagnostic ===')
const route = await client.evaluate(`window.location.hash`)
console.log('Route:', route)

const editorSurfaceExists = await client.evaluate(`!!document.querySelector('.editor-surface')`)
console.log('.editor-surface exists:', editorSurfaceExists)

const bodyText = await client.evaluate(`document.body.innerText.slice(0, 300)`)
console.log('Body text preview:', bodyText)

// Check the actual source of continueWriting in the running app
const fnSrc = await client.evaluate(`
  document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('writing').continueWriting.toString()
`)
console.log('\ncontinueWriting source:')
console.log(fnSrc)

const fnSrc2 = await client.evaluate(`
  document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('writing').generateBranches.toString()
`)
console.log('\ngenerateBranches source (first 1500 chars):')
console.log(fnSrc2.slice(0, 1500))

// Check settings store for API key
const settingsState = await client.evaluate(`
  (function() {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const s = pinia._s.get('settings')
    if (!s) return { error: 'no settings store' }
    return {
      hasApiConfig: !!s.apiConfig,
      hasApiKey: !!(s.apiConfig && s.apiConfig.apiKey),
      apiKeyLen: s.apiConfig && s.apiConfig.apiKey ? s.apiConfig.apiKey.length : 0,
      endpoint: s.apiConfig ? s.apiConfig.endpoint : null,
      modelName: s.modelName,
      provider: s.provider,
    }
  })()
`)
console.log('\nSettings state:', JSON.stringify(settingsState, null, 2))

// Now let's track isGenerating more carefully
console.log('\n--- Tracking continueWriting state changes ---')
client.consoleErrors.length = 0
const trackResult = await client.evaluate(`
  (async function() {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const w = pinia._s.get('writing')
    const samples = []
    samples.push({ t: 0, isGenerating: w.isGenerating, label: 'before call' })
    // Subscribe to isGenerating changes
    let changeCount = 0
    const unsubscribe = w.$subscribe((mutation, state) => {
      changeCount++
      samples.push({ t: Date.now(), isGenerating: state.isGenerating, label: 'change #' + changeCount, type: mutation.type })
    }, { detached: true })
    // Call continueWriting
    const promise = w.continueWriting('Diagnostic test前文').catch(e => ({ error: e.message }))
    samples.push({ t: Date.now(), isGenerating: w.isGenerating, label: 'after sync call' })
    // Wait
    await new Promise(r => setTimeout(r, 100))
    samples.push({ t: Date.now(), isGenerating: w.isGenerating, label: 'after 100ms' })
    await new Promise(r => setTimeout(r, 400))
    samples.push({ t: Date.now(), isGenerating: w.isGenerating, label: 'after 500ms' })
    let result = null
    try { result = await promise } catch(e) { result = { error: e.message } }
    samples.push({ t: Date.now(), isGenerating: w.isGenerating, label: 'after await' })
    unsubscribe()
    return { samples, result: typeof result === 'object' ? result : { text: String(result).slice(0,100) } }
  })()
`)
console.log('Tracking result:')
console.log(JSON.stringify(trackResult, null, 2))
console.log('Console errors during tracking:', JSON.stringify(client.consoleErrors.slice(-3)))

// Check if .editor-surface disappears after W-11 type call
console.log('\n--- Check .editor-surface after a continueWriting call ---')
const beforeSurface = await client.evaluate(`!!document.querySelector('.editor-surface')`)
console.log('.editor-surface before:', beforeSurface)
await client.evaluate(`
  (async function() {
    const w = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('writing')
    w.setEditorContent('placeholder test {{char:abc}} content')
    await new Promise(r => setTimeout(r, 300))
    try { await w.continueWriting('placeholder test {{char:abc}} content') } catch(e) {}
  })()
`)
await sleep(500)
const afterSurface = await client.evaluate(`!!document.querySelector('.editor-surface')`)
console.log('.editor-surface after continueWriting:', afterSurface)

const editorRoot = await client.evaluate(`document.querySelector('.editor-surface') ? 'found' : 'MISSING'`)
console.log('editor-surface:', editorRoot)

// Check what elements exist in the writer area
const writerDom = await client.evaluate(`
  (function() {
    const writer = document.querySelector('.writer-root')
    if (!writer) return { writerRoot: false }
    return {
      writerRoot: true,
      childClasses: Array.from(writer.children).map(c => c.className),
      editorClasses: writer.querySelector('.editor') ? Array.from(writer.querySelector('.editor').children).map(c => c.className) : null,
    }
  })()
`)
console.log('Writer DOM structure:', JSON.stringify(writerDom, null, 2))

await client.close()
console.log('\nDiagnostic done')
