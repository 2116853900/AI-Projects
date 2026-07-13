// 简化诊断脚本,避免循环引用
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
    errors.push(`异常: ${details.text} ${details.exception?.description?.substring(0, 500) || ''}`)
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

    const checkId = send('Runtime.evaluate', {
      expression: `
        (function() {
          const app = document.querySelector('#app')?.__vue_app__
          const result = {}

          // 路由检查(不序列化 router 对象)
          const router = app?.config?.globalProperties?.$router
          result.routerExists = !!router
          result.currentRoutePath = String(router?.currentRoute?.value?.path || 'NONE')
          result.currentRouteName = String(router?.currentRoute?.value?.name || 'NONE')
          result.currentRouteHash = window.location.hash

          // 检查 RouterView 内容
          const appContent = document.querySelector('.app-content')
          result.appContentChildCount = appContent?.children?.length || 0
          result.appContentFirstTag = appContent?.children?.[0]?.tagName || 'NONE'
          result.appContentFirstClass = appContent?.children?.[0]?.className || 'NONE'
          result.appContentHTMLLen = appContent?.innerHTML?.length || 0
          result.appContentHTMLPreview = appContent?.innerHTML?.substring(0, 300) || 'EMPTY'

          // 检查按钮
          const buttons = document.querySelectorAll('button')
          result.buttonCount = buttons.length

          // 检查是否有 Vue 事件绑定(通过 __vueParentComponent)
          let vueBoundButtons = 0
          buttons.forEach(b => {
            if (b.__vueParentComponent) vueBoundButtons++
          })
          result.vueBoundButtons = vueBoundButtons

          // 检查输入框
          const inputs = document.querySelectorAll('input, textarea')
          result.inputCount = inputs.length

          // 检查 silly API
          result.sillyDbKeys = Object.keys(window.silly?.db || {})
          result.sillyHasDistill = 'distill' in (window.silly || {})
          result.sillyHasExport = 'export' in (window.silly || {})

          return JSON.stringify(result, null, 2)
        })()
      `,
      returnByValue: true,
    })

    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id === checkId) {
        console.log('\n=== UI 状态 ===')
        try {
          const result = JSON.parse(m.result.result.value)
          console.log(JSON.stringify(result, null, 2))
        } catch (e) {
          console.log('解析失败:', m.result)
        }

        // 尝试点击第一个 rail-icon 按钮
        const clickId = send('Runtime.evaluate', {
          expression: `
            (function() {
              const railIcons = document.querySelectorAll('.rail-icon')
              const results = []
              railIcons.forEach((btn, i) => {
                results.push({
                  idx: i,
                  text: btn.textContent.trim().substring(0, 20),
                  class: btn.className,
                })
              })
              return JSON.stringify(results, null, 2)
            })()
          `,
          returnByValue: true,
        })

        ws.addEventListener('message', (ev2) => {
          const m2 = JSON.parse(ev2.data)
          if (m2.id === clickId) {
            console.log('\n=== AppRail 按钮 ===')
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
