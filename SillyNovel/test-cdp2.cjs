// 检查 API Key 和 window.silly 结构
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
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  // 检查 window.silly 的可用方法和 API Key
  const result = await evaluate(`
    (async () => {
      const silly = window.silly;
      const keys = Object.keys(silly || {});
      let apiKeyInfo = 'unknown';
      try {
        if (silly.config && silly.config.get) {
          const config = await silly.config.get('apiConfig');
          apiKeyInfo = config ? 'has apiConfig, key=' + (config.apiKey ? config.apiKey.substring(0, 15) + '...' : 'empty') : 'no apiConfig';
        }
      } catch(e) { apiKeyInfo = 'error: ' + e.message; }

      return JSON.stringify({
        sillyKeys: keys,
        apiKeyInfo,
        hasProject: !!(silly.project),
        projectKeys: silly.project ? Object.keys(silly.project) : [],
        hasDb: !!(silly.db),
        dbKeys: silly.db ? Object.keys(silly.db) : [],
      });
    })()
  `);
  console.log(result.result.value);
  ws.close();
})();
