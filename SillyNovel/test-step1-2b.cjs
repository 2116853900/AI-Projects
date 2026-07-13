// 步骤 1-2 修正: 创建项目 + 粘贴《镜子》全文 + 验证字数统计
const http = require('http');
const fs = require('fs');
const path = require('path');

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
  const novelPath = path.join(__dirname, 'UI', '镜子.txt');
  const novelText = fs.readFileSync(novelPath, 'utf-8');
  const charCount = novelText.length;
  console.log(`[INFO] 《镜子》全文字符数: ${charCount}`);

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

  async function evaluate(expr) {
    const id = ++msgId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  // 检查可用 store
  const storeCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const stores = {};
      for (const [key, store] of pinia._s) {
        stores[key] = Object.keys(store).filter(k => !k.startsWith('$') && !k.startsWith('_')).slice(0, 15);
      }
      return JSON.stringify(stores);
    })()
  `);
  console.log('[INFO] 可用 stores:', storeCheck.result.value);

  // 步骤 2: 设置编辑器内容
  console.log('\n=== 步骤 2: 粘贴《镜子》全文到编辑器 ===');
  const encoded = Buffer.from(novelText).toString('base64');

  const setResult = await evaluate(`
    (async () => {
      try {
        const text = atob("${encoded}");
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const writingStore = pinia._s.get('writing');
        if (!writingStore) return JSON.stringify({ success: false, error: 'writing store not found' });

        // 保存到全局变量供后续使用
        window.__testNovelText = text;

        // 设置编辑器内容
        writingStore.setEditorContent(text);

        await new Promise(r => setTimeout(r, 1000));

        const editorLen = writingStore.editorContent?.length || 0;
        const wordCount = writingStore.wordCount || writingStore.charCount || 'N/A';

        // 也检查 UI 显示
        const bodyText = document.body.innerText;
        const wordMatch = bodyText.match(/字数\\s*(\\d+)/);

        return JSON.stringify({
          success: true,
          inputLength: text.length,
          editorLength: editorLen,
          storeWordCount: wordCount,
          uiWordDisplay: wordMatch ? wordMatch[1] : 'not found',
          match: Math.abs(editorLen - text.length) < 10,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack });
      }
    })()
  `);
  console.log('设置编辑器结果:', setResult.result.value);

  ws.close();
  console.log('\n[DONE]');
})();
