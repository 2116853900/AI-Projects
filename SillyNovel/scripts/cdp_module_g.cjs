/* CDP 验证脚本 - 模块 G 交互剧场
 * 连接运行中的 SillyNovel Electron 应用，验证 Pinia stores 与剧场角色同步
 */
const fs = require('fs')

async function main() {
  const resp = await fetch('http://localhost:9222/json')
  const targets = await resp.json()
  const page = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
  if (!page) {
    console.error('NO_PAGE_TARGET')
    process.exit(1)
  }
  console.log('PAGE_URL:', page.url)

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let msgId = 0
  const pending = new Map()

  ws.addEventListener('message', (event) => {
    const data = JSON.parse(event.data)
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id)
      pending.delete(data.id)
      if (data.error) reject(new Error(data.error.message))
      else resolve(data.result)
    }
  })

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++msgId
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  }

  function evalJs(expr) {
    return send('Runtime.evaluate', {
      expression: expr,
      awaitPromise: true,
      returnByValue: true,
    }).then(r => {
      if (r.exceptionDetails) {
        throw new Error(JSON.stringify(r.exceptionDetails))
      }
      return r.result.value
    })
  }

  await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }))

  // 1. 先导航到 theater 路由（hash 路由）
  await evalJs(`window.location.hash = '#/theater'`)
  // 等待 Vue 渲染
  await new Promise(r => setTimeout(r, 1500))

  // 2. 检查路由
  const url = await evalJs(`window.location.hash`)
  console.log('CURRENT_HASH:', url)

  // 3. 检查 app 是否就绪
  const appReady = await evalJs(`!!(window.__app__ && window.__app__.config && window.__app__.config.globalProperties && window.__app__.config.globalProperties.$pinia)`)
  console.log('APP_READY:', appReady)

  // 4. 读取 character store
  const charState = await evalJs(`(() => {
    const pinia = window.__app__.config.globalProperties.$pinia
    const store = pinia._s.get('character')
    if (!store) return { exists: false }
    return {
      exists: true,
      count: store.characters ? store.characters.length : -1,
      names: store.characters ? store.characters.map(c => c.name) : [],
      ids: store.characters ? store.characters.map(c => c.id) : [],
    }
  })()`)
  console.log('CHAR_STORE:', JSON.stringify(charState, null, 2))

  // 5. 读取 theater store
  const theaterState = await evalJs(`(() => {
    const pinia = window.__app__.config.globalProperties.$pinia
    const store = pinia._s.get('theater')
    if (!store) return { exists: false }
    return {
      exists: true,
      mode: store.mode,
      activeCharacters: store.activeCharacters,
      sceneContext: store.sceneContext,
      messagesCount: store.messages ? store.messages.length : -1,
      targetCharacterId: store.targetCharacterId,
      isGenerating: store.isGenerating,
      hasInsertToEditor: typeof store.insertToEditor === 'function',
      hasInsertToChapter: typeof store.insertToChapter === 'function',
      hasLoadHistory: typeof store.loadHistory === 'function',
      hasLoadScene: typeof store.loadScene === 'function',
      hasSendMessage: typeof store.sendMessage === 'function',
      hasParseTheaterResponse: typeof store.parseTheaterResponse === 'function',
      hasAddCharacter: typeof store.addCharacter === 'function',
      hasClearMessages: typeof store.clearMessages === 'function',
      hasSetMode: typeof store.setMode === 'function',
    }
  })()`)
  console.log('THEATER_STORE:', JSON.stringify(theaterState, null, 2))

  // 6. G-01 角色同步：检查 theater view 是否使用 characterStore.characters
  const theaterViewCharSource = await evalJs(`(() => {
    // 检查 DOM 中角色卡数量
    const cards = document.querySelectorAll('.right-panel .char-card, [class*="char-card"]')
    return {
      domCharCards: cards.length,
      // 角色阵容区域文本
      rosterText: document.querySelector('.right-panel .panel-header') ?
        document.querySelector('.right-panel .panel-header').innerText : null,
    }
  })()`)
  console.log('THEATER_VIEW_CHAR_SOURCE:', JSON.stringify(theaterViewCharSource, null, 2))

  // 7. G-02 场景设置：尝试通过 store API 设置场景
  const sceneTest = await evalJs(`(async () => {
    const pinia = window.__app__.config.globalProperties.$pinia
    const store = pinia._s.get('theater')
    if (!store) return { error: 'no theater store' }
    // 备份原值
    const origLocation = store.sceneContext.location
    const origRecentEvents = [...store.sceneContext.recentEvents]
    // 修改场景
    const testTime = Date.now()
    store.sceneContext.location = 'CDP_TEST_LOCATION_' + testTime
    store.sceneContext.recentEvents = ['CDP测试事件1', 'CDP测试事件2']
    // 等待 debounce 300ms + IPC
    await new Promise(r => setTimeout(r, 800))
    // 读回
    const afterLocation = store.sceneContext.location
    const afterRecentEvents = [...store.sceneContext.recentEvents]
    return {
      setLocation: 'CDP_TEST_LOCATION_' + testTime,
      afterLocation,
      locationUpdated: afterLocation === 'CDP_TEST_LOCATION_' + testTime,
      afterRecentEvents,
      recentEventsUpdated: afterRecentEvents.length === 2 && afterRecentEvents[0] === 'CDP测试事件1',
    }
  })()`)
  console.log('SCENE_TEST:', JSON.stringify(sceneTest, null, 2))

  // 8. G-05 气泡渲染：检查 DOM 中的气泡元素
  const bubbleCheck = await evalJs(`(() => {
    // 检查 MsgBubble 组件的 CSS 类
    const wrappers = document.querySelectorAll('.msg-bubble-wrapper')
    const variants = new Set()
    wrappers.forEach(w => {
      w.classList.forEach(c => {
        if (c !== 'msg-bubble-wrapper') variants.add(c)
      })
    })
    return {
      bubbleCount: wrappers.length,
      variants: Array.from(variants),
      // 检查是否有 narration 类(理论上当前无消息时为 0)
      hasNarrationClass: document.querySelector('.msg-bubble-wrapper.narration') !== null,
      hasCharacterClass: document.querySelector('.msg-bubble-wrapper.character') !== null,
      hasAuthorClass: document.querySelector('.msg-bubble-wrapper.author') !== null,
    }
  })()`)
  console.log('BUBBLE_CHECK:', JSON.stringify(bubbleCheck, null, 2))

  // 9. G-06 insertToEditor 方法存在性 & toMarkdown 格式
  const insertCheck = await evalJs(`(() => {
    const pinia = window.__app__.config.globalProperties.$pinia
    const store = pinia._s.get('theater')
    if (!store) return { error: 'no theater store' }
    // 检查 store 上是否有 insertToEditor / insertToChapter
    return {
      insertToEditorType: typeof store.insertToEditor,
      insertToChapterType: typeof store.insertToChapter,
      // 通过 toString 检查 toMarkdown 实现（在 insertToEditor 闭包中）
      insertToEditorSrc: store.insertToEditor ? store.insertToEditor.toString().substring(0, 500) : null,
      insertToChapterSrc: store.insertToChapter ? store.insertToChapter.toString().substring(0, 500) : null,
    }
  })()`)
  console.log('INSERT_CHECK:', JSON.stringify(insertCheck, null, 2))

  // 10. 检查 silly novel IPC API 是否存在
  const ipcCheck = await evalJs(`(() => {
    return {
      hasSilly: typeof window.silly === 'object' && window.silly !== null,
      hasTheater: !!(window.silly && window.silly.theater),
      theaterMethods: window.silly && window.silly.theater ? Object.keys(window.silly.theater) : [],
      hasDb: !!(window.silly && window.silly.db),
      dbMethods: window.silly && window.silly.db ? Object.keys(window.silly.db) : [],
      hasChatHistory: !!(window.silly && window.silly.db && window.silly.db.chatHistory),
      chatHistoryMethods: window.silly && window.silly.db && window.silly.db.chatHistory ? Object.keys(window.silly.db.chatHistory) : [],
    }
  })()`)
  console.log('IPC_CHECK:', JSON.stringify(ipcCheck, null, 2))

  ws.close()
  console.log('DONE')
}

main().catch(e => {
  console.error('FATAL:', e.message)
  console.error(e.stack)
  process.exit(1)
})
