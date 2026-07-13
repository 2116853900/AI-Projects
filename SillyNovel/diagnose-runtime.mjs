// 通过 CDP 诊断 SillyNovel 运行时错误
const WebSocket = globalThis.WebSocket

const targetResp = await fetch('http://localhost:9222/json')
const targets = await targetResp.json()
const target = targets[0]
console.log('目标页面:', target.url)

const ws = new WebSocket(target.webSocketDebuggerUrl)

let msgId = 1
function send(method, params = {}) {
  const id = msgId++
  ws.send(JSON.stringify({ id, method, params }))
  return id
}

const errors = []
const logs = []

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  if (msg.method === 'Runtime.consoleAPICalled') {
    const type = msg.params.type
    const args = msg.params.args.map(a => a.value || a.description || '').join(' ')
    logs.push(`[${type}] ${args}`)
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const details = msg.params.exceptionDetails
    errors.push(`异常: ${details.text} ${details.exception?.description || ''}`)
  }
  if (msg.method === 'Runtime.executionContextCreated') {
    // 上下文创建
  }
})

ws.addEventListener('open', () => {
  console.log('CDP 已连接')
  send('Runtime.enable')
  send('Page.enable')

  // 等待 2 秒收集错误
  setTimeout(async () => {
    console.log('\n=== 控制台日志 ===')
    logs.forEach(l => console.log(l))

    console.log('\n=== 运行时异常 ===')
    errors.forEach(e => console.log(e))

    // 检查 Vue 应用状态
    const vueStateId = send('Runtime.evaluate', {
      expression: `
        JSON.stringify({
          hasVue: !!document.querySelector('#app').__vue_app__,
          hasPinia: !!document.querySelector('#app').__vue_app__?.config?.globalProperties?.$pinia,
          route: document.querySelector('#app').__vue_app__?.config?.globalProperties?.$route?.path,
          hasSilly: typeof window.silly,
          sillyKeys: window.silly ? Object.keys(window.silly) : [],
          rootHTML: document.querySelector('#app')?.innerHTML?.substring(0, 500),
        })
      `,
      returnByValue: true,
    })

    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id === vueStateId) {
        console.log('\n=== Vue 应用状态 ===')
        try {
          const state = JSON.parse(m.result.result.value)
          console.log('hasVue:', state.hasVue)
          console.log('hasPinia:', state.hasPinia)
          console.log('route:', state.route)
          console.log('hasSilly:', state.hasSilly)
          console.log('sillyKeys:', state.sillyKeys)
          console.log('rootHTML (前500字符):', state.rootHTML)
        } catch (e) {
          console.log('解析失败:', m.result)
        }

        // 检查交互元素
        const interactId = send('Runtime.evaluate', {
          expression: `
            const buttons = document.querySelectorAll('button')
            const inputs = document.querySelectorAll('input, textarea')
            const clicks = []
            buttons.forEach((b, i) => {
              if (i < 5) clicks.push('btn[' + i + '].onclick=' + (b.onclick ? 'has' : 'none') + ' text=' + b.textContent.trim().substring(0, 20))
            })
            JSON.stringify({
              buttonCount: buttons.length,
              inputCount: inputs.length,
              firstButtons: clicks,
              hasClickHandlers: Array.from(buttons).filter(b => b.onclick || b.getAttribute('@click') || b.__vueParentComponent).length,
            })
          `,
          returnByValue: true,
        })

        ws.addEventListener('message', (ev2) => {
          const m2 = JSON.parse(ev2.data)
          if (m2.id === interactId) {
            console.log('\n=== 交互元素 ===')
            try {
              const interact = JSON.parse(m2.result.result.value)
              console.log(JSON.stringify(interact, null, 2))
            } catch (e) {
              console.log('解析失败:', m2.result)
            }
            ws.close()
            process.exit(0)
          }
        })
      }
    })
  }, 3000)
})

ws.addEventListener('error', (e) => {
  console.error('WebSocket 错误:', e.message)
  process.exit(1)
})

setTimeout(() => {
  console.log('超时，退出')
  process.exit(1)
}, 15000)
