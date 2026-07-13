const WebSocket = globalThis.WebSocket;

(async () => {
  const r = await fetch('http://localhost:9222/json');
  const t = (await r.json()).find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('timeout')), 10000);
  });

  let id = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error('timeout')); } }, 30000);
  });

  // 正确的 evaluate：send 返回 msg.result，然后提取 result.result.value
  const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true
  }).then(r => {
    console.log('DEBUG evaluate raw:', JSON.stringify(r).substring(0, 300));
    if (r.exceptionDetails) throw new Error('Eval failed: ' + r.exceptionDetails.exception?.description);
    return r.result?.value;
  });

  // 1. 检查 window.silly
  const sillyType = await evaluate('typeof window.silly', false);
  console.log('typeof window.silly:', sillyType);

  // 2. 检查 window.silly.settings
  const settingsType = await evaluate('typeof window.silly.settings', false);
  console.log('typeof window.silly.settings:', settingsType);

  // 3. 调用 settings.get('apiConfig')
  const apiConfig = await evaluate(`(async () => {
    try {
      const result = await window.silly.settings.get('apiConfig');
      return {
        hasResult: !!result,
        apiKeyLength: result?.apiKey ? result.apiKey.length : 0,
        apiKeyPrefix: result?.apiKey ? result.apiKey.substring(0, 15) + '...' : '(empty)',
        endpoint: result?.apiEndpoint || '(none)',
        model: result?.modelName || '(none)',
        provider: result?.provider || '(none)'
      };
    } catch (e) {
      return { error: e.message };
    }
  })()`);
  console.log('settings.get(apiConfig):', JSON.stringify(apiConfig, null, 2));

  // 4. 调用 loadFromIPC 并检查 store
  const afterLoad = await evaluate(`(async () => {
    const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
    if (!s) return { error: 'no settings store' };
    try {
      await s.loadFromIPC();
      await new Promise(r => setTimeout(r, 500));
      return {
        apiKeyLength: s.apiKey ? s.apiKey.length : 0,
        apiKeyPrefix: s.apiKey ? s.apiKey.substring(0, 15) + '...' : '(empty)',
        endpoint: s.apiEndpoint,
        model: s.modelName,
        provider: s.provider,
        humanityLevel: s.humanityLevel
      };
    } catch (e) {
      return { error: e.message };
    }
  })()`);
  console.log('After loadFromIPC:', JSON.stringify(afterLoad, null, 2));

  ws.close();
})().catch(e => { console.error(e.message); process.exit(1); });
