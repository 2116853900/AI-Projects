// 步骤4 深度质量检查 + 步骤6 世界书映射质量检查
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

  // === 步骤4: 深度检查蒸馏质量 ===
  console.log('=== 步骤4: 深度检查蒸馏质量（从数据库读取） ===');
  const qualityCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');
      const cs = pinia._s.get('character');

      // 从数据库读取当前项目的角色卡
      const allChars = await window.silly.db.character.list();
      const mirrorNames = ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'];
      const mirrorChars = allChars.filter(c => mirrorNames.includes(c.name));

      const quality = mirrorChars.map(c => ({
        name: c.name,
        role: c.role,
        projectId: c.projectId?.substring(0, 25),
        // ① 姓名准确性
        nameAccurate: mirrorNames.includes(c.name),
        // ② 核心人设
        hasCoreSetting: c.fieldGroups?.some(f => f.fieldKey === 'coreSetting') || false,
        coreSettingContent: c.fieldGroups?.find(f => f.fieldKey === 'coreSetting')?.content || '',
        // ③ 对话示例
        hasDialogueExamples: !!(c.dialogueExamples && c.dialogueExamples.length > 0),
        dialogueCount: c.dialogueExamples?.length || 0,
        dialoguePreviews: c.dialogueExamples?.slice(0, 3).map(d => (d.speaker||'?') + ': ' + (d.text||'').substring(0, 80)) || [],
        // ④ 叙事风格
        hasNarrativeStyle: c.fieldGroups?.some(f => f.fieldKey === 'narrativeStyle') || false,
        narrativeStyleContent: c.fieldGroups?.find(f => f.fieldKey === 'narrativeStyle')?.content || '',
        // ⑤ 秘密字段
        hasSecrets: !!(c.secrets && c.secrets.length > 0),
        secretCount: c.secrets?.length || 0,
        secretPreviews: c.secrets?.map(s => ({
          content: (s.content || s.text || '').substring(0, 120),
          exposure: s.exposure || 'N/A',
          impact: (s.impact || '').substring(0, 80),
        })) || [],
        // 场景切片
        hasSceneSlices: !!(c.sceneSlices && c.sceneSlices.length > 0),
        sceneSliceCount: c.sceneSlices?.length || 0,
        // 关键词
        keywords: c.keywords || [],
        // 歧义
        ambiguities: c.ambiguities || [],
        // 所有字段组
        fieldGroupKeys: c.fieldGroups?.map(f => f.fieldKey) || [],
      }));

      return JSON.stringify({
        totalMirrorChars: mirrorChars.length,
        quality: quality,
      }, null, 2);
    })()
  `);
  console.log(qualityCheck.result.value);

  // === 步骤6: 世界书映射质量检查 ===
  console.log('\n=== 步骤6: 世界书映射质量检查 ===');
  const wbCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const wbs = pinia._s.get('worldbook');
      const ws = pinia._s.get('writing');
      await wbs.loadEntries(ws.currentProjectId);
      const entries = wbs.entries || [];

      const details = entries.map(e => ({
        id: e.id,
        title: e.title,
        projectId: e.projectId?.substring(0, 25),
        injectPos: e.injectPos,
        priority: e.priority,
        keywords: e.keywords,
        contentLength: e.content?.length || 0,
        contentFull: e.content || '',
        // 检查内容是否包含角色信息
        hasCharInfo: !!(e.content && (e.content.includes('核心设定') || e.content.includes('角色'))),
        // 检查是否是"秘密"类条目
        isSecretEntry: !!(e.title && e.title.includes('秘密')),
      }));

      // 统计
      const stats = {
        total: entries.length,
        byInjectPos: {},
        byPriority: {},
        secretEntries: entries.filter(e => e.title?.includes('秘密')).length,
        entriesWithCharInfo: entries.filter(e => e.content && (e.content.includes('核心设定') || e.content.includes('角色'))).length,
      };
      for (const e of entries) {
        stats.byInjectPos[e.injectPos] = (stats.byInjectPos[e.injectPos] || 0) + 1;
        stats.byPriority[e.priority] = (stats.byPriority[e.priority] || 0) + 1;
      }

      return JSON.stringify({
        stats: stats,
        details: details,
      }, null, 2);
    })()
  `);
  console.log(wbCheck.result.value);

  ws.close();
  console.log('\n[DONE]');
})();
