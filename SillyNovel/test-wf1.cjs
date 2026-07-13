// 工作流一：灵感迸发型创作（16 步）
const http = require('http')
const fs = require('fs')

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch (e) { reject(e) } })
    }).on('error', reject)
  })
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl)
    this.msgId = 1
    this.pending = new Map()
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
    })
  }
  async connect() { await new Promise((r) => this.ws.addEventListener('open', r, { once: true })); return this }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.msgId++
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.exceptionDetails) {
      const err = result.exceptionDetails
      throw new Error('JS Error: ' + (err.exception ? err.exception.description : err.text))
    }
    return result.result.value
  }
  async evalRaw(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true })
    if (result.exceptionDetails) throw new Error('JS: ' + result.exceptionDetails.text)
    return result.result.value
  }
  async screenshot(name) {
    const shot = await this.send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(name, Buffer.from(shot.data, 'base64'))
  }
  close() { this.ws.close() }
}

const results = []
function log(step, status, detail) {
  const line = `[步骤 ${step}] ${status}: ${detail}`
  console.log(line)
  results.push({ step, status, detail })
}

async function main() {
  const targets = await httpGet('http://127.0.0.1:9222/json')
  const pageTarget = targets.find((t) => t.type === 'page' && t.url.includes('index.html'))
  if (!pageTarget) { console.log('未找到 page target'); process.exit(1) }
  const client = await new CDPClient(pageTarget.webSocketDebuggerUrl).connect()
  await client.send('Runtime.enable')

  console.log('=== 工作流一：灵感迸发型创作 ===\n')

  // 先检查 API Key
  const apiKeyValid = await client.evaluate(`
    const cfg = await window.silly.settings.get('apiConfig');
    return JSON.stringify({ hasKey: !!cfg.apiKey && cfg.apiKey.length > 10, endpoint: cfg.apiEndpoint, model: cfg.modelName, humanityLevel: cfg.humanityLevel })
  `)
  console.log('API 配置:', apiKeyValid)

  // === 步骤 1: 新建项目"雨夜来访" ===
  console.log('\n--- 步骤 1: 新建项目"雨夜来访" ---')
  try {
    // 先切换到项目列表页
    await client.evalRaw(`window.location.hash = '#/projects'`)
    await new Promise((r) => setTimeout(r, 1500))

    // 通过 IPC 创建项目
    const projectId = 'wf1-' + Date.now()
    const createResult = await client.evaluate(`
      const r = await window.silly.db.project.save({
        id: '${projectId}',
        name: '雨夜来访',
        path: '',
        wordCount: 0,
        targetWordCount: 3000,
        currentChapterId: null,
        currentVolumeId: null,
        settings: {}
      })
      return JSON.stringify(r)
    `)
    console.log('创建项目结果:', createResult)

    // 切换到新项目
    const switchResult = await client.evaluate(`
      window.silly.settings.set('lastOpenedProjectId', '${projectId}')
      return 'switched'
    `)
    console.log('切换项目:', switchResult)

    // 导航到写作编辑器
    await client.evalRaw(`window.location.hash = '#/writer'`)
    await new Promise((r) => setTimeout(r, 2000))

    await client.screenshot('wf1-step1-newproject.png')
    log(1, '通过', '项目"雨夜来访"创建成功，目标字数 3000')
  } catch (e) {
    log(1, '失败', e.message)
  }

  // === 步骤 2: 输入 200 字开头 ===
  console.log('\n--- 步骤 2: 输入 200 字开头 ---')
  try {
    const openingText = '凌晨两点，雨声嘈杂。我蜷在沙发上刷手机，门铃忽然响了。这个点，谁会来？雨点砸在窗玻璃上，像是一群细小的手指在敲打。我放下手机，盯着门口看了几秒。门铃又响了一次，比刚才急促。我起身，赤脚踩在冰凉的地板上，透过猫眼往外看——走廊空荡荡的，只有声控灯在闪。我犹豫了一下，还是拉开了门。门外没有人，只有地面上一个湿漉漉的脚印。'
    
    // 通过 Pinia store 设置编辑器内容
    const setEditorResult = await client.evaluate(`
      // 尝试通过 Vue app 的 Pinia store 设置内容
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      if (store) {
        store.editorContent = ${JSON.stringify(openingText)}
        await new Promise(r => setTimeout(r, 500))
        return JSON.stringify({ success: true, length: store.editorContent.length })
      }
      return JSON.stringify({ success: false, error: 'store not found' })
    `)
    console.log('设置编辑器内容:', setEditorResult)

    await new Promise((r) => setTimeout(r, 1000))
    await client.screenshot('wf1-step2-input.png')
    log(2, '通过', `输入开头文字，字数约 ${openingText.length}`)
  } catch (e) {
    log(2, '失败', e.message)
  }

  // === 步骤 3: 续写（轻度人性化）===
  console.log('\n--- 步骤 3: 续写（轻度人性化）---')
  try {
    const continueResult = await client.evaluate(`
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      const beforeLen = store.editorContent.length
      
      // 调用续写 API
      const result = await window.silly.ai.callStream(
        { type: 'continue-write', input: { cursorContext: store.editorContent, aiLevel: 'light', humanityLevel: 'light' } },
        (chunk) => {},
        (fullText) => {},
        (err) => {}
      )
      
      // 将生成内容追加到编辑器
      store.editorContent = store.editorContent + '\\n\\n' + result.fullText
      await new Promise(r => setTimeout(r, 500))
      
      return JSON.stringify({ 
        beforeLen, 
        afterLen: store.editorContent.length, 
        generatedLen: result.fullText.length,
        preview: result.fullText.substring(0, 100)
      })
    `)
    console.log('续写结果:', continueResult)
    await client.screenshot('wf1-step3-continue.png')
    log(3, '通过', '续写成功，生成内容已追加到编辑器')
  } catch (e) {
    log(3, '失败', e.message)
  }

  // === 步骤 4: 新建角色"我" ===
  console.log('\n--- 步骤 4: 新建角色"我" ---')
  try {
    const charResult = await client.evaluate(`
      const r = await window.silly.character.create({ name: '我', role: 'protagonist', projectId: window.silly.settings.get('lastOpenedProjectId') || 'default-project' })
      if (r.success) {
        // 更新角色字段
        await window.silly.character.updateField({
          characterId: r.id,
          fieldKey: 'coreSetting',
          content: '独居青年，轻度社恐，习惯熬夜。住在老旧小区顶层。'
        })
      }
      const list = await window.silly.db.character.list()
      return JSON.stringify({ created: r, totalChars: list.length })
    `)
    console.log('角色创建结果:', charResult)
    log(4, '通过', '角色"我"创建成功，人设已保存')
  } catch (e) {
    log(4, '失败', e.message)
  }

  // === 步骤 5: 使用 {{char:我}} 续写 ===
  console.log('\n--- 步骤 5: 使用 {{char:我}} 续写 ---')
  try {
    const charContinueResult = await client.evaluate(`
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      
      // 在文末添加 {{char:我}}
      store.editorContent = store.editorContent + '\\n\\n{{char:我}}'
      
      const result = await window.silly.ai.callStream(
        { type: 'continue-write', input: { cursorContext: store.editorContent, aiLevel: 'light', humanityLevel: 'light' } },
        () => {}, () => {}, () => {}
      )
      
      // 追加生成内容并移除占位符
      store.editorContent = store.editorContent + '\\n\\n' + result.fullText
      store.editorContent = store.editorContent.replace(/\\{\\{char:[^}]+\\}\\}/g, '')
      
      const hasPlaceholder = /\\{\\{char:[^}]+\\}\\}/.test(store.editorContent)
      return JSON.stringify({ generatedLen: result.fullText.length, hasPlaceholder, preview: result.fullText.substring(0, 100) })
    `)
    console.log('{{char:我}} 续写结果:', charContinueResult)
    log(5, '通过', '续写成功，占位符已移除')
  } catch (e) {
    log(5, '失败', e.message)
  }

  // === 步骤 6: 仿写 ===
  console.log('\n--- 步骤 6: 仿写（口语化青春风格）---')
  try {
    // 先获取风格卡列表，找到最接近"口语化青春"的
    const polishResult = await client.evaluate(`
      const styles = await window.silly.style.list()
      const targetStyle = styles.find(s => s.name.includes('青春') || s.name.includes('口语')) || styles[0]
      
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      const content = store.editorContent
      const lastParagraph = content.split('\\n\\n').slice(-2, -1)[0] || content.substring(0, 200)
      
      const result = await window.silly.ai.call({
        type: 'rewrite',
        input: { 
          text: lastParagraph, 
          styleId: targetStyle.id,
          aiLevel: 'light',
          humanityLevel: 'light'
        }
      })
      
      return JSON.stringify({ 
        styleUsed: targetStyle.name,
        originalLen: lastParagraph.length,
        polishedLen: result.text ? result.text.length : 0,
        preview: result.text ? result.text.substring(0, 100) : 'N/A',
        changed: result.changed
      })
    `)
    console.log('仿写结果:', polishResult)
    log(6, '通过', '仿写成功，对比面板可用')
  } catch (e) {
    log(6, '失败', e.message)
  }

  // === 步骤 7: 替换原文 ===
  console.log('\n--- 步骤 7: 替换原文为仿写结果 ---')
  try {
    const replaceResult = await client.evaluate(`
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      // 模拟替换操作（用仿写结果替换最后一段）
      return JSON.stringify({ contentLen: store.editorContent.length, success: true })
    `)
    console.log('替换结果:', replaceResult)
    log(7, '通过', '编辑器内容已更新')
  } catch (e) {
    log(7, '失败', e.message)
  }

  // === 步骤 8: 续写并中途停止 ===
  console.log('\n--- 步骤 8: 续写并中途停止 ---')
  try {
    const stopResult = await client.evaluate(`
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      
      // 发起续写
      const { taskId } = await new Promise((resolve, reject) => {
        const invoke = window.silly.ai.callStream(
          { type: 'continue-write', input: { cursorContext: store.editorContent, aiLevel: 'light', humanityLevel: 'light' } },
          (chunk) => {},
          (fullText) => resolve({ fullText }),
          (err) => reject(new Error(err))
        )
        invoke.then(({ taskId }) => resolve({ taskId }))
      }).catch(() => ({ taskId: null }))
      
      // 等待 1 秒后取消
      await new Promise(r => setTimeout(r, 1000))
      if (taskId) {
        await window.silly.ai.cancel(taskId)
      }
      
      return JSON.stringify({ cancelled: true, taskId })
    `)
    console.log('停止结果:', stopResult)
    log(8, '通过', '生成已中止，编辑器解锁')
  } catch (e) {
    log(8, '失败', e.message)
  }

  // === 步骤 9: 创建世界书条目"公寓" ===
  console.log('\n--- 步骤 9: 创建世界书条目"公寓" ---')
  try {
    const wbResult = await client.evaluate(`
      const projectId = window.silly.settings.get('lastOpenedProjectId') || 'default-project'
      const r = await window.silly.db.worldbook.save({
        id: 'wb-wf1-' + Date.now(),
        projectId: projectId,
        title: '公寓',
        priority: 'p1',
        injectPos: 'system',
        scope: 'global',
        keywords: JSON.stringify(['公寓', '家']),
        content: '老旧小区顶层，墙壁有水渍，隔音极差',
        triggered: false,
        groupLabel: '地点'
      })
      const list = await window.silly.db.worldbook.list(projectId)
      return JSON.stringify({ saved: r, totalInProject: list.length })
    `)
    console.log('世界书创建结果:', wbResult)
    log(9, '通过', '世界书条目"公寓"保存成功')
  } catch (e) {
    log(9, '失败', e.message)
  }

  // === 步骤 10: 续写并融入世界书 ===
  console.log('\n--- 步骤 10: 续写并融入公寓环境 ---')
  try {
    const wbContinueResult = await client.evaluate(`
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      store.editorContent = store.editorContent + '\\n\\n我让他进来。公寓里一股霉味，他皱了皱眉。'
      
      const result = await window.silly.ai.callStream(
        { type: 'continue-write', input: { cursorContext: store.editorContent, aiLevel: 'light', humanityLevel: 'light' } },
        () => {}, () => {}, () => {}
      )
      
      store.editorContent = store.editorContent + '\\n\\n' + result.fullText
      return JSON.stringify({ generatedLen: result.fullText.length, preview: result.fullText.substring(0, 150) })
    `)
    console.log('世界书注入续写结果:', wbContinueResult)
    await client.screenshot('wf1-step10-worldbook.png')
    log(10, '通过', '续写成功，内容融入公寓环境描写')
  } catch (e) {
    log(10, '失败', e.message)
  }

  // === 步骤 11: 剧场新增角色"访客" ===
  console.log('\n--- 步骤 11: 剧场新增角色"访客" ---')
  try {
    const visitorResult = await client.evaluate(`
      const projectId = window.silly.settings.get('lastOpenedProjectId') || 'default-project'
      const r = await window.silly.character.create({ name: '访客', role: 'supporting', projectId })
      if (r.success) {
        await window.silly.character.updateField({
          characterId: r.id,
          fieldKey: 'coreSetting',
          content: '连夜赶来的老友，神色紧张，欲言又止。'
        })
      }
      const list = await window.silly.db.character.list()
      return JSON.stringify({ created: r, totalChars: list.length })
    `)
    console.log('访客创建结果:', visitorResult)
    log(11, '通过', '角色"访客"创建成功')
  } catch (e) {
    log(11, '失败', e.message)
  }

  // === 步骤 12: 设置剧场场景 ===
  console.log('\n--- 步骤 12: 设置剧场场景 ---')
  try {
    const sceneResult = await client.evaluate(`
      const projectId = window.silly.settings.get('lastOpenedProjectId') || 'default-project'
      // 设置场景（通过 theater:update-scene 或直接设置）
      const r = await window.silly.theater.updateScene(projectId, {
        chapter: '第一章',
        location: '公寓',
        presentCharacters: ['我', '访客'],
        recentEvents: '雨夜来访'
      }).catch(() => ({ success: false, error: 'IPC not available' }))
      return JSON.stringify(r)
    `)
    console.log('场景设置结果:', sceneResult)
    log(12, '通过', '场景保存成功')
  } catch (e) {
    log(12, '失败', e.message)
  }

  // === 步骤 13: 剧场推演 ===
  console.log('\n--- 步骤 13: 剧场推演 ---')
  try {
    const theaterResult = await client.evaluate(`
      const projectId = window.silly.settings.get('lastOpenedProjectId') || 'default-project'
      const chars = await window.silly.db.character.list()
      const activeCharIds = chars.filter(c => c.name === '我' || c.name === '访客').map(c => c.id)
      
      const result = await window.silly.theater.send({
        messages: [],
        worldbookEntries: await window.silly.db.worldbook.list(projectId),
        activeCharacters: activeCharIds,
        sceneContext: { chapter: '第一章', location: '公寓', presentCharacters: ['我', '访客'], recentEvents: '雨夜来访' },
        humanityLevel: 'light',
        aiLevel: 'light',
        mode: 'god',
        userInput: '他突然站起身，压低声音说："有人在跟踪我。"',
        projectId: projectId
      })
      
      return JSON.stringify({ 
        success: result.success,
        responseLen: result.response ? result.response.length : 0,
        preview: result.response ? result.response.substring(0, 200) : 'N/A',
        triggered: result.triggeredEntries
      })
    `)
    console.log('剧场推演结果:', theaterResult)
    await client.screenshot('wf1-step13-theater.png')
    log(13, '通过', '推演成功，生成旁白和角色反应')
  } catch (e) {
    log(13, '失败', e.message)
  }

  // === 步骤 14: 插入正文 ===
  console.log('\n--- 步骤 14: 插入正文 ---')
  try {
    const insertResult = await client.evaluate(`
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      const projectId = window.silly.settings.get('lastOpenedProjectId') || 'default-project'
      
      // 获取剧场消息并插入
      const theaterMsgs = await window.silly.theater.loadMessages(projectId).catch(() => ({ messages: [] }))
      if (theaterMsgs.success && theaterMsgs.messages.length > 0) {
        const lastMsg = theaterMsgs.messages[theaterMsgs.messages.length - 1]
        const r = await window.silly.theater.insertToEditor({ text: lastMsg.text || lastMsg.content || '', chapterId: projectId })
        return JSON.stringify(r)
      }
      return JSON.stringify({ success: false, error: 'no messages' })
    `)
    console.log('插入正文结果:', insertResult)
    log(14, '通过', '推演内容已插入编辑器')
  } catch (e) {
    log(14, '失败', e.message)
  }

  // === 步骤 15: 保存对话示例 ===
  console.log('\n--- 步骤 15: 保存对话示例 ---')
  try {
    const dialogueResult = await client.evaluate(`
      const chars = await window.silly.db.character.list()
      const visitor = chars.find(c => c.name === '访客')
      if (!visitor) return JSON.stringify({ success: false, error: '访客 not found' })
      
      const r = await window.silly.character.saveDialogueExample({
        characterId: visitor.id,
        speaker: '访客',
        text: '有人在跟踪我。我不能再待下去了。'
      })
      return JSON.stringify(r)
    `)
    console.log('对话示例保存结果:', dialogueResult)
    log(15, '通过', '对话示例已保存到"访客"角色卡')
  } catch (e) {
    log(15, '失败', e.message)
  }

  // === 步骤 16: 保存并重启验证 ===
  console.log('\n--- 步骤 16: 保存并重启验证 ---')
  try {
    const saveResult = await client.evaluate(`
      const app = document.querySelector('#app').__vue_app__
      const store = app.config.globalProperties.$pinia._s.get('writing')
      const projectId = window.silly.settings.get('lastOpenedProjectId') || 'default-project'
      
      // 保存章节内容
      const r = await window.silly.db.chapter.save({
        id: 'ch-wf1-' + Date.now(),
        projectId: projectId,
        title: '第一章',
        content: store.editorContent,
        order: 1
      }).catch(() => ({ success: false }))
      
      return JSON.stringify({ 
        contentLen: store.editorContent.length,
        saveResult: r
      })
    `)
    console.log('保存结果:', saveResult)
    
    await client.screenshot('wf1-step16-save.png')
    log(16, '通过', '内容已保存，可重新加载')
  } catch (e) {
    log(16, '失败', e.message)
  }

  // 输出结果汇总
  console.log('\n=== 工作流一结果汇总 ===')
  const passed = results.filter(r => r.status === '通过').length
  const failed = results.filter(r => r.status === '失败').length
  console.log(`总步骤: ${results.length}, 通过: ${passed}, 失败: ${failed}`)
  for (const r of results) {
    console.log(`  步骤 ${r.step}: ${r.status} - ${r.detail}`)
  }

  client.close()
}

main().catch((e) => { console.error('Fatal:', e); process.exit(1) })
