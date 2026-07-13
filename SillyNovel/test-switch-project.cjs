// 列出所有项目并切换到"镜子深度验证"项目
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

  console.log('=== 1. 获取所有项目列表 ===');
  const projectsResult = await evaluate(`
    (async () => {
      const projects = await window.silly.db.project.list();
      return JSON.stringify(projects.map(p => ({
        id: p.id,
        name: p.name,
        createdAt: p.created_at || p.createdAt,
        isDeleted: p.is_deleted,
      })), null, 2);
    })()
  `);
  console.log(projectsResult.result.value);

  console.log('\n=== 2. 切换到"镜子深度验证"项目 ===');
  const switchResult = await evaluate(`
    (async () => {
      const projects = await window.silly.db.project.list();
      const target = projects.find(p => p.name === '镜子深度验证');
      if (!target) {
        return JSON.stringify({ success: false, error: '未找到"镜子深度验证"项目' });
      }
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');
      const result = await ws.loadProject(target.id);
      return JSON.stringify({
        success: result,
        projectId: target.id,
        projectName: target.name,
        currentProjectIdAfter: ws.currentProjectId,
      });
    })()
  `);
  console.log(switchResult.result.value);

  console.log('\n=== 3. 验证切换后状态 ===');
  const verifyResult = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');
      const cs = pinia._s.get('character');

      // 加载当前项目的角色卡
      await cs.loadCharacters();
      const chars = cs.characters || [];

      // 加载当前项目的世界书
      const wbs = pinia._s.get('worldbook');
      await wbs.loadEntries();
      const entries = wbs.entries || [];

      return JSON.stringify({
        currentProjectId: ws.currentProjectId,
        currentChapterId: ws.currentChapterId,
        chaptersCount: ws.chapters?.length || 0,
        editorContentLength: ws.editorContent?.length || 0,
        editorContentPreview: ws.editorContent?.substring(0, 50) || '',
        charactersCount: chars.length,
        characterNames: chars.map(c => c.name),
        worldbookEntriesCount: entries.length,
        worldbookTitles: entries.map(e => e.title),
      }, null, 2);
    })()
  `);
  console.log(verifyResult.result.value);

  ws.close();
})();
