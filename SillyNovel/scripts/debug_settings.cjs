// 直接检查 IPC settings.get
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

    // 检查 window.silly.settings 是否存在
    const sillyCheck = await evaluate(`(() => {
      const s = window.silly;
      if (!s) return { error: 'window.silly not found' };
      return {
        hasSilly: true,
        hasSettings: !!s.settings,
        settingsKeys: s.settings ? Object.keys(s.settings) : [],
        hasGet: s.settings ? typeof s.settings.get : 'N/A'
      };
    })()`, false);
    console.log('[1] window.silly check:', JSON.stringify(sillyCheck, null, 2));

    // 调用 settings.get('apiConfig')
    const apiConfig = await evaluate(`(async () => {
      try {
        const result = await window.silly.settings.get('apiConfig');
        return {
          success: true,
          hasResult: !!result,
          apiKeyLength: result?.apiKey ? result.apiKey.length : 0,
          apiKeyPrefix: result?.apiKey ? result.apiKey.substring(0, 15) + '...' : '(empty)',
          endpoint: result?.apiEndpoint || result?.endpoint || '(none)',
          model: result?.modelName || result?.model || '(none)',
          provider: result?.provider || '(none)',
          fullResult: JSON.stringify(result).substring(0, 300)
        };
      } catch (e) {
        return { success: false, error: e.message };
      }
    })()`);
    console.log('[2] settings.get(apiConfig):', JSON.stringify(apiConfig, null, 2));

    // 手动调用 loadFromIPC 并检查结果
    const loadResult = await evaluate(`(async () => {
      const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
      if (!s) return { error: 'no settings store' };
      try {
        await s.loadFromIPC();
        await new Promise(r => setTimeout(r, 500));
        return {
          success: true,
          apiKeyLength: s.apiKey ? s.apiKey.length : 0,
          apiKeyPrefix: s.apiKey ? s.apiKey.substring(0, 15) + '...' : '(empty)',
          endpoint: s.apiEndpoint,
          model: s.modelName,
          provider: s.provider,
          humanityLevel: s.humanityLevel
        };
      } catch (e) {
        return { success: false, error: e.message };
      }
    })()`);
    console.log('[3] After loadFromIPC:', JSON.stringify(loadResult, null, 2));

    ws.close();
  } catch (e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
})();
