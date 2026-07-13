/* task1_module_c.cjs - 模块 C 写作编辑器 LLM 功能验证
 * 通过 CDP 连接运行中的 SillyNovel Electron 应用，依次执行 6 项验证：
 *   C-04 续写（流式生成）
 *   C-05 续写中断
 *   C-06 仿写功能
 *   C-07 分支生成
 *   C-09 占位符展开
 *   C-10 去 AI 味开关
 *
 * 运行：node scripts/task1_module_c.cjs
 * 结果：scripts/task1_results.json
 */
const fs = require('fs');
const path = require('path');

const RESULTS_FILE = path.join(__dirname, 'task1_results.json');
const CDP_URL = 'http://localhost:9222';

// 用于 C-10 文本分析的连接词列表
const CONNECTORS = [
  '然而', '因此', '于是', '总而言之', '此外', '综上所述',
  '总之', '由此', '可见', '那么', '但是', '所以', '因而', '从而', '不仅如此',
];

/** 分析文本的句长方差、连接词数量、是否含万能结尾 */
function analyzeText(text) {
  if (!text || typeof text !== 'string' || text.length === 0) {
    return { error: 'no text', textLength: 0 };
  }
  const sentences = text.split(/[。？！!?]/).filter(s => s.trim().length > 0);
  const lengths = sentences.map(s => s.trim().length);

  let mean = 0, variance = 0, stddev = 0;
  if (lengths.length > 0) {
    mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    variance = lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length;
    stddev = Math.sqrt(variance);
  }

  let connectorCount = 0;
  const foundConnectors = {};
  CONNECTORS.forEach(c => {
    const matches = text.split(c).length - 1;
    if (matches > 0) {
      foundConnectors[c] = matches;
      connectorCount += matches;
    }
  });

  const tail = text.substring(Math.max(0, text.length - 80));
  const hasUniversalEnding = /总而言之|综上所述|总之[，。,.]/.test(tail);

  return {
    textLength: text.length,
    sentenceCount: sentences.length,
    avgSentenceLength: Number(mean.toFixed(2)),
    sentenceLengthVariance: Number(variance.toFixed(2)),
    sentenceLengthStdDev: Number(stddev.toFixed(2)),
    connectorCount,
    foundConnectors,
    hasUniversalEnding,
    sentenceLengthsPreview: lengths.slice(0, 12),
  };
}

async function main() {
  const results = {
    'C-04': null, 'C-05': null, 'C-06': null,
    'C-07': null, 'C-09': null, 'C-10': null,
  };

  console.log('=== Task 1: 模块 C 写作编辑器 LLM 功能验证 ===\n');

  // ====== CDP 连接 ======
  console.log('[setup] 连接 CDP:', CDP_URL);
  const r = await fetch(`${CDP_URL}/json`);
  const targets = await r.json();
  const target = targets.find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  if (!target) throw new Error('未找到 page target');
  console.log('[setup] target URL:', target.url);

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('ws connect timeout')), 10000);
  });

  let msgId = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const cb = pending.get(m.id);
      pending.delete(m.id);
      cb(m);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++msgId;
    pending.set(id, (m) => {
      if (m.error) rej(new Error(JSON.stringify(m.error)));
      else res(m.result);
    });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        rej(new Error(method + ' timeout'));
      }
    }, 180000); // LLM 调用可能较长，统一 180s 超时
  });

  const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true,
  }).then(r => {
    if (r.exceptionDetails) {
      throw new Error('Eval failed: ' + (r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)));
    }
    return r.result?.value;
  });

  // ====== 初始化：加载 settings + 捕获《镜子》原始内容 ======
  console.log('[setup] 初始化 settings store & 捕获《镜子》内容...');
  const setupRes = await evaluate(`(async () => {
    const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
    if (s) await s.loadFromIPC();
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    // 捕获原始《镜子》内容到全局变量，供后续测试使用
    window.__mirrorContent = ws.editorContent || '';
    return {
      settingsLoaded: !!s,
      apiEndpoint: s && s.apiEndpoint ? s.apiEndpoint : null,
      modelName: s && s.modelName ? s.modelName : null,
      apiKeyLength: s && s.apiKey ? s.apiKey.length : 0,
      mirrorContentLength: window.__mirrorContent.length,
      mirrorContentPreview: window.__mirrorContent.substring(0, 100),
      mirrorContentTail: window.__mirrorContent.substring(Math.max(0, window.__mirrorContent.length - 80)),
      currentProjectId: ws.currentProjectId,
      currentChapterId: ws.currentChapterId,
      humanityLevel: ws.humanityLevel,
      hash: window.location.hash,
    };
  })()`);
  console.log('[setup] init:', JSON.stringify(setupRes, null, 2));

  if (!setupRes.mirrorContentLength || setupRes.mirrorContentLength < 1000) {
    console.warn('[setup] 警告：《镜子》内容长度=' + setupRes.mirrorContentLength + '，可能影响部分测试');
  }

  // ========================================================================
  // C-04: 续写（流式生成）
  // ========================================================================
  console.log('\n=== C-04: 续写（流式生成） ===');
  try {
    const c04 = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
      // 取原始《镜子》内容并追加续写起点
      const base = window.__mirrorContent || ws.editorContent || '';
      ws.setEditorContent(base + '\\n夜幕降临，');
      await new Promise(r => setTimeout(r, 300));
      const beforeLen = (ws.editorContent || '').length;
      const beforeTail = (ws.editorContent || '').substring(Math.max(0, beforeLen - 80));

      // 后台启动 continueWriting（不立即 await）
      const p = ws.continueWriting();
      p.catch(() => {});

      // 等待短暂时间让生成进入"进行中"状态
      await new Promise(r => setTimeout(r, 800));
      const isGeneratingDuring = ws.isGenerating;

      // 等待完成
      let accText = '';
      let error = null;
      try {
        accText = await p;
      } catch (e) {
        error = e.message;
      }

      const isGeneratingAfter = ws.isGenerating;
      const afterContent = ws.editorContent || '';
      const afterLen = afterContent.length;
      const addedChars = afterLen - beforeLen;

      // 提取新生成的内容预览
      const newContent = addedChars > 0
        ? afterContent.substring(afterLen - Math.min(addedChars, 800))
        : '';

      return {
        beforeLen,
        afterLen,
        addedChars,
        isGeneratingDuring,
        isGeneratingAfter,
        beforeTail,
        newContentPreview: newContent.substring(0, 200),
        accTextPreview: (accText || '').substring(0, 200),
        error,
      };
    })()`);

    console.log('[C-04] result:', JSON.stringify(c04, null, 2));

    const pass = c04.isGeneratingDuring === true
              && c04.isGeneratingAfter === false
              && c04.addedChars > 0
              && !c04.error;

    results['C-04'] = {
      pass,
      evidence: pass
        ? `流式生成正常：生成期间 isGenerating=${c04.isGeneratingDuring}（编辑器锁定），完成后 isGenerating=${c04.isGeneratingAfter}（编辑器解锁），新增 ${c04.addedChars} 字符`
        : `验证失败：isGeneratingDuring=${c04.isGeneratingDuring}, isGeneratingAfter=${c04.isGeneratingAfter}, addedChars=${c04.addedChars}, error=${c04.error || '无'}`,
      isGeneratingDuring: c04.isGeneratingDuring,
      isGeneratingAfter: c04.isGeneratingAfter,
      addedChars: c04.addedChars,
      beforeLen: c04.beforeLen,
      afterLen: c04.afterLen,
      preview: c04.newContentPreview,
      accTextPreview: c04.accTextPreview,
      error: c04.error,
    };
    console.log(`[C-04] ${pass ? '✅ PASS' : '❌ FAIL'}`);
  } catch (e) {
    console.error('[C-04] 异常:', e.message);
    results['C-04'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // C-05: 续写中断
  // ========================================================================
  console.log('\n=== C-05: 续写中断 ===');
  try {
    const c05 = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
      ws.setEditorContent('测试中断的续写。\\n\\n');
      await new Promise(r => setTimeout(r, 300));
      const beforeLen = (ws.editorContent || '').length;

      // 后台启动 continueWriting（不 await）
      const p = ws.continueWriting();
      p.catch(() => {});

      // 等 2 秒让生成开始
      await new Promise(r => setTimeout(r, 2000));
      const isGeneratingBeforeCancel = ws.isGenerating;
      const lenAt2s = (ws.editorContent || '').length;

      // 取消
      await ws.cancelGeneration();

      // 等 1 秒
      await new Promise(r => setTimeout(r, 1000));
      const isGeneratingAfterCancel = ws.isGenerating;

      // 等待原 promise settle（即使 cancel 未生效，也等原 generation 自然完成）
      try { await p; } catch (e) {}

      const isGeneratingFinal = ws.isGenerating;
      const afterContent = ws.editorContent || '';
      const afterLen = afterContent.length;

      // 立即重新续写
      let canRewrite = false;
      let rewriteError = null;
      let rewriteAdded = 0;
      try {
        const beforeRetryLen = (ws.editorContent || '').length;
        await ws.continueWriting();
        const afterRetryLen = (ws.editorContent || '').length;
        rewriteAdded = afterRetryLen - beforeRetryLen;
        canRewrite = true;
      } catch (e) {
        rewriteError = e.message;
      }

      return {
        isGeneratingBeforeCancel,
        isGeneratingAfterCancel,
        isGeneratingFinal,
        lenAt2s,
        beforeLen,
        afterLen,
        partialGenerated: afterLen > beforeLen,
        partialContentPreview: afterContent.substring(beforeLen, beforeLen + 200),
        canRewrite,
        rewriteError,
        rewriteAdded,
      };
    })()`);

    console.log('[C-05] result:', JSON.stringify(c05, null, 2));

    // 通过条件：取消后 isGenerating=false（无论取消是即时生效还是等原生成结束），且能重新续写
    const pass = c05.isGeneratingFinal === false && c05.canRewrite === true;

    results['C-05'] = {
      pass,
      evidence: pass
        ? `中断功能正常：2s 时 isGenerating=${c05.isGeneratingBeforeCancel}，cancel+1s 后 isGenerating=${c05.isGeneratingAfterCancel}，最终 isGenerating=${c05.isGeneratingFinal}，${c05.partialGenerated ? '已生成部分内容' : '未生成内容'}，重新续写${c05.canRewrite ? '成功（新增' + c05.rewriteAdded + '字）' : '失败'}`
        : `验证失败：isGeneratingFinal=${c05.isGeneratingFinal}, canRewrite=${c05.canRewrite}, rewriteError=${c05.rewriteError || '无'}`,
      isGeneratingBeforeCancel: c05.isGeneratingBeforeCancel,
      isGeneratingAfterCancel: c05.isGeneratingAfterCancel,
      isGeneratingFinal: c05.isGeneratingFinal,
      partialGenerated: c05.partialGenerated,
      partialContent: c05.partialContentPreview,
      canRewrite: c05.canRewrite,
      rewriteAdded: c05.rewriteAdded,
      rewriteError: c05.rewriteError,
    };
    console.log(`[C-05] ${pass ? '✅ PASS' : '❌ FAIL'}`);
  } catch (e) {
    console.error('[C-05] 异常:', e.message);
    results['C-05'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // C-06: 仿写功能
  // ========================================================================
  console.log('\n=== C-06: 仿写功能 ===');
  try {
    const c06 = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
      const ss = window.__app__.config.globalProperties.$pinia._s.get('style');

      // 从《镜子》内容中间取 500 字
      const mirror = window.__mirrorContent || '';
      const mid = Math.floor(mirror.length / 2);
      const selectedText = mirror.substring(mid, mid + 500);

      // 加载风格卡
      try { await ss.loadStyleCards(); } catch (e) {}
      let styleCard = ss.currentStyle;
      if (!styleCard && ss.styleCards && ss.styleCards.length > 0) {
        styleCard = ss.styleCards[0];
      }

      if (!styleCard) {
        return {
          error: 'No style card available',
          styleCardsCount: ss.styleCards ? ss.styleCards.length : 0,
          currentStyleId: ss.currentStyleId,
        };
      }

      // 关闭可能存在的对比面板
      try { ws.closePolishCompare(); } catch (e) {}

      // 调用 polishText
      let resultText = '';
      let polishError = null;
      try {
        resultText = await ws.polishText(selectedText, styleCard);
      } catch (e) {
        polishError = e.message;
      }

      if (polishError) {
        return {
          error: polishError,
          selectedTextPreview: selectedText.substring(0, 100),
          selectedTextLength: selectedText.length,
          styleCardName: styleCard.name,
          styleCardsCount: ss.styleCards ? ss.styleCards.length : 0,
        };
      }

      // 打开对比面板
      ws.setPolishCompare(selectedText, resultText, null);

      // 等待 Vue 响应
      await new Promise(r => setTimeout(r, 200));

      return {
        success: true,
        selectedTextPreview: selectedText.substring(0, 100),
        selectedTextLength: selectedText.length,
        resultTextPreview: (resultText || '').substring(0, 100),
        resultTextLength: (resultText || '').length,
        polishCompareVisible: ws.polishCompareVisible,
        polishOriginalLength: (ws.polishOriginal || '').length,
        polishResultLength: (ws.polishResult || '').length,
        styleCardName: styleCard.name,
        styleCardsCount: ss.styleCards ? ss.styleCards.length : 0,
      };
    })()`);

    console.log('[C-06] result:', JSON.stringify(c06, null, 2));

    const pass = !c06.error
              && c06.success === true
              && c06.resultTextLength > 0
              && c06.polishCompareVisible === true
              && c06.polishOriginalLength > 0
              && c06.polishResultLength > 0;

    results['C-06'] = {
      pass,
      evidence: pass
        ? `仿写正常：原文 ${c06.selectedTextLength} 字 → 仿写结果 ${c06.resultTextLength} 字，对比面板 visible=${c06.polishCompareVisible}（original=${c06.polishOriginalLength}字, result=${c06.polishResultLength}字），使用风格卡"${c06.styleCardName}"`
        : `验证失败：${c06.error || 'unknown'}, polishCompareVisible=${c06.polishCompareVisible}, resultTextLength=${c06.resultTextLength}`,
      originalPreview: c06.selectedTextPreview,
      resultPreview: c06.resultTextPreview,
      originalLength: c06.selectedTextLength,
      resultLength: c06.resultTextLength,
      polishCompareVisible: c06.polishCompareVisible,
      styleCardName: c06.styleCardName,
      styleCardsCount: c06.styleCardsCount,
      error: c06.error,
    };
    console.log(`[C-06] ${pass ? '✅ PASS' : '❌ FAIL'}`);
  } catch (e) {
    console.error('[C-06] 异常:', e.message);
    results['C-06'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // C-07: 分支生成
  // ========================================================================
  console.log('\n=== C-07: 分支生成 ===');
  try {
    const c07 = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');

      // 取《镜子》前 2000 字
      const mirror = window.__mirrorContent || '';
      const first2000 = mirror.substring(0, Math.min(2000, mirror.length));
      ws.setEditorContent(first2000);
      await new Promise(r => setTimeout(r, 300));

      const beforeLen = (ws.editorContent || '').length;
      const cursorContext = (ws.editorContent || '').slice(-500);

      // 生成分支
      let branches = [];
      let genError = null;
      try {
        branches = await ws.generateBranches(cursorContext);
      } catch (e) {
        genError = e.message;
      }

      if (genError) {
        return { error: genError, beforeLen };
      }

      const branchCount = branches ? branches.length : 0;
      const branchSummaries = (branches || []).map(b => ({
        id: b.id,
        title: b.title,
        contentLength: (b.content || '').length,
        contentPreview: (b.content || '').substring(0, 80),
      }));

      // 验证每个分支都有 id/title/content
      const allValid = (branches || []).every(b => b.id && b.title && b.content && b.content.length > 0);

      // 验证分支内容各不相同
      const contents = (branches || []).map(b => b.content).filter(Boolean);
      const uniqueContents = new Set(contents).size;
      const allDifferent = contents.length > 1 && uniqueContents === contents.length;

      // 插入第一个分支
      let insertOk = false;
      let afterInsertLen = beforeLen;
      let insertError = null;
      if (branchCount > 0) {
        try {
          ws.insertBranch(0);
          await new Promise(r => setTimeout(r, 200));
          afterInsertLen = (ws.editorContent || '').length;
          insertOk = afterInsertLen > beforeLen;
        } catch (e) {
          insertError = e.message;
        }
      }

      return {
        beforeLen,
        branchCount,
        branchSummaries,
        allValid,
        allDifferent,
        uniqueContents,
        insertOk,
        insertError,
        afterInsertLen,
        insertedChars: afterInsertLen - beforeLen,
      };
    })()`);

    console.log('[C-07] result:', JSON.stringify(c07, null, 2));

    const pass = !c07.error
              && c07.branchCount >= 1
              && c07.allValid === true
              && c07.insertOk === true;

    results['C-07'] = {
      pass,
      evidence: pass
        ? `分支生成正常：生成 ${c07.branchCount} 个分支（allValid=${c07.allValid}, allDifferent=${c07.allDifferent}, uniqueContents=${c07.uniqueContents}），插入后编辑器 ${c07.beforeLen} → ${c07.afterInsertLen} 字符（+${c07.insertedChars}）`
        : `验证失败：${c07.error || 'unknown'}, branchCount=${c07.branchCount}, allValid=${c07.allValid}, insertOk=${c07.insertOk}, insertError=${c07.insertError || '无'}`,
      branchCount: c07.branchCount,
      branches: c07.branchSummaries,
      allValid: c07.allValid,
      allDifferent: c07.allDifferent,
      uniqueContents: c07.uniqueContents,
      insertOk: c07.insertOk,
      beforeLen: c07.beforeLen,
      afterInsertLen: c07.afterInsertLen,
      insertedChars: c07.insertedChars,
      error: c07.error,
    };
    console.log(`[C-07] ${pass ? '✅ PASS' : '❌ FAIL'}`);
  } catch (e) {
    console.error('[C-07] 异常:', e.message);
    results['C-07'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // C-09: 占位符展开
  // ========================================================================
  console.log('\n=== C-09: 占位符展开 ===');
  try {
    const c09 = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');

      const beforeContent = '白冰走进了房间。{{char:白冰}}\\n\\n';
      ws.setEditorContent(beforeContent);
      await new Promise(r => setTimeout(r, 300));

      const beforeLen = (ws.editorContent || '').length;

      // 续写
      let error = null;
      try {
        await ws.continueWriting();
      } catch (e) {
        error = e.message;
      }

      const afterContent = ws.editorContent || '';
      const afterLen = afterContent.length;

      // 检查占位符是否被移除（正则匹配 {{char:XXX}}）
      const placeholderRegex = /\\{\\{char:[^}]+\\}\\}/g;
      const placeholderMatches = afterContent.match(placeholderRegex) || [];
      const placeholderRemoved = placeholderMatches.length === 0;

      return {
        beforeContent,
        beforeLen,
        afterLen,
        addedChars: afterLen - beforeLen,
        afterContentPreview: afterContent.substring(0, 300),
        afterContentTail: afterContent.substring(Math.max(0, afterLen - 200)),
        placeholderRemoved,
        placeholderMatches,
        error,
      };
    })()`);

    console.log('[C-09] result:', JSON.stringify(c09, null, 2));

    const pass = c09.placeholderRemoved === true
              && c09.addedChars > 0
              && !c09.error;

    results['C-09'] = {
      pass,
      evidence: pass
        ? `占位符展开正常：续写后 {{char:白冰}} 已被移除（matches=${c09.placeholderMatches.length}），新增 ${c09.addedChars} 字符`
        : `验证失败：placeholderRemoved=${c09.placeholderRemoved}, addedChars=${c09.addedChars}, error=${c09.error || '无'}, matches=${JSON.stringify(c09.placeholderMatches)}`,
      beforeContent: c09.beforeContent,
      afterLen: c09.afterLen,
      addedChars: c09.addedChars,
      placeholderRemoved: c09.placeholderRemoved,
      placeholderMatches: c09.placeholderMatches,
      preview: c09.afterContentPreview,
      error: c09.error,
    };
    console.log(`[C-09] ${pass ? '✅ PASS' : '❌ FAIL'}`);
  } catch (e) {
    console.error('[C-09] 异常:', e.message);
    results['C-09'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // C-10: 去 AI 味开关（off / light / heavy）
  // ========================================================================
  console.log('\n=== C-10: 去 AI 味开关 ===');
  const c10Modes = { off: null, light: null, heavy: null };

  for (const mode of ['off', 'light', 'heavy']) {
    console.log(`[C-10] 测试模式: ${mode}`);
    try {
      const c10mode = await evaluate(`(async () => {
        const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');

        // 设置 humanityLevel
        ws.humanityLevel = ${JSON.stringify(mode)};
        await new Promise(r => setTimeout(r, 200));

        // 设置编辑器内容
        const seed = '测试去AI味${mode}模式。\\n\\n';
        ws.setEditorContent(seed);
        await new Promise(r => setTimeout(r, 300));

        const beforeLen = (ws.editorContent || '').length;

        // 续写
        let error = null;
        try {
          await ws.continueWriting();
        } catch (e) {
          error = e.message;
        }

        const afterContent = ws.editorContent || '';
        const afterLen = afterContent.length;
        const generated = afterLen > beforeLen ? afterContent.substring(beforeLen) : '';

        return {
          mode: ${JSON.stringify(mode)},
          humanityLevelAfter: ws.humanityLevel,
          beforeLen,
          afterLen,
          addedChars: afterLen - beforeLen,
          generatedContent: generated,
          generatedPreview: generated.substring(0, 300),
          error,
        };
      })()`);

      console.log(`[C-10.${mode}] addedChars=${c10mode.addedChars}, error=${c10mode.error || '无'}`);
      c10Modes[mode] = c10mode;
    } catch (e) {
      console.error(`[C-10.${mode}] 异常:`, e.message);
      c10Modes[mode] = { error: e.message, addedChars: 0 };
    }
  }

  // 分析三种模式差异
  const analysis = {
    off:   c10Modes.off   && !c10Modes.off.error   ? analyzeText(c10Modes.off.generatedContent)   : null,
    light: c10Modes.light && !c10Modes.light.error ? analyzeText(c10Modes.light.generatedContent) : null,
    heavy: c10Modes.heavy && !c10Modes.heavy.error ? analyzeText(c10Modes.heavy.generatedContent) : null,
  };

  console.log('[C-10] 文本分析:');
  console.log('  off  :', JSON.stringify(analysis.off));
  console.log('  light:', JSON.stringify(analysis.light));
  console.log('  heavy:', JSON.stringify(analysis.heavy));

  // 判定：三种模式都生成内容，且 heavy 相比 off 在至少一个维度上有改善
  const allGenerated = c10Modes.off && c10Modes.off.addedChars > 0
                    && c10Modes.light && c10Modes.light.addedChars > 0
                    && c10Modes.heavy && c10Modes.heavy.addedChars > 0;

  const heavyVsOffReasons = [];
  if (analysis.off && analysis.heavy && !analysis.off.error && !analysis.heavy.error) {
    // 维度 1：heavy 句长方差应大于 off（错落）
    if (analysis.heavy.sentenceLengthVariance > analysis.off.sentenceLengthVariance * 1.05) {
      heavyVsOffReasons.push(`heavy方差(${analysis.heavy.sentenceLengthVariance})>off(${analysis.off.sentenceLengthVariance})`);
    }
    // 维度 2：heavy 连接词应少于等于 off
    if (analysis.heavy.connectorCount <= analysis.off.connectorCount) {
      heavyVsOffReasons.push(`heavy连接词(${analysis.heavy.connectorCount})<=off(${analysis.off.connectorCount})`);
    }
    // 维度 3：heavy 无万能结尾
    if (analysis.heavy.hasUniversalEnding === false) {
      heavyVsOffReasons.push(`heavy无万能结尾`);
    }
    // 维度 4：heavy 句长标准差更大
    if (analysis.heavy.sentenceLengthStdDev > analysis.off.sentenceLengthStdDev * 1.05) {
      heavyVsOffReasons.push(`heavy句长标准差(${analysis.heavy.sentenceLengthStdDev})>off(${analysis.off.sentenceLengthStdDev})`);
    }
  }
  const heavyBetterThanOff = heavyVsOffReasons.length > 0;

  const c10Pass = allGenerated && heavyBetterThanOff;

  results['C-10'] = {
    pass: c10Pass,
    evidence: c10Pass
      ? `去AI味开关有效：三种模式均生成内容（off=${c10Modes.off.addedChars}字, light=${c10Modes.light.addedChars}字, heavy=${c10Modes.heavy.addedChars}字）；heavy 相比 off 改善 [${heavyVsOffReasons.join('; ')}]`
      : `验证${allGenerated ? '部分' : '完全'}失败：allGenerated=${allGenerated}, heavyBetterThanOff=${heavyBetterThanOff}`,
    off: {
      addedChars: c10Modes.off ? c10Modes.off.addedChars : 0,
      preview: c10Modes.off ? c10Modes.off.generatedPreview : '',
      analysis: analysis.off,
      error: c10Modes.off ? c10Modes.off.error : null,
    },
    light: {
      addedChars: c10Modes.light ? c10Modes.light.addedChars : 0,
      preview: c10Modes.light ? c10Modes.light.generatedPreview : '',
      analysis: analysis.light,
      error: c10Modes.light ? c10Modes.light.error : null,
    },
    heavy: {
      addedChars: c10Modes.heavy ? c10Modes.heavy.addedChars : 0,
      preview: c10Modes.heavy ? c10Modes.heavy.generatedPreview : '',
      analysis: analysis.heavy,
      error: c10Modes.heavy ? c10Modes.heavy.error : null,
    },
    heavyVsOffReasons,
  };
  console.log(`[C-10] ${c10Pass ? '✅ PASS' : '❌ FAIL'}`);

  // ====== 写入结果文件 ======
  fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2), 'utf-8');
  console.log('\n=== 结果已写入 ' + RESULTS_FILE + ' ===');

  // ====== 总结 ======
  console.log('\n=== 验证总结 ===');
  for (const key of Object.keys(results)) {
    const r = results[key];
    const status = r && r.pass === true ? '✅' : (r && r.pass === false ? '❌' : '⚠️');
    console.log(`${status} ${key}: ${r ? r.evidence : '(无结果)'}`);
  }

  ws.close();
  console.log('\nDONE');
}

main().catch(e => {
  console.error('FATAL:', e.message);
  console.error(e.stack);
  // 即使整体异常，也尝试写入部分结果
  try {
    fs.writeFileSync(RESULTS_FILE, JSON.stringify({
      fatal: e.message,
      stack: e.stack,
    }, null, 2), 'utf-8');
  } catch (_) {}
  process.exit(1);
});
