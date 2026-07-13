// verify-bug-fixes.mjs — 通过 CDP 验证所有 Bug 修复
const CDP_URL = 'http://127.0.0.1:9222'

async function getWsUrl() {
  const resp = await fetch(`${CDP_URL}/json`)
  const pages = await resp.json()
  const page = pages.find(p => p.type === 'page')
  if (!page) throw new Error('未找到 page target')
  return page.webSocketDebuggerUrl
}

async function evalJS(code) {
  const wsUrl = await getWsUrl()
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })
  const result = await new Promise((resolve, reject) => {
    const msgId = Math.floor(Math.random() * 1000000) + 1
    const handler = (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id === msgId) {
        ws.removeEventListener('message', handler)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
    }
    ws.addEventListener('message', handler)
    ws.send(JSON.stringify({
      id: msgId,
      method: 'Runtime.evaluate',
      params: {
        expression: code,
        returnByValue: true,
        awaitPromise: true,
        timeout: 120000,
      }
    }))
  })
  ws.close()
  return result
}

console.log('=== 验证 Bug 修复 ===\n')

// B1: callStream 返回 Promise<{taskId, fullText}>
console.log('--- B1: callStream 修复验证 ---')
const b1Result = await evalJS(`
  (async () => {
    // 验证 callStream 返回的是 Promise,且函数签名正确
    const fnStr = window.silly.ai.callStream.toString()
    const returnsPromise = fnStr.includes('return new Promise') || fnStr.includes('new Promise')
    return {
      isFunction: typeof window.silly.ai.callStream === 'function',
      returnsPromise,
      fnPreview: fnStr.substring(0, 200),
    }
  })()
`)
console.log(JSON.stringify(b1Result.result.value, null, 2))

// B2: DB role 约束移除验证
console.log('\n--- B2: DB role 约束移除验证 ---')
const b2Result = await evalJS(`
  (async () => {
    // 尝试创建 role 为自由文本的角色(应当成功)
    try {
      const r = await window.silly.character.create({ name: '测试自由角色', role: '刑警队长', projectId: 'default-project' })
      if (r.success && r.id) {
        // 清理:删除测试角色
        await window.silly.db.character.delete(r.id)
        return { success: true, message: 'B2 修复验证通过:可创建 role 为自由文本的角色' }
      }
      return { success: false, error: '创建角色失败: ' + JSON.stringify(r) }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })()
`)
console.log(JSON.stringify(b2Result.result.value, null, 2))

// B3: theater.insertToEditor 接受可选 insertFn
console.log('\n--- B3: theater.insertToEditor 修复验证 ---')
const b3Result = await evalJS(`
  (async () => {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const theater = pinia._s.get('theater')
    const fnStr = theater.insertToEditor.toString()
    return {
      hasInsertFnParam: fnStr.includes('insertFn'),
      isOptional: fnStr.includes('insertFn?') || fnStr.includes('!insertFn') || fnStr.includes('if (insertFn)'),
      fnPreview: fnStr.substring(0, 300),
    }
  })()
`)
console.log(JSON.stringify(b3Result.result.value, null, 2))

// B4/B5: chapter save/get
console.log('\n--- B4/B5: chapter save/get 修复验证 ---')
const b45Result = await evalJS(`
  (async () => {
    try {
      // 创建一个章节
      const now = Date.now()
      const saveResult = await window.silly.db.chapter.save({
        title: '测试章节',
        content: '这是测试内容',
        wordCount: 6,
        projectId: 'default-project',
      })
      if (!saveResult || !saveResult.id) {
        return { success: false, error: '保存章节未返回 id', raw: saveResult }
      }
      // 用 get 读取
      const ch = await window.silly.db.chapter.get(saveResult.id)
      if (!ch) {
        return { success: false, error: 'get 章节返回空' }
      }
      // 清理
      await window.silly.db.chapter.delete(saveResult.id)
      return {
        success: true,
        message: 'B4/B5 修复验证通过:章节保存/读取正常',
        savedId: saveResult.id,
        loadedTitle: ch.title,
        loadedContentLen: (ch.content || '').length,
      }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })()
`)
console.log(JSON.stringify(b45Result.result.value, null, 2))

// B6: export.errorReport 接受 options.filePath
console.log('\n--- B6: export.errorReport 修复验证 ---')
const b6Result = await evalJS(`
  (async () => {
    const fnStr = window.silly.export.errorReport.toString()
    return {
      acceptsOptions: fnStr.includes('options'),
      fnPreview: fnStr.substring(0, 200),
    }
  })()
`)
console.log(JSON.stringify(b6Result.result.value, null, 2))

// 实际测试 B6:传入 filePath 跳过对话框
console.log('\n--- B6: 实际导出测试(传入 filePath) ---')
const b6Actual = await evalJS(`
  (async () => {
    try {
      const path = 'C:/Users/heor/AppData/Roaming/SillyNovel/test-error-report.zip'
      const r = await window.silly.export.errorReport({ filePath: path })
      return {
        success: r.success,
        filePath: r.filePath,
        error: r.error,
      }
    } catch (e) {
      return { success: false, error: e.message }
    }
  })()
`)
console.log(JSON.stringify(b6Actual.result.value, null, 2))

// B7: writingStore.loadProject / createProject
console.log('\n--- B7: loadProject/createProject 修复验证 ---')
const b7Result = await evalJS(`
  (async () => {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const writing = pinia._s.get('writing')
    return {
      hasLoadProject: typeof writing.loadProject === 'function',
      hasCreateProject: typeof writing.createProject === 'function',
      currentProjectId: writing.currentProjectId,
    }
  })()
`)
console.log(JSON.stringify(b7Result.result.value, null, 2))

console.log('\n=== 验证完成 ===')
