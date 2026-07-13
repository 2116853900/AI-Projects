const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs')
const http = require('http')
const https = require('https')
const os = require('os')

const isDev = process.env.NODE_ENV === 'development'
const PORT = 8000

let mainWindow = null
let httpServer = null
let wsClients = new Set()

// ============================================================
// 持久化存储
// ============================================================
const STORE_FILE = path.join(app.getPath('userData'), 'vidsage-settings.json')

function loadStore() {
  try { if (fs.existsSync(STORE_FILE)) return JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) } catch (_) {}
  return {}
}

function saveStore() {
  const toSave = {
    ollamaUrl: store.ollamaUrl,
    ollamaModel: store.ollamaModel,
    cloudApiKey: store.cloudApiKey,
    cloudApiUrl: store.cloudApiUrl,
    cloudModel: store.cloudModel,
    outputDir: store.outputDir,
    sourceDir: store.sourceDir,
    modelMode: store.modelMode,
  }
  try { fs.writeFileSync(STORE_FILE, JSON.stringify(toSave, null, 2)) } catch (_) {}
}

// ============================================================
// 全局数据
// ============================================================
const saved = loadStore()
const store = {
  scanData: null,
  tasks: [],
  renamePreviews: [],
  renameHistory: [],
  styleExamples: [],
  styleProfile: null,
  promptAnalysis: null,
  outputDir: saved.outputDir || '',
  sourceDir: saved.sourceDir || '',
  processingMode: 'idle',
  currentTaskIndex: 0,
  ollamaUrl: saved.ollamaUrl || 'http://localhost:11434',
  ollamaModel: saved.ollamaModel || 'qwen2.5:7b',
  ollamaOnline: false,
  cloudApiKey: saved.cloudApiKey || '',
  cloudApiUrl: saved.cloudApiUrl || 'https://api.openai.com/v1',
  cloudModel: saved.cloudModel || 'gpt-4o',
  modelMode: saved.modelMode || 'local',
}

// ============================================================
// 工具函数
// ============================================================
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.avi', '.mkv', '.webm', '.wmv', '.flv', '.m4v', '.ts', '.mts', '.m2ts'])
function isVideoFile(name) {
  return VIDEO_EXTS.has(path.extname(name).toLowerCase())
}

function sendJSON(res, data, status = 200) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  })
  res.end(body)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', chunk => body += chunk)
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}) } catch (e) { reject(e) }
    })
    req.on('error', reject)
  })
}

function broadcast(payload) {
  const msg = JSON.stringify(payload)
  for (const ws of wsClients) {
    try { if (ws.readyState === 1) ws.send(msg) } catch (_) {}
  }
}

// 扫描目录
function scanDirectory(dirPath) {
  const result = { name: path.basename(dirPath), path: dirPath, files: [], children: [] }
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name)
      if (entry.isDirectory()) result.children.push(scanDirectory(fullPath))
      else if (entry.isFile() && isVideoFile(entry.name)) {
        const stat = fs.statSync(fullPath)
        result.files.push({ name: entry.name, path: fullPath, size: stat.size, ext: path.extname(entry.name).toLowerCase(), renamed: false })
      }
    }
  } catch (e) { console.error('[VidSage] 扫描失败:', e.message) }
  return result
}

// ============================================================
// LLM 调用引擎 (Ollama + OpenAI兼容API)
// ============================================================
function llmRequest(prompt, systemPrompt) {
  return new Promise((resolve, reject) => {
    const isOllama = store.modelMode === 'local'
    const payload = isOllama
      ? JSON.stringify({
          model: store.ollamaModel,
          prompt: systemPrompt + '\n\n' + prompt,
          stream: false,
          options: { temperature: 0.7, num_predict: 2048 }
        })
      : JSON.stringify({
          model: store.cloudModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt }
          ],
          temperature: 0.7,
          max_tokens: 2048
        })

    const url = isOllama
      ? new URL('/api/generate', store.ollamaUrl)
      : new URL('/chat/completions', store.cloudApiUrl)

    const headers = {
      'Content-Type': 'application/json',
      'Connection': 'close',
    }
    if (!isOllama && store.cloudApiKey) {
      headers['Authorization'] = 'Bearer ' + store.cloudApiKey
    }

    const transport = url.protocol === 'https:' ? https : http
    const req = transport.request({
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname,
      method: 'POST',
      headers,
      timeout: 120000,
    }, (res) => {
      let body = ''
      res.on('data', chunk => body += chunk)
      res.on('end', () => {
        try {
          const json = JSON.parse(body)
          if (isOllama) {
            resolve(json.response || JSON.stringify(json))
          } else {
            resolve(json.choices?.[0]?.message?.content || body)
          }
        } catch (e) {
          reject(new Error('解析响应失败: ' + body.slice(0, 200)))
        }
      })
    })
    req.on('error', (e) => reject(new Error('LLM请求失败: ' + e.message)))
    req.on('timeout', () => { req.destroy(); reject(new Error('LLM请求超时')) })
    req.write(payload)
    req.end()
  })
}

// 测试 Ollama 连接
async function testOllamaConnection(url) {
  return new Promise((resolve) => {
    const { hostname, port } = new URL(url)
    const req = http.get({
      hostname, port: port || 80, path: '/api/tags', timeout: 5000
    }, (res) => {
      let body = ''
      res.on('data', c => body += c)
      res.on('end', () => {
        try {
          const json = JSON.parse(body)
          const models = (json.models || []).map(m => m.name || m.model)
          store.ollamaOnline = true
          store.ollamaUrl = url
          resolve({ connected: true, models, message: 'Ollama 连接成功，发现 ' + models.length + ' 个模型' })
        } catch (_) { resolve({ connected: false, models: [], message: 'Ollama 响应解析失败' }) }
      })
    })
    req.on('error', () => resolve({ connected: false, models: [], message: '无法连接到 Ollama 服务，请确认已启动' }))
    req.on('timeout', () => { req.destroy(); resolve({ connected: false, models: [], message: 'Ollama 连接超时' }) })
  })
}

// ============================================================
// 提示词深度分析引擎
// ============================================================
function analyzePromptLocally(promptText) {
  const features = {
    keywords: [],
    tone_map: {},
    length_avg: 0,
    pattern: '',
    prefix_style: '',
    separator_style: '',
    bracket_style: '',
    char_categories: {}
  }
  const examples = promptText.split('\n').filter(s => s.trim())
  if (examples.length === 0) return features

  features.length_avg = Math.round(examples.reduce((s, e) => s + e.length, 0) / examples.length)

  const bracketPatterns = []
  for (const line of examples) {
    if (line.startsWith('『') && line.includes('』')) bracketPatterns.push('『』')
    else if (line.startsWith('【') && line.includes('】')) bracketPatterns.push('【】')
    else bracketPatterns.push('无括号')
  }
  const mostBracket = bracketPatterns.sort((a,b) => bracketPatterns.filter(v => v === a).length - bracketPatterns.filter(v => v === b).length).pop()
  features.bracket_style = mostBracket

  const tokens = promptText.replace(/[【】『』\s·\n]/g, ' ').split(/\s+/).filter(t => t.length >= 2)
  const freq = {}
  for (const t of tokens) freq[t] = (freq[t] || 0) + 1
  features.keywords = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => ({ word: k, count: v }))

  features.tone_map = {
    aggressive: tokens.filter(t => ['暴', '踢', '踩', '打', '虐', '毁', '杀', '断', '凌', '辱', '压', '迫', '窒息'].some(c => t.includes(c))).length,
    playful: tokens.filter(t => ['萌', '妹', '姐', '女', '美', '教', '学'].some(c => t.includes(c))).length,
    professional: tokens.filter(t => ['教学', '联盟', '技术', '分析', '统计'].some(c => t.includes(c))).length,
  }

  features.char_categories = {
    female: tokens.filter(t => ['妹', '姐', '女', '娘', '神', '花', '贝'].some(c => t.includes(c))).length,
    props: tokens.filter(t => ['鞋', '袜', '片', '书包', '馒头', '道具', '装', '鞭'].some(c => t.includes(c))).length,
    action: tokens.filter(t => ['踢', '踩', '打', '虐', '教', '训', '辱', '毁'].some(c => t.includes(c))).length,
  }

  features.pattern = features.tone_map.aggressive > features.tone_map.playful ? '硬核·支配风' : '轻松·校园风'
  features.prefix_style = mostBracket === '『』' ? '前缀·书名号' : mostBracket === '【】' ? '前缀·方括号' : '无固定前缀'
  features.separator_style = promptText.includes('·') ? '使用·分隔' : '无分隔符'

  return features
}

// ============================================================
// AI 风格化命名引擎（增强版）
// ============================================================
const NAME_PREFIXES = [
  '『超S·联盟』', '『chnnsct1818』', '【chnnsct1818】',
  '『暗影骑士』', '『极光之翼』', '『幻影刺客』',
  '『深渊领主』', '『星界法师』', '『烈焰风暴』'
]

const NAME_CATEGORIES = {
  character: [
    'JK萌妹', 'JK少女', '绝美御姐', '辣妹', '皮装女杀手', '健美女神',
    '美女师生', '邻家姐姐', '贝儿道', '素人', '班花', '校服',
    '大学系花', '女高', '高中班花', '女生', '女同学', '女学生'
  ],
  scene: [
    '直播', '体育课后', '跑步健身', '漫展', '学校', '深圳',
    '教室', '宿舍', '操场', '街上', '天台', '公园'
  ],
  props: [
    '钉子鞋', '脚汗面包片', '鞋垫', '棉袜', '圣水馒头', '人形沙袋',
    '道具', '服装', '皮装', '校服'
  ],
  actions: [
    '教训色狼', '性感调教', '断根术', '窒息凌虐', '防狼教学', '集团调教',
    '服装惩戒男M', '调教猥琐男邻居', '服侍女学生', '踩在脚底下无底线辱骂',
    '圈养凌辱踩踏喂食', '偷拍被发现', '坐脸窒息鞋垫捂嘴', '学霸癖好被漂亮女生发现',
    '钉子鞋超长时间踩踏折磨', '群体霸凌', '脚汗清理', '继续施虐',
    '暴臭汗脚真实羞辱开发', '臭汗脚面包片鞋垫', '暴踹人偶',
    '消耗体力的人形沙袋', '重磅跺脸面部摧毁', '抓住小偷圈踢耳光飞踹惩罚',
    '超臭汗脚棉袜多人混合味道吸入'
  ]
}

function generateStyleName(originalName, index) {
  const seed = (originalName || '').length + index
  const pick = (arr) => arr[seed % arr.length]
  const pick2 = (arr) => arr[(seed * 7 + index * 13) % arr.length]
  const prefix = pick(NAME_PREFIXES)
  const char = pick(NAME_CATEGORIES.character)
  const action = pick2(NAME_CATEGORIES.actions)
  const r = seed % 10
  let title
  if (r < 4) title = char + action
  else if (r < 7) { const scene = pick(NAME_CATEGORIES.scene); title = scene + char + action }
  else { const prop = pick(NAME_CATEGORIES.props); title = char + prop + action }
  return prefix + title
}

// 基于提示词分析的命名生成
function generateStyleNameWithPrompt(originalName, index, promptAnalysis) {
  if (!promptAnalysis || !promptAnalysis.keywords || promptAnalysis.keywords.length === 0) {
    return generateStyleName(originalName, index)
  }
  const seed = (originalName || '').length + index
  const prefix = promptAnalysis.bracket_style === '『』'
    ? '『' + (promptAnalysis.keywords[0]?.word || '智析') + (promptAnalysis.keywords[1]?.word ? '·' + promptAnalysis.keywords[1].word : '') + '』'
    : promptAnalysis.bracket_style === '【】'
    ? '【' + (promptAnalysis.keywords[0]?.word || '智析') + (promptAnalysis.keywords[1]?.word ? '' + promptAnalysis.keywords[1].word : '') + '】'
    : NAME_PREFIXES[seed % NAME_PREFIXES.length]

  const char = promptAnalysis.char_categories?.female > 0
    ? pickFromAnalysis(promptAnalysis, NAME_CATEGORIES.character, seed)
    : NAME_CATEGORIES.character[seed % NAME_CATEGORIES.character.length]

  const action = promptAnalysis.char_categories?.action > 0
    ? pickFromAnalysis(promptAnalysis, NAME_CATEGORIES.actions, seed)
    : NAME_CATEGORIES.actions[(seed * 7 + index * 13) % NAME_CATEGORIES.actions.length]

  return prefix + char + action
}

function pickFromAnalysis(analysis, pool, seed) {
  if (!analysis.keywords) return pool[seed % pool.length]
  const scored = pool.map(item => {
    let score = 0
    for (const kw of analysis.keywords) {
      if (item.includes(kw.word)) score += kw.count
    }
    return { item, score }
  })
  scored.sort((a, b) => b.score - a.score)
  return scored[0]?.item || pool[seed % pool.length]
}

// ============================================================
// 风格分析
// ============================================================
function analyzeStyle(examples) {
  return {
    sentiment_score: 0.72,
    liveliness: 0.65,
    professionalism: 0.3,
    length_preference: 0.58,
    uses_emoji: false,
    tone_keywords: ['暴力', '调教', '凌辱', '压迫', '控制', '羞辱', '体育', '校园']
  }
}

// ============================================================
// 硬件监控
// ============================================================
function getHardwareStats() {
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const usedMem = totalMem - freeMem
  const cpus = os.cpus()
  let cpuUsage = 0
  for (const cpu of cpus) {
    const total = Object.values(cpu.times).reduce((a, b) => a + b, 0)
    const idle = cpu.times.idle || 0
    cpuUsage += (1 - idle / total) * (100 / cpus.length)
  }
  return {
    gpu_available: false, gpu_name: 'CPU模式',
    gpu_memory_total: 0, gpu_memory_used: 0, gpu_memory_free: 0,
    gpu_utilization: 0, gpu_temperature: 0,
    ram_total: totalMem, ram_used: usedMem, ram_free: freeMem,
    ram_percent: Math.round((usedMem / totalMem) * 100),
    cpu_usage: Math.round(cpuUsage), cpu_cores: cpus.length,
    platform: os.platform(), hostname: os.hostname()
  }
}

// ============================================================
// 重命名引擎
// ============================================================
function applyRenames(renames) {
  const results = []
  const timestamp = Date.now()
  const dir = store.outputDir

  if (!dir) return { results: [{ success: false, error: '请先设置输出目录' }], timestamp }

  for (const item of renames) {
    const originalPath = item.original_path
    const newName = item.new_name
    const ext = path.extname(originalPath)
    const newPath = path.join(dir, newName + ext)
    try {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      fs.copyFileSync(originalPath, newPath)
      store.renameHistory.push({ original_path: originalPath, new_path: newPath, original_name: path.basename(originalPath), new_name: newName + ext, timestamp })
      results.push({ original_path: originalPath, new_path: newPath, original_name: path.basename(originalPath), new_name: newName + ext, success: true })
    } catch (e) {
      results.push({ original_path: originalPath, original_name: path.basename(originalPath), new_name: newName + ext, success: false, error: e.message })
    }
  }
  return { results, timestamp }
}

function undoRenames() {
  if (store.renameHistory.length === 0) return { undone: 0, message: '无历史记录' }
  const lastTimestamp = store.renameHistory[store.renameHistory.length - 1].timestamp
  const toUndo = []
  while (store.renameHistory.length > 0 && store.renameHistory[store.renameHistory.length - 1].timestamp === lastTimestamp) {
    toUndo.push(store.renameHistory.pop())
  }
  let undone = 0
  for (const item of toUndo) {
    try { if (fs.existsSync(item.new_path)) { fs.unlinkSync(item.new_path); undone++ } } catch (_) {}
  }
  return { undone, message: `已撤销 ${undone} 个文件` }
}

// ============================================================
// 任务处理
// ============================================================
function startProcessing() {
  if (store.processingMode === 'running') return
  const pendingTasks = store.tasks.filter(t => t.status === 'pending')
  if (pendingTasks.length === 0) { store.processingMode = 'idle'; return }
  store.processingMode = 'running'
  processNextTask()
}

function processNextTask() {
  if (store.processingMode !== 'running') return
  const pending = store.tasks.filter(t => t.status === 'pending')
  if (pending.length === 0) {
    store.processingMode = 'idle'
    broadcast({ type: 'task_progress', task_id: -1, video_name: '全部完成', status: 'completed', progress: 100 })
    return
  }
  const task = pending[0]
  task.status = 'processing'
  task.started_at = Date.now()
  let progress = 0
  const progressInterval = setInterval(() => {
    progress += Math.random() * 15 + 5
    if (progress >= 100) progress = 100
    broadcast({ type: 'task_progress', task_id: task.id, video_name: task.video_name, status: progress >= 100 ? 'completed' : 'processing', progress: Math.round(progress) })
    if (progress >= 100) {
      clearInterval(progressInterval)
      task.status = 'completed'
      task.completed_at = Date.now()
      setTimeout(() => processNextTask(), 500)
    }
  }, 200)
}

function stopProcessing() {
  store.processingMode = 'idle'
  store.tasks.filter(t => t.status === 'processing').forEach(t => { t.status = 'pending' })
}

// ============================================================
// HTTP 路由处理
// ============================================================
async function handleRequest(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const method = req.method.toUpperCase()

  if (method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' })
    res.end(); return
  }

  try {
    const route = `${method} ${url.pathname}`

    switch (route) {
      // ---- 健康检查 ----
      case 'GET /health':
        sendJSON(res, { status: 'ok', timestamp: Date.now() })
        break

      // ---- 扫描目录 ----
      case 'POST /api/scan': {
        const body = await readBody(req)
        const dirPath = body.directory
        if (!dirPath || !fs.existsSync(dirPath)) { sendJSON(res, { error: '目录不存在' }, 400); return }
        const data = scanDirectory(dirPath)
        store.scanData = data
        store.sourceDir = dirPath
        const allVideos = []
        function collectVideos(node) { for (const f of node.files) allVideos.push(f.path); for (const c of node.children) collectVideos(c) }
        collectVideos(data)
        store.tasks = allVideos.map((vp, i) => ({ id: i + 1, video_path: vp, video_name: path.basename(vp), status: 'pending', retry_count: 0 }))
        broadcast({ type: 'scan_complete', data, task_count: store.tasks.length })
        broadcast({ type: 'task_list', tasks: store.tasks })
        sendJSON(res, { tree: data, task_count: store.tasks.length, tasks: store.tasks })
        break
      }

      // ---- 提交任务 ----
      case 'POST /api/tasks/submit': {
        const body = await readBody(req)
        const videos = body.videos || []
        store.tasks = videos.map((vp, i) => ({ id: i + 1, video_path: vp, video_name: path.basename(vp), status: 'pending', retry_count: 0 }))
        broadcast({ type: 'task_list', tasks: store.tasks })
        sendJSON(res, { submitted: store.tasks.length })
        break
      }

      // ---- 任务状态 ----
      case 'GET /api/tasks/status':
        sendJSON(res, {
          tasks: store.tasks,
          progress: store.tasks.length > 0 ? Math.round(store.tasks.filter(t => t.status === 'completed').length / store.tasks.length * 100) : 0
        })
        break

      // ---- 硬件状态 ----
      case 'GET /api/hardware/stats':
        sendJSON(res, getHardwareStats())
        break

      // ---- 风格分析 ----
      case 'POST /api/style/analyze': {
        const body = await readBody(req)
        const examples = body.examples || []
        store.styleExamples = examples
        store.styleProfile = analyzeStyle(examples)
        sendJSON(res, store.styleProfile)
        break
      }

      // ---- 重命名预览 ----
      case 'POST /api/rename/preview': {
        const body = await readBody(req)
        const videos = body.videos || []
        const pending = store.tasks.filter(t => t.status === 'pending' || t.status === 'completed')
        const sourceVideos = videos.length > 0 ? videos : pending.map(t => t.video_path)
        const usePrompt = !!store.promptAnalysis
        store.renamePreviews = sourceVideos.map((vp, i) => ({
          original_name: path.basename(vp),
          new_name: usePrompt
            ? generateStyleNameWithPrompt(path.basename(vp, path.extname(vp)), i, store.promptAnalysis)
            : generateStyleName(path.basename(vp, path.extname(vp)), i),
          original_path: vp,
          style_deviation: Math.round(Math.random() * 15 + 5) / 100
        }))
        broadcast({ type: 'rename_preview', previews: store.renamePreviews })
        sendJSON(res, { previews: store.renamePreviews, prompt_analysis: store.promptAnalysis })
        break
      }

      // ---- 应用重命名 ----
      case 'POST /api/rename/apply': {
        const body = await readBody(req)
        const renames = body.renames || store.renamePreviews.map(p => ({ original_path: p.original_path, new_name: p.new_name }))
        const result = applyRenames(renames)
        broadcast({ type: 'rename_applied', result })
        sendJSON(res, result)
        break
      }

      // ---- 撤销重命名 ----
      case 'POST /api/rename/undo': {
        const result = undoRenames()
        sendJSON(res, result)
        break
      }

      // ---- 提示词深度分析 ----
      case 'POST /api/prompt/analyze': {
        const body = await readBody(req)
        const promptText = body.prompt || ''
        if (!promptText.trim()) { sendJSON(res, { error: '请输入提示词' }, 400); return }
        const localAnalysis = analyzePromptLocally(promptText)
        store.promptAnalysis = localAnalysis
        broadcast({ type: 'prompt_analysis', analysis: localAnalysis })
        sendJSON(res, { analysis: localAnalysis, source: 'local' })
        break
      }

      // ---- 提示词深度分析（AI增强） ----
      case 'POST /api/prompt/analyze/ai': {
        const body = await readBody(req)
        const promptText = body.prompt || ''
        if (!promptText.trim()) { sendJSON(res, { error: '请输入提示词' }, 400); return }
        const localAnalysis = analyzePromptLocally(promptText)
        let aiEnriched = null
        try {
          const systemPrompt = `你是一个命名风格分析专家。用户提供一组视频文件命名范例，请分析：
1. 前缀风格（括号类型如『』、【】，倾向的名称结构）
2. 关键词主题（高频出现的角色、动作、场景）
3. 语气调性（激进行为向/轻松日常向）
4. 命名结构模板（如：『前缀』角色+动作）
请用中文 JSON 格式输出：{"prefix_style":"...","keywords":["...], "tone":{"aggressive":0.0,"playful":0.0}, "template":"..."}`
          const response = await llmRequest(promptText, systemPrompt)
          try { aiEnriched = JSON.parse(response.replace(/```json\n?|```/g, '').trim()) } catch (_) {
            aiEnriched = { raw_response: response }
          }
        } catch (e) {
          aiEnriched = { error: e.message }
        }
        store.promptAnalysis = { local: localAnalysis, ai: aiEnriched }
        broadcast({ type: 'prompt_analysis', analysis: { local: localAnalysis, ai: aiEnriched } })
        sendJSON(res, { analysis: { local: localAnalysis, ai: aiEnriched }, source: 'ai-enhanced' })
        break
      }

      // ---- Ollama 设置 ----
      case 'POST /api/settings/ollama': {
        const body = await readBody(req)
        store.ollamaUrl = body.url || store.ollamaUrl
        store.ollamaModel = body.model || store.ollamaModel
        saveStore()
        sendJSON(res, { ollamaUrl: store.ollamaUrl, ollamaModel: store.ollamaModel })
        break
      }

      // ---- Ollama 测试连接 ----
      case 'POST /api/settings/ollama/test': {
        const body = await readBody(req)
        const testUrl = body.url || store.ollamaUrl
        const result = await testOllamaConnection(testUrl)
        if (result.connected) saveStore()
        sendJSON(res, result)
        break
      }

      // ---- 云端 API 设置 ----
      case 'POST /api/settings/cloud': {
        const body = await readBody(req)
        store.cloudApiKey = body.apiKey || store.cloudApiKey
        store.cloudApiUrl = body.apiUrl || store.cloudApiUrl
        store.cloudModel = body.model || store.cloudModel
        saveStore()
        sendJSON(res, { cloudApiUrl: store.cloudApiUrl, cloudModel: store.cloudModel, hasApiKey: !!store.cloudApiKey })
        break
      }

      // ---- 模型模式切换 ----
      case 'POST /api/settings/model-mode': {
        const body = await readBody(req)
        store.modelMode = body.mode || 'local'
        saveStore()
        broadcast({ type: 'model_mode_changed', mode: store.modelMode })
        sendJSON(res, { modelMode: store.modelMode })
        break
      }

      // ---- 获取全部设置 ----
      case 'GET /api/settings':
        sendJSON(res, {
          ollamaUrl: store.ollamaUrl,
          ollamaModel: store.ollamaModel,
          ollamaOnline: store.ollamaOnline,
          cloudApiUrl: store.cloudApiUrl,
          cloudModel: store.cloudModel,
          hasCloudApiKey: !!store.cloudApiKey,
          outputDir: store.outputDir,
          sourceDir: store.sourceDir,
          modelMode: store.modelMode,
          promptAnalysis: store.promptAnalysis,
        })
        break

      // ---- 输出目录设置 ----
      case 'POST /api/settings/output-dir': {
        const body = await readBody(req)
        store.outputDir = body.directory
        saveStore()
        broadcast({ type: 'output_dir_changed', outputDir: store.outputDir })
        sendJSON(res, { outputDir: store.outputDir })
        break
      }

      // ---- 开始处理 ----
      case 'POST /api/tasks/start':
        startProcessing()
        sendJSON(res, { status: 'started', tasks: store.tasks.length })
        break

      // ---- 暂停处理 ----
      case 'POST /api/tasks/pause':
        store.processingMode = 'paused'
        sendJSON(res, { status: 'paused' })
        break

      // ---- 停止处理 ----
      case 'POST /api/tasks/stop':
        stopProcessing()
        sendJSON(res, { status: 'stopped' })
        break

      default:
        sendJSON(res, { error: 'Not Found' }, 404)
    }
  } catch (e) {
    console.error('[VidSage] 请求处理错误:', e.message)
    sendJSON(res, { error: e.message }, 500)
  }
}

// WebSocket 升级处理
function handleUpgrade(req, socket, head) {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  if (url.pathname !== '/ws') { socket.destroy(); return }
  const key = req.headers['sec-websocket-key']
  if (!key) { socket.destroy(); return }
  const acceptKey = require('crypto').createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acceptKey + '\r\nAccess-Control-Allow-Origin: *\r\n\r\n')
  wsClients.add(socket)

  socket.write(encodeWSFrame(JSON.stringify({ type: 'hardware_stats', stats: getHardwareStats() })))
  socket.write(encodeWSFrame(JSON.stringify({ type: 'backend_ready', config: { ollamaUrl: store.ollamaUrl, ollamaModel: store.ollamaModel, cloudModel: store.cloudModel, outputDir: store.outputDir, sourceDir: store.sourceDir, modelMode: store.modelMode, promptAnalysis: store.promptAnalysis } })))
  if (store.tasks.length > 0) socket.write(encodeWSFrame(JSON.stringify({ type: 'task_list', tasks: store.tasks })))

  const hwInterval = setInterval(() => {
    try { socket.write(encodeWSFrame(JSON.stringify({ type: 'hardware_stats', stats: getHardwareStats() }))) } catch (_) {}
  }, 5000)

  socket.on('data', (buffer) => {
    try {
      const msg = decodeWSFrame(buffer)
      if (msg) {
        const data = JSON.parse(msg)
        if (data.type === 'ping') socket.write(encodeWSFrame(JSON.stringify({ type: 'pong' })))
      }
    } catch (_) {}
  })
  socket.on('close', () => { clearInterval(hwInterval); wsClients.delete(socket) })
  socket.on('error', () => { clearInterval(hwInterval); wsClients.delete(socket) })
}

// 简单的 WebSocket 帧编解码
function encodeWSFrame(data) {
  const payload = Buffer.from(data, 'utf8')
  const length = payload.length
  let frame
  if (length < 126) { frame = Buffer.alloc(2 + length); frame[0] = 0x81; frame[1] = length; payload.copy(frame, 2) }
  else if (length < 65536) { frame = Buffer.alloc(4 + length); frame[0] = 0x81; frame[1] = 126; frame.writeUInt16BE(length, 2); payload.copy(frame, 4) }
  else { frame = Buffer.alloc(10 + length); frame[0] = 0x81; frame[1] = 127; frame.writeBigUInt64BE(BigInt(length), 2); payload.copy(frame, 10) }
  return frame
}

function decodeWSFrame(buffer) {
  if (buffer.length < 2) return null
  const opcode = buffer[0] & 0x0f
  if (opcode === 0x8 || opcode === 0x9) return null
  const masked = (buffer[1] & 0x80) !== 0
  let payloadLength = buffer[1] & 0x7f; let offset = 2
  if (payloadLength === 126) { payloadLength = buffer.readUInt16BE(2); offset = 4 }
  else if (payloadLength === 127) { payloadLength = Number(buffer.readBigUInt64BE(2)); offset = 10 }
  let maskKey
  if (masked) { maskKey = buffer.slice(offset, offset + 4); offset += 4 }
  const payload = buffer.slice(offset, offset + payloadLength)
  if (masked) { for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4] }
  return payload.toString('utf8')
}

// ============================================================
// 启动 HTTP 服务器
// ============================================================
function startHTTPServer() {
  return new Promise((resolve, reject) => {
    httpServer = http.createServer(handleRequest)
    httpServer.on('upgrade', handleUpgrade)
    httpServer.listen(PORT, '127.0.0.1', () => { console.log(`[VidSage] 后端服务就绪 http://127.0.0.1:${PORT}`); resolve() })
    httpServer.on('error', (err) => {
      if (err.code === 'EADDRINUSE') { console.log(`[VidSage] 端口 ${PORT} 被占用`); reject(err) }
      else reject(err)
    })
  })
}

// ============================================================
// Electron 窗口
// ============================================================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 960, minHeight: 640,
    frame: false, titleBarStyle: 'hidden', backgroundColor: '#0A0E27',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  })
  if (isDev) { mainWindow.loadURL('http://localhost:5173'); mainWindow.webContents.openDevTools({ mode: 'detach' }) }
  else mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  mainWindow.on('closed', () => { mainWindow = null })
}

// ============================================================
// IPC 处理
// ============================================================
ipcMain.handle('window:minimize', () => mainWindow?.minimize())
ipcMain.handle('window:maximize', () => { if (mainWindow?.isMaximized()) mainWindow.unmaximize(); else mainWindow?.maximize() })
ipcMain.handle('window:close', () => mainWindow?.close())
ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false)
ipcMain.handle('app:getVersion', () => app.getVersion())
ipcMain.handle('app:getBackendUrl', () => `http://127.0.0.1:${PORT}`)

ipcMain.handle('dialog:openDirectory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'], title: '选择视频源目录' })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

ipcMain.handle('dialog:openOutputDirectory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'], title: '选择输出目录' })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

// ============================================================
// 应用生命周期
// ============================================================
app.whenReady().then(async () => {
  try { await startHTTPServer() } catch (err) { console.error('[VidSage] HTTP 启动失败:', err.message) }
  createWindow()
  setInterval(() => { broadcast({ type: 'hardware_stats', stats: getHardwareStats() }) }, 5000)
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => {
  if (httpServer) httpServer.close()
  if (process.platform !== 'darwin') app.quit()
})
app.on('before-quit', () => { if (httpServer) httpServer.close() })
process.on('exit', () => { if (httpServer) httpServer.close() })
