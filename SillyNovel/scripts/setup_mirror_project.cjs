// Setup: 创建"镜子测试_LLM"项目并粘贴《镜子》全文
const WebSocket = globalThis.WebSocket;
const fs = require('fs');
const path = require('path');

(async () => {
  // 读取《镜子》全文
  const mirrorPath = path.join(__dirname, '..', 'UI', '镜子.txt');
  const mirrorText = fs.readFileSync(mirrorPath, 'utf8');
  console.log(`[Setup] 《镜子》全文加载: ${mirrorText.length} 字符`);

  const r = await fetch('http://localhost:9222/json');
  const t = (await r.json()).find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('timeout')), 10000);
  });

  let id = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m.result);
      pending.delete(m.id);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error(method + ' timeout')); } }, 120000);
  });

  const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true
  }).then(r => {
    if (r.exceptionDetails) throw new Error('Eval failed: ' + r.exceptionDetails.exception?.description);
    return r.result?.value;
  });

  // 1. 先调用 loadFromIPC 确保 settings 就绪
  console.log('[1] 调用 loadFromIPC()...');
  await evaluate(`(async () => {
    const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
    await s.loadFromIPC();
    return true;
  })()`);

  // 2. 创建新项目"镜子测试_LLM"
  console.log('[2] 创建项目"镜子测试_LLM"...');
  const setupResult = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook');
    const ss = window.__app__.config.globalProperties.$pinia._s.get('style');

    // 切换到写作路由
    window.location.hash = '#/';
    await new Promise(r => setTimeout(r, 1500));

    // 检查是否已存在"镜子测试_LLM"项目
    const projects = await window.silly.db.project.list();
    const existing = projects.find(p => p.name === '镜子测试_LLM' && !p.is_deleted);
    let projectId;
    if (existing) {
      // 删除已有项目（软删除）后重建，确保干净状态
      await ws.deleteProject(existing.id);
      projectId = await ws.createProject('镜子测试_LLM');
    } else {
      projectId = await ws.createProject('镜子测试_LLM');
    }

    if (!projectId) return { error: '创建项目失败' };

    // 等待项目切换完成
    await new Promise(r => setTimeout(r, 1000));

    // 获取当前章节 ID
    const chapterId = ws.currentChapterId;
    const projectName = projects.find(p => p.id === projectId)?.name || '(新创建)';

    return {
      success: true,
      projectId,
      chapterId,
      projectName,
      currentPid: ws.currentProjectId,
      editorLen: (ws.editorContent || '').length
    };
  })()`);
  console.log('[2] 项目创建结果:', JSON.stringify(setupResult, null, 2));

  if (!setupResult.success) {
    console.log('[FAIL] 项目创建失败');
    ws.close();
    process.exit(1);
  }

  // 3. 粘贴《镜子》全文到编辑器（分批以避免 IPC 载荷过大）
  console.log('[3] 粘贴《镜子》全文到编辑器...');
  // 使用 base64 编码以避免特殊字符转义问题
  const textB64 = Buffer.from(mirrorText, 'utf8').toString('base64');
  const pasteResult = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    // 解码 base64 文本
    const text = atob('${textB64}');
    // 将 UTF-8 字节序列转换为正确的中文字符串
    const bytes = Uint8Array.from(text, c => c.charCodeAt(0));
    const decoder = new TextDecoder('utf-8');
    const mirrorText = decoder.decode(bytes);

    ws.setEditorContent(mirrorText);
    await new Promise(r => setTimeout(r, 500));

    // 保存到 DB
    if (ws.currentChapterId) {
      try {
        await window.silly.db.chapter.save(JSON.parse(JSON.stringify({
          id: ws.currentChapterId,
          content: mirrorText,
          wordCount: mirrorText.length,
          projectId: ws.currentProjectId
        })));
      } catch (e) {
        return { error: '保存章节失败: ' + e.message };
      }
    }

    return {
      success: true,
      editorLen: (ws.editorContent || '').length,
      wordCount: ws.wordCount,
      chapterId: ws.currentChapterId,
      projectId: ws.currentProjectId,
      preview: (ws.editorContent || '').substring(0, 80),
      tail: (ws.editorContent || '').slice(-80)
    };
  })()`);
  console.log('[3] 粘贴结果:', JSON.stringify(pasteResult, null, 2));

  // 4. 确认角色/世界书/风格 store 已清空（新项目应无数据）
  console.log('[4] 验证新项目初始状态...');
  const stateCheck = await evaluate(`(() => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const wb = window.__app__.config.globalProperties.$pinia._s.get('worldbook');
    const ss = window.__app__.config.globalProperties.$pinia._s.get('style');
    return {
      characters: cs.characters.length,
      worldbookEntries: wb.entries.length,
      styleCards: ss.styleCards.length,
      currentStyleId: ss.currentStyleId
    };
  })()`, false);
  console.log('[4] 新项目状态:', JSON.stringify(stateCheck, null, 2));

  ws.close();

  console.log('\n=== Setup 完成 ===');
  console.log(`  项目 ID: ${setupResult.projectId}`);
  console.log(`  章节 ID: ${setupResult.chapterId}`);
  console.log(`  编辑器字数: ${pasteResult.wordCount}`);
  console.log(`  内容预览: ${pasteResult.preview}...`);
  console.log(`  内容结尾: ...${pasteResult.tail}`);

  // 输出项目 ID 供后续脚本使用
  fs.writeFileSync(path.join(__dirname, 'mirror_project_id.txt'), setupResult.projectId, 'utf8');
  console.log(`\n项目 ID 已写入 scripts/mirror_project_id.txt`);
})().catch(e => { console.error('ERROR:', e.message, e.stack); process.exit(1); });
