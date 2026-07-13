// 检查 API Key 配置和 settings 结构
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

  // 检查 settings 结构
  const result = await evaluate(`
    (async () => {
      const silly = window.silly;
      // 检查 settings 方法
      let settingsInfo = 'no settings method';
      try {
        if (silly.settings) {
          const settingsKeys = typeof silly.settings === 'object' ? Object.keys(silly.settings) : 'not object';
          settingsInfo = 'type: ' + typeof silly.settings + ', keys: ' + JSON.stringify(settingsKeys);

          // 尝试获取所有设置
          if (silly.settings.getAll) {
            const all = await silly.settings.getAll();
            // 只关心 API 相关配置
            const apiRelated = {};
            for (const [k, v] of Object.entries(all || {})) {
              if (k.toLowerCase().includes('api') || k.toLowerCase().includes('key') || k.toLowerCase().includes('model') || k.toLowerCase().includes('endpoint') || k.toLowerCase().includes('deepseek') || k.toLowerCase().includes('humanity') || k.toLowerCase().includes('ailevel')) {
                if (k.toLowerCase().includes('key') && typeof v === 'string' && v.length > 5) {
                  apiRelated[k] = v.substring(0, 12) + '...(len=' + v.length + ')';
                } else {
                  apiRelated[k] = v;
                }
              }
            }
            settingsInfo += '\\nAPI related: ' + JSON.stringify(apiRelated);
          }
          if (silly.settings.get) {
            const apiConfig = await silly.settings.get('apiConfig');
            settingsInfo += '\\napiConfig: ' + (apiConfig ? JSON.stringify({
              endpoint: apiConfig.endpoint,
              model: apiConfig.model,
              hasKey: !!(apiConfig.apiKey),
              keyPrefix: apiConfig.apiKey ? apiConfig.apiKey.substring(0, 12) + '...' : 'empty'
            }) : 'null');
          }
        }
      } catch(e) { settingsInfo = 'error: ' + e.message + '\\n' + e.stack; }

      return settingsInfo;
    })()
  `);
  console.log(result.result.value);
  ws.close();
})();
