// 步骤3-6 完整重做: 切换项目 + 设置timeout + 蒸馏 + 保存 + 检查世界书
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

  async function evaluate(expr, timeoutMs = 600000) {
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

  // 1. 切换到"镜子深度验证"项目
  console.log('=== 1. 切换到"镜子深度验证"项目 ===');
  const switchResult = await evaluate(`
    (async () => {
      const projects = await window.silly.db.project.list();
      const target = projects.find(p => p.name === '镜子深度验证');
      if (!target) return JSON.stringify({ success: false, error: '项目未找到' });
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');
      const result = await ws.loadProject(target.id);
      await new Promise(r => setTimeout(r, 1500));
      return JSON.stringify({
        success: result,
        currentProjectId: ws.currentProjectId,
        currentChapterId: ws.currentChapterId,
        editorContentLength: ws.editorContent?.length || 0,
        wordCount: ws.wordCount,
      });
    })()
  `);
  console.log(switchResult.result.value);

  // 2. 设置 apiConfig: timeout 180秒, maxConcurrency 1
  console.log('\n=== 2. 设置 apiConfig (timeout=180s, maxConcurrency=1) ===');
  const configResult = await evaluate(`
    (async () => {
      let config = await window.silly.settings.get('apiConfig');
      if (!config || typeof config !== 'object') config = {};
      config.timeout = 180000;
      config.maxConcurrency = 1;
      config.endpoint = config.endpoint || config.apiEndpoint || 'https://api.deepseek.com/v1';
      config.model = config.model || config.modelName || 'deepseek-chat';
      await window.silly.settings.set('apiConfig', config);
      const newConfig = await window.silly.settings.get('apiConfig');
      return JSON.stringify({
        timeout: newConfig.timeout,
        maxConcurrency: newConfig.maxConcurrency,
        model: newConfig.model,
        endpoint: newConfig.endpoint,
      });
    })()
  `);
  console.log(configResult.result.value);

  // 3. 蒸馏全文
  console.log('\n=== 3. 蒸馏《镜子》全文 ===');
  console.log('开始蒸馏（可能需要 3-8 分钟，timeout=180s, concurrency=1）...');
  const startTime = Date.now();

  const distillResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const cs = pinia._s.get('character');
        const ws = pinia._s.get('writing');

        const text = ws.editorContent;
        if (!text || text.length < 1000) {
          return JSON.stringify({ success: false, error: '编辑器内容为空', textLength: text?.length || 0 });
        }

        const preview = await cs.runDistill(text);
        return JSON.stringify({
          success: true,
          textLength: text.length,
          previewCount: preview?.length || 0,
          previewNames: preview?.map(c => c.name) || [],
          previewRoles: preview?.map(c => c.role) || [],
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `, 600000);

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`蒸馏耗时: ${elapsed} 秒`);
  console.log('蒸馏结果:', distillResult.result.value);

  // 4. 深度检查蒸馏质量
  console.log('\n=== 4. 深度检查蒸馏质量 ===');
  const qualityCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const cs = pinia._s.get('character');
      const previews = cs.distillState?.previewCharacters || [];

      const quality = previews.map(c => ({
        name: c.name,
        role: c.role,
        id: c.id,
        nameAccurate: ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'].includes(c.name),
        hasCoreSetting: c.fieldGroups?.some(f => f.fieldKey === 'coreSetting') || false,
        coreSettingContent: c.fieldGroups?.find(f => f.fieldKey === 'coreSetting')?.content?.substring(0, 150) || '',
        hasDialogueExamples: !!(c.dialogueExamples && c.dialogueExamples.length > 0),
        dialogueCount: c.dialogueExamples?.length || 0,
        hasNarrativeStyle: c.fieldGroups?.some(f => f.fieldKey === 'narrativeStyle') || false,
        narrativeStyleContent: c.fieldGroups?.find(f => f.fieldKey === 'narrativeStyle')?.content?.substring(0, 120) || '',
        hasSecrets: !!(c.secrets && c.secrets.length > 0),
        secretCount: c.secrets?.length || 0,
        secretPreviews: c.secrets?.map(s => (s.content || s.text || JSON.stringify(s)).substring(0, 100)) || [],
        hasSceneSlices: !!(c.sceneSlices && c.sceneSlices.length > 0),
        sceneSliceCount: c.sceneSlices?.length || 0,
        keywords: c.keywords || [],
        ambiguities: c.ambiguities || [],
        fieldGroupKeys: c.fieldGroups?.map(f => f.fieldKey) || [],
      }));

      return JSON.stringify({
        totalPreviews: previews.length,
        quality: quality,
      }, null, 2);
    })()
  `);
  console.log(qualityCheck.result.value);

  // 5. 正确保存蒸馏结果（传 ID 数组）
  console.log('\n=== 5. 批量保存蒸馏角色卡（传 ID 数组） ===');
  const saveResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const cs = pinia._s.get('character');
        const ws = pinia._s.get('writing');

        const previews = cs.distillState?.previewCharacters || [];
        if (previews.length === 0) {
          return JSON.stringify({ success: false, error: '无蒸馏预览' });
        }

        const selectedIds = previews.map(c => c.id);
        const beforeProjectId = ws.currentProjectId;

        await cs.saveDistillResults(selectedIds);
        await cs.loadCharacters();

        return JSON.stringify({
          success: true,
          savedCount: selectedIds.length,
          selectedIds: selectedIds,
          projectId: beforeProjectId,
          totalCharactersAfter: cs.characters?.length || 0,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `);
  console.log('保存结果:', saveResult.result.value);

  await new Promise(r => setTimeout(r, 3000));

  // 6. 检查自动映射的世界书条目
  console.log('\n=== 6. 检查自动映射的世界书条目 ===');
  const worldbookCheck = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const wbs = pinia._s.get('worldbook');
        const ws = pinia._s.get('writing');

        await wbs.loadEntries(ws.currentProjectId);
        const entries = wbs.entries || [];

        const entryDetails = entries.map(e => ({
          id: e.id?.substring(0, 30),
          title: e.title,
          projectId: e.projectId?.substring(0, 25),
          injectPos: e.injectPos,
          priority: e.priority,
          keywords: e.keywords?.slice(0, 6),
          contentLength: e.content?.length || 0,
          contentPreview: e.content?.substring(0, 100) || '',
        }));

        return JSON.stringify({
          success: true,
          currentProjectId: ws.currentProjectId,
          totalEntries: entries.length,
          entryDetails: entryDetails,
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `);
  console.log('世界书条目:', worldbookCheck.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 3-6 完成');
})();
