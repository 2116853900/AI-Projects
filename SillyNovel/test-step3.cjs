// 步骤 3: 从文本蒸馏角色（极限 32K 字符长文本）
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

  async function evaluate(expr) {
    const id = ++msgId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  console.log('=== 步骤 3: 从文本蒸馏角色 ===');
  console.log('[INFO] 开始蒸馏，文本长度约 33702 字符...');
  console.log('[INFO] 蒸馏可能需要 2-5 分钟，请耐心等待...');

  // 调用蒸馏 API
  const distillResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const characterStore = pinia._s.get('character');
        const writingStore = pinia._s.get('writing');

        const text = writingStore.editorContent || '';
        if (!text) return JSON.stringify({ success: false, error: '编辑器内容为空' });

        // 调用蒸馏
        const result = await characterStore.runDistill(text);
        return JSON.stringify({
          success: true,
          resultType: typeof result,
          result: result ? (typeof result === 'string' ? result.substring(0, 500) : JSON.stringify(result).substring(0, 500)) : 'null',
          charactersCount: characterStore.characters?.length || 0,
          distillState: characterStore.distillState,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `);
  console.log('蒸馏结果:', distillResult.result.value);

  // 检查蒸馏出的角色
  const charCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const characterStore = pinia._s.get('character');
      const chars = characterStore.characters || [];

      const charSummaries = chars.map(c => ({
        id: c.id,
        name: c.name,
        role: c.role,
        hasPersonality: !!(c.personality || c.description),
        hasDialogue: !!(c.dialogueExamples && c.dialogueExamples.length > 0),
        dialogueCount: c.dialogueExamples?.length || 0,
        hasSecret: !!(c.secret || c.secrets),
        hasNarrativeStyle: !!(c.narrativeStyle || c.writingStyle),
        fieldCount: Object.keys(c).length,
      }));

      return JSON.stringify({
        totalCharacters: chars.length,
        characters: charSummaries,
      });
    })()
  `);
  console.log('\n角色卡概览:', charCheck.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 3 完成');
})();
