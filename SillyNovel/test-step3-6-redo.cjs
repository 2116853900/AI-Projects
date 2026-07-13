// 步骤3-6 重新执行: 蒸馏 + 质量检查 + 正确保存 + 世界书映射检查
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

  async function evaluate(expr, timeoutMs = 120000) {
    const id = ++msgId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('超时 ' + timeoutMs + 'ms')), timeoutMs);
      pending.set(id, {
        resolve: (r) => { clearTimeout(timer); resolve(r); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  // === 步骤3: 蒸馏全文 ===
  console.log('=== 步骤3: 蒸馏《镜子》全文 ===');
  console.log('开始蒸馏（可能需要 1-2 分钟）...');
  const distillResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const cs = pinia._s.get('character');
        const ws = pinia._s.get('writing');

        const text = ws.editorContent;
        if (!text || text.length < 1000) {
          return JSON.stringify({ success: false, error: '编辑器内容为空或过短', textLength: text?.length || 0 });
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
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 800) });
      }
    })()
  `, 300000);  // 5 分钟超时
  console.log('蒸馏结果:', distillResult.result.value);

  // === 步骤4: 深度检查蒸馏质量 ===
  console.log('\n=== 步骤4: 深度检查蒸馏质量 ===');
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
        coreSettingContent: c.fieldGroups?.find(f => f.fieldKey === 'coreSetting')?.content?.substring(0, 120) || '',
        hasDialogueExamples: !!(c.dialogueExamples && c.dialogueExamples.length > 0),
        dialogueCount: c.dialogueExamples?.length || 0,
        dialoguePreview: c.dialogueExamples?.slice(0, 2).map(d => (d.speaker || '?') + ': ' + (d.text || '').substring(0, 50)) || [],
        hasNarrativeStyle: c.fieldGroups?.some(f => f.fieldKey === 'narrativeStyle') || false,
        narrativeStyleContent: c.fieldGroups?.find(f => f.fieldKey === 'narrativeStyle')?.content?.substring(0, 120) || '',
        hasSecrets: !!(c.secrets && c.secrets.length > 0),
        secretCount: c.secrets?.length || 0,
        secretContents: c.secrets?.map(s => (s.content || s.text || JSON.stringify(s)).substring(0, 100)) || [],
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

  // === 步骤5: 正确保存蒸馏结果（传 ID 数组） ===
  console.log('\n=== 步骤5: 批量保存蒸馏角色卡（传 ID 数组） ===');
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

        // 正确调用: 传 ID 数组
        const selectedIds = previews.map(c => c.id);
        const beforeProjectId = ws.currentProjectId;

        await cs.saveDistillResults(selectedIds);

        // 验证保存后状态
        await cs.loadCharacters();

        return JSON.stringify({
          success: true,
          savedCount: selectedIds.length,
          selectedIds: selectedIds,
          projectId: beforeProjectId,
          totalCharactersAfter: cs.characters?.length || 0,
          characterNamesAfter: cs.characters?.map(c => c.name) || [],
          previewAfterSave: cs.distillState?.previewCharacters?.length || 0,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 800) });
      }
    })()
  `);
  console.log('保存结果:', saveResult.result.value);

  // 等待世界书映射
  await new Promise(r => setTimeout(r, 3000));

  // === 步骤6: 检查自动映射的世界书条目 ===
  console.log('\n=== 步骤6: 检查自动映射的世界书条目 ===');
  const worldbookCheck = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const wbs = pinia._s.get('worldbook');
        const ws = pinia._s.get('writing');

        await wbs.loadEntries(ws.currentProjectId);
        const entries = wbs.entries || [];

        const mirrorEntries = entries.filter(e =>
          (e.title || '').match(/白冰|宋诚|首长|陈继峰|吕文明|沉兵|许雪萍|罗罗|镜子|超弦/)
        );

        const entryDetails = entries.map(e => ({
          id: e.id?.substring(0, 25),
          title: e.title,
          projectId: e.projectId?.substring(0, 25),
          injectPos: e.injectPos,
          priority: e.priority,
          keywords: e.keywords?.slice(0, 6),
          contentLength: e.content?.length || 0,
          contentPreview: e.content?.substring(0, 80) || '',
        }));

        return JSON.stringify({
          success: true,
          currentProjectId: ws.currentProjectId,
          totalEntries: entries.length,
          mirrorRelatedEntries: mirrorEntries.length,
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
