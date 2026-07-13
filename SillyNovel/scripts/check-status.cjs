// Check current state of analysis results
const http = require('http');

async function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json', (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

class WS {
  constructor(url) { this.url = url; this.ws = null; this.id = 0; this.pending = new Map(); }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new Error('ws error'));
      this.ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.id && this.pending.has(m.id)) {
          const { resolve, reject } = this.pending.get(m.id);
          this.pending.delete(m.id);
          if (m.error) reject(new Error(JSON.stringify(m.error)));
          else resolve(m.result);
        }
      };
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  evaluate(expr) {
    return this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  }
  close() { if (this.ws) this.ws.close(); }
}

async function main() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('index'));
  if (!page) { console.log('No page target found'); return; }
  
  const ws = new WS(page.webSocketDebuggerUrl);
  await ws.connect();
  
  // Check DB state
  const dbResult = await ws.evaluate(`
    (async function() {
      try {
        var pid = await window.silly.settings.get('lastOpenedProjectId');
        var chars = await window.silly.db.character.list(pid);
        var wbs = await window.silly.db.worldbook.list(pid);
        var cN = [], wT = [];
        for (var i = 0; i < Math.min(chars.length, 20); i++) cN.push(chars[i].name || chars[i].characterName || '?');
        for (var j = 0; j < Math.min(wbs.length, 20); j++) wT.push(wbs[j].title || wbs[j].name || '?');
        return JSON.stringify({ 
          projectId: pid,
          charCount: chars.length, 
          wbCount: wbs.length, 
          charNames: cN, 
          wbTitles: wT 
        });
      } catch(e) { return JSON.stringify({ error: e.message, stack: e.stack }); }
    })()
  `);
  console.log('DB State:', dbResult.result.value);
  
  // Check panel state
  const panelResult = await ws.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      var entry = document.querySelector('.deep-analysis-entry');
      var btns = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button');
      var body = document.body.innerText.substring(0, 500);
      
      var panelInfo = 'no panel';
      if (panel) {
        var btn = panel.querySelector('.da-btn.primary');
        var blocks = panel.querySelectorAll('.da-result-block');
        var fullText = panel.textContent || '';
        panelInfo = JSON.stringify({
          btnText: btn ? btn.textContent.trim() : 'none',
          blockCount: blocks.length,
          hasCharImport: fullText.indexOf('批量导入') >= 0 && fullText.indexOf('角色') >= 0,
          hasWbImport: fullText.indexOf('批量导入') >= 0 && fullText.indexOf('世界书') >= 0,
          hasStyleImport: fullText.indexOf('导入风格卡') >= 0,
          snippet: fullText.substring(0, 400)
        });
      }
      
      return JSON.stringify({
        panelExists: !!panel,
        panelInfo: panelInfo,
        dialogBtnCount: btns.length,
        bodySnippet: body
      });
    })()
  `);
  console.log('Panel State:', panelResult.result.value);
  
  ws.close();
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
