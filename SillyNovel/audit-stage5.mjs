// SillyNovel 风格实验室 GUI 审核 - Stage 5 (S-01 ~ S-08)
// 通过 CDP (端口 9222) 操作运行中的 Electron 应用
import { writeFileSync, readFileSync, unlinkSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CDP_BASE = 'http://localhost:9222'
const AUDIT_RESULTS = []
const OUTPUT_FILE = 'C:\\Users\\heor\\Documents\\AI\\SillyNovel\\audit-results-stage5.json'

function record(id, result, actualBehavior, defectType = null, severity = null, evidence = null) {
  AUDIT_RESULTS.push({ id, result, actualBehavior, defectType, severity, evidence })
  console.log(`[${result}] ${id}: ${actualBehavior}${defectType ? ` [${defectType}/${severity}]` : ''}`)
  if (evidence) console.log(`         证据: ${evidence.slice(0, 280)}`)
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

console.log('=== Stage 5: 风格实验室 GUI 审核 (S-01 ~ S-08) ===\n')

const client = await CDPClient.create()
await client.send('Runtime.enable')
await client.send('Page.enable')

// 跟踪测试期间创建的、需要在结尾清理的 styleId
const createdTestIds = []
const tempFiles = []

// 路由确认 + 导航到 #/style-lab
// 注：任务描述说导航到 #/style，但 vue-router 实际路由路径是 /style-lab（见 src/router/index.ts）
// 设置 #/style 不匹配任何路由，会导致 StyleLabView 不渲染
const initialRoute = await client.evaluate(`window.location.hash`)
console.log(`当前路由: ${initialRoute}`)
await client.evaluate(`window.location.hash = '#/style-lab'`)
await sleep(1200)
const afterNav = await client.evaluate(`window.location.hash`)
console.log(`导航后路由: ${afterNav}`)

// 检查 style store + StyleLabView 渲染状态
const initialState = await client.evaluate(`
  (function() {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const s = pinia._s.get('style')
    if (!s) return { error: '无 style store' }
    return {
      styleCardsCount: s.styleCards.length,
      currentStyleId: s.currentStyleId,
      searchQuery: s.searchQuery,
      hasLoadStyleCards: typeof s.loadStyleCards === 'function',
      hasSaveStyleCard: typeof s.saveStyleCard === 'function',
      hasDeleteStyleCard: typeof s.deleteStyleCard === 'function',
      hasCreateEmptyStyleCard: typeof s.createEmptyStyleCard === 'function',
      hasAnalyzeStyle: typeof s.analyzeStyle === 'function',
      sampleIds: s.styleCards.slice(0, 5).map(c => ({ id: c.id, name: c.name })),
      // StyleLabView 渲染状态
      mainBodyExists: !!document.querySelector('.main-body'),
      panelLeftExists: !!document.querySelector('.panel-left'),
      styleListWrapperExists: !!document.querySelector('.style-list-wrapper'),
      styleCardUiCount: document.querySelectorAll('.style-card').length,
      fingerprintSectionExists: !!document.querySelector('.fingerprint-section'),
      controlsWrapperExists: !!document.querySelector('.controls-wrapper'),
    }
  })()
`).catch(e => ({ error: e.message }))
console.log('初始状态:', JSON.stringify(initialState, null, 2))

if (initialState.error) {
  console.error('无法获取 style store:', initialState.error)
  process.exit(1)
}

// 如果 styleCards 为空，调用 loadStyleCards 加载
if (initialState.styleCardsCount === 0) {
  console.log('styleCards 为空，调用 loadStyleCards 加载...')
  await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      await s.loadStyleCards()
    })()
  `)
  await sleep(800)
}

// 检测已知的 UI 渲染缺陷：StyleListWrapper 因缺少 NMessageProvider 而不渲染
const uiBrokenReason = initialState.styleListWrapperExists ? null
  : 'StyleListWrapper 组件未渲染（.style-list-wrapper 不存在于 DOM）。根因：StyleListWrapper.vue 调用 naive-ui 的 useMessage()，但 NaiveProvider.vue 仅包含 NConfigProvider，未包裹 NMessageProvider，导致 setup 抛出 "[naive/use-message]: No outer <n-message-provider /> founded." 错误，Vue 捕获后跳过该组件渲染。因此 .style-list-wrapper / .style-card / .search-input / .btn-new-style / .btn-import-style 全部缺失。'
console.log('\nUI 渲染状态:', initialState.styleListWrapperExists ? '正常' : '缺陷')
if (uiBrokenReason) console.log('UI 缺陷原因:', uiBrokenReason.slice(0, 200) + '...')

// 记录原始 currentStyleId（用于 S-04 后恢复）
const originalCurrentStyleId = initialState.currentStyleId || await client.evaluate(`
  (function() {
    const s = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('style')
    return s.currentStyleId
  })()
`)
console.log(`原始 currentStyleId: ${originalCurrentStyleId}`)

// ========== S-01 风格卡列表 ==========
console.log('\n--- S-01 风格卡列表 ---')
try {
  const r = await client.evaluate(`
    (function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      const wrapper = document.querySelector('.style-list-wrapper')
      const list = document.querySelector('.style-list-wrapper .style-list')
      const cards = document.querySelectorAll('.style-list-wrapper .style-card')
      const cardNames = Array.from(cards).map(el => {
        const nameEl = el.querySelector('.style-card-name')
        return nameEl ? nameEl.textContent.trim() : ''
      })
      const activeCards = document.querySelectorAll('.style-list-wrapper .style-card.active')
      const searchInput = document.querySelector('.style-list-wrapper .search-input')
      const newBtn = document.querySelector('.style-list-wrapper .btn-new-style')
      const importBtn = document.querySelector('.style-list-wrapper .btn-import-style')
      return {
        styleCardsCount: s.styleCards.length,
        sampleCards: s.styleCards.slice(0, 5).map(c => ({
          id: c.id, name: c.name,
          hasDescription: !!c.description,
          hasSampleText: !!c.sampleText,
          hasParameters: !!c.parameters,
        })),
        wrapperExists: !!wrapper,
        listExists: !!list,
        uiCardCount: cards.length,
        cardNames,
        activeCardCount: activeCards.length,
        searchInputExists: !!searchInput,
        newBtnExists: !!newBtn,
        importBtnExists: !!importBtn,
        currentStyleId: s.currentStyleId,
        // 检查 StyleLabView 其他部分是否渲染（验证路由正确性）
        mainBodyExists: !!document.querySelector('.main-body'),
        panelLeftExists: !!document.querySelector('.panel-left'),
        fingerprintSectionExists: !!document.querySelector('.fingerprint-section'),
        controlsWrapperExists: !!document.querySelector('.controls-wrapper'),
      }
    })()
  `)
  // store 层：styleCards 非空
  const storeOk = r.styleCardsCount > 0
  // UI 层：style-list-wrapper 渲染 + 风格卡列表显示
  const uiOk = r.wrapperExists && r.uiCardCount > 0 && r.searchInputExists && r.newBtnExists
  if (storeOk && uiOk) {
    record('S-01', '通过',
      `导航到 #/style-lab 后 style.styleCards 非空（${r.styleCardsCount} 张）；UI 风格卡列表渲染 ${r.uiCardCount} 个 .style-card（含 .style-card-name/.style-card-excerpt）；搜索框 .search-input + 新建按钮 .btn-new-style + 导入按钮 .btn-import-style 齐全；当前激活 ${r.activeCardCount} 张`,
      null, null,
      `sampleCards=${JSON.stringify(r.sampleCards)}, cardNames=${JSON.stringify(r.cardNames)}, currentStyleId=${r.currentStyleId}`)
  } else if (storeOk && !uiOk) {
    record('S-01', '失败',
      `store 层正常（style.styleCards 有 ${r.styleCardsCount} 张卡，含预置与用户卡），但 UI 层失败：.style-list-wrapper 不存在（wrapperExists=${r.wrapperExists}），UI 渲染 0 个 .style-card（uiCardCount=${r.uiCardCount}），搜索框/新建/导入按钮全部缺失。StyleLabView 已挂载（mainBodyExists=${r.mainBodyExists}, fingerprintSectionExists=${r.fingerprintSectionExists}, controlsWrapperExists=${r.controlsWrapperExists}），但 StyleListWrapper 子组件因 setup 抛错未渲染。根因：NaiveProvider.vue 缺少 NMessageProvider，StyleListWrapper 调用 useMessage() 抛 "[naive/use-message]: No outer <n-message-provider /> founded."`,
      'UI 渲染缺陷', '严重',
      `storeOk=${storeOk}, uiOk=${uiOk}, styleCardsCount=${r.styleCardsCount}, wrapperExists=${r.wrapperExists}, uiCardCount=${r.uiCardCount}, mainBodyExists=${r.mainBodyExists}, fingerprintSectionExists=${r.fingerprintSectionExists}`)
  } else {
    record('S-01', '失败',
      `store 和 UI 均失败：styleCardsCount=${r.styleCardsCount}, wrapperExists=${r.wrapperExists}, uiCardCount=${r.uiCardCount}`,
      '功能不可用', '严重', JSON.stringify(r))
  }
} catch (e) {
  record('S-01', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== S-02 新建风格卡 ==========
console.log('\n--- S-02 新建风格卡 ---')
let s02CreatedId = null
try {
  const r = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      const beforeCount = s.styleCards.length
      const card = s.createEmptyStyleCard()
      card.name = '审核_S02_新建_' + Date.now()
      card.description = 'S-02 测试风格卡'
      const createReturned = !!card && typeof card.id === 'string' && card.id.startsWith('style-') && !!card.name && !!card.parameters
      await s.saveStyleCard(card)
      await new Promise(r => setTimeout(r, 500))
      const afterCount = s.styleCards.length
      const found = s.styleCards.some(c => c.id === card.id)
      const savedCard = s.styleCards.find(c => c.id === card.id)
      // 检查 UI 是否同步渲染
      const uiCards = document.querySelectorAll('.style-list-wrapper .style-card')
      const uiNames = Array.from(uiCards).map(el => el.querySelector('.style-card-name')?.textContent.trim() || '')
      const uiIncludes = uiNames.includes(card.name)
      const uiWrapperExists = !!document.querySelector('.style-list-wrapper')
      return {
        beforeCount, afterCount,
        createdId: card.id,
        createdName: card.name,
        createReturned,
        found,
        increased: afterCount === beforeCount + 1,
        savedCardFields: savedCard ? {
          id: savedCard.id, name: savedCard.name,
          hasParameters: !!savedCard.parameters,
          hasSampleText: savedCard.sampleText !== undefined,
          createdAt: savedCard.createdAt,
        } : null,
        uiWrapperExists,
        uiCardCount: uiCards.length,
        uiIncludes,
      }
    })()
  `)
  if (r.createdId) {
    s02CreatedId = r.createdId
    createdTestIds.push(r.createdId)
  }
  // 主要标准：styleCards 增加（store 层）
  if (r.createReturned && r.increased && r.found) {
    const uiNote = r.uiWrapperExists
      ? `UI 同步渲染 ${r.uiCardCount} 个 .style-card（含新建卡「${r.createdName}」）`
      : `UI 未同步（.style-list-wrapper 不存在，因 StyleListWrapper 未渲染——见 S-01 缺陷）`
    record('S-02', '通过',
      `createEmptyStyleCard 返回新卡（id=${r.createdId.slice(0, 24)}...，含 name/description/sampleText/parameters/createdAt/updatedAt）；saveStyleCard 后 styleCards 从 ${r.beforeCount} 增加到 ${r.afterCount}（+1）；${uiNote}`,
      null, null,
      `savedCardFields=${JSON.stringify(r.savedCardFields)}, uiWrapperExists=${r.uiWrapperExists}, uiIncludes=${r.uiIncludes}`)
  } else {
    record('S-02', '失败',
      `新建风格卡验证失败：createReturned=${r.createReturned}, increased=${r.increased}, found=${r.found}, before=${r.beforeCount}, after=${r.afterCount}`,
      '功能不可用', '严重', JSON.stringify(r))
  }
} catch (e) {
  record('S-02', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== S-03 预置模板 ==========
console.log('\n--- S-03 预置模板 ---')
try {
  const r = await client.evaluate(`
    (function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      const presetNames = ['古风雅韵', '现代都市', '科幻冷峻']
      const byId = s.styleCards.filter(c => typeof c.id === 'string' && c.id.startsWith('preset-style-'))
      const byName = s.styleCards.filter(c => presetNames.includes(c.name))
      const presetMap = new Map()
      for (const c of byId) presetMap.set(c.id, c)
      for (const c of byName) if (!presetMap.has(c.id)) presetMap.set(c.id, c)
      const presets = Array.from(presetMap.values())
      const uiCards = document.querySelectorAll('.style-list-wrapper .style-card')
      const uiNames = Array.from(uiCards).map(el => el.querySelector('.style-card-name')?.textContent.trim() || '')
      const uiWrapperExists = !!document.querySelector('.style-list-wrapper')
      const presetNamesInUi = presets.map(p => p.name).filter(n => uiNames.includes(n))
      return {
        totalCards: s.styleCards.length,
        presetCountById: byId.length,
        presetCountByName: byName.length,
        presetCount: presets.length,
        presets: presets.map(p => ({
          id: p.id, name: p.name,
          hasDescription: !!p.description,
          hasSampleText: !!p.sampleText,
          hasParameters: !!p.parameters,
        })),
        uiWrapperExists,
        uiPresetNames: presetNamesInUi,
        allPresetsInUi: presets.length > 0 && presets.every(p => uiNames.includes(p.name)),
      }
    })()
  `)
  // 主要标准：store 中预置模板 >= 3
  if (r.presetCount >= 3) {
    const uiNote = r.uiWrapperExists
      ? `UI 已渲染所有 ${r.presetCount} 张预置模板`
      : `UI 未渲染（.style-list-wrapper 不存在——见 S-01 缺陷）`
    record('S-03', '通过',
      `style.styleCards 含 ${r.presetCount} 张预置模板（通过 id 前缀 'preset-style-' 识别 ${r.presetCountById} 张 + 名称匹配 ${r.presetCountByName} 张）；预置模板：${r.presets.map(p => p.name).join('、')}；${uiNote}`,
      null, null,
      `presets=${JSON.stringify(r.presets)}, uiWrapperExists=${r.uiWrapperExists}, uiPresetNames=${JSON.stringify(r.uiPresetNames)}`)
  } else {
    record('S-03', '失败',
      `预置模板验证失败：presetCount=${r.presetCount}（要求 >= 3）, presetCountById=${r.presetCountById}, presetCountByName=${r.presetCountByName}`,
      '数据缺失', '严重', JSON.stringify(r))
  }
} catch (e) {
  record('S-03', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== S-04 风格激活 ==========
console.log('\n--- S-04 风格激活 ---')
try {
  const r = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      const originalId = s.currentStyleId
      const candidates = s.styleCards.filter(c => c.id !== originalId)
      if (candidates.length === 0) return { error: '无其他风格卡可切换' }
      const target = candidates[0]
      const targetId = target.id
      const targetName = target.name
      // 1. 调用 IPC apply（持久化 activeStyleId 到 ConfigStore）
      const applyResult = await window.silly.style.apply(targetId)
      // 2. 同步更新 store.currentStyleId（模拟用户点击风格卡；watch 会再次触发 apply，幂等）
      s.currentStyleId = targetId
      await new Promise(r => setTimeout(r, 800))
      // 3. 验证 store.currentStyleId 已更新
      const storeIdAfter = s.currentStyleId
      // 4. 验证 getActive 返回新 id
      const activeResult = await window.silly.style.getActive()
      const persistedId = activeResult.success ? activeResult.activeStyleId : null
      // 5. 验证 UI 激活状态（如果 StyleListWrapper 渲染了的话）
      const uiWrapperExists = !!document.querySelector('.style-list-wrapper')
      const activeCards = document.querySelectorAll('.style-list-wrapper .style-card.active')
      const activeNames = Array.from(activeCards).map(el => el.querySelector('.style-card-name')?.textContent.trim() || '')
      const uiActiveMatches = uiWrapperExists && activeNames.includes(targetName) && activeCards.length === 1
      // 6. 恢复原始 currentStyleId
      s.currentStyleId = originalId
      if (originalId) {
        await window.silly.style.apply(originalId)
      }
      await new Promise(r => setTimeout(r, 800))
      const restoredActive = await window.silly.style.getActive()
      const restoredId = restoredActive.success ? restoredActive.activeStyleId : null
      return {
        originalId, targetId, targetName,
        applyResult,
        storeIdAfter,
        persistedId,
        uiWrapperExists,
        activeNames,
        uiActiveMatches,
        restoredId,
        storeIdAfterMatches: storeIdAfter === targetId,
        persistedIdMatches: persistedId === targetId,
        restoredMatches: restoredId === originalId,
      }
    })()
  `)
  if (r.error) {
    record('S-04', '失败', r.error, '功能不可用', '严重', JSON.stringify(r))
  } else {
    // store + IPC 层验证
    const storeIpcOk = r.applyResult?.success && r.storeIdAfterMatches && r.persistedIdMatches && r.restoredMatches
    // UI 层验证（需要 StyleListWrapper 渲染）
    const uiOk = r.uiWrapperExists && r.uiActiveMatches
    if (storeIpcOk && uiOk) {
      record('S-04', '通过',
        `调用 window.silly.style.apply(${r.targetId.slice(0, 24)}...) + 设置 currentStyleId 后：store.currentStyleId 从 ${r.originalId?.slice(0, 24)}... 切换到 ${r.storeIdAfter.slice(0, 24)}...；getActive 返回 ${r.persistedId.slice(0, 24)}...；UI 激活态切换到「${r.targetName}」（.style-card.active 唯一）；恢复后 currentStyleId=${r.restoredId?.slice(0, 24)}...`,
        null, null,
        `applyResult=${JSON.stringify(r.applyResult)}, activeNames=${JSON.stringify(r.activeNames)}`)
    } else if (storeIpcOk && !uiOk) {
      record('S-04', '失败',
        `store + IPC 层正常：apply 返回 success=${r.applyResult?.success}，currentStyleId 从 ${r.originalId?.slice(0, 24)}... 切换到 ${r.storeIdAfter.slice(0, 24)}...，getActive 持久化返回 ${r.persistedId?.slice(0, 24)}...，恢复后=${r.restoredId?.slice(0, 24)}...。但 UI 激活态无法验证：.style-list-wrapper 不存在（uiWrapperExists=${r.uiWrapperExists}），.style-card.active 列表为空。根因：StyleListWrapper 未渲染——见 S-01 缺陷`,
        'UI 渲染缺陷', '严重',
        `storeIpcOk=${storeIpcOk}, uiOk=${uiOk}, uiWrapperExists=${r.uiWrapperExists}, activeNames=${JSON.stringify(r.activeNames)}`)
    } else {
      record('S-04', '失败',
        `风格激活验证失败：applyResult.success=${r.applyResult?.success}, storeIdAfterMatches=${r.storeIdAfterMatches}, persistedIdMatches=${r.persistedIdMatches}, restoredMatches=${r.restoredMatches}`,
        '功能不可用', '严重', JSON.stringify(r))
    }
  }
} catch (e) {
  record('S-04', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(800)

// ========== S-05 风格编辑 ==========
console.log('\n--- S-05 风格编辑 ---')
try {
  const targetId = s02CreatedId || createdTestIds[createdTestIds.length - 1]
  if (!targetId) {
    record('S-05', '失败', '无 S-02 测试卡可供编辑', '功能不可用', '严重', null)
  } else {
    const r = await client.evaluate(`
      (async function() {
        const app = document.querySelector('#app').__vue_app__
        const pinia = app.config.globalProperties.$pinia
        const s = pinia._s.get('style')
        const targetId = ${JSON.stringify(targetId)}
        const card = s.styleCards.find(c => c.id === targetId)
        if (!card) return { error: '未找到测试卡 ' + targetId }
        const beforeName = card.name
        const beforeDesc = card.description
        const beforeLen = card.parameters?.length
        const newName = '审核_S05_已编辑_' + Date.now()
        const newDesc = 'S-05 编辑后的描述，包含独特关键词'
        card.name = newName
        card.description = newDesc
        card.parameters.length = 888
        card.parameters.creativity = 0.42
        card.parameters.temperature = 0.55
        await s.saveStyleCard(card)
        await new Promise(r => setTimeout(r, 600))
        const localUpdated = s.styleCards.find(c => c.id === targetId)
        const localNameOk = localUpdated?.name === newName
        const localDescOk = localUpdated?.description === newDesc
        const localParamOk = localUpdated?.parameters?.length === 888 && localUpdated?.parameters?.creativity === 0.42
        await s.loadStyleCards()
        await new Promise(r => setTimeout(r, 600))
        const reloaded = s.styleCards.find(c => c.id === targetId)
        const dbNameOk = reloaded?.name === newName
        const dbDescOk = reloaded?.description === newDesc
        const dbParamOk = reloaded?.parameters?.length === 888 && reloaded?.parameters?.creativity === 0.42 && reloaded?.parameters?.temperature === 0.55
        const uiWrapperExists = !!document.querySelector('.style-list-wrapper')
        const uiCards = document.querySelectorAll('.style-list-wrapper .style-card')
        const uiNames = Array.from(uiCards).map(el => el.querySelector('.style-card-name')?.textContent.trim() || '')
        const uiNameOk = uiNames.includes(newName)
        return {
          targetId, beforeName, beforeDesc, beforeLen,
          newName, newDesc,
          localNameOk, localDescOk, localParamOk,
          dbNameOk, dbDescOk, dbParamOk,
          uiWrapperExists, uiNameOk,
          reloadedFields: reloaded ? {
            name: reloaded.name,
            description: reloaded.description,
            parameters: reloaded.parameters,
          } : null,
        }
      })()
    `)
    if (r.error) {
      record('S-05', '失败', r.error, '功能不可用', '严重', JSON.stringify(r))
    } else {
      // 主要标准：本地 + DB 持久化
      const persistOk = r.localNameOk && r.localDescOk && r.localParamOk && r.dbNameOk && r.dbDescOk && r.dbParamOk
      // UI 层（次要）
      const uiOk = r.uiWrapperExists && r.uiNameOk
      if (persistOk && uiOk) {
        record('S-05', '通过',
          `修改测试卡（id=${r.targetId.slice(0, 24)}...）的 name/description/parameters 后 saveStyleCard：本地 styleCards 已更新（name: ${r.beforeName}→${r.newName}）；重新 loadStyleCards 后 DB 持久化生效（name/description/parameters.length=888/creativity=0.42/temperature=0.55 全部匹配）；UI 列表已同步显示新名称`,
          null, null,
          `reloadedFields=${JSON.stringify(r.reloadedFields)}, uiNameOk=${r.uiNameOk}`)
      } else if (persistOk && !uiOk) {
        record('S-05', '失败',
          `保存持久化正常：本地 styleCards 已更新（name: ${r.beforeName}→${r.newName}），重新 loadStyleCards 后 DB 持久化生效（name/description/parameters 全部匹配）。但 UI 同步失败：.style-list-wrapper 不存在（uiWrapperExists=${r.uiWrapperExists}），无法显示新名称。根因：StyleListWrapper 未渲染——见 S-01 缺陷`,
          'UI 渲染缺陷', '严重',
          `persistOk=${persistOk}, uiOk=${uiOk}, uiWrapperExists=${r.uiWrapperExists}, uiNameOk=${r.uiNameOk}, reloadedFields=${JSON.stringify(r.reloadedFields)}`)
      } else {
        record('S-05', '失败',
          `风格编辑持久化验证失败：localNameOk=${r.localNameOk}, localDescOk=${r.localDescOk}, localParamOk=${r.localParamOk}, dbNameOk=${r.dbNameOk}, dbDescOk=${r.dbDescOk}, dbParamOk=${r.dbParamOk}`,
          '数据未持久化', '严重', JSON.stringify(r))
      }
    }
  }
} catch (e) {
  record('S-05', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== S-06 风格删除 ==========
console.log('\n--- S-06 风格删除 ---')
try {
  const r = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      const card = s.createEmptyStyleCard()
      card.name = '审核_S06_删除测试_' + Date.now()
      card.description = 'S-06 删除测试'
      await s.saveStyleCard(card)
      await new Promise(r => setTimeout(r, 500))
      const afterCreateCount = s.styleCards.length
      const createdId = card.id
      const createdName = card.name
      const trashBefore = await window.silly.trash.list('style')
      const trashBeforeIds = trashBefore.success ? trashBefore.items.map(i => i.id) : []
      const trashBeforeCount = trashBeforeIds.length
      await s.deleteStyleCard(createdId)
      await new Promise(r => setTimeout(r, 600))
      const afterDeleteCount = s.styleCards.length
      const stillInStyleCards = s.styleCards.some(c => c.id === createdId)
      const trashAfter = await window.silly.trash.list('style')
      const trashAfterItems = trashAfter.success ? trashAfter.items : []
      const trashAfterIds = trashAfterItems.map(i => i.id)
      const trashAfterCount = trashAfterIds.length
      const inTrash = trashAfterIds.includes(createdId)
      const trashItem = trashAfterItems.find(i => i.id === createdId)
      const uiWrapperExists = !!document.querySelector('.style-list-wrapper')
      const uiCards = document.querySelectorAll('.style-list-wrapper .style-card')
      const uiNames = Array.from(uiCards).map(el => el.querySelector('.style-card-name')?.textContent.trim() || '')
      const uiStillIncludes = uiNames.includes(createdName)
      return {
        createdId, createdName,
        afterCreateCount, afterDeleteCount,
        decreased: afterDeleteCount === afterCreateCount - 1,
        stillInStyleCards,
        trashBeforeCount, trashAfterCount,
        trashIncreased: trashAfterCount === trashBeforeCount + 1,
        inTrash,
        trashItem,
        uiWrapperExists,
        uiStillIncludes,
        trashBeforeSuccess: trashBefore.success,
        trashAfterSuccess: trashAfter.success,
      }
    })()
  `)
  // 主要标准：styleCards 减少 + trash 含已删除项
  if (r.decreased && !r.stillInStyleCards && r.inTrash) {
    const uiNote = r.uiWrapperExists
      ? `UI 同步移除（uiStillIncludes=${r.uiStillIncludes}）`
      : `UI 未渲染——见 S-01 缺陷`
    record('S-06', '通过',
      `deleteStyleCard 后 styleCards 从 ${r.afterCreateCount} 减少到 ${r.afterDeleteCount}（-1）；已删除卡 ${r.createdId.slice(0, 24)}... 不再在 styleCards 中；trash.list('style') 从 ${r.trashBeforeCount} 增加到 ${r.trashAfterCount}（含已删除卡 id，软删除成功）；${uiNote}`,
      null, null,
      `inTrash=${r.inTrash}, trashItem=${JSON.stringify(r.trashItem)}, uiWrapperExists=${r.uiWrapperExists}, uiStillIncludes=${r.uiStillIncludes}`)
  } else {
    record('S-06', '失败',
      `风格删除验证失败：decreased=${r.decreased}, stillInStyleCards=${r.stillInStyleCards}, inTrash=${r.inTrash}, trashBeforeSuccess=${r.trashBeforeSuccess}, trashAfterSuccess=${r.trashAfterSuccess}`,
      '功能不可用', '严重', JSON.stringify(r))
  }
} catch (e) {
  record('S-06', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== S-07 风格导入导出 ==========
console.log('\n--- S-07 风格导入导出 ---')
try {
  const sourceId = s02CreatedId || createdTestIds[createdTestIds.length - 1]
  if (!sourceId) {
    record('S-07', '失败', '无测试卡可作为导出源', '功能不可用', '严重', null)
  } else {
    const tempFilePath = join(tmpdir(), `silly-style-export-${Date.now()}.json`)
    tempFiles.push(tempFilePath)
    const r = await client.evaluate(`
      (async function() {
        const app = document.querySelector('#app').__vue_app__
        const pinia = app.config.globalProperties.$pinia
        const s = pinia._s.get('style')
        const sourceId = ${JSON.stringify(sourceId)}
        const tempFilePath = ${JSON.stringify(tempFilePath)}
        const sourceCard = s.styleCards.find(c => c.id === sourceId)
        if (!sourceCard) return { error: '未找到源卡 ' + sourceId }
        const exportResult = await window.silly.style.export(sourceId, tempFilePath)
        if (!exportResult.success) return { error: '导出失败: ' + (exportResult.error || '未知'), exportResult }
        const project = await window.silly.db.project.current()
        const projectId = project ? project.id : 'default-project'
        return {
          sourceId,
          sourceCardFields: {
            id: sourceCard.id, name: sourceCard.name,
            description: sourceCard.description,
            sampleText: sourceCard.sampleText,
            parameters: sourceCard.parameters,
          },
          tempFilePath,
          projectId,
          exportResult,
        }
      })()
    `)
    if (r.error) {
      record('S-07', '失败', r.error, '功能不可用', '严重', JSON.stringify(r))
    } else {
      // 在 Node 端读取导出文件、修改 id 后写回，再触发 import
      let exportedObj = null
      let nodeReadError = null
      try {
        const txt = readFileSync(tempFilePath, 'utf-8')
        exportedObj = JSON.parse(txt)
      } catch (e) {
        nodeReadError = e.message
      }
      if (nodeReadError || !exportedObj) {
        record('S-07', '失败', `Node 端读取导出文件失败: ${nodeReadError}`, '功能不可用', '严重', JSON.stringify(r))
      } else {
        const importedId = `style-imported-${Date.now()}`
        const importedName = '审核_S07_导入_' + Date.now()
        exportedObj.id = importedId
        exportedObj.name = importedName
        writeFileSync(tempFilePath, JSON.stringify(exportedObj, null, 2), 'utf-8')
        const r2 = await client.evaluate(`
          (async function() {
            const app = document.querySelector('#app').__vue_app__
            const pinia = app.config.globalProperties.$pinia
            const s = pinia._s.get('style')
            const tempFilePath = ${JSON.stringify(tempFilePath)}
            const projectId = ${JSON.stringify(r.projectId)}
            const importResult = await window.silly.style.import(tempFilePath, projectId)
            if (!importResult.success) return { error: '导入失败: ' + (importResult.error || '未知'), importResult }
            await s.loadStyleCards()
            await new Promise(r => setTimeout(r, 600))
            const importedId = ${JSON.stringify(importedId)}
            const importedCard = s.styleCards.find(c => c.id === importedId)
            const uiWrapperExists = !!document.querySelector('.style-list-wrapper')
            const uiCards = document.querySelectorAll('.style-list-wrapper .style-card')
            const uiNames = Array.from(uiCards).map(el => el.querySelector('.style-card-name')?.textContent.trim() || '')
            const uiIncludes = uiNames.includes(${JSON.stringify(importedName)})
            return {
              importResult,
              importedId,
              importedCardFields: importedCard ? {
                id: importedCard.id, name: importedCard.name,
                description: importedCard.description,
                sampleText: importedCard.sampleText,
                parameters: importedCard.parameters,
                projectId: importedCard.projectId,
              } : null,
              styleCardsCount: s.styleCards.length,
              uiWrapperExists, uiIncludes,
            }
          })()
        `)
        if (r2.error) {
          record('S-07', '失败', r2.error, '功能不可用', '严重', JSON.stringify(r2))
        } else if (r2.importResult?.success && r2.importedCardFields) {
          createdTestIds.push(importedId)
          const src = r.sourceCardFields
          const imp = r2.importedCardFields
          const descMatch = src.description === imp.description
          const sampleMatch = src.sampleText === imp.sampleText
          const paramMatch = JSON.stringify(src.parameters) === JSON.stringify(imp.parameters)
          // 主要标准：IPC 数据完整性
          if (descMatch && sampleMatch && paramMatch) {
            const uiNote = r2.uiWrapperExists
              ? `UI 同步渲染`
              : `UI 未渲染——见 S-01 缺陷`
            record('S-07', '通过',
              `export(${src.id.slice(0, 24)}...) 写入 JSON 文件；修改 id 后 import(filePath, projectId) 返回 success=true；loadStyleCards 后新卡已加入 styleCards（id=${importedId.slice(0, 24)}...）；数据完整性：description/sampleText/parameters 与源卡完全一致；${uiNote}`,
              null, null,
              `sourceFields=${JSON.stringify(src)}, importedFields=${JSON.stringify(imp)}, uiWrapperExists=${r2.uiWrapperExists}, uiIncludes=${r2.uiIncludes}`)
          } else {
            record('S-07', '失败',
              `导入数据不完整：descMatch=${descMatch}, sampleMatch=${sampleMatch}, paramMatch=${paramMatch}`,
              '数据不一致', '严重', JSON.stringify({ source: src, imported: imp }))
          }
        } else {
          record('S-07', '失败',
            `导入后未找到新卡：importResult.success=${r2.importResult?.success}, importedCardFields=${!!r2.importedCardFields}`,
            '功能不可用', '严重', JSON.stringify(r2))
        }
      }
    }
  }
} catch (e) {
  record('S-07', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== S-08 风格搜索 ==========
console.log('\n--- S-08 风格搜索 ---')
try {
  const r = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      if (s.styleCards.length === 0) return { error: 'styleCards 为空' }
      const target = s.styleCards[0]
      const keyword = target.name
      const targetId = target.id
      const targetName = target.name
      const beforeStoreCount = s.styleCards.length
      const beforeUiCards = document.querySelectorAll('.style-list-wrapper .style-card')
      const beforeUiCount = beforeUiCards.length
      const beforeUiWrapperExists = !!document.querySelector('.style-list-wrapper')
      // 设置 searchQuery
      s.searchQuery = keyword
      await new Promise(r => setTimeout(r, 700))
      const afterStoreCount = s.styleCards.length
      const afterUiCards = document.querySelectorAll('.style-list-wrapper .style-card')
      const afterUiCount = afterUiCards.length
      const afterUiNames = Array.from(afterUiCards).map(el => el.querySelector('.style-card-name')?.textContent.trim() || '')
      const uiIncludesTarget = afterUiNames.includes(targetName)
      const searchInput = document.querySelector('.style-list-wrapper .search-input')
      const searchInputValue = searchInput ? searchInput.value : null
      // 清空 searchQuery
      s.searchQuery = ''
      await new Promise(r => setTimeout(r, 700))
      const restoredUiCount = document.querySelectorAll('.style-list-wrapper .style-card').length
      const restoredStoreCount = s.styleCards.length
      return {
        keyword, targetId, targetName,
        beforeStoreCount, beforeUiCount, beforeUiWrapperExists,
        afterStoreCount, afterUiCount,
        storeUnchanged: afterStoreCount === beforeStoreCount,
        uiFiltered: beforeUiWrapperExists && afterUiCount < beforeUiCount,
        uiIncludesTarget,
        afterUiNames,
        searchInputValue,
        searchInputMatched: searchInputValue === keyword,
        restoredUiCount, restoredStoreCount,
        restoredOk: !beforeUiWrapperExists || (restoredUiCount === beforeUiCount && restoredStoreCount === beforeStoreCount),
      }
    })()
  `)
  if (r.error) {
    record('S-08', '失败', r.error, '功能不可用', '严重', JSON.stringify(r))
  } else {
    // store 层：styleCards 数量不变（store 不过滤，过滤在组件 computedStyles 中）
    const storeOk = r.storeUnchanged
    // UI 层：列表被过滤 + 包含目标 + 搜索框同步 + 清空后恢复
    const uiOk = r.beforeUiWrapperExists && r.uiFiltered && r.uiIncludesTarget && r.searchInputMatched && r.restoredOk
    if (storeOk && uiOk) {
      record('S-08', '通过',
        `设置 style.searchQuery="${r.keyword}" 后：store.styleCards 数量不变（${r.beforeStoreCount}→${r.afterStoreCount}）；UI .style-card 列表从 ${r.beforeUiCount} 过滤到 ${r.afterUiCount}（仅包含匹配卡「${r.targetName}」）；搜索框 v-model 同步显示关键词；清空后恢复到 ${r.restoredUiCount} 个`,
        null, null,
        `afterUiNames=${JSON.stringify(r.afterUiNames)}, searchInputValue=${r.searchInputValue}`)
    } else if (storeOk && !r.beforeUiWrapperExists) {
      record('S-08', '失败',
        `store 层正常：设置 searchQuery="${r.keyword}" 后 styleCards 数量不变（${r.beforeStoreCount}→${r.afterStoreCount}），符合预期（store 不过滤，过滤在 StyleListWrapper.computedStyles 中）。但 UI 过滤无法验证：.style-list-wrapper 不存在（beforeUiWrapperExists=${r.beforeUiWrapperExists}），UI .style-card 列表为空，搜索框不存在。根因：StyleListWrapper 未渲染——见 S-01 缺陷。注：store.searchQuery 字段已正确设置，computedStyles 过滤逻辑存在于构建产物中，但因组件未挂载而无法触发`,
        'UI 渲染缺陷', '严重',
        `storeOk=${storeOk}, beforeUiWrapperExists=${r.beforeUiWrapperExists}, uiFiltered=${r.uiFiltered}, uiIncludesTarget=${r.uiIncludesTarget}, searchInputMatched=${r.searchInputMatched}`)
    } else {
      record('S-08', '失败',
        `风格搜索验证失败：storeUnchanged=${r.storeUnchanged}, beforeUiWrapperExists=${r.beforeUiWrapperExists}, uiFiltered=${r.uiFiltered}, uiIncludesTarget=${r.uiIncludesTarget}, searchInputMatched=${r.searchInputMatched}, restoredOk=${r.restoredOk}`,
        '交互未绑定', '一般', JSON.stringify(r))
    }
  }
} catch (e) {
  record('S-08', '失败', `测试异常: ${e.message}`, '功能不可用', '严重', e.stack)
}
await sleep(500)

// ========== 清理测试风格卡 ==========
console.log('\n--- 清理测试风格卡 ---')
try {
  const cleanup = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const s = pinia._s.get('style')
      const ids = ${JSON.stringify(createdTestIds)}
      const results = []
      for (const id of ids) {
        try {
          const exists = s.styleCards.some(c => c.id === id)
          if (exists) {
            await s.deleteStyleCard(id)
            results.push({ id, deleted: true })
          } else {
            results.push({ id, alreadyGone: true })
          }
        } catch(e) {
          results.push({ id, error: e.message })
        }
      }
      await new Promise(r => setTimeout(r, 500))
      return { results, finalCount: s.styleCards.length }
    })()
  `)
  console.log('清理结果:', JSON.stringify(cleanup, null, 2))
} catch (e) {
  console.log('清理异常:', e.message)
}

// 清理临时文件
for (const f of tempFiles) {
  try { if (existsSync(f)) unlinkSync(f) } catch {}
}

// ========== 输出汇总 ==========
console.log('\n=== Stage 5 审核结果汇总 ===')
console.log(`总计: ${AUDIT_RESULTS.length} 项`)
console.log(`通过: ${AUDIT_RESULTS.filter(r => r.result === '通过').length} 项`)
console.log(`失败: ${AUDIT_RESULTS.filter(r => r.result === '失败').length} 项`)
console.log('\n按项目:')
AUDIT_RESULTS.forEach(r => {
  console.log(`  ${r.id} [${r.result}] ${r.actualBehavior.slice(0, 130)}${r.actualBehavior.length > 130 ? '...' : ''}`)
})

writeFileSync(OUTPUT_FILE, JSON.stringify(AUDIT_RESULTS, null, 2), 'utf-8')
console.log(`\n结果已保存到: ${OUTPUT_FILE}`)

await client.close()
console.log('\n审核完成')
