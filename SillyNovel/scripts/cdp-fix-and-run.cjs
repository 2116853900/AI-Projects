// Fix model name and increase timeout, then retry analysis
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
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Eval: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    return result.result.value;
  }
  async screenshot(f) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    if (f) fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
  }
  async close() { if (this.ws) this.ws.close(); }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function main() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('index.html'));
  const client = new CDPClient(page.webSocketDebuggerUrl);
  await client.connect();

  // Step 1: Fix model name and set timeout
  console.log('[1] Fixing API configuration...');
  var fixResult = await client.evaluate(`
    (async function() {
      // Get current config
      var cfg = await window.silly.settings.get('apiConfig');
      console.log('Before:', JSON.stringify(cfg));
      
      // Only increase timeout, keep model name as-is
      cfg.timeout = 180000;  // 3 minutes for large text
      
      // Save
      await window.silly.settings.set('apiConfig', cfg);
      
      // Verify
      var verify = await window.silly.settings.get('apiConfig');
      return JSON.stringify({
        model: verify.model || verify.modelName,
        endpoint: verify.endpoint || verify.apiEndpoint,
        timeout: verify.timeout,
        hasKey: !!verify.apiKey
      });
    })()
  `);
  console.log('Config after fix:', fixResult);

  // Step 2: Close any existing panel and reopen
  console.log('\n[2] Reopening deep analysis panel...');
  // Close existing panel if any
  await client.evaluate(`
    (function() {
      var closeBtn = document.querySelector('.da-close');
      if (closeBtn) closeBtn.click();
    })()
  `);
  await sleep(1000);

  // Open panel
  await client.evaluate('document.querySelector(".deep-analysis-entry").click()');
  await sleep(2000);

  // Verify panel is open
  var panelCheck = await client.evaluate('!!document.querySelector(".da-panel")');
  console.log('Panel open:', panelCheck);

  // Step 3: Start analysis with proper Vue click
  console.log('\n[3] Starting deep analysis...');
  var clickResult = await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'no panel';
      var btn = panel.querySelector('.da-btn.primary');
      if (!btn) return 'no button';
      
      var rect = btn.getBoundingClientRect();
      var evt = new MouseEvent('click', {
        view: window, bubbles: true, cancelable: true,
        clientX: rect.x + rect.width / 2,
        clientY: rect.y + rect.height / 2
      });
      btn.dispatchEvent(evt);
      return 'clicked: ' + btn.textContent.trim();
    })()
  `);
  console.log('Click:', clickResult);
  await sleep(5000);

  // Step 4: Monitor progress
  console.log('\n[4] Monitoring progress (timeout=120s per LLM call)...');
  var lastState = '';
  var stableCount = 0;

  for (var i = 0; i < 240; i++) {  // Max 20 minutes
    var status = await client.evaluate(`
      (function() {
        var panel = document.querySelector('.da-panel');
        if (!panel) return JSON.stringify({ state: 'closed' });
        
        var btn = panel.querySelector('.da-btn.primary');
        var btnText = btn ? btn.textContent.trim() : '';
        var stageFill = panel.querySelector('.da-progress-fill.stage');
        var stageProgress = stageFill ? (stageFill.style.width || '0%') : '0%';
        var fullText = panel.textContent || '';
        
        var distillMatch = fullText.match(/蒸馏进度[：:]\\s*(\\d+)\\s*\\/\\s*(\\d+)/);
        var evalMatch = fullText.match(/评估进度[：:]\\s*第\\s*(\\d+)\\s*\\/\\s*(\\d+)\\s*轮/);
        
        var hasCharResults = fullText.indexOf('角色卡') >= 0 && fullText.indexOf('批量导入') >= 0;
        var hasWorldbookResults = fullText.indexOf('世界书') >= 0 && fullText.indexOf('批量导入') >= 0;
        var hasStyleResults = fullText.indexOf('导入风格卡') >= 0;
        
        // Check for error text
        var hasError = fullText.indexOf('失败') >= 0 && fullText.indexOf('批量导入') < 0;
        
        return JSON.stringify({
          btnText: btnText,
          stageProgress: stageProgress,
          distillProgress: distillMatch ? (distillMatch[1] + '/' + distillMatch[2]) : 'none',
          evalProgress: evalMatch ? (evalMatch[1] + '/' + evalMatch[2]) : 'none',
          hasCharResults: hasCharResults,
          hasWorldbookResults: hasWorldbookResults,
          hasStyleResults: hasStyleResults,
          hasError: hasError,
          snippet: fullText.substring(0, 300)
        });
      })()
    `);
    
    var s = JSON.parse(status);
    if (s.state === 'closed') { console.log('Panel closed!'); break; }
    
    var cur = s.btnText + ' | stage:' + s.stageProgress + ' | distill:' + s.distillProgress + ' | eval:' + s.evalProgress;
    if (cur !== lastState) {
      console.log('[' + new Date().toLocaleTimeString() + '] ' + cur);
      if (s.hasError) console.log('  ERROR? snippet: ' + s.snippet.substring(0, 200));
      lastState = cur;
      stableCount = 0;
    } else {
      stableCount++;
    }
    
    // Complete check
    if (s.btnText.indexOf('分析中') < 0) {
      if (s.hasCharResults || s.hasWorldbookResults || s.hasStyleResults) {
        console.log('\n=== ANALYSIS COMPLETE ===');
        console.log('  Characters: ' + s.hasCharResults);
        console.log('  Worldbook: ' + s.hasWorldbookResults);
        console.log('  Style: ' + s.hasStyleResults);
        console.log('  Snippet: ' + s.snippet.substring(0, 200));
        break;
      }
    }
    
    if (stableCount > 36) {
      console.log('\nStable 3min. Snippet: ' + s.snippet);
      if (s.hasCharResults || s.hasWorldbookResults) { break; }
    }
    
    await sleep(5000);
  }

  await client.screenshot('cdp-final.png');

  // Step 5: Get results and import
  console.log('\n[5] Getting results...');
  var resultsInfo = await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'no panel';
      var blocks = panel.querySelectorAll('.da-result-block');
      var info = [];
      for (var i = 0; i < blocks.length; i++) {
        info.push({
          preview: blocks[i].textContent.substring(0, 150),
          hasImportBtn: !!blocks[i].querySelector('.da-btn.small'),
          btnText: blocks[i].querySelector('.da-btn.small')?.textContent?.trim() || ''
        });
      }
      return JSON.stringify(info);
    })()
  `);
  console.log('Results:', resultsInfo);

  // Import characters
  console.log('\nImporting characters...');
  await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return;
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var t = blocks[i].textContent || '';
        if ((t.indexOf('角色') >= 0 || t.indexOf('character') >= 0) && t.indexOf('批量导入') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) { btn.click(); return 'clicked'; }
        }
      }
    })()
  `);
  await sleep(5000);
  // Handle dialogs
  for (var d = 0; d < 5; d++) {
    var dr = await client.evaluate(`
      (function() {
        var btns = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button, body > div[class*=n-modal] .n-button, .n-modal-container .n-button');
        if (btns.length === 0) return 'no dialog';
        for (var i = 0; i < btns.length; i++) {
          var t = btns[i].textContent.trim();
          if (t.indexOf('确定') >= 0 || t === 'OK' || t.indexOf('知道了') >= 0 || t.indexOf('关闭') >= 0 || t.indexOf('完成') >= 0) {
            btns[i].click(); return 'clicked: ' + t;
          }
        }
        btns[btns.length-1].click();
        return 'clicked last: ' + btns[btns.length-1].textContent.trim();
      })()
    `);
    if (dr === 'no dialog') break;
    console.log('  Dialog:', dr);
    await sleep(2000);
  }

  // Import worldbook
  console.log('\nImporting worldbook...');
  await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return;
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var t = blocks[i].textContent || '';
        if ((t.indexOf('世界书') >= 0 || t.indexOf('worldbook') >= 0) && t.indexOf('批量导入') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) { btn.click(); return 'clicked'; }
        }
      }
    })()
  `);
  await sleep(5000);
  for (var d2 = 0; d2 < 5; d2++) {
    var dr2 = await client.evaluate(`
      (function() {
        var btns = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button, body > div[class*=n-modal] .n-button, .n-modal-container .n-button');
        if (btns.length === 0) return 'no dialog';
        for (var i = 0; i < btns.length; i++) {
          var t = btns[i].textContent.trim();
          if (t.indexOf('确定') >= 0 || t === 'OK' || t.indexOf('知道了') >= 0 || t.indexOf('关闭') >= 0 || t.indexOf('完成') >= 0) {
            btns[i].click(); return 'clicked: ' + t;
          }
        }
        btns[btns.length-1].click();
        return 'clicked last';
      })()
    `);
    if (dr2 === 'no dialog') break;
    console.log('  Dialog:', dr2);
    await sleep(2000);
  }

  // Import style
  console.log('\nImporting style...');
  await client.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return;
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var t = blocks[i].textContent || '';
        if (t.indexOf('导入风格卡') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) { btn.click(); return 'clicked'; }
        }
      }
    })()
  `);
  await sleep(5000);
  for (var d3 = 0; d3 < 5; d3++) {
    var dr3 = await client.evaluate(`
      (function() {
        var btns = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button, body > div[class*=n-modal] .n-button, .n-modal-container .n-button');
        if (btns.length === 0) return 'no dialog';
        for (var i = 0; i < btns.length; i++) {
          var t = btns[i].textContent.trim();
          if (t.indexOf('确定') >= 0 || t === 'OK' || t.indexOf('知道了') >= 0 || t.indexOf('关闭') >= 0 || t.indexOf('完成') >= 0) {
            btns[i].click(); return 'clicked: ' + t;
          }
        }
        btns[btns.length-1].click();
        return 'clicked last';
      })()
    `);
    if (dr3 === 'no dialog') break;
    console.log('  Dialog:', dr3);
    await sleep(2000);
  }

  await client.screenshot('cdp-all-imported.png');

  // Verify
  console.log('\n[6] Verifying...');
  var verify = await client.evaluate(`
    (async function() {
      try {
        var pid = await window.silly.settings.get('lastOpenedProjectId');
        var chars = await window.silly.db.character.list(pid);
        var wbs = await window.silly.db.worldbook.list(pid);
        var cNames = [], wTitles = [];
        for (var i = 0; i < Math.min(chars.length, 15); i++) cNames.push(chars[i].name || chars[i].characterName || '?');
        for (var j = 0; j < Math.min(wbs.length, 15); j++) wTitles.push(wbs[j].title || wbs[j].name || '?');
        return JSON.stringify({ charCount: chars.length, wbCount: wbs.length, charNames: cNames, wbTitles: wTitles });
      } catch(e) { return JSON.stringify({ error: e.message }); }
    })()
  `);
  console.log('Final:', verify);
  console.log('\n=== DONE ===');
  await client.close();
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
