// 创建新项目用于评估测试
// Node.js 24+ 内置全局 WebSocket（浏览器风格 API）
const http = require('http');

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:9222/json`, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

async function main() {
  const targets = await getTargets();
  const target = targets.find((t) => t.type === 'page') || targets[0];
  if (!target) throw new Error('未找到 CDP 页面目标');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let msgId = 0;

  const evalExpr = (expr) => new Promise((resolve, reject) => {
    const id = ++msgId;
    const handler = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id === id) {
        ws.removeEventListener('message', handler);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
  });

  ws.addEventListener('open', async () => {
    try {
      const expr = `(async () => {
        try {
          const createResult = await window.silly.project.create({ name: '评估测试项目' });
          if (createResult.success && createResult.project && createResult.project.id) {
            const switchResult = await window.silly.project.switch(createResult.project.id);
            return JSON.stringify({ success: true, projectId: createResult.project.id, switch: switchResult });
          }
          return JSON.stringify(createResult);
        } catch (e) {
          return JSON.stringify({ error: e.message });
        }
      })()`;
      const result = await evalExpr(expr);
      console.log('结果:', result.result.value);
      process.exit(0);
    } catch (e) {
      console.error('错误:', e.message);
      process.exit(1);
    }
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
