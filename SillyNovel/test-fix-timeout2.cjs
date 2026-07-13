// 修复 apiConfig timeout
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

  // 1. 检查当前 apiConfig
  console.log('=== 1. 检查当前 apiConfig ===');
  const configResult = await evaluate(`
    (async () => {
      const config = await window.silly.settings.get('apiConfig');
      return JSON.stringify(config || {}, null, 2);
    })()
  `);
  console.log(configResult.result.value);

  // 2. 增加 timeout 到 180 秒，降低 maxConcurrency 到 1
  console.log('\n=== 2. 增加 timeout 到 180 秒，降低 maxConcurrency 到 1 ===');
  const updateResult = await evaluate(`
    (async () => {
      let config = await window.silly.settings.get('apiConfig');
      if (!config || typeof config !== 'object') {
        config = {
          endpoint: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
          apiKey: '',
          maxConcurrency: 1,
          timeout: 180000,
          provider: 'openai',
        };
      } else {
        config.timeout = 180000;
        config.maxConcurrency = 1;
      }
      await window.silly.settings.set('apiConfig', config);
      const newConfig = await window.silly.settings.get('apiConfig');
      return JSON.stringify({
        success: true,
        timeout: newConfig.timeout,
        maxConcurrency: newConfig.maxConcurrency,
        model: newConfig.model,
        endpoint: newConfig.endpoint,
        apiKeyPresent: !!(newConfig.apiKey && newConfig.apiKey.length > 10),
        apiKeyLength: newConfig.apiKey?.length || 0,
        provider: newConfig.provider,
      });
    })()
  `);
  console.log(updateResult.result.value);

  ws.close();
})();
