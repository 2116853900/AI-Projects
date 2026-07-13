// CDP 自动化辅助工具 - 通过 Chrome DevTools Protocol 操作 Electron 应用
const http = require('http');

// 获取 CDP target 列表
function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch(e) { reject(e); }
      });
    }).on('error', reject);
  });
}

// 获取主页面 target（非 devtools）
async function getMainTarget() {
  const targets = await getTargets();
  const main = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (!main) throw new Error('No main page target found');
  return main;
}

// CDP WebSocket 客户端
class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.msgId = 0;
    this.pending = new Map();
  }

  async connect() {
    // Node 24 内置 WebSocket
    this.ws = new WebSocket(this.wsUrl);
    return new Promise((resolve, reject) => {
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(new Error('WebSocket error: ' + e.message));
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(JSON.stringify(msg.error)));
          else resolve(msg.result);
        }
      };
    });
  }

  async send(method, params = {}) {
    const id = ++this.msgId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  // 执行 JavaScript 表达式并返回结果
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error('JS Error: ' + JSON.stringify(result.exceptionDetails));
    }
    return result.result.value;
  }

  // 截图
  async screenshot() {
    const result = await this.send('Page.captureScreenshot', { format: 'png' });
    return result.data;
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

// 主函数
(async () => {
  try {
    const target = await getMainTarget();
    console.log('Main target:', target.title, target.url);
    const client = new CDPClient(target.webSocketDebuggerUrl);
    await client.connect();
    console.log('CDP connected');

    // 检查应用状态
    const state = await client.evaluate(`JSON.stringify({
      hash: location.hash,
      title: document.title,
      // 检查 API Key 配置
      hasApiKey: (() => {
        try {
          const store = window.silly;
          return !!store;
        } catch(e) { return false; }
      })(),
      // 检查页面可见元素
      bodyText: document.body?.innerText?.substring(0, 500),
    })`);
    console.log('App state:', state);

    client.close();
  } catch(e) {
    console.error('Error:', e.message);
  }
})();
