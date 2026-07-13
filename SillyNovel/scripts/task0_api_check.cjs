// Task 0: API 连通性预验证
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
      setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error(method + ' timeout')); } }, 60000);
    });

    const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
      expression: expr, awaitPromise, returnByValue: true
    }).then(r => {
      if (r.exceptionDetails) throw new Error('Eval failed: ' + r.exceptionDetails.exception?.description);
      return r.result.value;
    });

    // 等待 Vue app 就绪（最多 60 秒）
    let appReady = false;
    for (let i = 0; i < 60; i++) {
      appReady = await evaluate(`(() => {
        if (!window.__app__) {
          const el = document.querySelector('#app');
          if (el && el.__vue_app__) { window.__app__ = el.__vue_app__; return true; }
          return false;
        }
        return true;
      })()`, false);
      if (appReady) break;
      await new Promise(r => setTimeout(r, 1000));
    }
    if (!appReady) { console.log('APP_NOT_READY'); process.exit(1); }
    console.log('[0.1] Vue app ready');

    // 检查 settings store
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
    console.log('[0.2] API Status:', JSON.stringify(apiStatus, null, 2));

    if (!apiStatus.hasApiKey) {
      console.log('[0.3] SKIP: API Key not loaded in store');
      process.exit(1);
    }

    // 执行简单续写测试
    console.log('[0.3] Testing continue writing...');
    const writeResult = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
      // 切换到写作路由
      window.location.hash = '#/';
      await new Promise(r => setTimeout(r, 1500));
      // 设置测试文本
      ws.setEditorContent('夜幕降临，城市的灯光开始闪烁。');
      await new Promise(r => setTimeout(r, 500));
      // 调用续写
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

    console.log('[0.4] Continue Writing Result:', JSON.stringify(writeResult, null, 2));

    ws.close();

    if (writeResult.success) {
      console.log('\\n=== Task 0: API 连通性预验证 ✅ PASS ===');
      console.log(`  - API Key: ${apiStatus.apiKeyPrefix} (length=${apiStatus.apiKeyLength})`);
      console.log(`  - Endpoint: ${apiStatus.endpoint}`);
      console.log(`  - Model: ${apiStatus.model}`);
      console.log(`  - 续写测试: 新增 ${writeResult.addedChars} 字符`);
      console.log(`  - 生成内容预览: ${writeResult.afterContentPreview}...`);
      console.log(`  - 生成内容结尾: ...${writeResult.afterContentTail}`);
    } else {
      console.log('\\n=== Task 0: API 连通性预验证 ❌ FAIL ===');
      console.log(`  - Error: ${writeResult.error || '续写未生成内容'}`);
    }
  } catch (e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
})();
