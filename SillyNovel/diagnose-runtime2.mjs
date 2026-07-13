// 深入诊断 Vue 应用状态
const WebSocket = globalThis.WebSocket

const targetResp = await fetch('http://localhost:9222/json')
const targets = await targetResp.json()
const target = targets[0]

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
})

ws.addEventListener('open', () => {
  send('Runtime.enable')
  send('Page.enable')

  setTimeout(async () => {
    console.log('=== 控制台日志 ===')
    logs.forEach(l => console.log(l))
    console.log('=== 运行时异常 ===')
    errors.forEach(e => console.log(e))

    // 检查路由和 Pinia
    const checkId = send('Runtime.evaluate', {
      expression: `
        (function() {
          const app = document.querySelector('#app')?.__vue_app__
          const result = {}

          // Pinia 检查
          result.piniaGlobal = !!app?.config?.globalProperties?.$pinia
          result.piniaConfig = JSON.stringify(app?.config?.globalProperties?.$pinia || null).substring(0, 200)

          // 路由检查
          const router = app?.config?.globalProperties?.$router
          result.routerExists = !!router
          result.currentRoutePath = router?.currentRoute?.value?.path
          result.currentRouteName = router?.currentRoute?.value?.name

          // 检查 RouterView 内容
          const appContent = document.querySelector('.app-content')
          result.appContentHTML = appContent?.innerHTML?.substring(0, 1000) || 'EMPTY'
          result.appContentChildCount = appContent?.children?.length || 0

          // 检查所有按钮的 Vue 事件
          const buttons = document.querySelectorAll('button')
          result.buttonCount = buttons.length
          result.buttonDetails = []
          buttons.forEach((b, i) => {
            if (i < 15) {
              result.buttonDetails.push({
                idx: i,
                text: b.textContent.trim().substring(0, 30),
                class: b.className.substring(0, 50),
                hasVueParent: !!b.__vueParentComponent,
                hasOnclick: !!b.onclick,
                parentTag: b.parentElement?.tagName,
              })
            }
          })

          // 尝试调用 useSettingsStore
          try {
            result.storeTest = '尝试访问 window.__pinia__'
            result.windowPinia = !!window.__pinia__
          } catch(e) {
            result.storeTestError = e.message
          }

          return JSON.stringify(result, null, 2)
        })()
      `,
      returnByValue: true,
    })

    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id === checkId) {
        console.log('\n=== 详细诊断 ===')
        try {
          const result = JSON.parse(m.result.result.value)
          console.log('piniaGlobal:', result.piniaGlobal)
          console.log('piniaConfig:', result.piniaConfig)
          console.log('routerExists:', result.routerExists)
          console.log('currentRoutePath:', result.currentRoutePath)
          console.log('currentRouteName:', result.currentRouteName)
          console.log('appContentChildCount:', result.appContentChildCount)
          console.log('appContentHTML (前300字符):', result.appContentHTML?.substring(0, 300))
          console.log('\n按钮详情:')
          result.buttonDetails.forEach(b => {
            console.log(`  [${b.idx}] text="${b.text}" class="${b.class}" vueParent=${b.hasVueParent} onclick=${b.hasOnclick} parent=${b.parentTag}`)
          })
        } catch (e) {
          console.log('解析失败:', m.result)
        }

        // 检查 dist-electron 中的 preload 是否包含 distill/export
        console.log('\n=== window.silly 完整结构 ===')
        const sillyId = send('Runtime.evaluate', {
          expression: `
            JSON.stringify({
              settingsKeys: Object.keys(window.silly.settings || {}),
              dbKeys: Object.keys(window.silly.db || {}),
              hasDistill: 'distill' in window.silly,
              hasExport: 'export' in window.silly,
              exportKeys: window.silly.export ? Object.keys(window.silly.export) : [],
              aiKeys: Object.keys(window.silly.ai || {}),
            }, null, 2)
          `,
          returnByValue: true,
        })

        ws.addEventListener('message', (ev2) => {
          const m2 = JSON.parse(ev2.data)
          if (m2.id === sillyId) {
            console.log(m2.result.result.value)
            ws.close()
            process.exit(0)
          }
        })
      }
    })
  }, 3000)
})

setTimeout(() => {
  console.log('超时')
  process.exit(1)
}, 15000)
