// 加载 settings 并验证 API Key
const WebSocket = globalThis.WebSocket;

(async () => {
  try {
    const r = await fetch('http://localhost:9222/json');
    const targets = await r.json();
    const page = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'));
    if (!page) { console.log('NO_PAGE_TARGET'); process.exit(1); }

    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = rej;
      setTimeout(() => rej(new Error('timeout')), 10000);
    });

    let id = 0;
    const pending = new Map();
    ws.onmessage = (e) => {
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
      setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error(method + ' timeout')); } }, 30000);
    });

    const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
      expression: expr, awaitPromise, returnByValue: true
    }).then(r => {
      if (r.exceptionDetails) throw new Error('Eval failed: ' + r.exceptionDetails.exception?.description);
      return r.result.value;
    });

    // 调用 loadFromIPC 加载配置
    console.log('[1] 调用 settings.loadFromIPC()...');
    const loadResult = await evaluate(`(async () => {
      const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
      if (!s) return { error: 'no settings store' };
      try {
        await s.loadFromIPC();
        return { success: true };
      } catch (e) {
        return { success: false, error: e.message };
      }
    })()`);
    console.log('[2] loadFromIPC result:', JSON.stringify(loadResult));

    await new Promise(r => setTimeout(r, 1000));

    // 重新检查 API Key
    const apiStatus = await evaluate(`(() => {
      const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
      if (!s) return { error: 'no settings store' };
      return {
        hasApiKey: !!(s.apiKey && s.apiKey.length > 10),
        apiKeyLength: s.apiKey ? s.apiKey.length : 0,
        apiKeyPrefix: s.apiKey ? s.apiKey.substring(0, 15) + '...' : '(empty)',
        endpoint: s.apiEndpoint || '(default)',
        model: s.modelName || '(default)',
        provider: s.provider || '(default)',
        humanityLevel: s.humanityLevel
      };
    })()`, false);
    console.log('[3] API Status after load:', JSON.stringify(apiStatus, null, 2));

    ws.close();
  } catch (e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
})();
