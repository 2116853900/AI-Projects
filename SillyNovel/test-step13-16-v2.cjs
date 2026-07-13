// 步骤13-16 v2: 使用 theater store 的正确 API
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
      const ts = pinia._s.get('theater');

      // 获取所有角色
      await cs.loadCharacters();
      const allChars = cs.characters || [];
      const mirrorNames = ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'];
      const mirrorChars = allChars.filter(c => mirrorNames.includes(c.name));

      // 设置推演模式(god)
      ts.setMode('god');

      // 设置场景上下文
      ts.sceneContext = {
        chapter: '追捕与对峙',
        location: '第二看守所办公室',
        presentCharacters: mirrorChars.map(c => c.name),
        recentEvents: ['白冰展示了镜像模拟的威力，所有人陷入沉默'],
      };

      // 清空旧消息
      ts.messages = [];

      return JSON.stringify({
        success: true,
        mirrorCharsAvailable: mirrorChars.length,
        mirrorCharNames: mirrorChars.map(c => c.name),
        mode: ts.mode,
        sceneSet: !!ts.sceneContext,
        sceneLocation: ts.sceneContext?.location,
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
        const cs = pinia._s.get('character');
        const ws = pinia._s.get('writing');
        const ts = pinia._s.get('theater');

        // 重新加载角色(防止状态丢失)
        await cs.loadCharacters();
        const allChars = cs.characters || [];
        const mirrorNames = ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'];
        const mirrorChars = allChars.filter(c => mirrorNames.includes(c.name));

        // 确保 mode 是 god
        ts.setMode('god');

        // 调用 sendMessage
        const godCommand = ${JSON.stringify(godCommand1)};
        await ts.sendMessage(godCommand, mirrorChars);

        // 等待一下,让 messages 更新
        await new Promise(r => setTimeout(r, 500));

        const newMessages = ts.messages.filter(m => m.role === 'assistant');
        return JSON.stringify({
          success: newMessages.length > 0,
          messageCount: ts.messages.length,
          assistantCount: newMessages.length,
          messages: newMessages.map(m => ({
            speaker: m.speaker,
            content: m.content?.substring(0, 500),
            role: m.role,
          })),
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 800) });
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
        const cs = pinia._s.get('character');
        const ts = pinia._s.get('theater');

        await cs.loadCharacters();
        const allChars = cs.characters || [];
        const mirrorNames = ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'];
        const mirrorChars = allChars.filter(c => mirrorNames.includes(c.name));

        ts.setMode('god');

        const godCommand = ${JSON.stringify(godCommand2)};
        await ts.sendMessage(godCommand, mirrorChars);

        await new Promise(r => setTimeout(r, 500));

        const allAssistant = ts.messages.filter(m => m.role === 'assistant');
        // 只取本轮新增的(最后几条)
        const recentCount = Math.min(3, allAssistant.length);
        const recentMessages = allAssistant.slice(-recentCount);
        return JSON.stringify({
          success: recentMessages.length > 0,
          totalMessages: ts.messages.length,
          totalAssistant: allAssistant.length,
          recentMessages: recentMessages.map(m => ({
            speaker: m.speaker,
            content: m.content?.substring(0, 500),
          })),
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
        const ts = pinia._s.get('theater');
        const ws = pinia._s.get('writing');

        const beforeLen = (ws.editorContent || '').length;

        // 调用 store 的 insertToEditor 方法
        ts.insertToEditor();

        await new Promise(r => setTimeout(r, 300));
        const afterLen = (ws.editorContent || '').length;

        // 取最后插入的内容预览
        const inserted = (ws.editorContent || '').substring(beforeLen);

        return JSON.stringify({
          success: afterLen > beforeLen,
          beforeLen,
          afterLen,
          insertedLength: afterLen - beforeLen,
          insertedPreview: inserted.substring(0, 600),
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `);
  console.log('插入结果:', insertResult.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 13-16 v2 完成');
})();
