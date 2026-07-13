// Stage 4 审核后清理 — 删除测试期间创建的所有条目
import { writeFileSync } from 'node:fs'

const CDP_BASE = 'http://localhost:9222'

async function getTarget() {
  const res = await fetch(`${CDP_BASE}/json`)
  const targets = await res.json()
  return targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'))
}

const target = await getTarget()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve)
  ws.addEventListener('error', reject)
})

let id = 0
const pending = new Map()
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) reject(new Error(JSON.stringify(msg.error)))
    else resolve(msg.result)
  }
})

const send = (method, params = {}) => new Promise((resolve, reject) => {
  const i = ++id
  pending.set(i, { resolve, reject })
  ws.send(JSON.stringify({ id: i, method, params }))
})

const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    allowUnsafeEvalBlocking: false,
  })
  if (r.exceptionDetails) {
    const desc = r.exceptionDetails.exception?.description || r.exceptionDetails.text
    throw new Error(`JS 错误: ${desc}`)
  }
  return r.result.value
}

await send('Runtime.enable')

// 已知的测试条目 ID（B-02, B-04）
const knownTestIds = [
  '4b3a7b57-0f53-4b85-bc61-ca5653420512',
  'fe4c8f0a-5b8c-41d4-9504-03bb5080701f',
]

const result = await evaluate(`
  (async function() {
    const all = await window.silly.db.worldbook.list();
    // 匹配测试条目：已知 ID + 标题前缀 + B-07 提取的条目（含测试文本关键词）
    const testEntries = all.filter(e => {
      const t = (e.title || '');
      const c = (e.content || '');
      const knownIds = ${JSON.stringify(knownTestIds)};
      if (knownIds.includes(e.id)) return true;
      if (t.startsWith('审核_B02_测试_') || t.startsWith('审核_B04_新建_')) return true;
      // B-07 extractFromText 测试文本含: 林川/苏雨/碧水山庄/铜钥匙
      if (t === '林川' || t === '苏雨' || t === '碧水山庄' || t === '铜钥匙') return true;
      if (c.includes('碧水山庄') || c.includes('铜钥匙')) return true;
      return false;
    });
    const results = [];
    for (const e of testEntries) {
      try {
        await window.silly.db.worldbook.delete(e.id);
        results.push({ id: e.id, title: e.title, projectId: e.projectId, deleted: true });
      } catch(err) {
        results.push({ id: e.id, title: e.title, error: err.message });
      }
    }
    // 重新加载 store 以当前项目过滤
    const app = document.querySelector('#app').__vue_app__;
    const pinia = app.config.globalProperties.$pinia;
    const w = pinia._s.get('worldbook');
    const project = await window.silly.db.project.current();
    await w.loadEntries(project ? project.id : undefined);
    await new Promise(r => setTimeout(r, 400));
    return {
      deletedCount: results.length,
      results,
      storeEntriesCount: w.entries.length,
      allCountAfterDelete: (await window.silly.db.worldbook.list()).length,
      currentProjectId: project ? project.id : null,
    };
  })()
`)

console.log('清理结果:')
console.log(JSON.stringify(result, null, 2))

ws.close()
console.log('\n清理完成')
