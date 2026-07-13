// 步骤 3 检查: 检查蒸馏结果的详细内容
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

  // 检查蒸馏状态和结果
  const result = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const characterStore = pinia._s.get('character');
      const writingStore = pinia._s.get('writing');

      // 检查当前项目
      const currentProjectId = writingStore.currentProjectId;

      // 检查 distillState
      const distillState = characterStore.distillState;

      // 检查所有角色
      const allChars = characterStore.characters || [];
      const charDetails = allChars.map(c => ({
        id: c.id,
        name: c.name,
        role: c.role,
        projectId: c.projectId,
        hasFieldGroups: !!(c.fieldGroups && c.fieldGroups.length > 0),
        fieldGroupsCount: c.fieldGroups?.length || 0,
        hasDialogue: !!(c.dialogueExamples && c.dialogueExamples.length > 0),
        hasSecrets: !!(c.secrets && c.secrets.length > 0),
        hasSceneSlices: !!(c.sceneSlices && c.sceneSlices.length > 0),
        allKeys: Object.keys(c),
      }));

      // 检查是否有蒸馏结果缓存在 store 中
      const storeKeys = Object.keys(characterStore).filter(k => !k.startsWith('$') && !k.startsWith('_'));

      return JSON.stringify({
        currentProjectId: currentProjectId,
        distillState: distillState,
        totalCharacters: allChars.length,
        characterDetails: charDetails,
        storeKeys: storeKeys,
      }, null, 2);
    })()
  `);
  console.log('蒸馏状态检查:');
  console.log(result.result.value);

  ws.close();
})();
