// 验证按钮交互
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

ws.addEventListener('open', () => {
  send('Runtime.enable')
  send('Page.enable')

  setTimeout(async () => {
    // 获取当前路由
    const beforeId = send('Runtime.evaluate', {
      expression: `window.location.hash`,
      returnByValue: true,
    })

    ws.addEventListener('message', function onBefore(ev) {
      const m = JSON.parse(ev.data)
      if (m.id === beforeId) {
        console.log('点击前路由:', m.result.result.value)

        // 点击第二个 rail-icon 按钮(角色工坊)
        const clickId = send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x: 30,  // AppRail 在左侧 60px 宽,第二个按钮约在 y=80
          y: 80,
          button: 'left',
          clickCount: 1,
        })
        send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: 30,
          y: 80,
          button: 'left',
          clickCount: 1,
        })

        ws.removeEventListener('message', onBefore)

        setTimeout(() => {
          const afterId = send('Runtime.evaluate', {
            expression: `
              JSON.stringify({
                hash: window.location.hash,
                appContentClass: document.querySelector('.app-content')?.children?.[0]?.className || 'NONE',
                appContentHTMLLen: document.querySelector('.app-content')?.innerHTML?.length || 0,
              })
            `,
            returnByValue: true,
          })

          ws.addEventListener('message', (ev2) => {
            const m2 = JSON.parse(ev2.data)
            if (m2.id === afterId) {
              console.log('点击后状态:')
              try {
                const result = JSON.parse(m2.result.result.value)
                console.log('  hash:', result.hash)
                console.log('  appContentClass:', result.appContentClass)
                console.log('  appContentHTMLLen:', result.appContentHTMLLen)
              } catch (e) {
                console.log('  原始:', m2.result.result?.value)
              }

              // 检查所有 rail-icon 按钮位置
              const posId = send('Runtime.evaluate', {
                expression: `
                  JSON.stringify(Array.from(document.querySelectorAll('.rail-icon')).map((b, i) => ({
                    idx: i,
                    rect: b.getBoundingClientRect(),
                  })))
                `,
                returnByValue: true,
              })

              ws.addEventListener('message', (ev3) => {
                const m3 = JSON.parse(ev3.data)
                if (m3.id === posId) {
                  console.log('\n按钮位置:')
                  try {
                    const positions = JSON.parse(m3.result.result.value)
                    positions.forEach(p => {
                      console.log(`  [${p.idx}] x=${Math.round(p.rect.x)} y=${Math.round(p.rect.y)} w=${Math.round(p.rect.width)} h=${Math.round(p.rect.height)}`)
                    })
                  } catch (e) {
                    console.log('  原始:', m3.result.result?.value?.substring(0, 500))
                  }
                  ws.close()
                  process.exit(0)
                }
              })
            }
          })
        }, 2000)
      }
    })
  }, 2000)
})

setTimeout(() => {
  console.log('超时')
  process.exit(1)
}, 20000)
