// 步骤19 重试 + 步骤21 日志检查
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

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

  // === 步骤19 重试: 直接通过 IPC 保存对话示例 ===
  console.log('=== 步骤19 重试: 直接通过 IPC 保存对话示例 ===');
  const saveDialogue = await evaluate(`
    (async () => {
      try {
        const app = document.querySelector('#app').__vue_app__;
        const pinia = app.config.globalProperties.$pinia;
        const cs = pinia._s.get('character');

        await cs.loadCharacters();
        const baibing = cs.characters.find(c => c.name === '白冰');
        if (!baibing) {
          return JSON.stringify({ success: false, error: '未找到白冰角色' });
        }

        const beforeCount = (baibing.dialogueExamples || []).length;

        // 直接调用 IPC 保存(模拟步骤14的对话内容)
        const result = await window.silly.theater.saveDialogueExample({
          characterId: baibing.id,
          speaker: '白冰',
          text: '是的。不止是推演，我亲眼看到了。用那台超弦计算机，以一种你们无法想象的方式，看到了三万五千年后的世界。',
        });

        if (!result.success) {
          return JSON.stringify({ success: false, error: result.error || 'IPC 调用失败' });
        }

        // 重新加载角色验证
        await cs.loadCharacters();
        const updated = cs.characters.find(c => c.name === '白冰');
        const afterCount = (updated?.dialogueExamples || []).length;

        return JSON.stringify({
          success: afterCount > beforeCount,
          characterId: baibing.id,
          beforeCount,
          afterCount,
          ipcResult: result,
          allExamples: (updated?.dialogueExamples || []).map(e => ({
            speaker: e.speaker,
            textPreview: (e.text || e.content || '').substring(0, 150),
          })),
        }, null, 2);
      } catch(e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack?.substring(0, 500) });
      }
    })()
  `, 60000);
  console.log(saveDialogue.result.value);

  // === 步骤20 重检: 关闭-重启后验证持久化 ===
  console.log('\n=== 步骤20 重检: 数据库查询持久化状态 ===');
  const dbCheck = await evaluate(`
    (async () => {
      const projectId = '4fe5a7d7-719e-4b8f-8f2a-5ee2806578c8';

      // 查询数据库中的持久化状态
      const chars = await window.silly.db.character.list();
      const mirrorChars = chars.filter(c => ['白冰','宋诚','首长','陈继峰','吕文明','沉兵','许雪萍','罗罗'].includes(c.name));

      const wbEntries = await window.silly.db.worldbook.list(projectId);

      // 查询当前章节
      let chapter = null;
      try {
        const chapters = await window.silly.db.chapter.list(projectId);
        chapter = chapters && chapters.length > 0 ? chapters[0] : null;
      } catch(e) {}

      const baibing = mirrorChars.find(c => c.name === '白冰');
      let baibingDialogueCount = 0;
      if (baibing) {
        try {
          baibingDialogueCount = (baibing.dialogueExamples ? JSON.parse(baibing.dialogueExamples) : []).length;
        } catch(e) {
          baibingDialogueCount = Array.isArray(baibing.dialogueExamples) ? baibing.dialogueExamples.length : 0;
        }
      }

      return JSON.stringify({
        projectId,
        mirrorCharCount: mirrorChars.length,
        mirrorCharNames: mirrorChars.map(c => c.name),
        worldbookCount: wbEntries.length,
        chapter: chapter ? {
          id: chapter.id,
          title: chapter.title,
          contentLength: (chapter.content || '').length,
          wordCount: chapter.wordCount,
        } : null,
        baibingDialogueCount,
      }, null, 2);
    })()
  `);
  console.log(dbCheck.result.value);

  // === 步骤21: 检查最新日志 ===
  console.log('\n=== 步骤21: 检查日志文件 ===');
  const logDir = path.join(os.homedir(), 'AppData', 'Roaming', 'SillyNovel', 'logs');
  console.log('日志目录:', logDir);

  try {
    const files = fs.readdirSync(logDir).sort();
    console.log('所有日志文件:', files);

    // 检查最新日志文件
    const latestLog = files.filter(f => f.endsWith('.log') && !f.startsWith('error-')).pop();
    if (latestLog) {
      const logPath = path.join(logDir, latestLog);
      const stat = fs.statSync(logPath);
      console.log(`\n最新日志: ${latestLog} (${stat.size} bytes)`);

      const content = fs.readFileSync(logPath, 'utf8');
      const lines = content.split('\n');

      // 关键字检查
      const checks = {
        callLLMStart: 0,
        callLLMDone: 0,
        cacheHit: 0,
        distillLog: 0,
        theaterLog: 0,
        aiCallLog: 0,
        humanityLog: 0,
      };

      for (const line of lines) {
        if (line.includes('callLLM start')) checks.callLLMStart++;
        if (line.includes('callAPISync done') || line.includes('callAPIStream done')) checks.callLLMDone++;
        if (line.toLowerCase().includes('cache')) checks.cacheHit++;
        if (line.toLowerCase().includes('distill')) checks.distillLog++;
        if (line.toLowerCase().includes('theater')) checks.theaterLog++;
        if (line.includes('ai:call')) checks.aiCallLog++;
        if (line.toLowerCase().includes('humanity') || line.toLowerCase().includes('human')) checks.humanityLog++;
      }

      console.log('\n关键字统计:', JSON.stringify(checks, null, 2));

      // 输出最后20行日志预览
      console.log('\n最后20行日志:');
      console.log(lines.slice(-20).join('\n'));
    }

    // 检查错误日志
    const errorLog = files.filter(f => f.startsWith('error-')).pop();
    if (errorLog) {
      const errPath = path.join(logDir, errorLog);
      const errStat = fs.statSync(errPath);
      console.log(`\n错误日志: ${errorLog} (${errStat.size} bytes)`);
      const errContent = fs.readFileSync(errPath, 'utf8');
      console.log('错误日志最后10行:');
      console.log(errContent.split('\n').slice(-10).join('\n'));
    }
  } catch(e) {
    console.log('读取日志失败:', e.message);
  }

  ws.close();
  console.log('\n[DONE]');
})();
