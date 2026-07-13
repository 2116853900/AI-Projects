// CDP automation helper for SillyNovel
const http = require('http');

const CDP_URL = 'http://127.0.0.1:9222';

async function getTargets() {
  return new Promise((resolve, reject) => {
    http.get(`${CDP_URL}/json`, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

async function getMainPageWs() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('index.html'));
  if (!page) throw new Error('No SillyNovel page target found');
  return page.webSocketDebuggerUrl;
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.msgId = 0;
    this.pending = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(new Error(e.message || 'WebSocket error'));
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(JSON.stringify(msg.error)));
          else resolve(msg.result);
        }
      };
      this.ws.onclose = () => {};
    });
  }

  async send(method, params = {}) {
    const id = ++this.msgId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(`Eval error: ${result.exceptionDetails.text}\n${result.exceptionDetails.exception?.description || ''}`);
    }
    return result.result.value;
  }

  async screenshot() {
    const result = await this.send('Page.captureScreenshot', { format: 'png' });
    return result.data;
  }

  async close() {
    if (this.ws) this.ws.close();
  }
}

async function main() {
  const wsUrl = await getMainPageWs();
  console.log('Connecting to:', wsUrl);
  const client = new CDPClient(wsUrl);
  await client.connect();
  console.log('Connected!');

  // Take screenshot and save
  const fs = require('fs');
  const screenshot = await client.screenshot();
  fs.writeFileSync('c:\\Users\\heor\\Documents\\AI\\SillyNovel\\cdp-screenshot.png', Buffer.from(screenshot, 'base64'));
  console.log('Screenshot saved to cdp-screenshot.png');

  // Check current page state
  const state = await client.evaluate(`JSON.stringify({
    url: window.location.hash,
    title: document.title,
    hasEditor: !!document.querySelector('.novel-body'),
    hasDeepAnalysisBtn: !!document.querySelector('.deep-analysis-entry'),
    editorTextLength: document.querySelector('.novel-body')?.innerText?.length || 0,
    editorPreview: (document.querySelector('.novel-body')?.innerText || '').substring(0, 500),
    activeTab: document.querySelector('.tab.active')?.textContent?.trim() || 'none',
    chapterTitle: document.querySelector('.novel-title')?.textContent?.trim() || 'none',
    isModalOpen: !!document.querySelector('.da-panel'),
  })`);
  console.log('Page state:', state);

  // Check API key status
  const apiState = await client.evaluate(`(async () => {
    try {
      const config = await window.silly.settings.getAll();
      return JSON.stringify({
        hasApiKey: !!(config.apiKey || config.apiConfig?.apiKey),
        apiEndpoint: config.apiEndpoint || config.apiConfig?.endpoint || 'none',
        modelName: config.modelName || config.apiConfig?.model || 'none',
        provider: config.provider || 'openai',
        modelProvider: config.modelProvider || 'cloud',
      });
    } catch(e) { return JSON.stringify({ error: e.message }); }
  })()`);
  console.log('API config:', apiState);

  await client.close();
}

main().catch(e => { console.error(e); process.exit(1); });
