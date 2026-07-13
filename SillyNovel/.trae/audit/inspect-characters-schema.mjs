// inspect-characters-schema.mjs — 通过 CDP 查询 characters 表的 schema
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
        timeout: 30000,
      }
    }))
  })
  ws.close()
  return result
}

console.log('=== 查询 characters 表 schema ===\n')

const result = await evalJS(`
  (async () => {
    const result = {}
    // 查询 characters 表的 schema
    try {
      const rows = await window.silly.db.query("SELECT name, sql FROM sqlite_master WHERE name='characters' OR name='characters_new'")
      result.schema = rows
    } catch (e) {
      result.schemaError = e.message
    }

    // 查询所有 migrations
    try {
      const migrations = await window.silly.db.query('SELECT * FROM _migrations ORDER BY id')
      result.migrations = migrations
    } catch (e) {
      result.migrationsError = e.message
    }

    // 查询所有 tables 和 views
    try {
      const tables = await window.silly.db.query("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name")
      result.objects = tables
    } catch (e) {
      result.objectsError = e.message
    }

    // 查询现有角色数据
    try {
      const chars = await window.silly.db.query('SELECT id, name, role FROM characters LIMIT 10')
      result.characters = chars
    } catch (e) {
      result.charactersError = e.message
    }

    return result
  })()
`)

console.log(JSON.stringify(result.result.value, null, 2))
