// Deep analysis automation: set timeout -> open panel -> start -> monitor -> import -> verify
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

async function main() {
  console.log('=== SillyNovel Deep Analysis Automation ===\n');

  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('index'));
  if (!page) { console.log('ERROR: No page target'); process.exit(1); }
  const cdp = new CDP(page.webSocketDebuggerUrl);
  await cdp.connect();
  console.log('[OK] CDP connected');

  // Step 1: Verify and fix API config
  console.log('\n[1] Verifying API configuration...');
  const cfgJson = await cdp.evaluate(`
    (async function() {
      var cfg = await window.silly.settings.get('apiConfig');
      if (!cfg.timeout || cfg.timeout < 180000) {
        cfg.timeout = 180000;
        await window.silly.settings.set('apiConfig', cfg);
      }
      var v = await window.silly.settings.get('apiConfig');
      return JSON.stringify({ model: v.model || v.modelName, endpoint: v.endpoint, timeout: v.timeout, hasKey: !!v.apiKey });
    })()
  `);
  console.log('  Config:', cfgJson);

  // Step 2: Check editor content
  console.log('\n[2] Checking editor content...');
  const contentInfo = await cdp.evaluate(`
    (function() {
      var body = document.querySelector('.novel-body');
      var text = body ? body.innerText : '';
      return JSON.stringify({ hasContent: text.length > 100, charCount: text.length, preview: text.substring(0, 100) });
    })()
  `);
  console.log('  Content:', contentInfo);

  // Step 3: Close any existing panel, then open
  console.log('\n[3] Opening deep analysis panel...');
  await cdp.evaluate(`
    (function() {
      var closeBtn = document.querySelector('.da-close');
      if (closeBtn) closeBtn.click();
      var dialogs = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button');
      for (var i = 0; i < dialogs.length; i++) {
        var t = dialogs[i].textContent.trim();
        if (t.indexOf('确定') >= 0 || t.indexOf('关闭') >= 0 || t.indexOf('知道了') >= 0) { dialogs[i].click(); break; }
      }
    })()
  `);
  await sleep(1000);

  // Open panel via Vue-compatible click
  await cdp.evaluate(`
    (function() {
      var btn = document.querySelector('.deep-analysis-entry');
      if (btn) {
        var rect = btn.getBoundingClientRect();
        var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
        btn.dispatchEvent(evt);
      }
    })()
  `);
  await sleep(2000);

  const panelOpen = await cdp.evaluate('!!document.querySelector(".da-panel")');
  console.log('  Panel open:', panelOpen);
  if (!panelOpen) {
    // Retry with direct click
    await cdp.evaluate('document.querySelector(".deep-analysis-entry").click()');
    await sleep(2000);
    const panelOpen2 = await cdp.evaluate('!!document.querySelector(".da-panel")');
    console.log('  Panel open (retry):', panelOpen2);
    if (!panelOpen2) { console.log('ERROR: Cannot open panel'); await cdp.close(); process.exit(1); }
  }

  // Step 4: Verify mode is 'all'
  console.log('\n[4] Setting mode to "all"...');
  await cdp.evaluate(`
    (function() {
      var radios = document.querySelectorAll('.da-panel input[type=radio][value=all]');
      if (radios.length > 0) {
        var r = radios[0];
        var rect = r.getBoundingClientRect();
        var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
        r.dispatchEvent(evt);
        r.checked = true;
      }
    })()
  `);
  await sleep(500);

  // Step 5: Start analysis
  console.log('\n[5] Starting deep analysis (mode=all: character + worldbuilding + style)...');
  const clickResult = await cdp.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'no panel';
      var btn = panel.querySelector('.da-btn.primary');
      if (!btn) return 'no button';
      var rect = btn.getBoundingClientRect();
      var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
      btn.dispatchEvent(evt);
      return 'clicked: ' + btn.textContent.trim();
    })()
  `);
  console.log('  Click:', clickResult);
  await sleep(5000);

  // Step 6: Monitor progress (up to 15 minutes)
  console.log('\n[6] Monitoring progress (max 15 minutes)...');
  console.log('  (3 LLM calls expected: character -> worldbuilding -> style)');
  let lastState = '';
  let stableCount = 0;
  let analysisDone = false;

  for (let i = 0; i < 180; i++) {  // 180 * 5s = 15 min
    const status = await cdp.evaluate(`
      (function() {
        var panel = document.querySelector('.da-panel');
        if (!panel) return JSON.stringify({ state: 'closed' });
        var btn = panel.querySelector('.da-btn.primary');
        var btnText = btn ? btn.textContent.trim() : '';
        var fullText = panel.textContent || '';
        var hasChars = fullText.indexOf('角色卡') >= 0 || (fullText.indexOf('角色') >= 0 && fullText.indexOf('批量导入') >= 0);
        var hasWb = fullText.indexOf('世界书') >= 0 && fullText.indexOf('批量导入') >= 0;
        var hasStyle = fullText.indexOf('导入风格卡') >= 0;
        var hasError = (fullText.indexOf('失败') >= 0 || fullText.indexOf('错误') >= 0) && fullText.indexOf('批量导入') < 0;
        var hasCancel = fullText.indexOf('取消') >= 0 && btnText.indexOf('分析中') >= 0;
        var resultBlocks = panel.querySelectorAll('.da-result-block').length;
        return JSON.stringify({ btnText: btnText, hasChars: hasChars, hasWb: hasWb, hasStyle: hasStyle, hasError: hasError, resultBlocks: resultBlocks, snippet: fullText.substring(0, 500) });
      })()
    `);
    const s = JSON.parse(status);
    if (s.state === 'closed') { console.log('  Panel closed!'); break; }

    const cur = s.btnText + ' | blocks:' + s.resultBlocks + ' | char:' + s.hasChars + ' | wb:' + s.hasWb + ' | style:' + s.hasStyle;
    if (cur !== lastState) {
      console.log('  [' + new Date().toLocaleTimeString() + '] ' + cur);
      if (s.hasError) console.log('    ERROR? snippet: ' + s.snippet.substring(0, 200));
      lastState = cur;
      stableCount = 0;
    } else {
      stableCount++;
    }

    // Check completion: button no longer says "分析中" AND has results
    if (s.btnText.indexOf('分析中') < 0 && s.btnText.indexOf('深度分析') >= 0) {
      if (s.hasChars || s.hasWb || s.hasStyle) {
        console.log('\n  === ANALYSIS COMPLETE ===');
        console.log('  Characters: ' + s.hasChars + ' | Worldbook: ' + s.hasWb + ' | Style: ' + s.hasStyle);
        console.log('  Result blocks: ' + s.resultBlocks);
        analysisDone = true;
        break;
      }
    }

    // If stable for too long (5 min), check if there are results
    if (stableCount > 60) {  // 5 min stable
      console.log('\n  Stable 5min. Checking results...');
      if (s.hasChars || s.hasWb || s.hasStyle) {
        console.log('  Results found after stable period.');
        analysisDone = true;
        break;
      }
      console.log('  No results. Snippet: ' + s.snippet.substring(0, 300));
      break;
    }

    await sleep(5000);
  }

  await cdp.screenshot('cdp-analysis-done.png');

  if (!analysisDone) {
    console.log('\n[!] Analysis may not have completed. Checking for any partial results...');
    const partial = await cdp.evaluate(`
      (function() {
        var panel = document.querySelector('.da-panel');
        if (!panel) return JSON.stringify({ state: 'closed' });
        var fullText = panel.textContent || '';
        var blocks = panel.querySelectorAll('.da-result-block');
        var info = [];
        for (var i = 0; i < blocks.length; i++) {
          info.push({ text: blocks[i].textContent.substring(0, 100), hasBtn: !!blocks[i].querySelector('.da-btn.small') });
        }
        return JSON.stringify({ btnText: panel.querySelector('.da-btn.primary')?.textContent?.trim() || '', blocks: info, snippet: fullText.substring(0, 800) });
      })()
    `);
    console.log('  Partial:', partial);
  }

  // Step 7: Import results
  console.log('\n[7] Importing results...');

  // Import characters
  console.log('  [7a] Importing characters...');
  const charResult = await cdp.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'no panel';
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var t = blocks[i].textContent || '';
        if ((t.indexOf('角色') >= 0) && t.indexOf('批量导入') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) {
            var rect = btn.getBoundingClientRect();
            var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
            btn.dispatchEvent(evt);
            return 'clicked: ' + btn.textContent.trim();
          }
        }
      }
      return 'not found';
    })()
  `);
  console.log('    ', charResult);
  await sleep(3000);

  // Handle any dialog
  for (let d = 0; d < 8; d++) {
    const dr = await cdp.evaluate(`
      (function() {
        var btns = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button, body > div[class*=n-modal] .n-button, .n-modal-container .n-button');
        if (btns.length === 0) return 'no dialog';
        var texts = [];
        for (var i = 0; i < btns.length; i++) texts.push(btns[i].textContent.trim());
        // Click confirm/OK/确定
        for (var i = 0; i < btns.length; i++) {
          var t = btns[i].textContent.trim();
          if (t.indexOf('确定') >= 0 || t === 'OK' || t.indexOf('知道了') >= 0 || t.indexOf('关闭') >= 0 || t.indexOf('完成') >= 0 || t.indexOf('覆盖') >= 0 || t.indexOf('跳过') >= 0 || t.indexOf('创建副本') >= 0) {
            var rect = btns[i].getBoundingClientRect();
            var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
            btns[i].dispatchEvent(evt);
            return 'clicked: ' + t;
          }
        }
        return 'dialog found but no matching btn: ' + texts.join(', ');
      })()
    `);
    if (dr === 'no dialog') break;
    console.log('    Dialog:', dr);
    await sleep(1500);
  }

  // Import worldbook
  console.log('  [7b] Importing worldbook...');
  await sleep(1000);
  const wbResult = await cdp.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'no panel';
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var t = blocks[i].textContent || '';
        if (t.indexOf('世界书') >= 0 && t.indexOf('批量导入') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) {
            var rect = btn.getBoundingClientRect();
            var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
            btn.dispatchEvent(evt);
            return 'clicked: ' + btn.textContent.trim();
          }
        }
      }
      return 'not found';
    })()
  `);
  console.log('    ', wbResult);
  await sleep(3000);

  for (let d = 0; d < 8; d++) {
    const dr = await cdp.evaluate(`
      (function() {
        var btns = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button, body > div[class*=n-modal] .n-button, .n-modal-container .n-button');
        if (btns.length === 0) return 'no dialog';
        for (var i = 0; i < btns.length; i++) {
          var t = btns[i].textContent.trim();
          if (t.indexOf('确定') >= 0 || t === 'OK' || t.indexOf('知道了') >= 0 || t.indexOf('关闭') >= 0 || t.indexOf('完成') >= 0 || t.indexOf('覆盖') >= 0 || t.indexOf('跳过') >= 0 || t.indexOf('创建副本') >= 0) {
            var rect = btns[i].getBoundingClientRect();
            var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
            btns[i].dispatchEvent(evt);
            return 'clicked: ' + t;
          }
        }
        return 'no matching btn';
      })()
    `);
    if (dr === 'no dialog') break;
    console.log('    Dialog:', dr);
    await sleep(1500);
  }

  // Import style
  console.log('  [7c] Importing style...');
  await sleep(1000);
  const styleResult = await cdp.evaluate(`
    (function() {
      var panel = document.querySelector('.da-panel');
      if (!panel) return 'no panel';
      var blocks = panel.querySelectorAll('.da-result-block');
      for (var i = 0; i < blocks.length; i++) {
        var t = blocks[i].textContent || '';
        if (t.indexOf('导入风格卡') >= 0) {
          var btn = blocks[i].querySelector('.da-btn.small');
          if (btn) {
            var rect = btn.getBoundingClientRect();
            var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
            btn.dispatchEvent(evt);
            return 'clicked: ' + btn.textContent.trim();
          }
        }
      }
      return 'not found';
    })()
  `);
  console.log('    ', styleResult);
  await sleep(3000);

  for (let d = 0; d < 8; d++) {
    const dr = await cdp.evaluate(`
      (function() {
        var btns = document.querySelectorAll('.n-modal .n-button, .n-dialog .n-button, body > div[class*=n-modal] .n-button, .n-modal-container .n-button');
        if (btns.length === 0) return 'no dialog';
        for (var i = 0; i < btns.length; i++) {
          var t = btns[i].textContent.trim();
          if (t.indexOf('确定') >= 0 || t === 'OK' || t.indexOf('知道了') >= 0 || t.indexOf('关闭') >= 0 || t.indexOf('完成') >= 0) {
            var rect = btns[i].getBoundingClientRect();
            var evt = new MouseEvent('click', { view: window, bubbles: true, cancelable: true, clientX: rect.x + rect.width/2, clientY: rect.y + rect.height/2 });
            btns[i].dispatchEvent(evt);
            return 'clicked: ' + t;
          }
        }
        return 'no matching btn';
      })()
    `);
    if (dr === 'no dialog') break;
    console.log('    Dialog:', dr);
    await sleep(1500);
  }

  await cdp.screenshot('cdp-all-imported.png');

  // Step 8: Verify
  console.log('\n[8] Verifying imported data...');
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
  console.log('  Final result:', verify);
  console.log('\n=== DONE ===');
  await cdp.close();
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
