// Import analysis results into the project database
const http = require('http');
const fs = require('fs');

async function getTargets() {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:9222/json', (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.ws = null; this.msgId = 0; this.pending = new Map(); }
  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new Error('WS error'));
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
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('Eval error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async screenshot(f) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    if (f) fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
  }
  async close() { if (this.ws) this.ws.close(); }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function clickImportBtn(cdp, blockIndex, label) {
  // Find and click the import button in the specified result block
  const result = await cdp.evaluate(
    '(function() {' +
    '  var panel = document.querySelector(".da-panel");' +
    '  if (!panel) return "no panel";' +
    '  var blocks = panel.querySelectorAll(".da-result-block");' +
    '  if (' + blockIndex + ' >= blocks.length) return "block ' + blockIndex + ' not found (total: " + blocks.length + ")";' +
    '  var block = blocks[' + blockIndex + '];' +
    '  var btn = block.querySelector(".da-btn.small");' +
    '  if (!btn) return "no import button in block ' + blockIndex + '";' +
    '  var btnText = btn.textContent.trim();' +
    '  var rect = btn.getBoundingClientRect();' +
    '  var evt = new MouseEvent("click", { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });' +
    '  btn.dispatchEvent(evt);' +
    '  return "clicked: " + btnText;' +
    '})()'
  );
  return result;
}

async function handleDialogs(cdp) {
  for (let d = 0; d < 10; d++) {
    const dr = await cdp.evaluate(`
      (function() {
        // Find all visible buttons in modals/dialogs
        var selectors = '.n-modal .n-button, .n-dialog .n-button, body > div[class*=n-modal] .n-button, .n-modal-container .n-button, .n-message-render .n-button';
        var btns = document.querySelectorAll(selectors);
        if (btns.length === 0) return 'no dialog';
        var texts = [];
        for (var i = 0; i < btns.length; i++) texts.push(btns[i].textContent.trim());
        // Priority: 确定 > OK > 知道了 > 关闭 > 完成 > 覆盖 > 跳过 > 创建副本
        var priorities = ['确定', 'OK', '知道了', '关闭', '完成', '覆盖', '跳过', '创建副本'];
        for (var p = 0; p < priorities.length; p++) {
          for (var i = 0; i < btns.length; i++) {
            var t = btns[i].textContent.trim();
            if (t === priorities[p] || t.indexOf(priorities[p]) >= 0) {
              var rect = btns[i].getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) continue;
              var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
              btns[i].dispatchEvent(evt);
              return 'clicked: ' + t;
            }
          }
        }
        return 'dialog found but no matching btn: ' + texts.join(', ');
      })()
    `);
    if (dr === 'no dialog') return 'done';
    console.log('    Dialog:', dr);
    if (dr.indexOf('no matching btn') >= 0) return dr;
    await sleep(2000);
  }
  return 'timeout';
}

async function main() {
  console.log('=== Import Analysis Results ===\n');
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('index'));
  if (!page) { console.log('ERROR: No page target'); process.exit(1); }
  const cdp = new CDP(page.webSocketDebuggerUrl);
  await cdp.connect();

  // First, inspect the result blocks to understand their structure
  console.log('[1] Inspecting result blocks...');
  const blocksInfo = await cdp.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return JSON.stringify({ error: 'no panel' });
      var blocks = panel.querySelectorAll('.da-result-block');
      var info = [];
      for (var i = 0; i < blocks.length; i++) {
        var t = blocks[i].textContent || '';
        var btns = blocks[i].querySelectorAll('.da-btn.small');
        var btnTexts = [];
        for (var j = 0; j < btns.length; j++) btnTexts.push(btns[j].textContent.trim());
        info.push({
          index: i,
          preview: t.substring(0, 80),
          btnCount: btns.length,
          btnTexts: btnTexts,
          isChar: t.indexOf('角色') >= 0,
          isWb: t.indexOf('世界书') >= 0,
          isStyle: t.indexOf('风格') >= 0 || t.indexOf('导入风格卡') >= 0
        });
      }
      return JSON.stringify(info);
    })()
  `);
  console.log('  Blocks:', blocksInfo);

  // Import each block
  const blocks = JSON.parse(blocksInfo);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const label = b.isChar ? 'characters' : (b.isWb ? 'worldbook' : (b.isStyle ? 'style' : 'block-' + i));
    console.log('\n[' + (i+2) + '] Importing ' + label + ' (block ' + i + ')...');
    
    const clickResult = await clickImportBtn(cdp, i, label);
    console.log('  Click:', clickResult);
    await sleep(2000);

    const dialogResult = await handleDialogs(cdp);
    console.log('  Dialogs:', dialogResult);
    await sleep(1000);
  }

  await cdp.screenshot('cdp-after-import.png');

  // Verify
  console.log('\n[Final] Verifying imported data...');
  const verify = await cdp.evaluate(`
    (async function() {
      try {
        var pid = await window.silly.settings.get('lastOpenedProjectId');
        var chars = await window.silly.db.character.list(pid);
        var wbs = await window.silly.db.worldbook.list(pid);
        var cN = [], wT = [];
        for (var i = 0; i < Math.min(chars.length, 20); i++) cN.push(chars[i].name || chars[i].characterName || '?');
        for (var j = 0; j < Math.min(wbs.length, 20); j++) wT.push(wbs[j].title || wbs[j].name || '?');
        return JSON.stringify({ charCount: chars.length, wbCount: wbs.length, charNames: cN, wbTitles: wT });
      } catch(e) { return JSON.stringify({ error: e.message }); }
    })()
  `);
  console.log('  Result:', verify);
  console.log('\n=== DONE ===');
  await cdp.close();
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
