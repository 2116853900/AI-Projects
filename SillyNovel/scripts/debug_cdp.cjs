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

  // 简单的 evaluate 测试
  const r1 = await send('Runtime.evaluate', {
    expression: '1 + 1',
    returnByValue: true
  });
  console.log('Test 1+1:', JSON.stringify(r1, null, 2));

  const r2 = await send('Runtime.evaluate', {
    expression: 'typeof window.silly',
    returnByValue: true
  });
  console.log('typeof window.silly:', JSON.stringify(r2, null, 2));

  const r3 = await send('Runtime.evaluate', {
    expression: 'typeof window.__app__',
    returnByValue: true
  });
  console.log('typeof window.__app__:', JSON.stringify(r3, null, 2));

  const r4 = await send('Runtime.evaluate', {
    expression: 'document.readyState',
    returnByValue: true
  });
  console.log('document.readyState:', JSON.stringify(r4, null, 2));

  const r5 = await send('Runtime.evaluate', {
    expression: 'document.title',
    returnByValue: true
  });
  console.log('document.title:', JSON.stringify(r5, null, 2));

  ws.close();
})().catch(e => { console.error(e.message); process.exit(1); });
