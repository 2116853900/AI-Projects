const f = async () => {
  const r = await fetch('http://localhost:9222/json');
  const t = await r.json();
  const p = t.find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  if (!p) { console.log('NO_PAGE'); process.exit(1); }
  const ws = new WebSocket(p.webSocketDebuggerUrl);
  await new Promise(res => ws.onopen = res);
  let id = 0;
  const pend = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise(res => {
    const i = ++id;
    pend.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  // Check for Vue app instance on the root element
  const expr = `JSON.stringify({
    hasVueApp: !!(document.querySelector('#app') && document.querySelector('#app').__vue_app__),
    hasWindowApp: typeof window.__app__,
    vueDevtools: typeof window.__VUE_DEVTOOLS_GLOBAL_HOOK__,
    silly: typeof window.silly,
    piniaKeys: (document.querySelector('#app') && document.querySelector('#app').__vue_app__ && document.querySelector('#app').__vue_app__.config && document.querySelector('#app').__vue_app__.config.globalProperties && document.querySelector('#app').__vue_app__.config.globalProperties.$pinia) ? Array.from(document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.keys()) : null
  })`;
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  console.log(res.result?.result?.value);
  process.exit(0);
};
f();
