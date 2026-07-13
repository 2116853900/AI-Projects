// Task 0: API 连通性预验证（修正版 - 先调用 loadFromIPC）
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
      pending.get(m.id)(m.result);  // 返回 msg.result 而不是 msg
      pending.delete(m.id);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error(method + ' timeout')); } }, 120000);
  });

  const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true
  }).then(r => {
    if (r.exceptionDetails) throw new Error('Eval failed: ' + r.exceptionDetails.exception?.description);
    return r.result?.value;
  });

  // 1. 调用 loadFromIPC 加载配置
  console.log('[0.1] 调用 loadFromIPC()...');
  const loadResult = await evaluate(`(async () => {
    const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
    if (!s) return { error: 'no settings store' };
    try {
      await s.loadFromIPC();
      await new Promise(r => setTimeout(r, 500));
      return {
        success: true,
        apiKeyLength: s.apiKey ? s.apiKey.length : 0,
        apiKeyPrefix: s.apiKey ? s.apiKey.substring(0, 12) + '...' : '(empty)',
        endpoint: s.apiEndpoint,
        model: s.modelName,
        provider: s.provider,
        humanityLevel: s.humanityLevel
      };
    } catch (e) {
      return { success: false, error: e.message };
    }
  })()`);
  console.log('[0.2] API Status:', JSON.stringify(loadResult, null, 2));

  if (!loadResult.success || loadResult.apiKeyLength === 0) {
    console.log('[0.3] FAIL: API Key 未加载');
    ws.close();
    process.exit(1);
  }

  // 2. 执行简单续写测试
  console.log('[0.3] 执行续写测试...');
  const writeResult = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    // 切换到写作路由
    window.location.hash = '#/';
    await new Promise(r => setTimeout(r, 1500));
    // 设置测试文本
    ws.setEditorContent('夜幕降临，城市的灯光开始闪烁。');
    await new Promise(r => setTimeout(r, 500));
    const beforeLen = (ws.editorContent || '').length;
    const beforeContent = ws.editorContent || '';
    try {
      await ws.continueWriting();
      const afterContent = ws.editorContent || '';
      const afterLen = afterContent.length;
      return {
        success: afterLen > beforeLen,
        beforeLen,
        afterLen,
        addedChars: afterLen - beforeLen,
        beforeContent: beforeContent.substring(0, 50),
        afterContentPreview: afterContent.substring(0, 200),
        afterContentTail: afterContent.substring(Math.max(0, afterLen - 100))
      };
    } catch (e) {
      return { success: false, error: e.message };
    }
  })()`);

  console.log('[0.4] 续写结果:', JSON.stringify(writeResult, null, 2));

  ws.close();

  if (writeResult.success) {
    console.log('\n=== Task 0: API 连通性预验证 ✅ PASS ===');
    console.log('  API Key: ' + loadResult.apiKeyPrefix + ' (length=' + loadResult.apiKeyLength + ')');
    console.log('  Endpoint: ' + loadResult.endpoint);
    console.log('  Model: ' + loadResult.model);
    console.log('  续写测试: 新增 ' + writeResult.addedChars + ' 字符');
    console.log('  生成预览: ' + writeResult.afterContentPreview + '...');
  } else {
    console.log('\n=== Task 0: API 连通性预验证 ❌ FAIL ===');
    console.log('  Error: ' + (writeResult.error || '续写未生成内容'));
  }
})().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
