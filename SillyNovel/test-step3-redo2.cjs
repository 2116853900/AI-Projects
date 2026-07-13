// 步骤3重做: 蒸馏全文（180秒超时，并发1）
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

  console.log('=== 步骤3: 蒸馏《镜子》全文（180秒超时，并发1） ===');
  console.log('开始蒸馏（可能需要 3-5 分钟）...');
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
          return JSON.stringify({ success: false, error: '编辑器内容为空或过短', textLength: text?.length || 0 });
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
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 800) });
      }
    })()
  `, 600000);  // 10 分钟超时

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`蒸馏耗时: ${elapsed} 秒`);
  console.log('蒸馏结果:', distillResult.result.value);

  // 检查预览详情
  console.log('\n=== 蒸馏预览详情 ===');
  const previewDetail = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const cs = pinia._s.get('character');
      const previews = cs.distillState?.previewCharacters || [];

      return JSON.stringify({
        count: previews.length,
        details: previews.map(c => ({
          name: c.name,
          role: c.role,
          id: c.id,
          fieldGroupCount: c.fieldGroups?.length || 0,
          fieldGroupKeys: c.fieldGroups?.map(f => f.fieldKey) || [],
          hasSecrets: !!(c.secrets && c.secrets.length > 0),
          secretCount: c.secrets?.length || 0,
          hasSceneSlices: !!(c.sceneSlices && c.sceneSlices.length > 0),
          sceneSliceCount: c.sceneSlices?.length || 0,
          hasDialogueExamples: !!(c.dialogueExamples && c.dialogueExamples.length > 0),
          dialogueCount: c.dialogueExamples?.length || 0,
          keywords: c.keywords || [],
          ambiguities: c.ambiguities || [],
        })),
      }, null, 2);
    })()
  `);
  console.log(previewDetail.result.value);

  ws.close();
  console.log('\n[DONE]');
})();
