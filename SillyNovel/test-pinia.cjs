// 检查 Pinia store 的正确访问方式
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

  const result = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;

      // 检查 pinia 结构
      const piniaKeys = Object.keys(pinia);
      const hasStores = !!pinia._stores;
      const storesSize = pinia._stores ? pinia._stores.size : 'N/A';

      // 尝试获取 store
      let storeInfo = {};
      if (pinia._stores) {
        for (const [key, store] of pinia._stores) {
          storeInfo[key] = Object.keys(store).filter(k => !k.startsWith('$') && !k.startsWith('_')).slice(0, 10);
        }
      }

      // 也检查 $pinia._s
      const hasS = !!pinia._s;
      const sSize = pinia._s ? pinia._s.size : 'N/A';

      return JSON.stringify({
        piniaKeys: piniaKeys,
        hasStores: hasStores,
        storesSize: storesSize,
        hasS: hasS,
        sSize: sSize,
        storeInfo: storeInfo,
      });
    })()
  `);
  console.log(result.result.value);

  ws.close();
})();
