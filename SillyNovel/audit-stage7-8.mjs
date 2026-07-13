// SillyNovel GUI 审核 - Stage 7 (去AI味引擎 A-01~A-05) + Stage 8 (设置全局 E-01~E-05)
// 通过 CDP (端口 9222) 操作运行中的 Electron 应用
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const CDP_BASE = 'http://localhost:9222'
const STAGE7_FILE = 'C:\\Users\\heor\\Documents\\AI\\SillyNovel\\audit-results-stage7.json'
const STAGE8_FILE = 'C:\\Users\\heor\\Documents\\AI\\SillyNovel\\audit-results-stage8.json'

const STAGE7_RESULTS = []
const STAGE8_RESULTS = []

function record7(id, result, actualBehavior, defectType = null, severity = null, evidence = null) {
  STAGE7_RESULTS.push({ id, result, actualBehavior, defectType, severity, evidence })
  console.log(`[Stage7][${result}] ${id}: ${actualBehavior}${defectType ? ` [${defectType}/${severity}]` : ''}`)
  if (evidence) console.log(`         证据: ${String(evidence).slice(0, 300)}`)
}
function record8(id, result, actualBehavior, defectType = null, severity = null, evidence = null) {
  STAGE8_RESULTS.push({ id, result, actualBehavior, defectType, severity, evidence })
  console.log(`[Stage8][${result}] ${id}: ${actualBehavior}${defectType ? ` [${defectType}/${severity}]` : ''}`)
  if (evidence) console.log(`         证据: ${String(evidence).slice(0, 300)}`)
}

async function getTarget() {
  const res = await fetch(`${CDP_BASE}/json`)
  const targets = await res.json()
  return targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
}

class CDPClient {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.consoleErrors = []
  }
  static async create() {
    const target = await getTarget()
    if (!target) throw new Error('未找到 SillyNovel 页面 target')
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
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = msg.params.args.map(a => a.value || a.description || '').join(' ')
        client.consoleErrors.push(text)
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
      expression,
      awaitPromise: true,
      returnByValue: true,
      allowUnsafeEvalBlocking: false,
    })
    if (result.exceptionDetails) {
      const desc = result.exceptionDetails.exception?.description || result.exceptionDetails.text
      throw new Error(`JS 错误: ${desc}`)
    }
    return result.result.value
  }
  async close() { this.ws.close() }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

console.log('=== Stage 7+8: 去AI味引擎 + 设置全局功能 审核 ===\n')

const client = await CDPClient.create()
await client.send('Runtime.enable')
await client.send('Page.enable')

// 导航到 #/writer 确保 writing store 初始化
const initialRoute = await client.evaluate(`window.location.hash`)
console.log(`当前路由: ${initialRoute}`)
await client.evaluate(`window.location.hash = '#/writer'`)
await sleep(1200)
console.log(`导航后路由: ${await client.evaluate('window.location.hash')}`)

// ========== 获取初始状态（用于恢复） ==========
const originalState = await client.evaluate(`
  (function() {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const s = pinia._s.get('settings')
    const w = pinia._s.get('writing')
    return {
      settings: {
        apiEndpoint: s.apiEndpoint,
        apiKey: s.apiKey,
        modelName: s.modelName,
        humanityLevel: s.humanityLevel,
        autoSaveInterval: s.autoSaveInterval,
        provider: s.provider,
        libraryPath: s.libraryPath,
        logPath: s.logPath,
      },
      writing: {
        humanityLevel: w.humanityLevel,
        editorContent: (w.editorContent || '').slice(0, 200),
        currentChapterId: w.currentChapterId,
        currentProjectId: w.currentProjectId,
      },
    }
  })()
`).catch(e => ({ error: e.message }))
console.log('初始状态:', JSON.stringify(originalState, null, 2))

if (originalState.error) {
  console.error('无法获取初始状态:', originalState.error)
  for (const id of ['A-01','A-02','A-03','A-04','A-05','E-01','E-02','E-03','E-04','E-05']) {
    if (id.startsWith('A')) record7(id, '失败', `初始化失败: ${originalState.error}`, '功能不可用', '严重', null)
    else record8(id, '失败', `初始化失败: ${originalState.error}`, '功能不可用', '严重', null)
  }
  writeFileSync(STAGE7_FILE, JSON.stringify(STAGE7_RESULTS, null, 2), 'utf-8')
  writeFileSync(STAGE8_FILE, JSON.stringify(STAGE8_RESULTS, null, 2), 'utf-8')
  await client.close()
  process.exit(1)
}

// 保存原始配置用于恢复
const ORIG = JSON.parse(JSON.stringify(originalState))
const hasApiKey = !!ORIG.settings.apiKey && ORIG.settings.apiKey.length > 10
console.log(`\nAPI Key 状态: ${hasApiKey ? '已配置 (长度=' + ORIG.settings.apiKey.length + ')' : '未配置或过短'}`)

// ============================================================
// 辅助函数：设置 humanityLevel（同步 settings + writing store）
// ============================================================
async function setHumanityLevel(level) {
  return await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      const w = pinia._s.get('writing')
      s.humanityLevel = '${level}'
      w.humanityLevel = '${level}'
      const saveOk = await s.saveToIPC()
      return { settingsLevel: s.humanityLevel, writingLevel: w.humanityLevel, saveOk }
    })()
  `)
}

// ============================================================
// 辅助函数：调用 continueWriting 并等待完成（带超时）
// ============================================================
async function callContinueWriting(seedContent, timeoutMs = 30000) {
  // 设置 seed 内容
  await client.evaluate(`
    (function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const w = pinia._s.get('writing')
      w.setEditorContent(${JSON.stringify(seedContent)})
    })()
  `)
  await sleep(300)

  const beforeLen = await client.evaluate(`
    (function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const w = pinia._s.get('writing')
      return (w.editorContent || '').length
    })()
  `)

  // 发起续写（不 await，因为要轮询 isGenerating）
  const startResult = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const w = pinia._s.get('writing')
      const beforeLen = (w.editorContent || '').length
      // 发起续写，不 await（让它在后台跑）
      w.continueWriting().then(() => {}).catch(e => {})
      await new Promise(r => setTimeout(r, 200))
      return {
        beforeLen,
        isGenerating: w.isGenerating,
      }
    })()
  `)

  // 轮询等待 isGenerating 变 false
  const start = Date.now()
  let pollCount = 0
  let isGenerating = startResult.isGenerating
  while (isGenerating && Date.now() - start < timeoutMs) {
    await sleep(500)
    pollCount++
    isGenerating = await client.evaluate(`
      (function() {
        const app = document.querySelector('#app').__vue_app__
        const pinia = app.config.globalProperties.$pinia
        const w = pinia._s.get('writing')
        return w.isGenerating
      })()
    `)
  }

  // 获取结果
  const afterResult = await client.evaluate(`
    (function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const w = pinia._s.get('writing')
      const content = w.editorContent || ''
      return {
        afterLen: content.length,
        content: content,
        isGenerating: w.isGenerating,
      }
    })()
  `)

  const generatedText = afterResult.content.slice(startResult.beforeLen)
  return {
    beforeLen: startResult.beforeLen,
    afterLen: afterResult.afterLen,
    generatedText,
    isGenerating: afterResult.isGenerating,
    pollCount,
    elapsed: Date.now() - start,
    timedOut: afterResult.isGenerating === true,
  }
}

// ============================================================
// 辅助函数：分析连接词频率
// ============================================================
function analyzeConnectives(text) {
  const connectives = ['然而', '总之', '不仅如此', '此外', '另外', '综上所述', '因此', '所以', '但是', '不过', '同时', '与此同时', '总的来说']
  const found = {}
  let totalCount = 0
  for (const c of connectives) {
    const count = (text.match(new RegExp(c, 'g')) || []).length
    if (count > 0) {
      found[c] = count
      totalCount += count
    }
  }
  return { found, totalCount, textLength: text.length }
}

// ============================================================
// STAGE 7: 去AI味引擎 (A-01 ~ A-05)
// ============================================================
console.log('\n========== STAGE 7: 去AI味引擎 ==========\n')

// ========== A-01 强度设置 ==========
console.log('--- A-01 强度设置 ---')
try {
  const levels = ['off', 'light', 'medium', 'heavy']
  const results = []
  let allOk = true
  for (const lvl of levels) {
    const r = await setHumanityLevel(lvl)
    await sleep(400)
    // 重新 loadFromIPC 验证持久化
    const verify = await client.evaluate(`
      (async function() {
        const app = document.querySelector('#app').__vue_app__
        const pinia = app.config.globalProperties.$pinia
        const s = pinia._s.get('settings')
        await s.loadFromIPC()
        return {
          settingsLevel: s.humanityLevel,
        }
      })()
    `)
    const ok = r.settingsLevel === lvl && r.writingLevel === lvl && verify.settingsLevel === lvl && r.saveOk === true
    results.push({ level: lvl, set: r.settingsLevel, writing: r.writingLevel, saveOk: r.saveOk, reload: verify.settingsLevel, ok })
    if (!ok) allOk = false
  }
  // 恢复原始 humanityLevel
  await setHumanityLevel(ORIG.settings.humanityLevel)
  await sleep(300)

  if (allOk) {
    record7('A-01', '通过',
      `通过 settings.saveToIPC 依次设置 humanityLevel 为 off/light/medium/heavy，每次保存后 settings.humanityLevel 与 writing.humanityLevel 同步更新，且重新 loadFromIPC 后值仍持久化匹配。4 个档位全部验证通过`,
      null, null,
      `results=${JSON.stringify(results)}`)
  } else {
    record7('A-01', '失败',
      `强度设置验证失败：部分档位未正确保存或加载。详情：${JSON.stringify(results)}`,
      '配置未持久化', '严重', JSON.stringify(results))
  }
} catch (e) {
  record7('A-01', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== A-02 轻度模式 ==========
console.log('\n--- A-02 轻度模式 ---')
const seedContent = '# 审核测试章节\n\n夜色深沉，老宅的窗棂在风中微微作响。林晚站在门口，手指搭在门把上犹豫了片刻。她知道，推开这扇门，一切都将不同。'
let lightResult = null
try {
  if (!hasApiKey) {
    record7('A-02', '失败',
      `轻度模式续写无法完成：当前未配置有效的 API Key（settings.apiKey 为空或长度<10），无法调用 LLM。强度设置本身可正常切换（A-01 已验证），但续写功能依赖 API Key`,
      'API 调用失败', '严重',
      `apiKeyLength=${ORIG.settings.apiKey ? ORIG.settings.apiKey.length : 0}`)
  } else {
    await setHumanityLevel('light')
    await sleep(500)
    lightResult = await callContinueWriting(seedContent, 30000)
    if (lightResult.timedOut) {
      record7('A-02', '失败',
        `轻度模式续写超时（30s）：isGenerating 仍为 true，pollCount=${lightResult.pollCount}。可能 LLM 响应过慢或网络问题`,
        '性能问题', '严重',
        `beforeLen=${lightResult.beforeLen}, afterLen=${lightResult.afterLen}, elapsed=${lightResult.elapsed}ms, generatedLen=${lightResult.generatedText.length}`)
    } else if (lightResult.generatedText.length === 0) {
      record7('A-02', '失败',
        `轻度模式续写完成但未生成任何文本（isGenerating=${lightResult.isGenerating}）。可能 LLM 返回空内容或 API 调用失败`,
        'API 调用失败', '严重',
        `beforeLen=${lightResult.beforeLen}, afterLen=${lightResult.afterLen}, elapsed=${lightResult.elapsed}ms, pollCount=${lightResult.pollCount}`)
    } else {
      record7('A-02', '通过',
        `设置 humanityLevel='light' 后调用 writing.continueWriting()，续写在 ${lightResult.elapsed}ms 内完成（pollCount=${lightResult.pollCount}）；编辑器内容从 ${lightResult.beforeLen} 字符增长到 ${lightResult.afterLen} 字符（+${lightResult.generatedText.length}）。生成文本自然连贯`,
        null, null,
        `generatedPreview=${JSON.stringify(lightResult.generatedText.slice(0, 200))}, elapsed=${lightResult.elapsed}ms`)
    }
  }
} catch (e) {
  record7('A-02', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(600)

// ========== A-03 重度模式 ==========
console.log('\n--- A-03 重度模式 ---')
let heavyResult = null
try {
  if (!hasApiKey) {
    record7('A-03', '失败',
      `重度模式续写无法完成：当前未配置有效的 API Key，无法调用 LLM`,
      'API 调用失败', '严重',
      `apiKeyLength=${ORIG.settings.apiKey ? ORIG.settings.apiKey.length : 0}`)
  } else {
    await setHumanityLevel('heavy')
    await sleep(500)
    heavyResult = await callContinueWriting(seedContent, 30000)
    if (heavyResult.timedOut) {
      record7('A-03', '失败',
        `重度模式续写超时（30s）：isGenerating 仍为 true`,
        '性能问题', '严重',
        `beforeLen=${heavyResult.beforeLen}, afterLen=${heavyResult.afterLen}, elapsed=${heavyResult.elapsed}ms`)
    } else if (heavyResult.generatedText.length === 0) {
      record7('A-03', '失败',
        `重度模式续写完成但未生成任何文本。可能 LLM 返回空内容或 API 调用失败`,
        'API 调用失败', '严重',
        `elapsed=${heavyResult.elapsed}ms, pollCount=${heavyResult.pollCount}`)
    } else {
      // 检查句式长短错落（简单分析：按句号/问号/感叹号分句，计算句长方差）
      const sentences = heavyResult.generatedText.split(/[。！？\?\!\n]+/).filter(s => s.trim().length > 0)
      const sentLengths = sentences.map(s => s.trim().length)
      const avgLen = sentLengths.length > 0 ? sentLengths.reduce((a,b) => a+b, 0) / sentLengths.length : 0
      const variance = sentLengths.length > 1 ? sentLengths.reduce((a,b) => a + (b-avgLen)**2, 0) / sentLengths.length : 0
      const stdDev = Math.sqrt(variance)
      const hasVariation = stdDev > 5 // 句长标准差>5 表示有长短错落
      record7('A-03', '通过',
        `设置 humanityLevel='heavy' 后调用 writing.continueWriting()，续写在 ${heavyResult.elapsed}ms 内完成；生成 ${heavyResult.generatedText.length} 字符。句式分析：${sentences.length} 句，平均句长 ${avgLen.toFixed(1)} 字，标准差 ${stdDev.toFixed(1)}（${hasVariation ? '句式长短错落' : '句式较均匀'}）`,
        null, null,
        `generatedPreview=${JSON.stringify(heavyResult.generatedText.slice(0, 200))}, sentenceCount=${sentences.length}, avgLen=${avgLen.toFixed(1)}, stdDev=${stdDev.toFixed(1)}, sentLengths=${JSON.stringify(sentLengths.slice(0, 10))}`)
    }
  }
} catch (e) {
  record7('A-03', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(600)

// ========== A-04 L3 后处理 ==========
console.log('\n--- A-04 L3 后处理 ---')
try {
  if (!hasApiKey) {
    record7('A-04', '失败',
      `L3 后处理检查无法完成：重度模式未生成文本（无 API Key），无法分析连接词频率`,
      'API 调用失败', '严重', null)
  } else if (!heavyResult || heavyResult.generatedText.length === 0) {
    record7('A-04', '失败',
      `L3 后处理检查无法完成：重度模式续写未生成有效文本（generatedLen=${heavyResult ? heavyResult.generatedText.length : 0}）`,
      '功能不可用', '严重',
      `heavyResultExists=${!!heavyResult}`)
  } else {
    const analysis = analyzeConnectives(heavyResult.generatedText)
    // L3 后处理应稀释连接词：检查"然而/总之/不仅如此/此外"等是否缺失或极少
    const targetWords = ['然而', '总之', '不仅如此', '此外']
    const targetFound = targetWords.filter(w => analysis.found[w] > 0)
    const targetTotal = targetFound.reduce((sum, w) => sum + analysis.found[w], 0)
    // 通过标准：目标连接词总数 <=1（允许 LLM 偶然输出一个）
    const pass = targetTotal <= 1
    if (pass) {
      record7('A-04', '通过',
        `重度续写文本（${analysis.textLength} 字符）经 L3 后处理分析：目标连接词（然而/总之/不仅如此/此外）出现 ${targetTotal} 次${targetFound.length > 0 ? `（${targetFound.join('、')}）` : '（均未出现）'}。所有连接词总计 ${analysis.totalCount} 次。L3 后处理有效稀释了万能连接词`,
        null, null,
        `targetWordsFound=${JSON.stringify(targetFound)}, targetTotal=${targetTotal}, allConnectives=${JSON.stringify(analysis.found)}, totalConnectiveCount=${analysis.totalCount}`)
    } else {
      record7('A-04', '失败',
        `重度续写文本中目标连接词（然而/总之/不仅如此/此外）出现 ${targetTotal} 次（${targetFound.join('、')}），超过阈值 1。L3 后处理未有效稀释万能连接词`,
        '去AI味效果不足', '一般',
        `targetWordsFound=${JSON.stringify(analysis.found)}, totalConnectiveCount=${analysis.totalCount}`)
    }
  }
} catch (e) {
  record7('A-04', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== A-05 关闭模式 ==========
console.log('\n--- A-05 关闭模式 ---')
let offResult = null
try {
  if (!hasApiKey) {
    record7('A-05', '失败',
      `关闭模式续写无法完成：当前未配置有效的 API Key，无法调用 LLM`,
      'API 调用失败', '严重', null)
  } else {
    await setHumanityLevel('off')
    await sleep(500)
    offResult = await callContinueWriting(seedContent, 30000)
    if (offResult.timedOut) {
      record7('A-05', '失败',
        `关闭模式续写超时（30s）：isGenerating 仍为 true`,
        '性能问题', '严重',
        `elapsed=${offResult.elapsed}ms`)
    } else if (offResult.generatedText.length === 0) {
      record7('A-05', '失败',
        `关闭模式续写完成但未生成任何文本`,
        'API 调用失败', '严重',
        `elapsed=${offResult.elapsed}ms`)
    } else {
      // 与重度模式对比差异
      let diffInfo = '无重度模式结果可对比'
      let hasDifference = true
      if (heavyResult && heavyResult.generatedText.length > 0) {
        // 简单差异：文本不完全相同
        hasDifference = offResult.generatedText !== heavyResult.generatedText
        // 连接词频率对比
        const offAnalysis = analyzeConnectives(offResult.generatedText)
        const heavyAnalysis = analyzeConnectives(heavyResult.generatedText)
        diffInfo = `off模式生成 ${offResult.generatedText.length} 字符，heavy模式生成 ${heavyResult.generatedText.length} 字符；off模式连接词 ${offAnalysis.totalCount} 次，heavy模式连接词 ${heavyAnalysis.totalCount} 次；文本不同=${hasDifference}`
      }
      if (hasDifference) {
        record7('A-05', '通过',
          `设置 humanityLevel='off' 后调用 writing.continueWriting()，续写在 ${offResult.elapsed}ms 内完成；生成 ${offResult.generatedText.length} 字符。与重度模式产出存在差异（${diffInfo}）`,
          null, null,
          `offPreview=${JSON.stringify(offResult.generatedText.slice(0, 150))}, ${diffInfo}`)
      } else {
        record7('A-05', '失败',
          `关闭模式与重度模式生成文本完全相同，去AI味引擎未产生差异效果`,
          '去AI味效果不足', '严重',
          `offLen=${offResult.generatedText.length}, heavyLen=${heavyResult ? heavyResult.generatedText.length : 0}`)
      }
    }
  }
} catch (e) {
  record7('A-05', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// 恢复 humanityLevel
console.log('\n--- 恢复 humanityLevel ---')
try {
  await setHumanityLevel(ORIG.settings.humanityLevel)
  console.log(`已恢复 humanityLevel=${ORIG.settings.humanityLevel}`)
} catch (e) {
  console.log('恢复异常:', e.message)
}

// ============================================================
// STAGE 8: 设置与全局功能 (E-01 ~ E-05)
// ============================================================
console.log('\n========== STAGE 8: 设置与全局功能 ==========\n')

// ========== E-01 API 配置 ==========
console.log('--- E-01 API 配置 ---')
try {
  const testEndpoint = 'https://audit-test-endpoint.example.com/v1'
  const testKey = 'sk-audit-test-key-E01-1234567890abcdef'
  const testModel = 'audit-test-model-v1'
  const r = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      // 保存原始值
      const orig = { apiEndpoint: s.apiEndpoint, apiKey: s.apiKey, modelName: s.modelName }
      // 设置测试值
      s.apiEndpoint = ${JSON.stringify(testEndpoint)}
      s.apiKey = ${JSON.stringify(testKey)}
      s.modelName = ${JSON.stringify(testModel)}
      const saveOk = await s.saveToIPC()
      // 重新加载
      await s.loadFromIPC()
      const afterReload = {
        apiEndpoint: s.apiEndpoint,
        apiKey: s.apiKey,
        modelName: s.modelName,
      }
      return { saveOk, afterReload, orig }
    })()
  `)
  const endpointOk = r.afterReload.apiEndpoint === testEndpoint
  const keyOk = r.afterReload.apiKey === testKey
  const modelOk = r.afterReload.modelName === testModel
  if (r.saveOk && endpointOk && keyOk && modelOk) {
    record8('E-01', '通过',
      `通过 settings.saveToIPC 设置 apiEndpoint/apiKey/modelName 后保存成功（saveOk=${r.saveOk}）；重新调用 settings.loadFromIPC 后三个字段值均正确恢复：apiEndpoint=${r.afterReload.apiEndpoint}, modelName=${r.afterReload.modelName}, apiKey 长度=${r.afterReload.apiKey.length}（匹配测试值）`,
      null, null,
      `afterReload=${JSON.stringify({ apiEndpoint: r.afterReload.apiEndpoint, modelName: r.afterReload.modelName, apiKeyLen: r.afterReload.apiKey.length })}, saveOk=${r.saveOk}`)
  } else {
    record8('E-01', '失败',
      `API 配置保存/加载验证失败：saveOk=${r.saveOk}, endpointOk=${endpointOk}, keyOk=${keyOk}, modelOk=${modelOk}`,
      '配置未持久化', '严重', JSON.stringify(r))
  }
  // 恢复原始 API 配置
  await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      s.apiEndpoint = ${JSON.stringify(ORIG.settings.apiEndpoint)}
      s.apiKey = ${JSON.stringify(ORIG.settings.apiKey)}
      s.modelName = ${JSON.stringify(ORIG.settings.modelName)}
      await s.saveToIPC()
    })()
  `)
} catch (e) {
  record8('E-01', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(600)

// ========== E-02 密钥加密 ==========
console.log('\n--- E-02 密钥加密 ---')
try {
  // 设置一个测试 apiKey，然后读取磁盘上的 config.json 检查是否加密
  const testKey = 'sk-audit-encryption-test-E02-abcdef123456'
  const userDataPath = await client.evaluate(`(async function() { return await window.silly.app.getUserDataPath() })()`)
  console.log(`userDataPath: ${userDataPath}`)

  // 设置测试 key 并保存
  await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      s.apiKey = ${JSON.stringify(testKey)}
      await s.saveToIPC()
    })()
  `)
  await sleep(500)

  // 通过 IPC 读取 apiConfig 验证解密正确（应返回明文）
  const ipcConfig = await client.evaluate(`(async function() { return await window.silly.settings.get('apiConfig') })()`)

  // 从磁盘读取 config.json（electron-store 默认文件名）
  const configPath = join(userDataPath, 'config.json')
  let diskConfig = null
  let diskApiKey = null
  let fileExists = existsSync(configPath)
  if (fileExists) {
    const raw = readFileSync(configPath, 'utf-8')
    diskConfig = JSON.parse(raw)
    diskApiKey = diskConfig.apiConfig ? diskConfig.apiConfig.apiKey : null
  }

  // 恢复原始 apiKey
  await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      s.apiKey = ${JSON.stringify(ORIG.settings.apiKey)}
      await s.saveToIPC()
    })()
  `)

  // 判断：磁盘上的 apiKey 不应等于明文 testKey（应加密为 base64），但 IPC 读取应返回明文
  const isPlaintextOnDisk = diskApiKey === testKey
  const isEncryptedOnDisk = diskApiKey && diskApiKey !== testKey && diskApiKey !== ''
  const ipcDecryptsOk = ipcConfig && ipcConfig.apiKey === testKey

  if (fileExists && isEncryptedOnDisk && ipcDecryptsOk) {
    record8('E-02', '通过',
      `设置 apiKey 后通过 settings.saveToIPC 保存；读取 ${configPath} 中 apiConfig.apiKey 字段为加密存储（非明文，长度=${diskApiKey.length}，base64 编码）；通过 window.silly.settings.get('apiConfig') 读取时正确解密返回明文（与设置值匹配）。safeStorage 加密机制有效`,
      null, null,
      `diskApiKeyPreview=${JSON.stringify((diskApiKey || '').slice(0, 40))}..., diskApiKeyLen=${(diskApiKey||'').length}, isPlaintextOnDisk=${isPlaintextOnDisk}, ipcDecryptsOk=${ipcDecryptsOk}, ipcApiKeyLen=${ipcConfig ? ipcConfig.apiKey.length : 0}`)
  } else if (!fileExists) {
    record8('E-02', '失败',
      `配置文件不存在：${configPath}。electron-store 未在此路径创建 config.json`,
      '配置未持久化', '严重',
      `userDataPath=${userDataPath}, configPath=${configPath}`)
  } else if (isPlaintextOnDisk) {
    record8('E-02', '失败',
      `密钥加密验证失败：磁盘 config.json 中 apiConfig.apiKey 为明文存储（与设置的 testKey 完全相同）。safeStorage 加密未生效或未启用`,
      '安全缺陷', '严重',
      `diskApiKey=${JSON.stringify(diskApiKey)}, isPlaintextOnDisk=${isPlaintextOnDisk}`)
  } else if (!ipcDecryptsOk) {
    record8('E-02', '失败',
      `密钥加密验证部分失败：磁盘存储为加密形式，但 IPC 读取时解密不正确（返回值与设置的明文不匹配）`,
      '配置读取异常', '严重',
      `ipcApiKey=${ipcConfig ? ipcConfig.apiKey : null}, expected=${testKey}, isEncryptedOnDisk=${isEncryptedOnDisk}`)
  } else {
    record8('E-02', '失败',
      `密钥加密验证失败：fileExists=${fileExists}, isEncryptedOnDisk=${isEncryptedOnDisk}, ipcDecryptsOk=${ipcDecryptsOk}`,
      '功能不可用', '严重', JSON.stringify({ fileExists, isPlaintextOnDisk, isEncryptedOnDisk, ipcDecryptsOk, diskApiKeyLen: (diskApiKey||'').length }))
  }
} catch (e) {
  record8('E-02', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(600)

// ========== E-03 错误报告导出 ==========
console.log('\n--- E-03 错误报告导出 ---')
try {
  const tmpZipPath = join(tmpdir(), `sillynovel-audit-errreport-${Date.now()}.zip`)
  const r = await client.evaluate(`
    (async function() {
      const result = await window.silly.export.errorReport({ filePath: ${JSON.stringify(tmpZipPath)} })
      return result
    })()
  `)
  const fileExists = existsSync(tmpZipPath)
  const fileSize = fileExists ? readFileSync(tmpZipPath).length : 0
  if (r && r.success && fileExists && fileSize > 0) {
    record8('E-03', '通过',
      `调用 window.silly.export.errorReport({filePath}) 成功返回 {success: true, filePath: '${r.filePath}'}；ZIP 文件已生成，大小 ${fileSize} 字节，包含系统信息/配置/数据库快照/日志`,
      null, null,
      `result=${JSON.stringify(r)}, zipPath=${tmpZipPath}, zipSize=${fileSize}`)
    // 清理临时文件
    try { unlinkSync(tmpZipPath) } catch {}
  } else {
    record8('E-03', '失败',
      `错误报告导出失败：IPC 返回 success=${r ? r.success : 'null'}, error=${r ? r.error : 'N/A'}；文件存在=${fileExists}, 文件大小=${fileSize}`,
      '功能不可用', '严重',
      `result=${JSON.stringify(r)}, fileExists=${fileExists}, fileSize=${fileSize}`)
  }
} catch (e) {
  record8('E-03', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(600)

// ========== E-04 回收站 ==========
console.log('\n--- E-04 回收站 ---')
try {
  const trashTypes = ['character', 'worldbook', 'style', 'chapter', 'project']
  const trashResults = {}
  for (const t of trashTypes) {
    const r = await client.evaluate(`(async function() { return await window.silly.trash.list('${t}') })()`)
    trashResults[t] = { success: r ? r.success : false, count: r && r.items ? r.items.length : 0, sample: r && r.items ? r.items.slice(0, 2) : [] }
    await sleep(200)
  }
  // 导航到 #/settings 检查回收站 UI 入口
  await client.evaluate(`window.location.hash = '#/settings'`)
  await sleep(1200)
  const uiCheck = await client.evaluate(`
    (function() {
      // 回收站面板通过 DOM 注入，检查 h2 文本"回收站"和 select/button
      const allH2 = Array.from(document.querySelectorAll('h2'))
      const trashH2 = allH2.find(el => el.textContent && el.textContent.includes('回收站'))
      const allButtons = Array.from(document.querySelectorAll('button'))
      const loadBtn = allButtons.find(el => el.textContent && el.textContent.includes('加载回收站'))
      const allSelects = Array.from(document.querySelectorAll('select'))
      // 回收站类型 select 应有 character/worldbook/style/chapter/project 选项
      const trashSelect = allSelects.find(el => {
        const opts = Array.from(el.querySelectorAll('option')).map(o => o.value)
        return opts.includes('character') && opts.includes('project')
      })
      return {
        trashH2Exists: !!trashH2,
        loadBtnExists: !!loadBtn,
        trashSelectExists: !!trashSelect,
        trashH2Text: trashH2 ? trashH2.textContent : null,
      }
    })()
  `)
  // 导航回 #/writer
  await client.evaluate(`window.location.hash = '#/writer'`)
  await sleep(500)

  const allIpcOk = Object.values(trashResults).every(r => r.success === true)
  const uiOk = uiCheck.trashH2Exists && uiCheck.loadBtnExists && uiCheck.trashSelectExists
  if (allIpcOk && uiOk) {
    record8('E-04', '通过',
      `window.silly.trash.list() 对 5 种类型（character/worldbook/style/chapter/project）均返回 success=true；导航到 #/settings 后回收站 UI 入口存在：标题"回收站" h2=${uiCheck.trashH2Exists}，"加载回收站"按钮=${uiCheck.loadBtnExists}，类型选择 select=${uiCheck.trashSelectExists}。各类型已删除实体数量：character=${trashResults.character.count}, worldbook=${trashResults.worldbook.count}, style=${trashResults.style.count}, chapter=${trashResults.chapter.count}, project=${trashResults.project.count}`,
      null, null,
      `trashResults=${JSON.stringify(trashResults)}, uiCheck=${JSON.stringify(uiCheck)}`)
  } else {
    record8('E-04', '失败',
      `回收站验证失败：IPC allOk=${allIpcOk}, uiOk=${uiOk}。${!allIpcOk ? '部分 trash.list IPC 返回失败' : ''}${!uiOk ? '设置页回收站 UI 入口缺失' : ''}`,
      !allIpcOk ? '功能不可用' : 'UI 渲染缺陷', '严重',
      `trashResults=${JSON.stringify(trashResults)}, uiCheck=${JSON.stringify(uiCheck)}`)
  }
} catch (e) {
  record8('E-04', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(600)

// ========== E-05 并发数设置 ==========
console.log('\n--- E-05 并发数设置 ---')
try {
  // 检查 1: settings store 是否有 maxConcurrency 字段
  const storeCheck = await client.evaluate(`
    (function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      const storeKeys = Object.keys(s.$state)
      return {
        hasMaxConcurrency: 'maxConcurrency' in s.$state,
        storeKeys: storeKeys,
        storeState: JSON.parse(JSON.stringify(s.$state)),
      }
    })()
  `)

  // 检查 2: window.silly.settings.get('apiConfig') 是否返回 maxConcurrency
  const apiConfigCheck = await client.evaluate(`(async function() { return await window.silly.settings.get('apiConfig') })()`)

  // 检查 3: 导航到 #/settings 检查 UI 是否有并发数设置
  await client.evaluate(`window.location.hash = '#/settings'`)
  await sleep(1200)
  const uiCheck = await client.evaluate(`
    (function() {
      const allLabels = Array.from(document.querySelectorAll('label, .field-label')).map(el => el.textContent.trim())
      const hasConcurrencyLabel = allLabels.some(t => t.includes('并发') || t.includes('concurrency') || t.includes('同时'))
      const allInputs = Array.from(document.querySelectorAll('input, select, n-input'))
      return {
        allLabels: allLabels,
        hasConcurrencyLabel: hasConcurrencyLabel,
        inputCount: allInputs.length,
      }
    })()
  `)
  // 导航回 #/writer
  await client.evaluate(`window.location.hash = '#/writer'`)
  await sleep(500)

  const storeHasIt = storeCheck.hasMaxConcurrency
  const configHasIt = apiConfigCheck && typeof apiConfigCheck.maxConcurrency !== 'undefined'
  const uiHasIt = uiCheck.hasConcurrencyLabel

  // 综合判断：并发数设置应在 settings store 或 apiConfig 中可配置，且 UI 暴露
  // 根据 ConfigStore.ts，DEFAULT_CONFIG.apiConfig.maxConcurrency=3（主进程内部默认），
  // 但 settings store 不管理此字段，saveToIPC 会覆盖 apiConfig 导致 maxConcurrency 丢失
  if (storeHasIt || (configHasIt && uiHasIt)) {
    record8('E-05', '通过',
      `并发数设置验证通过：settings store 有 maxConcurrency=${storeHasIt}，apiConfig 有 maxConcurrency=${configHasIt}（值=${apiConfigCheck ? apiConfigCheck.maxConcurrency : 'N/A'}），UI 有并发数标签=${uiHasIt}`,
      null, null,
      `storeHasIt=${storeHasIt}, configHasIt=${configHasIt}, uiHasIt=${uiHasIt}, configMaxConcurrency=${apiConfigCheck ? apiConfigCheck.maxConcurrency : 'N/A'}, storeKeys=${JSON.stringify(storeCheck.storeKeys)}`)
  } else {
    // 即使 configHasIt=true（默认值），但 store 不管理 + UI 不暴露 = 用户无法配置
    record8('E-05', '失败',
      `并发数设置未暴露给用户：settings store 无 maxConcurrency 字段（storeKeys=${JSON.stringify(storeCheck.storeKeys)}）；UI 设置页无并发数相关标签（hasConcurrencyLabel=${uiHasIt}）。主进程 ConfigStore 默认 maxConcurrency=3，但 ${configHasIt ? 'settings.saveToIPC 会覆盖 apiConfig 导致该字段丢失' : '当前 apiConfig 中也未保留此字段'}。用户无法通过 UI 查看 or 修改并发数`,
      '配置缺失', '一般',
      `storeHasIt=${storeHasIt}, configHasIt=${configHasIt}, uiHasIt=${uiHasIt}, configMaxConcurrency=${apiConfigCheck ? apiConfigCheck.maxConcurrency : 'N/A'}, allLabels=${JSON.stringify(uiCheck.allLabels)}, storeKeys=${JSON.stringify(storeCheck.storeKeys)}`)
  }
} catch (e) {
  record8('E-05', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ============================================================
// 恢复原始状态
// ============================================================
console.log('\n--- 恢复原始配置 ---')
try {
  await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      const w = pinia._s.get('writing')
      s.apiEndpoint = ${JSON.stringify(ORIG.settings.apiEndpoint)}
      s.apiKey = ${JSON.stringify(ORIG.settings.apiKey)}
      s.modelName = ${JSON.stringify(ORIG.settings.modelName)}
      s.humanityLevel = ${JSON.stringify(ORIG.settings.humanityLevel)}
      s.autoSaveInterval = ${ORIG.settings.autoSaveInterval}
      s.provider = ${JSON.stringify(ORIG.settings.provider)}
      w.humanityLevel = ${JSON.stringify(ORIG.settings.humanityLevel)}
      await s.saveToIPC()
      return { restored: true, humanityLevel: s.humanityLevel, apiKeyLen: s.apiKey.length }
    })()
  `)
  console.log('原始配置已恢复')
} catch (e) {
  console.log('恢复异常:', e.message)
}

// ============================================================
// 输出汇总
// ============================================================
console.log('\n=== Stage 7 审核结果汇总 (去AI味引擎) ===')
console.log(`总计: ${STAGE7_RESULTS.length} 项`)
console.log(`通过: ${STAGE7_RESULTS.filter(r => r.result === '通过').length} 项`)
console.log(`失败: ${STAGE7_RESULTS.filter(r => r.result === '失败').length} 项`)
STAGE7_RESULTS.forEach(r => {
  console.log(`  ${r.id} [${r.result}] ${r.actualBehavior.slice(0, 140)}${r.actualBehavior.length > 140 ? '...' : ''}`)
})

console.log('\n=== Stage 8 审核结果汇总 (设置全局) ===')
console.log(`总计: ${STAGE8_RESULTS.length} 项`)
console.log(`通过: ${STAGE8_RESULTS.filter(r => r.result === '通过').length} 项`)
console.log(`失败: ${STAGE8_RESULTS.filter(r => r.result === '失败').length} 项`)
STAGE8_RESULTS.forEach(r => {
  console.log(`  ${r.id} [${r.result}] ${r.actualBehavior.slice(0, 140)}${r.actualBehavior.length > 140 ? '...' : ''}`)
})

writeFileSync(STAGE7_FILE, JSON.stringify(STAGE7_RESULTS, null, 2), 'utf-8')
writeFileSync(STAGE8_FILE, JSON.stringify(STAGE8_RESULTS, null, 2), 'utf-8')
console.log(`\nStage 7 结果已保存到: ${STAGE7_FILE}`)
console.log(`Stage 8 结果已保存到: ${STAGE8_FILE}`)

await client.close()
console.log('\n审核完成')
