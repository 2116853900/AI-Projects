// 步骤7-9: 从文本提取设定 + 批量导入 + 抽查触发词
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

  // === 步骤7: 从文本提取设定 ===
  console.log('=== 步骤7: 从文本提取设定 ===');
  console.log('调用 worldbook.extractFromText...');
  const extractResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const wbs = pinia._s.get('worldbook');
        const ws = pinia._s.get('writing');

        const text = ws.editorContent;
        if (!text || text.length < 1000) {
          return JSON.stringify({ success: false, error: '编辑器内容为空' });
        }

        const count = await wbs.extractFromText(text, ws.currentProjectId);
        return JSON.stringify({
          success: true,
          extractedCount: count,
          textLength: text.length,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `, 300000);
  console.log('提取结果:', extractResult.result.value);

  await new Promise(r => setTimeout(r, 2000));

  // === 步骤8: 检查导入后的世界书条目 ===
  console.log('\n=== 步骤8: 检查导入后的世界书条目 ===');
  const wbCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const wbs = pinia._s.get('worldbook');
      const ws = pinia._s.get('writing');
      await wbs.loadEntries(ws.currentProjectId);
      const entries = wbs.entries || [];

      // 分类统计
      const charEntries = entries.filter(e => e.id?.startsWith('char-wb-'));
      const extractedEntries = entries.filter(e => !e.id?.startsWith('char-wb-'));

      return JSON.stringify({
        totalEntries: entries.length,
        charMappedEntries: charEntries.length,
        extractedEntries: extractedEntries.length,
        extractedDetails: extractedEntries.map(e => ({
          id: e.id?.substring(0, 25),
          title: e.title,
          injectPos: e.injectPos,
          priority: e.priority,
          keywords: e.keywords,
          contentLength: e.content?.length || 0,
          contentPreview: e.content?.substring(0, 120) || '',
        })),
      }, null, 2);
    })()
  `);
  console.log(wbCheck.result.value);

  // === 步骤9: 抽查触发词 ===
  console.log('\n=== 步骤9: 抽查3条提取的设定触发词 ===');
  const triggerCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const wbs = pinia._s.get('worldbook');
      const entries = wbs.entries || [];
      const extractedEntries = entries.filter(e => !e.id?.startsWith('char-wb-'));

      // 抽查包含特定关键词的条目
      const checks = ['超弦', '计算机', '第二看守所', '蓝浪', '镜像', '液氮'];
      const results = checks.map(keyword => {
        const matching = extractedEntries.filter(e =>
          (e.title && e.title.includes(keyword)) ||
          (e.keywords && e.keywords.some(k => k.includes(keyword))) ||
          (e.content && e.content.includes(keyword))
        );
        return {
          keyword: keyword,
          matchCount: matching.length,
          matches: matching.map(e => ({
            title: e.title,
            keywords: e.keywords,
          })),
        };
      });

      return JSON.stringify({
        checks: results,
        allExtractedTitles: extractedEntries.map(e => e.title),
      }, null, 2);
    })()
  `);
  console.log(triggerCheck.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 7-9 完成');
})();
