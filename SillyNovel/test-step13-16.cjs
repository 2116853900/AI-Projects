// 步骤13-16: 交互剧场推演 + 角色一致性 + 插入正文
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

  // === 步骤13: 交互剧场设置 ===
  console.log('=== 步骤13: 交互剧场设置 ===');
  const theaterSetup = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const cs = pinia._s.get('character');
      const ws = pinia._s.get('writing');

      // 获取所有角色
      await cs.loadCharacters();
      const allChars = cs.characters || [];
      const mirrorNames = ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'];
      const mirrorChars = allChars.filter(c => mirrorNames.includes(c.name));

      // 检查 theater store
      let theaterStore = null;
      try { theaterStore = pinia._s.get('theater'); } catch(e) {}

      const theaterMethods = theaterStore ? Object.keys(theaterStore) : [];

      return JSON.stringify({
        success: true,
        mirrorCharsAvailable: mirrorChars.length,
        mirrorCharNames: mirrorChars.map(c => c.name),
        theaterStoreExists: !!theaterStore,
        theaterMethods: theaterMethods,
        theaterNamespaceExists: !!window.silly?.theater,
        theaterNamespaceMethods: window.silly?.theater ? Object.keys(window.silly.theater) : [],
      }, null, 2);
    })()
  `);
  console.log(theaterSetup.result.value);

  // === 步骤14: 推演模式 - 第一条上帝指令 ===
  console.log('\n=== 步骤14: 推演模式 - 第一条上帝指令 ===');
  const godCommand1 = '白冰打破了沉默，他犹豫了一下，像是下了很大决心似的开口说："其实，我还看到了更远的东西——三万五千年后。"';

  const simulation1 = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        // 构建推演请求
        const sceneContext = {
          chapter: '追捕与对峙',
          location: '第二看守所办公室',
          presentCharacters: ['白冰', '宋诚', '首长', '吕文明', '陈继峰'],
          recentEvents: '白冰展示了镜像模拟的威力，所有人陷入沉默',
          projectId: ws.currentProjectId,
        };

        const godCommand = ${JSON.stringify(godCommand1)};

        // 调用 theater IPC
        const result = await window.silly.theater.simulate({
          sceneContext: sceneContext,
          godCommand: godCommand,
          mode: 'inquiry',
          projectId: ws.currentProjectId,
        });

        return JSON.stringify({
          success: result?.success || false,
          error: result?.error || null,
          responses: result?.responses || result?.messages || [],
          responseCount: (result?.responses || result?.messages || []).length,
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `, 300000);
  console.log('推演结果1:', simulation1.result.value);

  // === 步骤15: 第二条上帝指令 ===
  console.log('\n=== 步骤15: 第二条上帝指令 ===');
  const godCommand2 = '首长缓缓站起身，走到窗边，背对着所有人。良久，他才说了一句话。';

  const simulation2 = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        const sceneContext = {
          chapter: '追捕与对峙',
          location: '第二看守所办公室',
          presentCharacters: ['白冰', '宋诚', '首长', '吕文明', '陈继峰'],
          recentEvents: '白冰提到三万五千年后的未来',
          projectId: ws.currentProjectId,
        };

        const godCommand = ${JSON.stringify(godCommand2)};

        const result = await window.silly.theater.simulate({
          sceneContext: sceneContext,
          godCommand: godCommand,
          mode: 'inquiry',
          projectId: ws.currentProjectId,
        });

        return JSON.stringify({
          success: result?.success || false,
          error: result?.error || null,
          responses: result?.responses || result?.messages || [],
          responseCount: (result?.responses || result?.messages || []).length,
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `, 300000);
  console.log('推演结果2:', simulation2.result.value);

  // === 步骤16: 插入正文 ===
  console.log('\n=== 步骤16: 插入正文 ===');
  const insertResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');
        const theaterStore = pinia._s.get('theater');

        // 获取推演历史
        const history = theaterStore?.history || [];
        if (history.length === 0) {
          return JSON.stringify({ success: false, error: '无推演历史' });
        }

        // 构建插入文本
        let insertText = '';
        const lastEntry = history[history.length - 1];
        if (lastEntry?.responses) {
          for (const resp of lastEntry.responses) {
            const speaker = resp.speaker || resp.character || '?';
            const text = resp.text || resp.content || '';
            insertText += '**' + speaker + '**：' + text + '\\n\\n';
          }
        }

        if (!insertText) {
          return JSON.stringify({ success: false, error: '推演响应为空' });
        }

        // 插入到编辑器
        const currentContent = ws.editorContent || '';
        const newContent = currentContent + '\\n\\n---\\n\\n## 推演内容\\n\\n' + insertText;
        ws.setEditorContent(newContent);
        ws.isDirty = true;

        return JSON.stringify({
          success: true,
          insertTextLength: insertText.length,
          insertTextPreview: insertText.substring(0, 200),
          editorContentLength: ws.editorContent.length,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `);
  console.log('插入结果:', insertResult.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 13-16 完成');
})();
