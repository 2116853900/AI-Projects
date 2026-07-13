// 步骤 4-5-6: 检查蒸馏质量 + 保存蒸馏结果 + 检查世界书映射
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

  // === 步骤 4: 深度检查蒸馏质量 ===
  console.log('=== 步骤 4: 深度检查蒸馏质量 ===');
  const qualityCheck = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const characterStore = pinia._s.get('character');
      const previews = characterStore.distillState?.previewCharacters || [];

      const quality = previews.map(c => ({
        name: c.name,
        role: c.role,
        // ① 姓名准确性
        nameAccurate: ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'].includes(c.name),
        // ② 核心人设
        hasCoreSetting: c.fieldGroups?.some(f => f.fieldKey === 'coreSetting') || false,
        coreSettingContent: c.fieldGroups?.find(f => f.fieldKey === 'coreSetting')?.content?.substring(0, 100) || '',
        // ③ 对话示例
        hasDialogueExamples: !!(c.dialogueExamples && c.dialogueExamples.length > 0),
        dialogueCount: c.dialogueExamples?.length || 0,
        // ④ 叙事风格备注
        hasNarrativeStyle: c.fieldGroups?.some(f => f.fieldKey === 'narrativeStyle') || false,
        narrativeStyleContent: c.fieldGroups?.find(f => f.fieldKey === 'narrativeStyle')?.content?.substring(0, 100) || '',
        // ⑤ 秘密字段
        hasSecrets: !!(c.secrets && c.secrets.length > 0),
        secretCount: c.secrets?.length || 0,
        secretContents: c.secrets?.map(s => s.content?.substring(0, 80)) || [],
        // 场景切片
        hasSceneSlices: !!(c.sceneSlices && c.sceneSlices.length > 0),
        sceneSliceCount: c.sceneSlices?.length || 0,
        // 关键词
        keywords: c.keywords || [],
        // 歧义
        ambiguities: c.ambiguities || [],
      }));

      return JSON.stringify({
        totalPreviews: previews.length,
        quality: quality,
      }, null, 2);
    })()
  `);
  console.log(qualityCheck.result.value);

  // === 步骤 5: 保存蒸馏结果 ===
  console.log('\n=== 步骤 5: 批量保存蒸馏角色卡 ===');
  const saveResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const characterStore = pinia._s.get('character');
        const writingStore = pinia._s.get('writing');

        const previews = characterStore.distillState?.previewCharacters || [];
        const projectId = writingStore.currentProjectId;

        // 为每个角色卡设置 projectId
        for (const char of previews) {
          char.projectId = projectId;
        }

        // 调用 saveDistillResults
        const result = await characterStore.saveDistillResults(previews);

        // 重新加载角色列表
        await characterStore.loadCharacters();

        return JSON.stringify({
          success: true,
          savedCount: previews.length,
          projectId: projectId,
          totalCharacters: characterStore.characters?.length || 0,
          result: result ? JSON.stringify(result).substring(0, 200) : 'null',
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `);
  console.log('保存结果:', saveResult.result.value);

  // 等待保存完成
  await new Promise(r => setTimeout(r, 2000));

  // === 步骤 6: 检查自动映射的世界书条目 ===
  console.log('\n=== 步骤 6: 检查自动映射的世界书条目 ===');
  const worldbookCheck = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const worldbookStore = pinia._s.get('worldbook');
        const writingStore = pinia._s.get('writing');

        // 加载世界书条目
        await worldbookStore.loadEntries();
        const entries = worldbookStore.entries || [];

        // 检查自动生成的角色相关条目
        const charEntries = entries.filter(e =>
          e.title && (e.title.includes('白冰') || e.title.includes('宋诚') || e.title.includes('首长') ||
                      e.title.includes('陈继峰') || e.title.includes('吕文明') || e.title.includes('沉兵'))
        );

        const entryDetails = entries.slice(0, 30).map(e => ({
          id: e.id?.substring(0, 20),
          title: e.title,
          projectId: e.projectId?.substring(0, 20),
          injectPos: e.injectPos,
          priority: e.priority,
          keywords: e.keywords?.slice(0, 5),
          contentLength: e.content?.length || 0,
          contentPreview: e.content?.substring(0, 60) || '',
        }));

        return JSON.stringify({
          success: true,
          totalEntries: entries.length,
          charRelatedEntries: charEntries.length,
          entryDetails: entryDetails,
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `);
  console.log('世界书条目:', worldbookCheck.result.value);

  ws.close();
  console.log('\n[DONE] 步骤 4-6 完成');
})();
