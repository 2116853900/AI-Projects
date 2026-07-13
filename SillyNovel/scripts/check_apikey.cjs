// 检查 API Key 是否已配置
const WebSocket = globalThis.WebSocket;

(async () => {
  try {
    const r = await fetch('http://localhost:9222/json');
    const targets = await r.json();
    const page = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'));
    if (!page) { console.log('NO_PAGE_TARGET'); return; }

    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = rej;
      setTimeout(() => rej(new Error('timeout')), 5000);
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

    const evaluate = (expr) => new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, res);
      ws.send(JSON.stringify({
        id: i,
        method: 'Runtime.evaluate',
        params: { expression: expr, returnByValue: true, awaitPromise: true }
      }));
      setTimeout(() => {
        if (pending.has(i)) { pending.delete(i); rej(new Error('eval timeout')); }
      }, 10000);
    });

    const result = await evaluate(`(() => {
      const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
      if (!s) return { error: 'no settings store' };
      const cfg = s.apiConfig || s.config || {};
      const allKeys = Object.keys(s).filter(k => !k.startsWith('_'));
      return {
        hasApiKey: !!(cfg.apiKey && cfg.apiKey.length > 10),
        apiKeyLength: cfg.apiKey ? cfg.apiKey.length : 0,
        apiKeyPrefix: cfg.apiKey ? cfg.apiKey.substring(0, 12) + '...' : '(empty)',
        endpoint: cfg.endpoint || cfg.baseURL || '(default)',
        model: cfg.model || '(default)',
        provider: cfg.provider || '(default)',
        allSettingsKeys: allKeys
      };
    })()`);

    console.log(JSON.stringify(result.result?.value || result, null, 2));
    ws.close();
  } catch (e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
})();
