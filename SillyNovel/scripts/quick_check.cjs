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

  const eval_ = (expr) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error('timeout')); } }, 30000);
  });

  const r1 = await eval_('typeof window.silly');
  console.log('typeof window.silly:', r1.result.value);

  const r2 = await eval_("typeof window.silly === 'undefined' ? 'NOT_EXISTS' : JSON.stringify(Object.keys(window.silly))");
  console.log('window.silly keys:', r2.result.value);

  const r3 = await eval_('typeof window.__app__');
  console.log('typeof window.__app__:', r3.result.value);

  const r4 = await eval_("typeof window.silly !== 'undefined' && typeof window.silly.settings !== 'undefined' ? window.silly.settings.get('apiConfig').then(c => JSON.stringify({hasKey: !!c, apiKeyLen: c?.apiKey?.length, endpoint: c?.apiEndpoint})) : 'silly.settings not found'");
  console.log('settings.get(apiConfig):', r4.result.value);

  ws.close();
})().catch(e => { console.error(e.message); process.exit(1); });
