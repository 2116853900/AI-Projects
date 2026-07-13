// 步骤 2 修正: 用正确的 UTF-8 解码方式设置编辑器内容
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
  console.log(`[INFO] 《镜子》全文 UTF-8 字符数: ${charCount}`);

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

  // 用正确的 UTF-8 解码方式设置编辑器内容
  const encoded = Buffer.from(novelText, 'utf-8').toString('base64');

  const setResult = await evaluate(`
    (async () => {
      try {
        // 正确的 UTF-8 base64 解码
        const binaryStr = atob("${encoded}");
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
        const text = new TextDecoder('utf-8').decode(bytes);

        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const writingStore = pinia._s.get('writing');

        // 设置编辑器内容
        writingStore.setEditorContent(text);
        await new Promise(r => setTimeout(r, 1000));

        const editorLen = writingStore.editorContent?.length || 0;
        const wordCount = writingStore.wordCount || 0;

        // 检查内容前100字符是否为正确中文
        const preview = writingStore.editorContent?.substring(0, 100) || '';

        // 检查 UI 字数显示
        const bodyText = document.body.innerText;
        const wordMatches = bodyText.match(/字数[\\s\\S]{0,20}/g);

        return JSON.stringify({
          success: true,
          inputLength: text.length,
          editorLength: editorLen,
          storeWordCount: wordCount,
          contentPreview: preview,
          uiWordDisplay: wordMatches ? wordMatches.slice(0, 3) : 'not found',
          match: editorLen === text.length,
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
