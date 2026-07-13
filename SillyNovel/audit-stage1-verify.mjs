// SillyNovel Stage 1 GUI 审核 - 通过 CDP 自动化验证
// 验证项: G-01..G-04 (基础架构), P-01..P-06 (项目管理)
import { writeFileSync, readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'

const CDP_BASE = 'http://localhost:9222'
const LOGS_DIR = 'C:\\Users\\heor\\AppData\\Roaming\\SillyNovel\\logs'
const RESULTS_FILE = 'C:\\Users\\heor\\Documents\\AI\\SillyNovel\\audit-results-stage1.json'
const AUDIT_RESULTS = []
const TEST_PROJECT_NAME = `审核测试_${Date.now().toString(36)}`
const TEST_CONTENT = 'GUI审核验证测试内容XYZ789'

function record(id, result, actualBehavior, defectType = null, severity = null, evidence = null) {
  AUDIT_RESULTS.push({ id, result, actualBehavior, defectType, severity, evidence })
  const defectInfo = defectType ? ` [${defectType}/${severity || 'null'}]` : ''
  console.log(`[${result}] ${id}${defectInfo}: ${actualBehavior}`)
  if (evidence) console.log(`  证据: ${String(evidence).slice(0, 300)}`)
}

// ========== CDP Client ==========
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
    this.consoleMessages = []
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
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map(a => a.value || a.description || '').join(' ')
        client.consoleMessages.push({ type: msg.params.type, text, time: new Date().toISOString() })
        if (msg.params.type === 'error') client.consoleErrors.push(text)
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const text = msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text
        client.consoleErrors.push(`未捕获异常: ${text}`)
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
  async evaluate(expression, timeout = 30000) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      allowUnsafeEvalBlocking: false,
      timeout,
    })
    if (result.exceptionDetails) {
      const desc = result.exceptionDetails.exception?.description || result.exceptionDetails.text
      throw new Error(`JS 错误: ${desc}`)
    }
    return result.result.value
  }
  async close() { this.ws.close() }
}

console.log('=== SillyNovel Stage 1 GUI 审核 ===\n')

const client = await CDPClient.create()
await client.send('Runtime.enable')
await client.send('Page.enable')
console.log('CDP 已连接\n')

// 等待 2s 收集控制台消息
await new Promise(r => setTimeout(r, 2000))

// ========== G-01: 应用启动 ==========
console.log('--- G-01: 应用启动 ---')
try {
  const uiInfo = await client.evaluate(`
    (function() {
      const app = document.querySelector('#app')
      const route = window.location.hash
      const title = document.title
      const bodyChildren = document.body.children.length
      const appChildren = app?.children?.length || 0
      const visibleText = document.body.innerText || ''
      const hasEditor = !!document.querySelector('[class*="editor"], .cm-editor, .ProseMirror, textarea, [contenteditable]')
      return {
        route, title, bodyChildren, appChildren, hasEditor,
        visibleTextLength: visibleText.length,
        visibleTextPreview: visibleText.slice(0, 300)
      }
    })()
  `)

  const startupErrors = client.consoleErrors.slice(0, 10)
  const noErrors = startupErrors.length === 0
  const uiComplete = uiInfo.appChildren > 0 && uiInfo.visibleTextLength > 10

  if (uiInfo.route === '#/writer' && uiInfo.title === 'SillyNovel' && uiComplete && noErrors) {
    record('G-01', '通过',
      `应用正常启动：路由 ${uiInfo.route}，标题 "${uiInfo.title}"，UI 已渲染（${uiInfo.appChildren} 个子元素，可见文本 ${uiInfo.visibleTextLength} 字符），控制台无报错`,
      null, null,
      `route=${uiInfo.route}, title=${uiInfo.title}, appChildren=${uiInfo.appChildren}, visibleTextPreview=${uiInfo.visibleTextPreview.slice(0, 100)}`)
  } else {
    const issues = []
    if (uiInfo.route !== '#/writer') issues.push(`路由异常: ${uiInfo.route}`)
    if (uiInfo.title !== 'SillyNovel') issues.push(`标题异常: ${uiInfo.title}`)
    if (!uiComplete) issues.push(`UI 未完整渲染: appChildren=${uiInfo.appChildren}`)
    if (!noErrors) issues.push(`控制台有 ${startupErrors.length} 个错误`)
    record('G-01', '失败',
      `应用启动异常: ${issues.join(', ')}`,
      startupErrors.length > 0 ? '行为与预期不符' : '功能不可用',
      startupErrors.length > 0 ? '一般' : '严重',
      startupErrors.length > 0 ? startupErrors.slice(0, 3).join(' | ') : `route=${uiInfo.route}, title=${uiInfo.title}`)
  }
} catch (e) {
  record('G-01', '失败', `CDP 评估失败: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== G-02: 窗口管理 ==========
console.log('\n--- G-02: 窗口管理 ---')
try {
  const windowCheck = await client.evaluate(`
    (async function() {
      // 检查窗口管理方法是否存在（不实际调用 minimize 以免影响后续操作）
      const methods = ['minimize', 'maximize', 'close']
      const result = {}
      for (const m of methods) {
        const fn = window.silly?.window?.[m]
        result[m] = {
          exists: typeof fn === 'function',
          source: typeof fn === 'function' ? fn.toString().slice(0, 120) : null
        }
      }
      // 用安全的 IPC 调用验证桥接响应
      let version = null
      let userDataPath = null
      try {
        version = await window.silly.app.getVersion()
      } catch (e) { version = 'ERROR: ' + e.message }
      try {
        userDataPath = await window.silly.app.getUserDataPath()
      } catch (e) { userDataPath = 'ERROR: ' + e.message }
      return { methods: result, version, userDataPath }
    })()
  `)

  const allExist = windowCheck.methods.minimize.exists && windowCheck.methods.maximize.exists && windowCheck.methods.close.exists
  const ipcWorks = windowCheck.version && !String(windowCheck.version).startsWith('ERROR')
  const pathWorks = windowCheck.userDataPath && !String(windowCheck.userDataPath).startsWith('ERROR')

  if (allExist && ipcWorks) {
    record('G-02', '通过',
      `窗口管理 IPC 方法均存在（minimize/maximize/close 为函数），IPC 桥响应正常（version="${windowCheck.version}", userDataPath="${windowCheck.userDataPath}"）`,
      null, null,
      `minimize=${windowCheck.methods.minimize.source}, maximize=${windowCheck.methods.maximize.source}, close=${windowCheck.methods.close.source}`)
  } else {
    record('G-02', '失败',
      `窗口管理检查异常: minimize=${windowCheck.methods.minimize.exists}, maximize=${windowCheck.methods.maximize.exists}, close=${windowCheck.methods.close.exists}, version=${windowCheck.version}`,
      '功能不可用', '一般',
      JSON.stringify(windowCheck))
  }
} catch (e) {
  record('G-02', '失败', `CDP 评估失败: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== G-03: 日志系统 ==========
console.log('\n--- G-03: 日志系统 ---')
try {
  const dirExists = existsSync(LOGS_DIR)
  let files = []
  let logContentSample = ''
  let hasStartupLog = false
  let formatValid = false
  let fileCount = 0

  if (dirExists) {
    files = readdirSync(LOGS_DIR).filter(f => f.endsWith('.log'))
    fileCount = files.length
    if (files.length > 0) {
      // 读最新的日志文件
      const sortedFiles = files.map(f => ({
        name: f,
        path: join(LOGS_DIR, f),
        mtime: statSync(join(LOGS_DIR, f)).mtime
      })).sort((a, b) => b.mtime - a.mtime)

      const latestLog = sortedFiles[0]
      const content = readFileSync(latestLog.path, 'utf-8')
      logContentSample = content.slice(0, 1000)

      const lines = content.split('\n').filter(l => l.trim())
      if (lines.length > 0) {
        // 日志格式: [HH:MM:SS.mmm][LEVEL][module] message
        formatValid = lines.some(l =>
          /\[\d{2}:\d{2}:\d{2}\.\d{3}\]\[(INFO|WARN|ERROR|DEBUG)\]/.test(l)
        )
        // 检查启动信息
        hasStartupLog = content.includes('ipc') ||
          content.includes('database') ||
          content.includes('migrat') ||
          content.includes('init') ||
          content.includes('start') ||
          content.includes('INFO')
      }
    }
  }

  if (dirExists && fileCount > 0 && formatValid) {
    record('G-03', '通过',
      `日志目录存在，${fileCount} 个日志文件，格式正确（[HH:MM:SS.mmm][LEVEL][module]），${hasStartupLog ? '包含启动/运行信息' : '未检测到启动关键字'}`,
      null, null,
      `目录: ${LOGS_DIR}, 文件: ${files.join(', ')}, 最新日志前300字: ${logContentSample.slice(0, 300)}`)
  } else {
    record('G-03', '失败',
      `日志系统异常: 目录存在=${dirExists}, 文件数=${fileCount}, 格式有效=${formatValid}`,
      dirExists ? '行为与预期不符' : '功能不可用',
      dirExists ? '一般' : '严重',
      `dir=${LOGS_DIR}, exists=${dirExists}, files=${fileCount}, formatValid=${formatValid}, sample=${logContentSample.slice(0, 200)}`)
  }
} catch (e) {
  record('G-03', '失败', `日志检查异常: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== G-04: 全局异常捕获 ==========
console.log('\n--- G-04: 全局异常捕获 ---')
try {
  const errorTest = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const settingsStore = pinia._s.get('settings')
      const writingStore = pinia._s.get('writing')

      // 保存原始 API Key
      const originalKey = settingsStore.apiKey

      // 拦截 console.error
      const origConsoleError = console.error
      const capturedErrors = []
      console.error = function(...args) {
        capturedErrors.push(args.map(a => {
          try { return typeof a === 'string' ? a : (a?.message || JSON.stringify(a)) } catch { return String(a) }
        }).join(' '))
        origConsoleError.apply(console, args)
      }

      // 设置无效 API Key
      settingsStore.apiKey = 'sk-invalid-key-g04-test-12345'
      await settingsStore.saveToIPC()

      let errorCaught = null
      let polishSucceeded = false

      try {
        // 调用 polishText（非流式），预期会因无效 Key 失败
        const result = await Promise.race([
          writingStore.polishText('G04验证测试文本', null),
          new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT_15S')), 15000))
        ])
        polishSucceeded = true
      } catch (e) {
        errorCaught = e?.message || String(e)
      }

      // 等待 NaiveUI message toast 出现
      await new Promise(r => setTimeout(r, 1000))

      // 恢复 console.error
      console.error = origConsoleError

      // 检查 NaiveUI 消息 toast
      const toastElements = document.querySelectorAll('.n-message, .n-message-content, [class*="n-message"]')
      const toastTexts = Array.from(toastElements).map(t => t.textContent?.trim()).filter(Boolean)

      // 检查中文错误
      const chineseConsoleErrors = capturedErrors.filter(e =>
        /[\\u4e00-\\u9fff]/.test(e) && /失败|错误|异常/.test(e)
      )
      const chineseToasts = toastTexts.filter(t => /[\\u4e00-\\u9fff]/.test(t))

      // 验证应用仍响应
      const appStillThere = !!document.querySelector('#app')
      const storeStillThere = !!pinia._s.get('writing')

      // 恢复原始 API Key
      settingsStore.apiKey = originalKey
      await settingsStore.saveToIPC()

      return {
        errorCaught: errorCaught ? String(errorCaught).slice(0, 300) : null,
        polishSucceeded,
        capturedErrors: capturedErrors.slice(0, 5),
        chineseConsoleErrors: chineseConsoleErrors.slice(0, 3),
        toastTexts: toastTexts.slice(0, 5),
        chineseToasts: chineseToasts.slice(0, 3),
        appStillThere,
        storeStillThere,
        keyRestored: settingsStore.apiKey === originalKey
      }
    })()
  `, 30000)

  const appSurvived = errorTest.appStillThere && errorTest.storeStillThere
  const hasChineseError = errorTest.chineseConsoleErrors.length > 0 || errorTest.chineseToasts.length > 0
  const keyRestored = errorTest.keyRestored
  const hadError = !!errorTest.errorCaught || !errorTest.polishSucceeded

  if (appSurvived && hadError && hasChineseError && keyRestored) {
    record('G-04', '通过',
      `无效 API Key 触发后应用未崩溃，检测到中文错误提示（控制台 ${errorTest.chineseConsoleErrors.length} 条/Toast ${errorTest.chineseToasts.length} 条），API Key 已恢复原始值`,
      null, null,
      `chineseConsoleErrors: ${JSON.stringify(errorTest.chineseConsoleErrors.slice(0, 2))}, chineseToasts: ${JSON.stringify(errorTest.chineseToasts.slice(0, 2))}, errorCaught: ${errorTest.errorCaught}`)
  } else if (appSurvived && errorTest.polishSucceeded) {
    record('G-04', '失败',
      `无效 API Key 下 polishText 未报错（可能未实际调用 API 或缓存命中），应用未崩溃但未验证到错误处理`,
      '行为与预期不符', '一般',
      `polishSucceeded=${errorTest.polishSucceeded}, errorCaught=${errorTest.errorCaught}, capturedErrors=${JSON.stringify(errorTest.capturedErrors.slice(0, 2))}`)
  } else {
    record('G-04', '失败',
      `异常捕获测试异常: appSurvived=${appSurvived}, hadError=${hadError}, hasChineseError=${hasChineseError}, keyRestored=${keyRestored}`,
      !appSurvived ? '功能不可用' : (!hasChineseError ? '行为与预期不符' : '行为与预期不符'),
      !appSurvived ? '严重' : '一般',
      JSON.stringify(errorTest).slice(0, 500))
  }
} catch (e) {
  record('G-04', '失败', `CDP 评估失败: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== 保存原始项目状态 ==========
console.log('\n--- 保存原始项目状态 ---')
const originalState = await client.evaluate(`
  (async function() {
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')
    const originalProjectId = writingStore.currentProjectId
    let originalProjectName = null
    try {
      const proj = await window.silly.db.project.get(originalProjectId)
      originalProjectName = proj?.name || null
    } catch {}
    return { originalProjectId, originalProjectName }
  })()
`)
console.log('原始项目:', originalState)

// ========== P-01: 新建项目 ==========
console.log('\n--- P-01: 新建项目 ---')
let testProjectId = null
try {
  const createResult = await client.evaluate(`
    (async function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const writingStore = pinia._s.get('writing')
      const projectId = await writingStore.createProject(${JSON.stringify(TEST_PROJECT_NAME)}, 100000)
      return {
        projectId,
        currentProjectId: writingStore.currentProjectId,
        switched: writingStore.currentProjectId === projectId,
        chaptersCount: writingStore.chapters.length
      }
    })()
  `)

  testProjectId = createResult.projectId

  if (createResult.projectId && createResult.switched) {
    record('P-01', '通过',
      `成功创建项目 "${TEST_PROJECT_NAME}"（ID: ${createResult.projectId}），已自动切换到新项目，章节数=${createResult.chaptersCount}`,
      null, null,
      `projectId=${createResult.projectId}, currentProjectId=${createResult.currentProjectId}, chapters=${createResult.chaptersCount}`)
  } else {
    record('P-01', '失败',
      `创建项目失败: projectId=${createResult.projectId}, switched=${createResult.switched}`,
      '功能不可用', '严重',
      JSON.stringify(createResult))
  }
} catch (e) {
  record('P-01', '失败', `创建项目异常: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== P-02: 切换项目 ==========
console.log('\n--- P-02: 切换项目 ---')
try {
  if (!testProjectId) {
    record('P-02', '失败', '依赖 P-01 的测试项目 ID，P-01 未成功创建', '功能不可用', '严重', 'testProjectId is null')
  } else {
    const switchResult = await client.evaluate(`
      (async function() {
        const app = document.querySelector('#app').__vue_app__
        const pinia = app.config.globalProperties.$pinia
        const writingStore = pinia._s.get('writing')
        const originalProjectId = ${JSON.stringify(originalState.originalProjectId)}
        const testProjectId = ${JSON.stringify(testProjectId)}

        // 切换回原项目
        const switch1 = await writingStore.loadProject(originalProjectId)
        const stateAfterSwitch1 = writingStore.currentProjectId

        // 切换到测试项目
        const switch2 = await writingStore.loadProject(testProjectId)
        const stateAfterSwitch2 = writingStore.currentProjectId

        return {
          switch1Success: switch1,
          switch2Success: switch2,
          stateAfterSwitch1,
          stateAfterSwitch2,
          correctSwitch1: stateAfterSwitch1 === originalProjectId,
          correctSwitch2: stateAfterSwitch2 === testProjectId
        }
      })()
    `)

    if (switchResult.correctSwitch1 && switchResult.correctSwitch2) {
      record('P-02', '通过',
        `项目切换成功：测试项目→原项目（ID=${switchResult.stateAfterSwitch1}）→测试项目（ID=${switchResult.stateAfterSwitch2}），currentProjectId 正确更新`,
        null, null,
        `stateAfterSwitch1=${switchResult.stateAfterSwitch1}(原), stateAfterSwitch2=${switchResult.stateAfterSwitch2}(测试)`)
    } else {
      record('P-02', '失败',
        `项目切换异常: switch1=${switchResult.switch1Success}, switch2=${switchResult.switch2Success}, state1=${switchResult.stateAfterSwitch1}, state2=${switchResult.stateAfterSwitch2}`,
        '行为与预期不符', '一般',
        JSON.stringify(switchResult))
    }
  }
} catch (e) {
  record('P-02', '失败', `切换项目异常: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== P-03: 项目名称显示 ==========
console.log('\n--- P-03: 项目名称显示 ---')
try {
  const displayCheck = await client.evaluate(`
    (async function() {
      const writingStore = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('writing')
      const projectId = writingStore.currentProjectId
      const project = await window.silly.db.project.get(projectId)
      const projectName = project?.name || ''

      const pageText = document.body.innerText || ''
      const nameInPage = pageText.includes(projectName)

      // 检查可能显示项目名称的元素
      const titlebar = document.querySelector('[class*="titlebar"], [class*="title-bar"], .app-titlebar')
      const statusBar = document.querySelector('[class*="status"], .app-status-bar')
      const rail = document.querySelector('[class*="rail"], nav, .app-rail')

      return {
        projectId,
        projectName,
        nameInPage,
        pageTextPreview: pageText.slice(0, 500),
        titlebarText: titlebar?.textContent?.trim()?.slice(0, 200) || null,
        statusBarText: statusBar?.textContent?.trim()?.slice(0, 200) || null,
        railText: rail?.textContent?.trim()?.slice(0, 200) || null
      }
    })()
  `)

  if (displayCheck.nameInPage) {
    record('P-03', '通过',
      `当前项目 "${displayCheck.projectName}" 名称在页面文本中显示`,
      null, null,
      `projectName="${displayCheck.projectName}", found in page text (body.innerText)`)
  } else {
    record('P-03', '失败',
      `项目名称 "${displayCheck.projectName}" 未在页面文本中找到`,
      '交互未绑定', '一般',
      `pageTextPreview=${displayCheck.pageTextPreview.slice(0, 200)}, titlebar=${displayCheck.titlebarText}, rail=${displayCheck.railText}`)
  }
} catch (e) {
  record('P-03', '失败', `项目名称检查异常: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== P-04: 字数统计 ==========
console.log('\n--- P-04: 字数统计 ---')
try {
  const wordCountCheck = await client.evaluate(`
    (function() {
      const app = document.querySelector('#app').__vue_app__
      const pinia = app.config.globalProperties.$pinia
      const writingStore = pinia._s.get('writing')

      const beforeCount = writingStore.wordCount
      const beforeContent = writingStore.editorContent

      // 设置测试内容
      writingStore.setEditorContent(${JSON.stringify(TEST_CONTENT)})

      const afterCount = writingStore.wordCount
      const afterContent = writingStore.editorContent

      // 计算预期字数: 移除 [#*\\-\\n\\r\\s] 后的字符数
      const expected = ${JSON.stringify(TEST_CONTENT)}.replace(/[#*\\-\\n\\r\\s]/g, '').length

      // 检查页面是否显示字数
      const pageText = document.body.innerText || ''
      const countInPage = pageText.includes(String(afterCount))

      return {
        beforeCount,
        afterCount,
        expected,
        contentUpdated: afterContent === ${JSON.stringify(TEST_CONTENT)},
        countCorrect: afterCount === expected,
        countInPage
      }
    })()
  `)

  if (wordCountCheck.contentUpdated && wordCountCheck.countCorrect) {
    record('P-04', '通过',
      `setEditorContent 后字数正确更新: ${wordCountCheck.beforeCount} → ${wordCountCheck.afterCount}（预期 ${wordCountCheck.expected}），${wordCountCheck.countInPage ? '页面已显示字数' : '页面字数显示未检测到（可能 UI 无字数显示组件）'}`,
      null, null,
      `before=${wordCountCheck.beforeCount}, after=${wordCountCheck.afterCount}, expected=${wordCountCheck.expected}, countInPage=${wordCountCheck.countInPage}`)
  } else {
    record('P-04', '失败',
      `字数统计异常: contentUpdated=${wordCountCheck.contentUpdated}, countCorrect=${wordCountCheck.countCorrect}, afterCount=${wordCountCheck.afterCount}, expected=${wordCountCheck.expected}`,
      '行为与预期不符', '一般',
      JSON.stringify(wordCountCheck))
  }
} catch (e) {
  record('P-04', '失败', `字数统计检查异常: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== P-05: 项目删除 ==========
console.log('\n--- P-05: 项目删除 ---')
try {
  if (!testProjectId) {
    record('P-05', '失败', '依赖 P-01 的测试项目 ID，P-01 未成功创建', '功能不可用', '严重', 'testProjectId is null')
  } else {
    const deleteResult = await client.evaluate(`
      (async function() {
        const app = document.querySelector('#app').__vue_app__
        const pinia = app.config.globalProperties.$pinia
        const writingStore = pinia._s.get('writing')

        const testProjectId = ${JSON.stringify(testProjectId)}
        const originalProjectId = ${JSON.stringify(originalState.originalProjectId)}

        // 先切换回原项目（避免停留在已删除的项目上）
        await writingStore.loadProject(originalProjectId)

        // 通过 IPC 软删除测试项目
        const deleteResult = await window.silly.project.delete(testProjectId)

        // 检查回收站
        const trashList = await window.silly.trash.list('project')
        const inTrash = trashList.success && trashList.items?.some(item => item.id === testProjectId)

        // 验证不在活跃项目列表中
        const activeProjects = await window.silly.db.project.list()
        const notInActive = !activeProjects.some(p => p.id === testProjectId)

        return {
          deleteSuccess: deleteResult.success,
          deleteError: deleteResult.error || null,
          inTrash,
          notInActive,
          trashItemCount: trashList.items?.length || 0
        }
      })()
    `)

    if (deleteResult.deleteSuccess && deleteResult.inTrash && deleteResult.notInActive) {
      record('P-05', '通过',
        `项目软删除成功，已移入回收站（回收站中 ${deleteResult.trashItemCount} 项），不在活跃项目列表中`,
        null, null,
        `deleteSuccess=${deleteResult.deleteSuccess}, inTrash=${deleteResult.inTrash}, notInActive=${deleteResult.notInActive}`)
    } else {
      record('P-05', '失败',
        `项目删除异常: deleteSuccess=${deleteResult.deleteSuccess}, inTrash=${deleteResult.inTrash}, notInActive=${deleteResult.notInActive}, error=${deleteResult.deleteError}`,
        '行为与预期不符', '一般',
        JSON.stringify(deleteResult))
    }
  }
} catch (e) {
  record('P-05', '失败', `项目删除检查异常: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== P-06: 回收站恢复 ==========
console.log('\n--- P-06: 回收站恢复 ---')
try {
  if (!testProjectId) {
    record('P-06', '失败', '依赖 P-01 的测试项目 ID，P-01 未成功创建', '功能不可用', '严重', 'testProjectId is null')
  } else {
    const restoreResult = await client.evaluate(`
      (async function() {
        const testProjectId = ${JSON.stringify(testProjectId)}

        // 查询回收站
        const trashList = await window.silly.trash.list('project')
        const trashedItem = trashList.items?.find(item => item.id === testProjectId)

        // 恢复
        const restoreResult = await window.silly.trash.restore({ type: 'project', id: testProjectId })

        // 验证已恢复到活跃列表
        const activeProjects = await window.silly.db.project.list()
        const inActive = activeProjects.some(p => p.id === testProjectId)

        // 验证不再在回收站中
        const trashListAfter = await window.silly.trash.list('project')
        const stillInTrash = trashListAfter.items?.some(item => item.id === testProjectId)

        // 获取恢复后的项目详情
        const projectDetails = await window.silly.db.project.get(testProjectId)

        return {
          trashItemFound: !!trashedItem,
          trashedItemName: trashedItem?.name || null,
          restoreSuccess: restoreResult.success,
          restoreError: restoreResult.error || null,
          inActive,
          stillInTrash,
          projectName: projectDetails?.name || null,
          projectNameMatches: projectDetails?.name === ${JSON.stringify(TEST_PROJECT_NAME)}
        }
      })()
    `)

    if (restoreResult.restoreSuccess && restoreResult.inActive && !restoreResult.stillInTrash) {
      record('P-06', '通过',
        `回收站恢复成功：项目 "${restoreResult.projectName}" 已从回收站恢复到活跃列表，回收站中不再存在，名称匹配=${restoreResult.projectNameMatches}`,
        null, null,
        `trashItemFound=${restoreResult.trashItemFound}, restoreSuccess=${restoreResult.restoreSuccess}, inActive=${restoreResult.inActive}, stillInTrash=${restoreResult.stillInTrash}, nameMatches=${restoreResult.projectNameMatches}`)
    } else {
      record('P-06', '失败',
        `回收站恢复异常: restoreSuccess=${restoreResult.restoreSuccess}, inActive=${restoreResult.inActive}, stillInTrash=${restoreResult.stillInTrash}`,
        '行为与预期不符', '一般',
        JSON.stringify(restoreResult))
    }
  }
} catch (e) {
  record('P-06', '失败', `回收站恢复检查异常: ${e.message}`, '功能不可用', '严重', e.stack)
}

// ========== 清理测试数据 ==========
console.log('\n--- 清理测试数据 ---')
try {
  if (testProjectId) {
    await client.evaluate(`
      (async function() {
        const testProjectId = ${JSON.stringify(testProjectId)}
        const originalProjectId = ${JSON.stringify(originalState.originalProjectId)}
        const app = document.querySelector('#app').__vue_app__
        const pinia = app.config.globalProperties.$pinia
        const writingStore = pinia._s.get('writing')

        // 切换回原项目
        await writingStore.loadProject(originalProjectId)

        // 再次软删除测试项目（清理）
        try { await window.silly.project.delete(testProjectId) } catch {}
        return { cleaned: true, currentProjectId: writingStore.currentProjectId }
      })()
    `)
    console.log('测试数据已清理（测试项目已软删除，已切换回原项目）')
  } else {
    console.log('无需清理（测试项目未创建）')
  }
} catch (e) {
  console.error('清理失败:', e.message)
}

// ========== 保存结果 ==========
writeFileSync(RESULTS_FILE, JSON.stringify(AUDIT_RESULTS, null, 2), 'utf-8')
console.log(`\n=== 审核完成 ===`)
console.log(`结果已保存到: ${RESULTS_FILE}`)
const passed = AUDIT_RESULTS.filter(r => r.result === '通过').length
const failed = AUDIT_RESULTS.filter(r => r.result === '失败').length
console.log(`总计: ${AUDIT_RESULTS.length} 项, 通过 ${passed} 项, 失败 ${failed} 项`)

await client.close()
process.exit(0)
