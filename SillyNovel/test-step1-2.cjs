// 步骤 1-2: 创建项目 + 粘贴《镜子》全文 + 验证字数统计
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
  // 读取《镜子》全文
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

  // 步骤 1: 创建项目"镜子深度验证"
  console.log('\n=== 步骤 1: 创建项目"镜子深度验证" ===');
  const createResult = await evaluate(`
    (async () => {
      try {
        const result = await window.silly.project.create({ name: '镜子深度验证' });
        return JSON.stringify({ success: true, result });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack });
      }
    })()
  `);
  console.log('创建项目结果:', createResult.result.value);

  // 等待项目切换
  await new Promise(r => setTimeout(r, 2000));

  // 步骤 2: 设置编辑器内容为《镜子》全文
  console.log('\n=== 步骤 2: 粘贴《镜子》全文到编辑器 ===');

  // 先将文本设置到全局变量，避免长字符串传递问题
  // 使用 base64 编码避免特殊字符问题
  const encoded = Buffer.from(novelText).toString('base64');
  console.log(`[INFO] Base64 编码长度: ${encoded.length}`);

  // 分块设置文本（避免 CDP 消息过大）
  // 先设置全局变量
  const setGlobalResult = await evaluate(`
    (async () => {
      try {
        // 解码 base64 文本
        const text = atob("${encoded}");
        // 获取 Pinia store 实例
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const writingStore = pinia._stores.get('writing');
        if (!writingStore) return JSON.stringify({ success: false, error: 'writing store not found' });

        // 设置编辑器内容
        writingStore.setEditorContent(text);

        // 等待一下让 Vue 更新
        await new Promise(r => setTimeout(r, 500));

        // 获取字数统计
        const wordCount = writingStore.wordCount || writingStore.editorContent?.length || 0;
        const editorLen = writingStore.editorContent?.length || 0;

        return JSON.stringify({
          success: true,
          inputLength: text.length,
          editorLength: editorLen,
          wordCount: wordCount,
          match: Math.abs(editorLen - text.length) < 10,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack });
      }
    })()
  `);
  console.log('设置编辑器结果:', setGlobalResult.result.value);

  // 检查字数显示
  await new Promise(r => setTimeout(r, 1000));
  const uiCheck = await evaluate(`
    (async () => {
      // 检查页面上显示的字数
      const bodyText = document.body.innerText;
      const wordMatch = bodyText.match(/字数\\s*(\\d+)/);
      const wordDisplay = wordMatch ? wordMatch[1] : 'not found';

      // 也检查 store 中的数据
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const writingStore = pinia._stores.get('writing');

      return JSON.stringify({
        wordDisplay: wordDisplay,
        storeEditorLength: writingStore?.editorContent?.length || 0,
        storeWordCount: writingStore?.wordCount || 'N/A',
        hash: location.hash,
      });
    })()
  `);
  console.log('UI 字数显示:', uiCheck.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 1-2 完成');
})();
