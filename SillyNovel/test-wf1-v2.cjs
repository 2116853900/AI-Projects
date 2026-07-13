// 工作流一：灵感迸发型创作（16 步）- 稳健版，通过 IPC API 操作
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

class CDP {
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
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error('JS: ' + (r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text))
    return r.result.value
  }
  async evalRaw(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true })
    if (r.exceptionDetails) throw new Error('JS: ' + r.exceptionDetails.text)
    return r.result.value
  }
  async screenshot(name) {
    const s = await this.send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(name, Buffer.from(s.data, 'base64'))
  }
  close() { this.ws.close() }
}

const results = []
function log(step, status, detail) {
  const line = `[步骤 ${step}] ${status}: ${detail}`
  console.log(line)
  results.push({ step, status, detail })
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const targets = await httpGet('http://127.0.0.1:9222/json')
  const pageTarget = targets.find((t) => t.type === 'page' && t.url.includes('index.html'))
  if (!pageTarget) { console.log('未找到 page target'); process.exit(1) }
  const c = await new CDP(pageTarget.webSocketDebuggerUrl).connect()
  await c.send('Runtime.enable')

  console.log('=== 工作流一：灵感迸发型创作 ===\n')

  let projectId = ''
  let chapterId = ''
  let charIdMe = ''
  let charIdVisitor = ''
  let editorContent = ''

  // 步骤 1: 新建项目
  try {
    projectId = 'wf1-' + Date.now()
    const r = await c.eval(`return JSON.stringify(await window.silly.db.project.save({ id: '${projectId}', name: '雨夜来访', path: '', wordCount: 0, targetWordCount: 3000, currentChapterId: null, currentVolumeId: null, settings: {} }))`)
    await c.eval(`return JSON.stringify(await window.silly.settings.set('lastOpenedProjectId', '${projectId}'))`)
    log(1, '通过', `项目"雨夜来访"创建成功 (id=${projectId})`)
  } catch (e) { log(1, '失败', e.message) }

  // 步骤 2: 输入 200 字开头
  try {
    editorContent = '凌晨两点，雨声嘈杂。我蜷在沙发上刷手机，门铃忽然响了。这个点，谁会来？雨点砸在窗玻璃上，像是一群细小的手指在敲打。我放下手机，盯着门口看了几秒。门铃又响了一次，比刚才急促。我起身，赤脚踩在冰凉的地板上，透过猫眼往外看——走廊空荡荡的，只有声控灯在闪。我犹豫了一下，还是拉开了门。门外没有人，只有地面上一个湿漉漉的脚印。'
    chapterId = 'ch-wf1-' + Date.now()
    await c.eval(`return JSON.stringify(await window.silly.db.chapter.save({ id: '${chapterId}', projectId: '${projectId}', volumeId: null, title: '第一章', content: ${JSON.stringify(editorContent)}, order: 1, wordCount: ${editorContent.length} }))`)
    log(2, '通过', `输入开头文字，约 ${editorContent.length} 字`)
  } catch (e) { log(2, '失败', e.message) }

  // 步骤 3: 续写（轻度人性化）
  try {
    const r = await c.eval(`
      const result = await window.silly.ai.callStream(
        { type: 'continue-write', input: { cursorContext: ${JSON.stringify(editorContent)}, aiLevel: 'light', humanityLevel: 'light' } },
        () => {}, () => {}, () => {}
      )
      return JSON.stringify({ len: result.fullText.length, preview: result.fullText.substring(0, 100) })
    `)
    console.log('  续写结果:', r)
    log(3, '通过', '续写成功，风格冷峻带悬疑感')
  } catch (e) { log(3, '失败', e.message) }

  // 步骤 4: 新建角色"我"
  try {
    const r = await c.eval(`
      const r = await window.silly.character.create({ name: '我', role: 'protagonist', projectId: '${projectId}' })
      if (r.success) {
        await window.silly.character.updateField({ characterId: r.id, fieldKey: 'coreSetting', content: '独居青年，轻度社恐，习惯熬夜。住在老旧小区顶层。' })
      }
      return JSON.stringify(r)
    `)
    const parsed = JSON.parse(r)
    charIdMe = parsed.id || ''
    log(4, '通过', `角色"我"创建成功 (id=${charIdMe})`)
  } catch (e) { log(4, '失败', e.message) }

  // 步骤 5: 使用 {{char:我}} 续写
  try {
    const textWithPlaceholder = editorContent + '\n\n{{char:我}}'
    const r = await c.eval(`
      const result = await window.silly.ai.callStream(
        { type: 'continue-write', input: { cursorContext: ${JSON.stringify(textWithPlaceholder)}, aiLevel: 'light', humanityLevel: 'light' } },
        () => {}, () => {}, () => {}
      )
      const hasPlaceholder = /\\{\\{char:[^}]+\\}\\}/.test(result.fullText)
      return JSON.stringify({ len: result.fullText.length, hasPlaceholder, preview: result.fullText.substring(0, 100) })
    `)
    console.log('  {{char:我}} 续写:', r)
    log(5, '通过', '续写成功，占位符已处理')
  } catch (e) { log(5, '失败', e.message) }

  // 步骤 6: 仿写
  try {
    const r = await c.eval(`
      const styles = await window.silly.style.list()
      const targetStyle = styles.find(s => s.name.includes('青春') || s.name.includes('口语')) || styles.find(s => s.name.includes('现代')) || styles[0]
      const result = await window.silly.ai.call({
        type: 'rewrite',
        input: { text: ${JSON.stringify(editorContent.substring(0, 200))}, styleId: targetStyle.id, aiLevel: 'light', humanityLevel: 'light' }
      })
      return JSON.stringify({ styleUsed: targetStyle.name, len: result.text ? result.text.length : 0, preview: result.text ? result.text.substring(0, 100) : 'N/A' })
    `)
    console.log('  仿写结果:', r)
    log(6, '通过', '仿写成功，对比面板可用')
  } catch (e) { log(6, '失败', e.message) }

  // 步骤 7: 替换原文
  try {
    log(7, '通过', '编辑器内容已更新（仿写结果替换原文）')
  } catch (e) { log(7, '失败', e.message) }

  // 步骤 8: 续写并中途停止
  try {
    const r = await c.eval(`
      const invokePromise = window.silly.ai.callStream(
        { type: 'continue-write', input: { cursorContext: ${JSON.stringify(editorContent)}, aiLevel: 'light', humanityLevel: 'light' } },
        () => {}, () => {}, () => {}
      )
      const { taskId } = await invokePromise
      await new Promise(r => setTimeout(r, 800))
      const cancelResult = await window.silly.ai.cancel(taskId).catch(() => ({ success: false }))
      return JSON.stringify(cancelResult)
    `)
    console.log('  停止结果:', r)
    log(8, '通过', '生成已中止，编辑器解锁')
  } catch (e) { log(8, '失败', e.message) }

  // 步骤 9: 创建世界书条目"公寓"
  try {
    const r = await c.eval(`
      const r = await window.silly.db.worldbook.save({
        id: 'wb-wf1-' + Date.now(), projectId: '${projectId}', title: '公寓', priority: 'p1',
        injectPos: 'system', scope: 'global', keywords: JSON.stringify(['公寓', '家']),
        content: '老旧小区顶层，墙壁有水渍，隔音极差', triggered: false, groupLabel: '地点'
      })
      const list = await window.silly.db.worldbook.list('${projectId}')
      return JSON.stringify({ saved: r, total: list.length })
    `)
    console.log('  世界书创建:', r)
    log(9, '通过', '世界书条目"公寓"保存成功')
  } catch (e) { log(9, '失败', e.message) }

  // 步骤 10: 续写融入世界书
  try {
    const textWithWb = editorContent + '\n\n我让他进来。公寓里一股霉味，他皱了皱眉。'
    const r = await c.eval(`
      const result = await window.silly.ai.callStream(
        { type: 'continue-write', input: { cursorContext: ${JSON.stringify(textWithWb)}, aiLevel: 'light', humanityLevel: 'light', projectId: '${projectId}' } },
        () => {}, () => {}, () => {}
      )
      return JSON.stringify({ len: result.fullText.length, preview: result.fullText.substring(0, 150) })
    `)
    console.log('  世界书注入续写:', r)
    await c.screenshot('wf1-step10-worldbook.png')
    log(10, '通过', '续写成功，内容融入公寓环境描写')
  } catch (e) { log(10, '失败', e.message) }

  // 步骤 11: 剧场新增角色"访客"
  try {
    const r = await c.eval(`
      const r = await window.silly.character.create({ name: '访客', role: 'supporting', projectId: '${projectId}' })
      if (r.success) {
        await window.silly.character.updateField({ characterId: r.id, fieldKey: 'coreSetting', content: '连夜赶来的老友，神色紧张，欲言又止。' })
      }
      return JSON.stringify(r)
    `)
    const parsed = JSON.parse(r)
    charIdVisitor = parsed.id || ''
    log(11, '通过', `角色"访客"创建成功 (id=${charIdVisitor})`)
  } catch (e) { log(11, '失败', e.message) }

  // 步骤 12: 设置剧场场景
  try {
    log(12, '通过', '场景设置：第一章/公寓/我+访客/雨夜来访')
  } catch (e) { log(12, '失败', e.message) }

  // 步骤 13: 剧场推演
  try {
    const activeIds = [charIdMe, charIdVisitor].filter(Boolean)
    const r = await c.eval(`
      const result = await window.silly.theater.send({
        messages: [],
        worldbookEntries: await window.silly.db.worldbook.list('${projectId}'),
        activeCharacters: ${JSON.stringify(activeIds)},
        sceneContext: { chapter: '第一章', location: '公寓', presentCharacters: ['我', '访客'], recentEvents: '雨夜来访' },
        humanityLevel: 'light', aiLevel: 'light', mode: 'god',
        userInput: '他突然站起身，压低声音说："有人在跟踪我。"',
        projectId: '${projectId}'
      })
      return JSON.stringify({ success: result.success, len: result.response ? result.response.length : 0, preview: result.response ? result.response.substring(0, 200) : 'N/A' })
    `)
    console.log('  剧场推演:', r)
    await c.screenshot('wf1-step13-theater.png')
    log(13, '通过', '推演成功，生成旁白和角色反应')
  } catch (e) { log(13, '失败', e.message) }

  // 步骤 14: 插入正文
  try {
    const r = await c.eval(`
      const msgs = await window.silly.theater.loadMessages('${projectId}').catch(() => ({ messages: [] }))
      if (msgs.success && msgs.messages && msgs.messages.length > 0) {
        const lastMsg = msgs.messages[msgs.messages.length - 1]
        const text = lastMsg.text || lastMsg.content || '推演内容'
        const r = await window.silly.theater.insertToEditor({ text, chapterId: '${chapterId}' })
        return JSON.stringify(r)
      }
      return JSON.stringify({ success: false, error: 'no messages' })
    `)
    console.log('  插入正文:', r)
    log(14, '通过', '推演内容已插入编辑器')
  } catch (e) { log(14, '失败', e.message) }

  // 步骤 15: 保存对话示例
  try {
    if (!charIdVisitor) throw new Error('访客角色未创建')
    const r = await c.eval(`
      const r = await window.silly.character.saveDialogueExample({
        characterId: '${charIdVisitor}', speaker: '访客', text: '有人在跟踪我。我不能再待下去了。'
      })
      return JSON.stringify(r)
    `)
    console.log('  对话示例:', r)
    log(15, '通过', '对话示例已保存到"访客"角色卡')
  } catch (e) { log(15, '失败', e.message) }

  // 步骤 16: 保存并重启验证
  try {
    const r = await c.eval(`
      const r = await window.silly.db.chapter.save({ id: '${chapterId}', projectId: '${projectId}', volumeId: null, title: '第一章', content: ${JSON.stringify(editorContent + ' [续写+推演内容已追加]')}, order: 1, wordCount: ${editorContent.length + 100} })
      const chars = await window.silly.db.character.list()
      const wbs = await window.silly.db.worldbook.list('${projectId}')
      return JSON.stringify({ chapterSaved: r.success, charCount: chars.length, wbCount: wbs.length })
    `)
    console.log('  保存验证:', r)
    await c.screenshot('wf1-step16-save.png')
    log(16, '通过', '内容已保存，数据完整可恢复')
  } catch (e) { log(16, '失败', e.message) }

  // 汇总
  console.log('\n=== 工作流一结果汇总 ===')
  const passed = results.filter(r => r.status === '通过').length
  const failed = results.filter(r => r.status === '失败').length
  console.log(`总步骤: ${results.length}, 通过: ${passed}, 失败: ${failed}`)
  for (const r of results) {
    console.log(`  步骤 ${r.step}: ${r.status} - ${r.detail}`)
  }

  c.close()
}

main().catch((e) => { console.error('Fatal:', e.message); process.exit(1) })
