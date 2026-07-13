// 步骤19-21: 保存对话示例 + 持久化测试 + 导出错误报告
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
      const timer = setTimeout(() => reject(new Error('CDP 超时 ' + timeoutMs + 'ms')), timeoutMs);
      pending.set(id, {
        resolve: (r) => { clearTimeout(timer); resolve(r); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  // === 步骤19: 保存对话示例 ===
  console.log('=== 步骤19: 保存对话示例 ===');
  const saveDialogue = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const cs = pinia._s.get('character');
        const ts = pinia._s.get('theater');

        await cs.loadCharacters();
        const baibing = cs.characters.find(c => c.name === '白冰');
        if (!baibing) {
          return JSON.stringify({ success: false, error: '未找到白冰角色' });
        }

        // 查找白冰在推演中的回复
        const baibingMsgs = ts.messages.filter(m => m.role === 'assistant' && m.speaker === '白冰');
        if (baibingMsgs.length === 0) {
          return JSON.stringify({ success: false, error: '无白冰的推演消息' });
        }

        // 取第一条白冰回复
        const targetMsg = baibingMsgs[0];
        const beforeCount = (baibing.dialogueExamples || []).length;

        // 调用 store.saveAsDialogueExample
        await ts.saveAsDialogueExample(targetMsg, baibing.id);

        // 重新加载角色验证
        await cs.loadCharacters();
        const updated = cs.characters.find(c => c.name === '白冰');
        const afterCount = (updated?.dialogueExamples || []).length;

        return JSON.stringify({
          success: afterCount > beforeCount,
          characterId: baibing.id,
          beforeCount,
          afterCount,
          addedExample: (updated?.dialogueExamples || []).slice(-1)[0] || null,
          allExamples: (updated?.dialogueExamples || []).map(e => ({
            speaker: e.speaker,
            textPreview: (e.text || '').substring(0, 150),
          })),
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `, 60000);
  console.log(saveDialogue.result.value);

  // === 步骤20: 持久化测试 ===
  console.log('\n=== 步骤20: 持久化测试 - 保存项目 ===');
  const saveResult = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');

        // 标记 dirty 并触发保存
        ws.isDirty = true;
        // 保存编辑器内容到当前章节
        if (ws.currentChapterId) {
          await window.silly.db.chapter.save({
            id: ws.currentChapterId,
            content: ws.editorContent,
            wordCount: (ws.editorContent || '').length,
          });
        }

        // 触发项目保存
        try { await ws.markSaved(); } catch(e) {}

        return JSON.stringify({
          success: true,
          projectId: ws.currentProjectId,
          chapterId: ws.currentChapterId,
          editorContentLength: (ws.editorContent || '').length,
          isDirty: ws.isDirty,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()
  `);
  console.log('保存结果:', saveResult.result.value);

  // 关闭前记录关键数据
  console.log('\n=== 关闭前数据快照 ===');
  const snapshot = await evaluate(`
    (async () => {
      const app = document.querySelector('#app').__vue_app__;
      const pinia = app.config.globalProperties.$pinia;
      const cs = pinia._s.get('character');
      const ws = pinia._s.get('writing');
      const wb = pinia._s.get('worldbook');
      const ts = pinia._s.get('theater');

      await cs.loadCharacters();
      if (wb.loadEntries) {
        try { await wb.loadEntries(ws.currentProjectId); } catch(e) {}
      }

      return JSON.stringify({
        projectId: ws.currentProjectId,
        chapterId: ws.currentChapterId,
        editorLen: (ws.editorContent || '').length,
        charCount: cs.characters.length,
        charNames: cs.characters.map(c => c.name),
        worldbookCount: (wb.entries || []).length,
        theaterMessageCount: (ts.messages || []).length,
        baibingDialogueCount: (cs.characters.find(c => c.name === '白冰')?.dialogueExamples || []).length,
      }, null, 2);
    })()
  `);
  console.log(snapshot.result.value);

  ws.close();

  // === 步骤21: 导出错误报告 ===
  console.log('\n=== 步骤21: 导出错误报告 ===');

  // 重新连接
  await new Promise(r => setTimeout(r, 1000));
  const ws2 = new WebSocket(main.webSocketDebuggerUrl);
  const pending2 = new Map();
  let msgId2 = 0;
  ws2.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending2.has(msg.id)) {
      const { resolve, reject } = pending2.get(msg.id);
      pending2.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };
  await new Promise((resolve) => ws2.onopen = resolve);

  async function evaluate2(expr, timeoutMs = 180000) {
    const id = ++msgId2;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP 超时 ' + timeoutMs + 'ms')), timeoutMs);
      pending2.set(id, {
        resolve: (r) => { clearTimeout(timer); resolve(r); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      ws2.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    });
  }

  const reportPath = path.join('C:\\\\Users\\\\heor\\\\Documents\\\\AI\\\\SillyNovel', 'error-report-test.zip');
  const exportResult = await evaluate2(`
    (async () => {
      try {
        const result = await window.silly.export.errorReport({
          filePath: ${JSON.stringify(reportPath)}
        });
        return JSON.stringify({
          success: result?.success || false,
          filePath: result?.filePath || null,
          error: result?.error || null,
        });
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `, 180000);
  console.log('导出结果:', exportResult.result.value);

  // 检查文件是否存在
  const actualPath = reportPath.replace(/\\\\/g, '\\');
  const fileExists = fs.existsSync(actualPath);
  console.log('ZIP 文件存在:', fileExists);
  if (fileExists) {
    const stat = fs.statSync(actualPath);
    console.log('ZIP 文件大小:', stat.size, 'bytes');
  }

  // 检查日志路径
  const logPath = path.join(require('os').homedir(), 'AppData', 'Roaming', 'SillyNovel', 'logs');
  let logFiles = [];
  try {
    logFiles = fs.readdirSync(logPath).slice(-5);
  } catch(e) {}
  console.log('日志目录文件(最近5个):', logFiles);

  // 检查日志中是否有本次测试的关键记录
  let logContent = '';
  try {
    const files = fs.readdirSync(logPath).sort().reverse();
    if (files.length > 0) {
      logContent = fs.readFileSync(path.join(logPath, files[0]), 'utf8');
    }
  } catch(e) {}

  const logCheck = {
    hasCallLLMStart: logContent.includes('callLLM start'),
    hasCallLLMDone: logContent.includes('callAPISync done') || logContent.includes('callAPIStream done'),
    hasCacheHit: logContent.includes('cache') || logContent.includes('prompt_cache'),
    hasDistillLog: logContent.includes('distill') || logContent.includes('Distill'),
    hasTheaterLog: logContent.includes('theater') || logContent.includes('Theater'),
    hasAiCallLog: logContent.includes('ai:call'),
  };
  console.log('日志关键字检查:', JSON.stringify(logCheck, null, 2));

  ws2.close();
  console.log('\n[DONE] 步骤 19-21 完成');
})();
