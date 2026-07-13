// 步骤17-18: 续写验证世界书动态注入 + L3重度去AI味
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

  // === 步骤17: 续写验证世界书动态注入 ===
  console.log('=== 步骤17: 续写验证世界书动态注入 ===');

  // 先确认当前编辑器状态、世界书条目
  const preCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');
      const wb = pinia._s.get('worldbook');
      const settings = pinia._s.get('settings');

      // 加载世界书条目
      const projectId = ws.currentProjectId;
      if (wb.loadEntries) {
        try { await wb.loadEntries(projectId); } catch(e) {}
      }

      const entries = wb.entries || [];
      const keywordHits = {
        '超弦计算机': 0,
        '1207号宇宙': 0,
        '镜像纪元': 0,
        '第二看守所': 0,
      };

      for (const e of entries) {
        const content = (e.content || '') + ' ' + (e.keywords || '');
        for (const k of Object.keys(keywordHits)) {
          if (content.includes(k)) keywordHits[k]++;
        }
      }

      return JSON.stringify({
        editorContentLength: (ws.editorContent || '').length,
        editorTail: (ws.editorContent || '').slice(-500),
        worldbookCount: entries.length,
        humanityLevel: settings.humanityLevel,
        worldbookSampleKeywords: entries.slice(0, 5).map(e => ({
          name: e.name,
          keywords: e.keywords,
          injectPos: e.injectPos,
        })),
        keywordHitsInWorldbook: keywordHits,
      }, null, 2);
    })()
  `);
  console.log('预检查:', preCheck.result.value);

  // 执行续写(续写两段,通过两次调用)
  console.log('\n--- 第1次续写 ---');
  const continue1 = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        const beforeLen = (ws.editorContent || '').length;
        const result = await ws.continueWriting();
        await new Promise(r => setTimeout(r, 500));
        const afterLen = (ws.editorContent || '').length;

        const newContent = (ws.editorContent || '').substring(beforeLen);

        return JSON.stringify({
          success: afterLen > beforeLen,
          beforeLen,
          afterLen,
          addedLength: afterLen - beforeLen,
          newContentPreview: newContent.substring(0, 800),
          newContentFull: newContent.substring(0, 2000),
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 800) });
      }
    })()
  `, 300000);
  console.log('续写1结果:', continue1.result.value);

  console.log('\n--- 第2次续写 ---');
  const continue2 = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        const beforeLen = (ws.editorContent || '').length;
        const result = await ws.continueWriting();
        await new Promise(r => setTimeout(r, 500));
        const afterLen = (ws.editorContent || '').length;
        const newContent = (ws.editorContent || '').substring(beforeLen);

        // 检查续写内容中是否融入了世界书设定
        const settingsCheck = {
          '超弦计算机': newContent.includes('超弦计算机'),
          '1207号宇宙': newContent.includes('1207') || newContent.includes('1207号宇宙'),
          '镜像纪元': newContent.includes('镜像纪元'),
          '第二看守所': newContent.includes('第二看守所'),
          '白冰': newContent.includes('白冰'),
          '宋诚': newContent.includes('宋诚'),
        };

        return JSON.stringify({
          success: afterLen > beforeLen,
          beforeLen,
          afterLen,
          addedLength: afterLen - beforeLen,
          newContentPreview: newContent.substring(0, 800),
          newContentFull: newContent.substring(0, 2000),
          worldbookInjectionHits: settingsCheck,
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `, 300000);
  console.log('续写2结果:', continue2.result.value);

  // === 步骤18: L3重度去AI味 ===
  console.log('\n=== 步骤18: L3重度去AI味 ===');

  // 先把 humanityLevel 设为 heavy
  const setHeavy = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const settings = pinia._s.get('settings');
      const ws = pinia._s.get('writing');

      settings.humanityLevel = 'heavy';
      ws.humanityLevel = 'heavy';

      // 尝试通过 IPC 保存
      try {
        await window.silly.settings.set('humanityLevel', 'heavy');
      } catch(e) {}

      return JSON.stringify({
        settingsHumanity: settings.humanityLevel,
        writingHumanity: ws.humanityLevel,
      });
    })()
  `);
  console.log('设置重度:', setHeavy.result.value);

  // 重度模式下续写一段
  console.log('\n--- 重度模式续写 ---');
  const heavyContinue = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        const beforeLen = (ws.editorContent || '').length;
        const result = await ws.continueWriting();
        await new Promise(r => setTimeout(r, 500));
        const afterLen = (ws.editorContent || '').length;
        const newContent = (ws.editorContent || '').substring(beforeLen);

        // 人性化特征检查
        const sentences = newContent.split(/[。！？\n]/).filter(s => s.trim());
        const avgLen = sentences.length > 0 ? sentences.reduce((s, x) => s + x.length, 0) / sentences.length : 0;
        const longSentences = sentences.filter(s => s.length > 30).length;
        const shortSentences = sentences.filter(s => s.length > 0 && s.length < 10).length;
        const connectorWords = (newContent.match(/然后|接着|于是|因此|所以|然而|但是/g) || []).length;

        return JSON.stringify({
          success: afterLen > beforeLen,
          beforeLen,
          afterLen,
          addedLength: afterLen - beforeLen,
          newContentPreview: newContent.substring(0, 1000),
          humanityAnalysis: {
            sentenceCount: sentences.length,
            avgSentenceLength: avgLen.toFixed(1),
            longSentences,
            shortSentences,
            connectorWordCount: connectorWords,
            hasVariedLength: longSentences > 0 && shortSentences > 0,
            lowConnectorDensity: connectorWords < sentences.length / 3,
          },
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `, 300000);
  console.log('重度续写结果:', heavyContinue.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 17-18 完成');
})();
