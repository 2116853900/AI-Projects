// SillyNovel CDP: Monitor analysis progress and import results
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
    const result = await this.send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error('Eval error: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    }
    return result.result.value;
  }
  async screenshot(filename) {
    const result = await this.send('Page.captureScreenshot', { format: 'png' });
    if (filename) fs.writeFileSync(filename, Buffer.from(result.data, 'base64'));
  }
  async close() { if (this.ws) this.ws.close(); }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function main() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('index.html'));
  if (!page) throw new Error('No page target');
  const client = new CDPClient(page.webSocketDebuggerUrl);
  await client.connect();

  // Monitor progress
  console.log('Monitoring analysis progress...');
  let lastState = '';
  let stableCount = 0;

  for (let i = 0; i < 180; i++) {
    const status = await client.evaluate(`
      (function() {
        var panel = document.querySelector('.da-panel');
        if (!panel) return JSON.stringify({ state: 'closed' });
        
        var btn = panel.querySelector('.da-btn.primary');
        var btnText = btn ? btn.textContent.trim() : '';
        
        var stageFill = panel.querySelector('.da-progress-fill.stage');
        var stageProgress = stageFill ? (stageFill.style.width || '0%') : '0%';
        
        var fullText = panel.textContent || '';
        
        // Extract progress numbers
        var distillMatch = fullText.match(/蒸馏进度[：:]\\s*(\\d+)\\s*\\/\\s*(\\d+)/);
        var evalMatch = fullText.match(/评估进度[：:]\\s*第\\s*(\\d+)\\s*\\/\\s*(\\d+)\\s*轮/);
        
        var hasCharResults = fullText.indexOf('角色卡') >= 0 && fullText.indexOf('批量导入') >= 0;
        var hasWorldbookResults = fullText.indexOf('世界书') >= 0 && fullText.indexOf('批量导入') >= 0;
        var hasStyleResults = fullText.indexOf('导入风格卡') >= 0;
        
        var errorMsg = '';
        var errEl = panel.querySelector('.da-error');
        if (errEl) errorMsg = errEl.textContent.trim();
        
        return JSON.stringify({
          btnText: btnText,
          stageProgress: stageProgress,
          distillProgress: distillMatch ? distillMatch[1] + '/' + distillMatch[2] : 'none',
          evalProgress: evalMatch ? evalMatch[1] + '/' + evalMatch[2] : 'none',
          hasCharResults: hasCharResults,
          hasWorldbookResults: hasWorldbookResults,
          hasStyleResults: hasStyleResults,
          errorMsg: errorMsg,
          snippet: fullText.substring(0, 400)
        });
      })()
    `);

    var s = JSON.parse(status);
    
    if (s.state === 'closed') {
      console.log('Panel closed unexpectedly!');
      break;
    }

    var currentState = s.btnText + ' | stage:' + s.stageProgress + ' | distill:' + s.distillProgress + ' | eval:' + s.evalProgress;
    
    if (currentState !== lastState) {
      console.log('[' + new Date().toLocaleTimeString() + '] ' + currentState);
      if (s.errorMsg) console.log('  ERROR: ' + s.errorMsg);
      lastState = currentState;
      stableCount = 0;
    } else {
      stableCount++;
    }

    // Check completion
    if (s.btnText.indexOf('开始深度分析') >= 0 && s.btnText.indexOf('分析中') < 0) {
      if (s.hasCharResults || s.hasWorldbookResults || s.hasStyleResults) {
        console.log('\n=== Analysis Complete! ===');
        console.log('  Characters: ' + (s.hasCharResults ? 'Yes' : 'No'));
        console.log('  Worldbook: ' + (s.hasWorldbookResults ? 'Yes' : 'No'));
        console.log('  Style: ' + (s.hasStyleResults ? 'Yes' : 'No'));
        console.log('  Snippet: ' + s.snippet.substring(0, 200));
        break;
      }
    }

    if (stableCount > 36) {
      console.log('\nProgress stable for 3 min. Checking results...');
      if (s.hasCharResults || s.hasWorldbookResults || s.hasStyleResults) {
        console.log('Results detected!');
        break;
      }
      console.log('No results yet. Snippet: ' + s.snippet.substring(0, 200));
    }

    await sleep(5000);
  }

  await client.screenshot('cdp-analysis-result.png');

  // Get detailed results
  console.log('\nGetting detailed results...');
  var resultsDetail = await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return JSON.stringify({ error: 'panel closed' });
      
      var blocks = panel.querySelectorAll('.da-result-block');
      var info = [];
      for (var i = 0; i < blocks.length; i++) {
        var block = blocks[i];
        var title = '';
        var h = block.querySelector('h3, h4, .da-block-title, strong');
        if (h) title = h.textContent.trim();
        
        var items = block.querySelectorAll('.da-result-item, .da-char-card, .da-wb-item, .da-char-preview');
        var btn = block.querySelector('.da-btn.small');
        
        info.push({
          title: title,
          itemCount: items.length,
          hasImportBtn: !!btn,
          btnText: btn ? btn.textContent.trim() : '',
          blockTextPreview: block.textContent.substring(0, 200)
        });
      }
      return JSON.stringify(info);
    })()
  `);
  console.log('Results blocks:', resultsDetail);

  // Import characters
  console.log('\nImporting characters...');
  var charImport = await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'panel not found';
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var text = blocks[i].textContent || '';
        if (text.indexOf('角色') >= 0 && text.indexOf('批量导入') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) { btn.click(); return 'clicked'; }
        }
      }
      return 'not found';
    })()
  `);
  console.log('Character import:', charImport);
  await sleep(5000);

  // Handle any dialog
  for (var d = 0; d < 3; d++) {
    var dialogResult = await client.evaluate(`
      (function() {
        var modals = document.querySelectorAll('.n-modal-container .n-button, .n-dialog .n-button, body > .n-modal .n-button');
        if (modals.length === 0) return 'no dialog';
        for (var i = 0; i < modals.length; i++) {
          var text = modals[i].textContent.trim();
          if (text.indexOf('确定') >= 0 || text.indexOf('OK') >= 0 || text.indexOf('知道了') >= 0) {
            modals[i].click();
            return 'clicked: ' + text;
          }
        }
        // Click last button (usually confirm/OK)
        modals[modals.length - 1].click();
        return 'clicked last: ' + modals[modals.length - 1].textContent.trim();
      })()
    `);
    if (dialogResult === 'no dialog') break;
    console.log('Dialog:', dialogResult);
    await sleep(2000);
  }

  // Import worldbook
  console.log('\nImporting worldbook...');
  var wbImport = await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'panel not found';
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var text = blocks[i].textContent || '';
        if (text.indexOf('世界书') >= 0 && text.indexOf('批量导入') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) { btn.click(); return 'clicked'; }
        }
      }
      return 'not found';
    })()
  `);
  console.log('Worldbook import:', wbImport);
  await sleep(5000);

  // Handle dialogs
  for (var d2 = 0; d2 < 3; d2++) {
    var dr2 = await client.evaluate(`
      (function() {
        var modals = document.querySelectorAll('.n-modal-container .n-button, .n-dialog .n-button, body > .n-modal .n-button');
        if (modals.length === 0) return 'no dialog';
        for (var i = 0; i < modals.length; i++) {
          var text = modals[i].textContent.trim();
          if (text.indexOf('确定') >= 0 || text.indexOf('OK') >= 0 || text.indexOf('知道了') >= 0) {
            modals[i].click();
            return 'clicked: ' + text;
          }
        }
        modals[modals.length - 1].click();
        return 'clicked last';
      })()
    `);
    if (dr2 === 'no dialog') break;
    console.log('Dialog:', dr2);
    await sleep(2000);
  }

  // Import style
  console.log('\nImporting style...');
  var styleImport = await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'panel not found';
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var text = blocks[i].textContent || '';
        if (text.indexOf('导入风格卡') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) { btn.click(); return 'clicked'; }
        }
      }
      return 'not found';
    })()
  `);
  console.log('Style import:', styleImport);
  await sleep(5000);

  // Handle dialogs
  for (var d3 = 0; d3 < 3; d3++) {
    var dr3 = await client.evaluate(`
      (function() {
        var modals = document.querySelectorAll('.n-modal-container .n-button, .n-dialog .n-button, body > .n-modal .n-button');
        if (modals.length === 0) return 'no dialog';
        for (var i = 0; i < modals.length; i++) {
          var text = modals[i].textContent.trim();
          if (text.indexOf('确定') >= 0 || text.indexOf('OK') >= 0 || text.indexOf('知道了') >= 0) {
            modals[i].click();
            return 'clicked: ' + text;
          }
        }
        modals[modals.length - 1].click();
        return 'clicked last';
      })()
    `);
    if (dr3 === 'no dialog') break;
    console.log('Dialog:', dr3);
    await sleep(2000);
  }

  await client.screenshot('cdp-import-complete.png');

  // Verify
  console.log('\nVerifying imported data...');
  var verify = await client.evaluate(`
    (async function() {
      try {
        var projectId = await window.silly.settings.get('lastOpenedProjectId');
        var chars = await window.silly.db.character.list(projectId);
        var worldbook = await window.silly.db.worldbook.list(projectId);
        var charNames = [];
        var wbTitles = [];
        for (var i = 0; i < Math.min(chars.length, 10); i++) {
          charNames.push(chars[i].name || chars[i].characterName || 'unnamed');
        }
        for (var j = 0; j < Math.min(worldbook.length, 10); j++) {
          wbTitles.push(worldbook[j].title || worldbook[j].name || 'unnamed');
        }
        return JSON.stringify({
          projectId: projectId,
          characterCount: chars.length,
          worldbookCount: worldbook.length,
          characterNames: charNames,
          worldbookTitles: wbTitles
        });
      } catch(e) {
        return JSON.stringify({ error: e.message });
      }
    })()
  `);
  console.log('Verification:', verify);

  console.log('\n=== All done! ===');
  await client.close();
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
