// 最终清理验证脚本：确保没有遗留的测试条目/风格卡
const fs = require('fs');
const path = require('path');

async function main() {
  const resp = await fetch('http://localhost:9222/json');
  const targets = await resp.json();
  const page = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (!page) throw new Error('未找到 page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error('WebSocket error'));
    setTimeout(() => reject(new Error('连接超时')), 10000);
  });

  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  };

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error(method + ' 超时')) } }, 30000);
    });
  }

  async function evaluate(expression, awaitPromise = true) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Evaluate 失败: ' + result.exceptionDetails.exception?.description);
    return result.result.value;
  }

  // 检查 worldbook 残留测试条目
  const wbCheck = await evaluate(`
    (async function() {
      const pinia = window.__app__.config.globalProperties.$pinia;
      const ws = pinia._s.get('writing');
      const pid = ws ? ws.currentProjectId : undefined;
      const list = await window.silly.db.worldbook.list(pid);
      const testEntries = list.filter(e =>
        (e.title || '').includes('测试条目_E09') ||
        (e.title || '').includes('从编辑器添加') && (e.content || '').includes('测试选中文本_E10') ||
        (e.title || '').includes('魔法学院')
      );
      // 删除任何残留
      const wb = pinia._s.get('worldbook');
      const deleted = [];
      for (const t of testEntries) {
        try { await wb.deleteEntry(t.id); deleted.push({id: t.id, title: t.title}); } catch (e) {}
      }
      return { beforeCount: list.length, residualCount: testEntries.length, deleted, afterCount: (await window.silly.db.worldbook.list(pid)).length };
    })()
  `);
  console.log('[Cleanup] worldbook:', JSON.stringify(wbCheck, null, 2));

  // 检查 style 残留测试风格卡
  const stCheck = await evaluate(`
    (async function() {
      const pinia = window.__app__.config.globalProperties.$pinia;
      const st = pinia._s.get('style');
      await st.loadStyleCards();
      const testCards = st.styleCards.filter(c =>
        (c.id || '').includes('style-test-f08') ||
        (c.name || '').includes('F08测试')
      );
      const deleted = [];
      for (const t of testCards) {
        try { await st.deleteStyleCard(t.id); deleted.push({id: t.id, name: t.name}); } catch (e) {}
      }
      await st.loadStyleCards();
      return { beforeCount: st.styleCards.length + testCards.length, residualCount: testCards.length, deleted, afterCount: st.styleCards.length };
    })()
  `);
  console.log('[Cleanup] style:', JSON.stringify(stCheck, null, 2));

  // 检查导出临时文件残留
  const tmpDir = require('os').tmpdir();
  let tmpResidual = [];
  try {
    tmpResidual = fs.readdirSync(tmpDir).filter(f => f.startsWith('f08_export_test_'));
    for (const f of tmpResidual) {
      try { fs.unlinkSync(path.join(tmpDir, f)); } catch (e) {}
    }
  } catch (e) {}
  console.log('[Cleanup] tmp files residual:', tmpResidual.length, tmpResidual);

  console.log('\n=== 清理完成 ===');
  ws.close();
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
