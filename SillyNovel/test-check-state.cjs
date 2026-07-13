// 检查项目状态、角色卡、世界书条目的当前状态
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

  console.log('=== 当前应用状态检查 ===');
  const state = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');
      const cs = pinia._s.get('character');
      const wbs = pinia._s.get('worldbook');
      const projects = ws.projects || [];
      const currentProj = projects.find(p => p.id === ws.currentProjectId);

      // 检查数据库中所有角色卡
      let allChars = [];
      try {
        allChars = await window.silly.db.character.list(ws.currentProjectId);
      } catch(e) {}

      // 检查所有项目下的角色卡数量
      const charByProject = {};
      for (const p of projects) {
        try {
          const chars = await window.silly.db.character.list(p.id);
          charByProject[p.id + '_' + p.name] = chars.length;
        } catch(e) {}
      }

      // 检查数据库中所有世界书条目（不按项目）
      let allEntries = [];
      try {
        allEntries = await window.silly.db.worldbook.list(ws.currentProjectId);
      } catch(e) {}

      // 检查蒸馏状态
      const distillState = cs.distillState || {};
      const previews = distillState.previewCharacters || [];

      return JSON.stringify({
        currentProjectId: ws.currentProjectId,
        currentProjectName: currentProj?.name || 'N/A',
        projects: projects.map(p => ({ id: p.id, name: p.name })),
        charactersInStore: cs.characters?.length || 0,
        charactersInDB: allChars.length,
        charsInDBNames: allChars.map(c => c.name),
        charsInDBProjectIds: allChars.map(c => c.projectId),
        charByProject: charByProject,
        worldbookEntriesCount: allEntries.length,
        worldbookEntriesTitles: allEntries.map(e => e.title),
        distillPreviews: previews.length,
        distillPreviewNames: previews.map(p => p.name),
        distillPreviewProjectIds: previews.map(p => p.projectId),
      }, null, 2);
    })()
  `);
  console.log(state.result.value);

  ws.close();
})();
