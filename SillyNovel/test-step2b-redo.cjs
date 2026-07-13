// 步骤2重做: 粘贴《镜子》全文到当前章节并保存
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

  // 1. 读取《镜子》全文
  const textPath = path.join(__dirname, 'UI', '镜子.txt');
  const fullText = fs.readFileSync(textPath, 'utf-8');
  console.log('原文长度:', fullText.length, '字符');

  // 2. 将全文 Base64 编码（UTF-8）以安全传输
  const base64 = Buffer.from(fullText, 'utf-8').toString('base64');
  console.log('Base64 长度:', base64.length);

  // 3. 通过 CDP 注入全文到编辑器并保存到当前章节
  console.log('\n=== 注入全文到编辑器并保存 ===');
  const injectResult = await evaluate(`
    (async () => {
      try {
        // 解码 Base64 为 UTF-8 字符串
        const binary = atob("${base64}");
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const text = new TextDecoder('utf-8').decode(bytes);

        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        // 设置编辑器内容
        ws.setEditorContent(text);
        ws.isDirty = true;

        // 强制保存到当前章节
        const chapterId = ws.currentChapterId;
        const projectId = ws.currentProjectId;

        if (!chapterId) {
          return JSON.stringify({ success: false, error: '无当前章节 ID', textLength: text.length });
        }

        // 直接调用 IPC 保存章节内容
        const saveResult = await window.silly.db.chapter.save({
          id: chapterId,
          projectId: projectId,
          content: text,
          wordCount: text.length,
        });

        return JSON.stringify({
          success: true,
          textLength: text.length,
          chapterId: chapterId,
          projectId: projectId,
          editorContentLength: ws.editorContent.length,
          wordCount: ws.wordCount,
          saveResult: saveResult,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `);
  console.log(injectResult.result.value);

  // 等待保存完成
  await new Promise(r => setTimeout(r, 2000));

  // 4. 验证保存
  console.log('\n=== 验证保存 ===');
  const verifyResult = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');

      // 重新加载章节列表
      await ws.loadChapters(ws.currentProjectId);

      return JSON.stringify({
        currentProjectId: ws.currentProjectId,
        currentChapterId: ws.currentChapterId,
        chaptersCount: ws.chapters?.length || 0,
        chapters: ws.chapters?.map(c => ({
          id: c.id?.substring(0, 20),
          title: c.title,
          wordCount: c.wordCount,
          contentLength: c.content?.length || 0,
        })),
        editorContentLength: ws.editorContent?.length || 0,
        editorContentPreview: ws.editorContent?.substring(0, 80) || '',
        wordCount: ws.wordCount,
        isDirty: ws.isDirty,
      }, null, 2);
    })()
  `);
  console.log(verifyResult.result.value);

  ws.close();
})();
