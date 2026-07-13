// 调整配置并重新蒸馏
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

  async function evaluate(expr, timeoutMs = 600000) {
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

  // 设置 maxConcurrency=3, timeout=300秒
  console.log('=== 设置 apiConfig (timeout=300s, maxConcurrency=3) ===');
  const configResult = await evaluate(`
    (async () => {
      let config = await window.silly.settings.get('apiConfig');
      if (!config || typeof config !== 'object') config = {};
      config.timeout = 300000;
      config.maxConcurrency = 3;
      config.endpoint = config.endpoint || config.apiEndpoint || 'https://api.deepseek.com/v1';
      config.model = config.model || config.modelName || 'deepseek-chat';
      await window.silly.settings.set('apiConfig', config);
      const newConfig = await window.silly.settings.get('apiConfig');
      return JSON.stringify({
        timeout: newConfig.timeout,
        maxConcurrency: newConfig.maxConcurrency,
        model: newConfig.model,
      });
    })()
  `);
  console.log(configResult.result.value);

  // 蒸馏
  console.log('\n=== 蒸馏《镜子》全文 (timeout=300s, concurrency=3) ===');
  console.log('开始蒸馏...');
  const startTime = Date.now();

  const distillResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const cs = pinia._s.get('character');
        const ws = pinia._s.get('writing');

        const text = ws.editorContent;
        if (!text || text.length < 1000) {
          return JSON.stringify({ success: false, error: '编辑器内容为空', textLength: text?.length || 0 });
        }

        const preview = await cs.runDistill(text);
        return JSON.stringify({
          success: true,
          textLength: text.length,
          previewCount: preview?.length || 0,
          previewNames: preview?.map(c => c.name) || [],
          previewRoles: preview?.map(c => c.role) || [],
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `, 900000);  // 15 分钟超时

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`蒸馏耗时: ${elapsed} 秒`);
  console.log('蒸馏结果:', distillResult.result.value);

  // 如果蒸馏成功，检查质量并保存
  const result = JSON.parse(distillResult.result.value);
  if (result.success && result.previewCount > 0) {
    console.log('\n=== 蒸馏成功，检查质量并保存 ===');
    const saveResult = await evaluate(`
      (async () => {
        try {
          const app = document.querySelector('#app').__vue_app__;
          const pinia = app.config.globalProperties.$pinia;
          const cs = pinia._s.get('character');
          const ws = pinia._s.get('writing');

          const previews = cs.distillState?.previewCharacters || [];
          const selectedIds = previews.map(c => c.id);

          await cs.saveDistillResults(selectedIds);
          await cs.loadCharacters();

          return JSON.stringify({
            success: true,
            savedCount: selectedIds.length,
            projectId: ws.currentProjectId,
            totalCharactersAfter: cs.characters?.length || 0,
            characterNames: cs.characters?.map(c => c.name) || [],
          });
        } catch(e) {
          return JSON.stringify({ success: false, error: e.message });
        }
      })()
    `);
    console.log('保存结果:', saveResult.result.value);

    await new Promise(r => setTimeout(r, 3000));

    // 检查世界书映射
    console.log('\n=== 检查世界书映射 ===');
    const wbResult = await evaluate(`
      (async () => {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const wbs = pinia._s.get('worldbook');
        const ws = pinia._s.get('writing');
        await wbs.loadEntries(ws.currentProjectId);
        const entries = wbs.entries || [];
        return JSON.stringify({
          totalEntries: entries.length,
          entries: entries.map(e => ({
            title: e.title,
            injectPos: e.injectPos,
            priority: e.priority,
            keywords: e.keywords?.slice(0, 5),
            contentPreview: e.content?.substring(0, 80) || '',
          })),
        }, null, 2);
      })()
    `);
    console.log('世界书条目:', wbResult.result.value);
  }

  ws.close();
  console.log('\n[DONE]');
})();
