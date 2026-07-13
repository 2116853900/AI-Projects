// SillyNovel CDP automation: deep analysis + distill
const http = require('http');
const fs = require('fs');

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
      this.ws.onerror = (e) => reject(new Error('WS error'));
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
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      const desc = result.exceptionDetails.exception?.description || result.exceptionDetails.text;
      throw new Error(`Eval error: ${desc}`);
    }
    return result.result.value;
  }

  async screenshot(filename) {
    const result = await this.send('Page.captureScreenshot', { format: 'png' });
    if (filename) {
      fs.writeFileSync(filename, Buffer.from(result.data, 'base64'));
      console.log(`Screenshot saved: ${filename}`);
    }
    return result.data;
  }

  async close() {
    if (this.ws) this.ws.close();
  }
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function main() {
  const targets = await getTargets();
  const page = targets.find(t => t.type === 'page' && t.url.includes('index.html'));
  if (!page) throw new Error('No SillyNovel page target found');

  const client = new CDPClient(page.webSocketDebuggerUrl);
  await client.connect();
  console.log('=== SillyNovel CDP Automation ===\n');

  // Step 1: Check API key
  console.log('[1] Checking API configuration...');
  const apiConfig = await client.evaluate(`(async () => {
    try {
      const cfg = await window.silly.settings.get('apiConfig');
      return JSON.stringify({
        hasKey: !!(cfg && cfg.apiKey),
        endpoint: cfg?.endpoint || cfg?.apiEndpoint || 'none',
        model: cfg?.model || cfg?.modelName || 'none',
        provider: cfg?.provider || 'openai',
      });
    } catch(e) {
      return JSON.stringify({ error: e.message });
    }
  })()`);
  console.log('API config:', apiConfig);
  const parsed = JSON.parse(apiConfig);

  if (!parsed.hasKey && !parsed.error) {
    console.log('\n[WARNING] No API key found! Deep analysis will fail.');
    console.log('Please configure API key in Settings first.');
    await client.close();
    return;
  }
  if (parsed.error) {
    console.log('Settings check error (might be OK):', parsed.error);
  }

  // Step 2: Verify article is in editor
  console.log('\n[2] Verifying article in editor...');
  const articleInfo = await client.evaluate(`JSON.stringify({
    textLength: document.querySelector('.novel-body')?.innerText?.length || 0,
    preview: (document.querySelector('.novel-body')?.innerText || '').substring(0, 200),
  })`);
  console.log('Article:', articleInfo);
  const article = JSON.parse(articleInfo);
  if (article.textLength < 100) {
    console.log('[WARNING] Article is too short or not found!');
    await client.close();
    return;
  }
  console.log(`Article found: ${article.textLength} characters`);

  // Step 3: Click "深度分析" button
  console.log('\n[3] Clicking "深度分析" button...');
  await client.evaluate(`document.querySelector('.deep-analysis-entry')?.click()`);
  await sleep(2000);

  // Verify panel opened
  const panelOpen = await client.evaluate(`!!document.querySelector('.da-panel')`);
  if (!panelOpen) {
    console.log('[ERROR] Deep analysis panel did not open!');
    await client.screenshot('cdp-error.png');
    await client.close();
    return;
  }
  console.log('Deep analysis panel opened.');
  await client.screenshot('cdp-panel-open.png');

  // Step 4: Select "全文" and "全部" (defaults, but ensure)
  console.log('\n[4] Setting analysis options: 全文 + 全部...');
  // Select "全文" radio
  await client.evaluate(`(() => {
    const radios = document.querySelectorAll('.da-panel input[type="radio"]');
    radios.forEach(r => {
      if (r.value === 'full') r.checked = true;
      if (r.value === 'all') r.checked = true;
    });
    // Trigger change events
    document.querySelectorAll('.da-panel input[type="radio"]').forEach(r => {
      if (r.checked) r.dispatchEvent(new Event('change', { bubbles: true }));
    });
  })()`);
  await sleep(500);

  // Step 5: Click "开始深度分析"
  console.log('\n[5] Clicking "开始深度分析"...');
  await client.evaluate(`(() => {
    const btns = document.querySelectorAll('.da-panel .da-btn.primary');
    const btn = Array.from(btns).find(b => b.textContent.includes('开始深度分析') || b.textContent.includes('分析中'));
    if (btn) { btn.click(); return 'clicked'; }
    return 'not found: ' + Array.from(btns).map(b => b.textContent).join(', ');
  })()`).then(r => console.log('Button click result:', r));
  
  await sleep(3000);
  await client.screenshot('cdp-analysis-started.png');

  // Step 6: Monitor progress
  console.log('\n[6] Monitoring analysis progress...');
  let lastProgress = '';
  let stableCount = 0;
  let isComplete = false;
  
  for (let i = 0; i < 120; i++) {  // Max 10 minutes (120 * 5s)
    const status = await client.evaluate(`(() => {
      const panel = document.querySelector('.da-panel');
      if (!panel) return JSON.stringify({ state: 'panel_closed' });
      
      const btnText = panel.querySelector('.da-btn.primary')?.textContent || '';
      const stageProgress = panel.querySelector('.da-progress-fill.stage')?.style?.width || '0%';
      const progressText = panel.textContent.match(/蒸馏进度[：:](\d+)\s*\/\s*(\d+)/);
      const evalProgress = panel.textContent.match(/评估进度[：:]第\s*(\d+)\s*\/\s*(\d+)\s*轮/);
      
      // Check for results
      const charResults = panel.querySelectorAll('.da-result-block').length;
      const hasCharResults = panel.textContent.includes('角色卡') && panel.textContent.includes('批量导入');
      const hasWorldbookResults = panel.textContent.includes('世界书') && panel.textContent.includes('批量导入');
      const hasStyleResults = panel.textContent.includes('风格') && panel.textContent.includes('导入风格卡');
      
      // Check for error messages
      const errorText = panel.querySelector('.da-error')?.textContent || '';
      
      return JSON.stringify({
        btnText: btnText.trim(),
        stageProgress,
        distillProgress: progressText ? progressText[1] + '/' + progressText[2] : 'none',
        evalProgress: evalProgress ? evalProgress[1] + '/' + evalProgress[2] : 'none',
        hasCharResults,
        hasWorldbookResults,
        hasStyleResults,
        errorText: errorText.trim(),
        panelSnippet: panel.textContent.substring(0, 300),
      });
    })()`);
    
    const s = JSON.parse(status);
    
    if (s.state === 'panel_closed') {
      console.log('Panel was closed unexpectedly!');
      break;
    }
    
    const currentProgress = `${s.btnText} | stage:${s.stageProgress} | distill:${s.distillProgress} | eval:${s.evalProgress}`;
    if (currentProgress !== lastProgress) {
      console.log(`  [${new Date().toLocaleTimeString()}] ${currentProgress}`);
      if (s.errorText) console.log(`  ERROR: ${s.errorText}`);
      lastProgress = currentProgress;
      stableCount = 0;
    } else {
      stableCount++;
    }
    
    // Check if analysis is complete (button text changed back to "开始深度分析" and results are showing)
    if (s.btnText.includes('开始深度分析') && !s.btnText.includes('分析中') && (s.hasCharResults || s.hasWorldbookResults || s.hasStyleResults)) {
      console.log('\n=== Analysis complete! ===');
      console.log(`  Characters: ${s.hasCharResults ? 'Yes' : 'No'}`);
      console.log(`  Worldbook: ${s.hasWorldbookResults ? 'Yes' : 'No'}`);
      console.log(`  Style: ${s.hasStyleResults ? 'Yes' : 'No'}`);
      console.log(`  Panel snippet: ${s.panelSnippet}`);
      isComplete = true;
      break;
    }
    
    // If progress hasn't changed for 30 iterations (2.5 min), check if done
    if (stableCount > 30) {
      console.log('\nProgress stable for 2.5 min, checking if complete...');
      if (s.hasCharResults || s.hasWorldbookResults || s.hasStyleResults) {
        console.log('Results detected!');
        isComplete = true;
        break;
      }
    }
    
    await sleep(5000);
  }
  
  await client.screenshot('cdp-analysis-complete.png');

  if (!isComplete) {
    console.log('\n[WARNING] Analysis may not have completed. Checking for results anyway...');
  }

  // Step 7: Import results
  console.log('\n[7] Importing results...');
  
  // Get detailed results info
  const resultsInfo = await client.evaluate(`(() => {
    const panel = document.querySelector('.da-panel');
    if (!panel) return JSON.stringify({ error: 'panel closed' });
    
    const blocks = panel.querySelectorAll('.da-result-block');
    const info = [];
    blocks.forEach((block, i) => {
      const title = block.querySelector('h4, h3, .da-block-title')?.textContent || '';
      const items = block.querySelectorAll('.da-result-item, .da-char-card, .da-wb-item');
      const importBtn = block.querySelector('.da-btn.small');
      info.push({
        title: title.trim(),
        itemCount: items.length,
        hasImportBtn: !!importBtn,
        importBtnText: importBtn?.textContent?.trim() || '',
      });
    });
    return JSON.stringify(info);
  })()`);
  console.log('Results detail:', resultsInfo);

  // Click "批量导入" for characters
  const importCharResult = await client.evaluate(`(() => {
    const panel = document.querySelector('.da-panel');
    if (!panel) return 'panel not found';
    
    const blocks = panel.querySelectorAll('.da-result-block');
    for (const block of blocks) {
      const text = block.textContent || '';
      if (text.includes('角色') && text.includes('批量导入')) {
        const btn = block.querySelector('.da-btn.small');
        if (btn) {
          btn.click();
          return 'clicked character import';
        }
      }
    }
    return 'character import button not found';
  })()`);
  console.log('Character import:', importCharResult);
  await sleep(3000);

  // Handle potential conflict dialog
  const conflictResult = await client.evaluate(`(() => {
    // Check for NaiveUI dialog
    const dialogs = document.querySelectorAll('.n-modal, .n-dialog');
    if (dialogs.length > 0) {
      const dialogText = dialogs[0].textContent || '';
      if (dialogText.includes('覆盖') || dialogText.includes('跳过') || dialogText.includes('副本')) {
        // Click "创建副本" or "跳过重复" to avoid conflicts
        const btns = dialogs[0].querySelectorAll('button, .n-button');
        for (const btn of btns) {
          if (btn.textContent.includes('跳过')) {
            btn.click();
            return 'conflict: clicked skip';
          }
        }
        // If no skip, click first option
        if (btns.length > 0) {
          btns[0].click();
          return 'conflict: clicked first option';
        }
      }
      // Check for confirmation dialog (summary)
      if (dialogText.includes('成功') || dialogText.includes('失败')) {
        const btns = dialogs[0].querySelectorAll('button, .n-button');
        for (const btn of btns) {
          if (btn.textContent.includes('确定') || btn.textContent.includes('OK')) {
            btn.click();
            return 'summary: clicked OK';
          }
        }
      }
    }
    return 'no dialog';
  })()`);
  console.log('Dialog handling:', conflictResult);
  await sleep(2000);

  // Click "批量导入" for worldbook
  const importWbResult = await client.evaluate(`(() => {
    const panel = document.querySelector('.da-panel');
    if (!panel) return 'panel not found';
    
    const blocks = panel.querySelectorAll('.da-result-block');
    for (const block of blocks) {
      const text = block.textContent || '';
      if (text.includes('世界书') && text.includes('批量导入')) {
        const btn = block.querySelector('.da-btn.small');
        if (btn) {
          btn.click();
          return 'clicked worldbook import';
        }
      }
    }
    return 'worldbook import button not found';
  })()`);
  console.log('Worldbook import:', importWbResult);
  await sleep(3000);

  // Handle any dialog for worldbook
  await client.evaluate(`(() => {
    const dialogs = document.querySelectorAll('.n-modal, .n-dialog');
    for (const d of dialogs) {
      const btns = d.querySelectorAll('button, .n-button');
      for (const btn of btns) {
        if (btn.textContent.includes('确定') || btn.textContent.includes('OK')) {
          btn.click();
          return 'clicked OK';
        }
      }
    }
    return 'no dialog';
  })()`).then(r => { if (r !== 'no dialog') console.log('WB dialog:', r); });
  await sleep(2000);

  // Click "导入风格卡" for style
  const importStyleResult = await client.evaluate(`(() => {
    const panel = document.querySelector('.da-panel');
    if (!panel) return 'panel not found';
    
    const blocks = panel.querySelectorAll('.da-result-block');
    for (const block of blocks) {
      const text = block.textContent || '';
      if (text.includes('风格') && text.includes('导入风格卡')) {
        const btn = block.querySelector('.da-btn.small');
        if (btn) {
          btn.click();
          return 'clicked style import';
        }
      }
    }
    return 'style import button not found';
  })()`);
  console.log('Style import:', importStyleResult);
  await sleep(3000);

  // Handle any dialog for style
  await client.evaluate(`(() => {
    const dialogs = document.querySelectorAll('.n-modal, .n-dialog');
    for (const d of dialogs) {
      const btns = d.querySelectorAll('button, .n-button');
      for (const btn of btns) {
        if (btn.textContent.includes('确定') || btn.textContent.includes('OK')) {
          btn.click();
          return 'clicked OK';
        }
      }
    }
    return 'no dialog';
  })()`).then(r => { if (r !== 'no dialog') console.log('Style dialog:', r); });
  await sleep(2000);

  await client.screenshot('cdp-import-done.png');

  // Final verification - check character count
  console.log('\n[8] Verifying imported data...');
  const verifyResult = await client.evaluate(`(async () => {
    try {
      // Get current project ID
      const projectId = await window.silly.settings.get('lastOpenedProjectId');
      
      // Query character count
      const chars = await window.silly.db.character.list(projectId);
      const worldbook = await window.silly.db.worldbook.list(projectId);
      
      return JSON.stringify({
        projectId,
        characterCount: chars?.length || 0,
        worldbookCount: worldbook?.length || 0,
        characters: (chars || []).slice(0, 5).map(c => c.name || c.characterName || 'unnamed'),
        worldbookTitles: (worldbook || []).slice(0, 5).map(w => w.title || w.name || 'unnamed'),
      });
    } catch(e) {
      return JSON.stringify({ error: e.message });
    }
  })()`);
  console.log('Verification:', verifyResult);

  console.log('\n=== Automation complete! ===');
  await client.close();
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
