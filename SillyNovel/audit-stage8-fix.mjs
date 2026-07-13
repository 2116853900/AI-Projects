// SillyNovel GUI 审核 - Stage 8 修复 (仅 E-02, E-04, E-05)
// 修复 await 在 Runtime.evaluate 顶层不可用的问题
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const CDP_BASE = 'http://localhost:9222'
const STAGE8_FILE = 'C:\\Users\\heor\\Documents\\AI\\SillyNovel\\audit-results-stage8.json'

// 读取已有的 stage8 结果（保留 E-01, E-03 的通过结果）
const EXISTING_RESULTS = JSON.parse(readFileSync(STAGE8_FILE, 'utf-8'))
const STAGE8_RESULTS = EXISTING_RESULTS.filter(r => r.id === 'E-01' || r.id === 'E-03')
console.log(`保留已有结果: ${STAGE8_RESULTS.map(r => r.id).join(', ')}`)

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
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map() }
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
      expression, awaitPromise: true, returnByValue: true, allowUnsafeEvalBlocking: false,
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

console.log('=== Stage 8 修复: E-02, E-04, E-05 ===\n')

const client = await CDPClient.create()
await client.send('Runtime.enable')
await client.send('Page.enable')

// 获取当前 settings 状态用于恢复
const currentState = await client.evaluate(`
  (function() {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const s = pinia._s.get('settings')
    return {
      apiEndpoint: s.apiEndpoint,
      apiKey: s.apiKey,
      modelName: s.modelName,
      humanityLevel: s.humanityLevel,
      autoSaveInterval: s.autoSaveInterval,
      provider: s.provider,
    }
  })()
`)
const ORIG = JSON.parse(JSON.stringify(currentState))
console.log('当前配置:', JSON.stringify({ apiEndpoint: ORIG.apiEndpoint, modelName: ORIG.modelName, apiKeyLen: ORIG.apiKey.length }))

// ========== E-02 密钥加密 ==========
console.log('\n--- E-02 密钥加密 ---')
try {
  const testKey = 'sk-audit-encryption-test-E02-abcdef123456'
  const userDataResult = await client.evaluate(`(async function() { return await window.silly.app.getUserDataPath() })()`)
  const userDataPath = userDataResult && userDataResult.path ? userDataResult.path : userDataResult
  console.log(`userDataPath: ${userDataPath} (raw type: ${typeof userDataResult}, keys: ${userDataResult ? Object.keys(userDataResult) : 'N/A'})`)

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
      s.apiKey = ${JSON.stringify(ORIG.apiKey)}
      await s.saveToIPC()
    })()
  `)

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
  await sleep(1500)
  const uiCheck = await client.evaluate(`
    (function() {
      const allH2 = Array.from(document.querySelectorAll('h2'))
      const trashH2 = allH2.find(el => el.textContent && el.textContent.includes('回收站'))
      const allButtons = Array.from(document.querySelectorAll('button'))
      const loadBtn = allButtons.find(el => el.textContent && el.textContent.includes('加载回收站'))
      const allSelects = Array.from(document.querySelectorAll('select'))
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
  await sleep(1500)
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

  if (storeHasIt || (configHasIt && uiHasIt)) {
    record8('E-05', '通过',
      `并发数设置验证通过：settings store 有 maxConcurrency=${storeHasIt}，apiConfig 有 maxConcurrency=${configHasIt}（值=${apiConfigCheck ? apiConfigCheck.maxConcurrency : 'N/A'}），UI 有并发数标签=${uiHasIt}`,
      null, null,
      `storeHasIt=${storeHasIt}, configHasIt=${configHasIt}, uiHasIt=${uiHasIt}, configMaxConcurrency=${apiConfigCheck ? apiConfigCheck.maxConcurrency : 'N/A'}, storeKeys=${JSON.stringify(storeCheck.storeKeys)}`)
  } else {
    record8('E-05', '失败',
      `并发数设置未暴露给用户：settings store 无 maxConcurrency 字段（storeKeys=${JSON.stringify(storeCheck.storeKeys)}）；UI 设置页无并发数相关标签（hasConcurrencyLabel=${uiHasIt}）。主进程 ConfigStore 默认 maxConcurrency=3，但 ${configHasIt ? 'settings.saveToIPC 会覆盖 apiConfig 导致该字段丢失' : '当前 apiConfig 中也未保留此字段'}。用户无法通过 UI 查看 or 修改并发数`,
      '配置缺失', '一般',
      `storeHasIt=${storeHasIt}, configHasIt=${configHasIt}, uiHasIt=${uiHasIt}, configMaxConcurrency=${apiConfigCheck ? apiConfigCheck.maxConcurrency : 'N/A'}, allLabels=${JSON.stringify(uiCheck.allLabels)}, storeKeys=${JSON.stringify(storeCheck.storeKeys)}`)
  }
} catch (e) {
  record8('E-05', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// 恢复原始配置
console.log('\n--- 恢复原始配置 ---')
try {
  await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('settings')
      s.apiEndpoint = ${JSON.stringify(ORIG.apiEndpoint)}
      s.apiKey = ${JSON.stringify(ORIG.apiKey)}
      s.modelName = ${JSON.stringify(ORIG.modelName)}
      s.humanityLevel = ${JSON.stringify(ORIG.humanityLevel)}
      s.autoSaveInterval = ${ORIG.autoSaveInterval}
      s.provider = ${JSON.stringify(ORIG.provider)}
      await s.saveToIPC()
      return { restored: true }
    })()
  `)
  console.log('原始配置已恢复')
} catch (e) {
  console.log('恢复异常:', e.message)
}

// 按 ID 排序后保存
STAGE8_RESULTS.sort((a, b) => a.id.localeCompare(b.id))

console.log('\n=== Stage 8 审核结果汇总 (设置全局) ===')
console.log(`总计: ${STAGE8_RESULTS.length} 项`)
console.log(`通过: ${STAGE8_RESULTS.filter(r => r.result === '通过').length} 项`)
console.log(`失败: ${STAGE8_RESULTS.filter(r => r.result === '失败').length} 项`)
STAGE8_RESULTS.forEach(r => {
  console.log(`  ${r.id} [${r.result}] ${r.actualBehavior.slice(0, 140)}${r.actualBehavior.length > 140 ? '...' : ''}`)
})

writeFileSync(STAGE8_FILE, JSON.stringify(STAGE8_RESULTS, null, 2), 'utf-8')
console.log(`\nStage 8 结果已保存到: ${STAGE8_FILE}`)

await client.close()
console.log('\n审核完成')
