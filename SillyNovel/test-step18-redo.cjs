// 步骤18 重试: L3重度去AI味
const http = require('http');

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch(e) { reject(e); } });
    }).on('error', reject);
  });
}

(async () => {
  const targets = await getTargets();
  const main = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'));
  const ws = new WebSocket(main.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };
  await new Promise((resolve) => ws.onopen = resolve);

  async function evaluate(expr, timeoutMs = 300000) {
    const id = ++msgId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP 超时 ' + timeoutMs + 'ms')), timeoutMs);
      pending.set(id, {
        resolve: (r) => { clearTimeout(timer); resolve(r); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  // 确认当前 humanityLevel
  console.log('=== 确认 humanityLevel ===');
  const checkLevel = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const settings = pinia._s.get('settings');
      const ws = pinia._s.get('writing');
      // 显式设置
      settings.humanityLevel = 'heavy';
      ws.humanityLevel = 'heavy';
      // 持久化
      try {
        const apiConfig = await window.silly.settings.get('apiConfig') || {};
        apiConfig.humanityLevel = 'heavy';
        await window.silly.settings.set('humanityLevel', 'heavy');
      } catch(e) {}
      return JSON.stringify({
        settingsHumanity: settings.humanityLevel,
        writingHumanity: ws.humanityLevel,
        editorLen: (ws.editorContent || '').length,
      });
    })()
  `);
  console.log('当前状态:', checkLevel.result.value);

  // 重度模式下续写
  console.log('\n=== 重度模式续写 ===');
  const heavyResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        const beforeLen = (ws.editorContent || '').length;

        // 调用续写
        const ret = await ws.continueWriting();
        await new Promise(r => setTimeout(r, 500));

        const afterLen = (ws.editorContent || '').length;
        const newContent = (ws.editorContent || '').substring(beforeLen);

        // 分析
        const sentences = newContent.split(/[。！？\\n]/).filter(s => s.trim());
        const avgLen = sentences.length > 0 ? sentences.reduce((s, x) => s + x.length, 0) / sentences.length : 0;
        const longSentences = sentences.filter(s => s.length > 30).length;
        const shortSentences = sentences.filter(s => s.length > 0 && s.length < 10).length;
        const connectorWords = (newContent.match(/然后|接着|于是|因此|所以|然而|但是/g) || []).length;

        return JSON.stringify({
          success: afterLen > beforeLen,
          beforeLen,
          afterLen,
          addedLength: afterLen - beforeLen,
          preview: newContent.substring(0, 1200),
          analysis: {
            sentenceCount: sentences.length,
            avgSentenceLength: avgLen.toFixed(1),
            longSentences,
            shortSentences,
            connectorWordCount: connectorWords,
            hasVariedLength: longSentences > 0 && shortSentences > 0,
            lowConnectorDensity: connectorWords < Math.max(1, sentences.length / 3),
          },
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 800) });
      }
    })()
  `, 300000);
  console.log('重度续写结果:', heavyResult.result.value);

  ws.close();
  console.log('\n[DONE]');
})();
