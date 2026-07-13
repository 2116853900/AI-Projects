// 检查 window 上的全局对象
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

    // 检查 window 上的所有全局对象（与 Electron/IP有关）
    const globals = await evaluate(`(() => {
      const electronRelated = [];
      for (const key of Object.keys(window)) {
        if (key.startsWith('silly') || key.startsWith('__') || key.includes('electron') || key.includes('ipc') || key.includes('api')) {
          electronRelated.push(key);
        }
      }
      return {
        sillyExists: typeof window.silly !== 'undefined',
        sillyType: typeof window.silly,
        appExists: typeof window.__app__ !== 'undefined',
        electronKeys: electronRelated,
        windowKeys: Object.keys(window).filter(k => !k.startsWith('webkit') && !k.startsWith('chrome')).slice(0, 50)
      };
    })()`, false);
    console.log('[1] Global objects:', JSON.stringify(globals, null, 2));

    // 检查 window.silly 的详细情况
    const sillyDetail = await evaluate(`(() => {
      if (typeof window.silly === 'undefined') return { exists: false };
      return {
        exists: true,
        type: typeof window.silly,
        keys: Object.keys(window.silly),
        hasSettings: !!window.silly.settings,
        hasDb: !!window.silly.db
      };
    })()`, false);
    console.log('[2] window.silly detail:', JSON.stringify(sillyDetail, null, 2));

    // 如果 window.silly 不存在，检查是否有其他 API 暴露
    if (!sillyDetail.exists) {
      const altApi = await evaluate(`(() => {
        // 检查常见的 Electron preload 暴露方式
        return {
          hasContextBridge: typeof window.contextBridge !== 'undefined',
          hasIpcRenderer: typeof window.ipcRenderer !== 'undefined',
          hasElectron: typeof window.electron !== 'undefined',
          hasApi: typeof window.api !== 'undefined',
          hasSillyNovel: typeof window.sillyNovel !== 'undefined',
          // 检查 preload script 是否通过 contextBridge 暴露
          contextBridgeKeys: typeof window.contextBridge !== 'undefined' ? Object.keys(window.contextBridge) : []
        };
      })()`, false);
      console.log('[3] Alternative APIs:', JSON.stringify(altApi, null, 2));
    }

    ws.close();
  } catch (e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
})();
