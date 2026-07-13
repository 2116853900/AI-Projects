// 检查应用当前状态
const http = require('http');

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch(e) { reject(e); } });
    }).on('error', reject);
  });
}

(async () => {
  const targets = await getTargets();
  const main = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'));
  const ws = new WebSocket(main.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };
  await new Promise((resolve) => ws.onopen = resolve);

  async function evaluate(expr) {
    const id = ++msgId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP timeout')), 60000);
      pending.set(id, {
        resolve: (r) => { clearTimeout(timer); resolve(r); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  const result = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');
        const cs = pinia._s.get('character');

        // 尝试从持久化加载
        try { await cs.loadCharacters(); } catch(e) {}

        const allChars = cs.characters || [];

        // 检查项目列表
        let projects = [];
        try {
          const res = await window.silly.db.project.list();
          projects = res || [];
        } catch(e) {}

        return JSON.stringify({
          currentProjectId: ws.currentProjectId,
          editorContentLength: (ws.editorContent || '').length,
          editorTail: (ws.editorContent || '').slice(-300),
          charCount: allChars.length,
          charNames: allChars.map(c => c.name).slice(0, 12),
          projects: projects.map(p => ({ id: p.id, name: p.name, isDeleted: p.is_deleted })),
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `);
  console.log(result.result.value);

  ws.close();
})();
